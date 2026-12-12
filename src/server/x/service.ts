import { canceled, cleanPosts, edited, newItem, suggestSlot, HOUR, type XItem } from "../../lib/x-queue.ts";
import type { XApi } from "./api.ts";
import { authorizeUrl, pkcePair, randomToken, sealTokens, stateOk, type XConfig } from "./oauth.ts";
import type { XStore } from "./store.ts";

/** What the owner's page and its API do (src/app/api/x). Every function here runs after the owner check. */
export type Fail = { error: string; status: number };
const fail = (error: string, status = 400): Fail => ({ error, status });
/** A Fail, told apart from an XItem (which has an `error` field and a string `status` too). */
export const isFail = (o: unknown): o is Fail => typeof (o as Fail)?.status === "number" && typeof (o as Fail)?.error === "string";

/** Start sign-in: a fresh state and PKCE verifier, stored for one use, and the X page to send the owner to. */
export async function connect(store: XStore, cfg: XConfig, now: number) {
  const { verifier, challenge } = await pkcePair();
  const state = randomToken(24);
  await store.putState(state, verifier, now);
  return { url: authorizeUrl(cfg, state, challenge) };
}

/** X sends the owner back here. Only a state this server handed out (and not yet used, under 10 minutes old) counts. */
export async function callback(store: XStore, api: XApi, cfg: XConfig, q: URLSearchParams, now: number): Promise<{ username: string } | Fail> {
  const state = q.get("state");
  const stored = state ? await store.takeState(state) : null;
  if (!stateOk(stored, state, now)) return fail("This sign-in link is old or was not started here. Start again from the scheduler.", 403);
  if (q.get("error")) return fail(`X said: ${q.get("error_description") || q.get("error")}`);
  const code = q.get("code");
  if (!code) return fail("X sent no code back.");
  const tokens = await api.exchangeCode(code, stored!.verifier, cfg.redirectUri);
  const me = await api.me(tokens.access);
  await store.saveAccount({ userId: me.id, username: me.username, name: me.name, connectedAt: now, ...(await sealTokens(tokens, cfg.tokenKey)) });
  return { username: me.username };
}

/** Revoke both tokens at X (best effort), then delete them here whatever X said. */
export async function disconnect(store: XStore, api: XApi, open: (s: string) => Promise<string>) {
  const acct = await store.account();
  if (!acct) return { revoked: false, note: "nothing was connected" };
  const notes: string[] = [];
  for (const [enc, hint] of [[acct.refreshEnc, "refresh_token"], [acct.accessEnc, "access_token"]] as const) {
    if (!enc) continue;
    try {
      await api.revoke(await open(enc), hint);
    } catch (e) {
      notes.push(`${hint}: ${(e as Error).message}`);
    }
  }
  await store.deleteAccount();
  return { revoked: notes.length === 0, note: notes.join("; ") || "tokens revoked at X and deleted here" };
}

export async function view(store: XStore, now: number) {
  const [acct, items, gapMs] = await Promise.all([store.account(), store.items(100), store.gapMs()]);
  return {
    account: acct && { username: acct.username, name: acct.name, connectedAt: acct.connectedAt },
    items,
    gapMs,
    suggested: suggestSlot(items, now, gapMs),
  };
}

const runAtOf = (v: unknown, now: number) => (typeof v === "number" && Number.isFinite(v) && v > now - 60_000 && v < now + 90 * 24 * HOUR ? Math.max(v, now) : null);

/** Every media uploaded, and in a mix X takes: up to 4 images, or one video or GIF on its own. */
async function mediaProblem(store: XStore, posts: XItem["posts"]) {
  for (const post of posts) {
    const metas = await Promise.all(post.media.map((m) => store.media(m)));
    const lost = post.media.find((_, i) => !metas[i]);
    if (lost) return `media ${lost} was not uploaded`;
    if (post.media.length > 1 && metas.some((m) => m!.mime === "image/gif" || m!.mime.startsWith("video/"))) return "a post takes up to 4 images, or one video or GIF on its own";
  }
  return null;
}

