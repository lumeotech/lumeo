/** The Pixel share queue, with storage, holder access, points and sending passed in so it is tested without them. */
import { CHECK_EVERY, PIXEL_MIN, JOB_TTL_MINUTES, PIXEL_LABEL, readThumb, thumbsAgree, type PixelInput, type PixelJob, type PixelKind } from "../../lib/pixels.ts";
import { PIXELS_A_DAY, POINTS } from "../../lib/points.ts";

export type JobRow = { id: string; kind: PixelKind; input: PixelInput; chat: string | null; replyTo: number | null; status: "queued" | "running" | "done" | "failed" | "disputed" | "gpu" | "sent"; wallet: string | null; thumb: string | null; checkOf: string | null; at: string; /** The GPU node job that draws it when no holder did. */ gpu?: string | null };
export type PixelStore = {
  add(row: Omit<JobRow, "status" | "wallet" | "thumb" | "at">): Promise<void>;
  /** The oldest job this wallet may draw (never a check of its own job), now running for it; null when there is none. */
  claim(wallet: string): Promise<JobRow | null>;
  get(id: string): Promise<JobRow | null>;
  /** Marks a running job of this wallet done; null when it is not running for this wallet. */
  finish(id: string, wallet: string, thumb: string | null): Promise<JobRow | null>;
  setStatus(ids: string[], status: JobRow["status"]): Promise<void>;
  forget(id: string): Promise<void>;
  /** Jobs older than the TTL that are still queued or running, now failed. */
  expire(minutes: number): Promise<JobRow[]>;
  /** Hands a given-up job to a GPU node job. */
  toGpu(id: string, gpu: string): Promise<void>;
  /** Jobs waiting on a GPU node. */
  onGpu(): Promise<JobRow[]>;
  doneSince(since: Date): Promise<number>;
  /** One wallet's record: every picture it drew (newest first, up to n) and how many in all. */
  mine(wallet: string, n: number): Promise<{ total: number; rows: Drawn[] }>;
  status(): Promise<{ queued: number; sharers: number; doneToday: number }>;
};
/** A line of a helper's record: which picture, for which brand, when, and what came of it. */
export type Drawn = { id: string; kind: JobRow["kind"]; brand: string; check: boolean; status: JobRow["status"]; doneAt: string };
export type Send = (job: JobRow, file: Blob, caption: string) => Promise<boolean>;
/** A GPU node draws a picture in the kit's colors for a job no holder took. `file` answers the GPU job id, or null (quota, or off). */
export type GpuBackup = {
  file(job: JobRow): Promise<string | null>;
  read(id: string): Promise<{ done: false } | { done: true; file: Blob | null; size: string; receipt: string | null }>;
};
/**
 * The library (2026-12-17): when no group has asked for anything, the server makes a job of its own for a brand on the Hub,
 * and what is drawn is kept for that brand instead of sent to a chat. `next` is the input for such a job, or null.
 */
export type Library = { next(): Promise<PixelInput | null>; save(job: JobRow, wallet: string, file: Blob): Promise<boolean>; drop(id: string): Promise<void> };
/** A library job: made by the server for a Hub brand, never by a chat, and not a check. */
export const isLibrary = (j: Pick<JobRow, "chat" | "checkOf" | "input">) => !j.chat && !j.checkOf && !!j.input.slug;
export type PixelDeps = { library?: Library; /** Team wallets (PIXEL_TEAM) draw without the day's cap. */ team?: (wallet: string) => boolean; gpu?: GpuBackup; store: PixelStore; access: (wallet: string) => Promise<boolean>; points: { add(ref: string, wallet: string, n: number): Promise<unknown>; take(ref: string): Promise<unknown>; since(wallet: string, since: Date): Promise<number> }; send: Send; say: (job: JobRow, html: string) => Promise<unknown>; now?: () => Date; id?: () => string; random?: () => number };
type Fail = { ok: false; status: number; error: string };
const fail = (status: number, error: string): Fail => ({ ok: false, status, error });
const short = (w: string) => `${w.slice(0, 6)}…${w.slice(-4)}`;

export async function queue(kind: PixelKind, input: PixelInput, chat: string, replyTo: number | null, d: Pick<PixelDeps, "store" | "id">) {
  await d.store.add({ id: d.id?.() ?? crypto.randomUUID(), kind, input: { ...input, kind }, chat, replyTo, checkOf: null });
  return d.store.status();
}

