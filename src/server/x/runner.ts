import { afterError, claimed, gapOpensAt, LEASE_MS, MEDIA_REUSE_MS, nextDue, posted, waiting, type XItem } from "../../lib/x-queue.ts";
import { XError, type XApi } from "./api.ts";
import { needsRefresh, open, sealTokens } from "./oauth.ts";
import type { XAccount, XStore } from "./store.ts";

/**
 * One tick of the X scheduler, run by the Cron Trigger (cloudflare/worker.ts → POST /api/x/tick) every 30 minutes.
 * Posts at most one due item: claims it, refreshes the token if needed, uploads its media (chunked, waiting for video
 * processing), then posts the main post and its replies in order, saving each X id as it lands. Errors go through
 * afterError: retry with backoff, or failed when a retry could post twice.
 */
export type TickDeps = { store: XStore; api: XApi; tokenKey: string; now?: () => number; sleep?: (ms: number) => Promise<void>; waitBudgetMs?: number };
export type TickResult =
  | { idle: string }
  | { held: string; until: number }
  | { waiting: string; itemId: string }
  | { posted: string[]; itemId: string }
  | { error: string; itemId: string; status: XItem["status"] };

export class AuthError extends Error {}

/** The access token, refreshed and stored again when it is about to end. X rotates the refresh token on each use. */
export async function accessToken(store: XStore, api: XApi, acct: XAccount, key: string, now: number) {
  if (!needsRefresh(acct, now)) return open(acct.accessEnc, key);
  if (!acct.refreshEnc) throw new AuthError("the X token ran out and there is no refresh token: connect X again");
  let fresh;
  try {
    fresh = await api.refresh(await open(acct.refreshEnc, key));
  } catch (e) {
    if (e instanceof XError && e.retryable) throw e;
    throw new AuthError(`X refused the token refresh (${(e as Error).message}): connect X again`);
  }
  const sealed = await sealTokens({ ...fresh, refresh: fresh.refresh ?? (await open(acct.refreshEnc, key)) }, key);
  await store.saveAccount({ ...acct, ...sealed });
  return fresh.access;
}

const category = (mime: string) => (mime === "image/gif" ? "tweet_gif" : mime.startsWith("video/") ? "tweet_video" : "tweet_image");
const bytesOf = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

export async function runXTick(d: TickDeps): Promise<TickResult> {
  const now = d.now ?? Date.now;
  const sleep = d.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const { store, api } = d;

  const acct = await store.account();
  if (!acct) return { idle: "X is not connected" };
  const item = nextDue(await store.active(), now());
  if (!item) {
    await store.dropStaleMedia(now() - 3 * 24 * 3_600_000);
    return { idle: "nothing due" };
  }
  const opens = gapOpensAt(item, await store.lastPostedAt(), await store.gapMs());
  if (opens > now()) return { held: `minimum gap: ${item.id} waits`, until: opens };
  if (!(await store.claim(item.id, now(), now() + LEASE_MS))) return { idle: "taken by another tick" };

  let cur: XItem = claimed(item, now());
  const save = async (next: XItem) => { cur = next; await store.save(next); };

  try {
    const token = await accessToken(store, api, acct, d.tokenKey, now());
    const start = cur.progress.tweetIds.length;
    let waitLeft = d.waitBudgetMs ?? 25_000;

    for (let p = start; p < cur.posts.length; p++) {
      const post = cur.posts[p];
      const ids: string[] = [];
      for (const m of post.media) {
        let rec = cur.progress.media[m];
        if (!rec || now() - rec.at > MEDIA_REUSE_MS) {
          const meta = await store.media(m);
          if (!meta) throw new XError(`media ${m} is missing: attach it again`, 400);
          const xid = await api.mediaInit(token, meta.mime, meta.size, category(meta.mime));
          for (let i = 0; i < meta.chunks; i++) {
            const b64 = await store.chunk(m, i);
            if (b64 == null) throw new XError(`media ${m} is incomplete: attach it again`, 400);
            await api.mediaAppend(token, xid, i, bytesOf(b64), meta.mime);
          }
          const fin = await api.mediaFinalize(token, xid);
          if (fin.state === "failed") throw new XError(`X could not process ${m}: ${fin.error}`, 400);
          rec = { id: xid, at: now(), ready: fin.state === "done" };
          await save({ ...cur, progress: { ...cur.progress, media: { ...cur.progress.media, [m]: rec } } });
        }
        while (!rec.ready) {
          const st = await api.mediaStatus(token, rec.id);
          if (st.state === "failed") throw new XError(`X could not process ${m}: ${st.error}`, 400);
          if (st.state === "done") {
            rec = { ...rec, ready: true };
            await save({ ...cur, progress: { ...cur.progress, media: { ...cur.progress.media, [m]: rec } } });
            break;
          }
          if (st.waitMs > waitLeft) {
            await save(waiting(cur, now(), st.waitMs));
            return { waiting: `X is still processing ${m}`, itemId: cur.id };
          }
          waitLeft -= st.waitMs;
          await sleep(st.waitMs);
        }
        ids.push(rec.id);
      }
      const replyTo = p === 0 ? null : cur.progress.tweetIds[p - 1];
      const id = await api.tweet(token, post.text, ids, replyTo);
      await save({ ...cur, progress: { ...cur.progress, tweetIds: [...cur.progress.tweetIds, id] } });
    }

    await save(posted(cur, now()));
    await store.dropMedia([...new Set(cur.posts.flatMap((p) => p.media))]);
    return { posted: cur.progress.tweetIds, itemId: cur.id };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const unsafe = e instanceof XError && e.unsafe;
    const reason = unsafe ? `${msg}. Not retried, so nothing posts twice: check the profile, then Retry if it is not there.` : msg;
    const retry = e instanceof AuthError ? false : e instanceof XError ? e.retryable : true;
    await save(afterError(cur, reason, now(), { retry, retryAfterMs: e instanceof XError ? e.retryAfterMs : 0 }));
    return { error: reason, itemId: cur.id, status: cur.status };
  }
}