export async function queue(store: XStore, body: Record<string, unknown>, now: number, id: string): Promise<XItem | Fail> {
  const posts = cleanPosts(body.posts);
  if (typeof posts === "string") return fail(posts);
  const runAt = runAtOf(body.runAt, now);
  if (runAt == null) return fail("pick a time from now to 90 days ahead");
  if (typeof body.idem !== "string" || !/^[A-Za-z0-9-]{8,64}$/.test(body.idem)) return fail("idem: a key per compose");
  const bad = await mediaProblem(store, posts);
  if (bad) return fail(bad);
  return store.insert(newItem(id, body.idem, runAt, posts, now));
}

export async function change(store: XStore, body: Record<string, unknown>, now: number): Promise<XItem | Fail> {
  const item = typeof body.id === "string" ? await store.item(body.id) : null;
  if (!item) return fail("no such item", 404);
  let next: XItem | string;
  if (body.action === "cancel") next = canceled(item, now);
  else {
    const c: { runAt?: number; posts?: XItem["posts"] } = {};
    if (body.runAt !== undefined) {
      const runAt = runAtOf(body.runAt, now);
      if (runAt == null) return fail("pick a time from now to 90 days ahead");
      c.runAt = runAt;
    }
    if (body.posts !== undefined) {
      const posts = cleanPosts(body.posts);
      if (typeof posts === "string") return fail(posts);
      const bad = await mediaProblem(store, posts);
      if (bad) return fail(bad);
      c.posts = posts;
    }
    next = edited(item, c, now);
  }
  if (typeof next === "string") return fail(next, 409);
  if (!(await store.save(next, ["queued", "failed"]))) return fail("it started posting in the meantime", 409);
  if (next.status === "canceled") await store.dropMedia(next.posts.flatMap((p) => p.media));
  return next;
}

export const MIN_GAP_MS = 0;
export const MAX_GAP_MS = 48 * HOUR;
export async function setGap(store: XStore, hours: unknown) {
  const ms = typeof hours === "number" ? Math.round(hours * HOUR) : NaN;
  if (!Number.isFinite(ms) || ms < MIN_GAP_MS || ms > MAX_GAP_MS) return fail("gap: 0 to 48 hours");
  await store.setGapMs(ms);
  return { gapMs: ms };
}

/** Media types X takes for posts, and the size Lumeo keeps for one file (48 MB: Lumeo's videos are under 30). */
export const MEDIA_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif", "video/mp4"];
export const CHUNK_BYTES = 4 * 1024 * 1024;
export const MAX_MEDIA_BYTES = 48 * 1024 * 1024;
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;

/** One chunk of a media file from the composer. Chunk 0 also files the media's type and size. */
export async function mediaChunk(store: XStore, h: { id: string; mime: string; size: number; index: number }, bytes: Uint8Array, now: number) {
  if (!/^[a-z0-9-]{8,64}$/.test(h.id)) return fail("media id");
  if (!MEDIA_TYPES.includes(h.mime)) return fail(`type: one of ${MEDIA_TYPES.join(", ")}`);
  if (!Number.isSafeInteger(h.size) || h.size < 1 || h.size > MAX_MEDIA_BYTES) return fail(`size: up to ${MAX_MEDIA_BYTES / 1024 / 1024} MB`);
  if (h.mime.startsWith("image/") && h.mime !== "image/gif" && h.size > IMAGE_MAX_BYTES) return fail("X takes images up to 5 MB");
  const chunks = Math.ceil(h.size / CHUNK_BYTES);
  if (!Number.isInteger(h.index) || h.index < 0 || h.index >= chunks) return fail("chunk index");
  const want = h.index === chunks - 1 ? h.size - h.index * CHUNK_BYTES : CHUNK_BYTES;
  if (bytes.length !== want) return fail(`chunk ${h.index}: ${bytes.length} bytes, expected ${want}`);
  if (h.index === 0) await store.putMedia({ id: h.id, mime: h.mime, size: h.size, chunks, createdAt: now });
  else {
    const m = await store.media(h.id);
    if (!m || m.size !== h.size || m.mime !== h.mime) return fail("send chunk 0 first");
  }
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  await store.putChunk(h.id, h.index, btoa(s));
  return { ok: true, chunks };
}