export async function claim(wallet: string, d: PixelDeps): Promise<{ ok: true; job: PixelJob | null } | Fail> {
  if (!(await d.access(wallet))) return fail(403, `Pixel share is for holders: ${PIXEL_MIN.toLocaleString("en-US")} $LUMEO in the signed-in wallet.`);
  let r = await d.store.claim(wallet);
  if (!r && d.library) {
    const input = await d.library.next().catch((e) => { console.error("library: no job", e); return null; });
    if (input) { await d.store.add({ id: d.id?.() ?? crypto.randomUUID(), kind: input.kind, input, chat: null, replyTo: null, checkOf: null }); r = await d.store.claim(wallet); }
  }
  return { ok: true, job: r && { id: r.id, kind: r.kind, input: r.input, check: !!r.checkOf } };
}

/** A drawn job back: sent to its chat, or, for a check, compared with the first render. Points for both when they agree. */
export async function finish(wallet: string, id: string, thumb: string | null, file: Blob, d: PixelDeps): Promise<{ ok: true; points: number; agreed?: boolean } | Fail> {
  const job = await d.store.finish(id, wallet, thumb);
  if (!job) return fail(409, "That job is not yours any more: it took too long and went back in the queue.");
  const now = d.now?.() ?? new Date(), day = new Date(now.getTime() - 86_400_000);
  const pay = async (ref: string) => (d.team?.(wallet) || (await d.points.since(wallet, day)) < PIXELS_A_DAY ? (await d.points.add(ref, wallet, POINTS.pixel), POINTS.pixel) : 0);
  if (job.checkOf) {
    const first = await d.store.get(job.checkOf), a = readThumb(thumb), b = readThumb(first?.thumb ?? null);
    if (!first || !a || !b || !thumbsAgree(a, b)) {
      await d.store.setStatus([job.id, ...(first ? [first.id] : [])], "disputed");
      if (first) await d.points.take(first.id);
      if (first && isLibrary(first)) await d.library?.drop(first.id).catch(() => undefined);
      return { ok: true, points: 0, agreed: false };
    }
    return { ok: true, points: await pay(job.id), agreed: true };
  }
  const kept = isLibrary(job);
  const sent = kept ? !!d.library && (await d.library.save(job, wallet, file).catch((e) => { console.error("library: not saved", e); return false; })) : await d.send(job, file, `${PIXEL_LABEL[job.kind]} in ${job.input.name}'s scene, drawn by a holder's browser (${short(wallet)}). Lend yours: lumeo.technology/pixels`);
  await d.store.forget(job.id);
  if (!sent) return fail(502, kept ? "The picture was not saved. It is not counted." : "Telegram did not take the file. It is not counted.");
  const points = await pay(job.id);
  // Some images are drawn a second time by someone else, to keep everyone honest.
  if (job.kind !== "intro" && thumb && (d.random?.() ?? Math.random()) < 1 / CHECK_EVERY) await d.store.add({ id: d.id?.() ?? crypto.randomUUID(), kind: job.kind, input: job.input, chat: null, replyTo: null, checkOf: job.id });
  return { ok: true, points };
}

const MAKE_IT = "No holder's browser was free to draw this one. Make it yourself, nothing is uploaded: https://lumeo.technology/wear";
/** A GPU node gets this long, from the ask, before the chat is told to make it itself. */
export const GPU_WAIT_MINUTES = 30;

/**
 * The cron's tick: jobs nobody drew in time go to a GPU node (an intro can't: it is drawn in a browser), and a GPU
 * node's finished picture goes to the chat with its receipt. Without a GPU node, or when it fails, the chat is told where to make it.
 */
export async function tick(d: Pick<PixelDeps, "store" | "say" | "send" | "gpu" | "now">): Promise<number> {
  const gone = await d.store.expire(JOB_TTL_MINUTES);
  for (const j of gone) {
    if (!j.chat) continue;
    const gpu = d.gpu && j.kind !== "intro" ? await d.gpu.file(j).catch(() => null) : null;
    if (gpu) await d.store.toGpu(j.id, gpu);
    else await d.say(j, MAKE_IT);
  }
  if (!d.gpu) return gone.length;
  const now = (d.now?.() ?? new Date()).getTime();
  for (const j of await d.store.onGpu()) {
    const r = j.gpu ? await d.gpu.read(j.gpu).catch(() => null) : null;
    if (!r?.done && now - Date.parse(j.at) < GPU_WAIT_MINUTES * 60_000) continue;
    const caption = r?.done ? `${PIXEL_LABEL[j.kind]} in ${j.input.name}'s colors, ${r.size}. No holder's browser was free, so a GPU node drew it.${r.receipt ? ` Receipt: ${r.receipt}` : ""}` : "";
    const sent = !!(r?.done && r.file) && (await d.send(j, r.file, caption));
    if (!sent) await d.say(j, MAKE_IT);
    await d.store.setStatus([j.id], sent ? "sent" : "failed");
    await d.store.forget(j.id);
  }
  return gone.length;
}
