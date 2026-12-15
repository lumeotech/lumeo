/** The Pixel share queue, with storage, holder access, points and sending passed in so it is tested without them. */
import { CHECK_EVERY, JOB_TTL_MINUTES, PIXEL_LABEL, readThumb, thumbsAgree, type PixelInput, type PixelJob, type PixelKind } from "../../lib/pixels.ts";
import { PIXELS_A_DAY, POINTS } from "../../lib/points.ts";

export type JobRow = { id: string; kind: PixelKind; input: PixelInput; chat: string | null; replyTo: number | null; status: "queued" | "running" | "done" | "failed" | "disputed"; wallet: string | null; thumb: string | null; checkOf: string | null; at: string };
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
  doneSince(since: Date): Promise<number>;
  status(): Promise<{ queued: number; sharers: number; doneToday: number }>;
};
export type Send = (job: JobRow, file: Blob, caption: string) => Promise<boolean>;
export type PixelDeps = { store: PixelStore; access: (wallet: string) => Promise<boolean>; points: { add(ref: string, wallet: string, n: number): Promise<unknown>; take(ref: string): Promise<unknown>; since(wallet: string, since: Date): Promise<number> }; send: Send; say: (job: JobRow, html: string) => Promise<unknown>; now?: () => Date; id?: () => string; random?: () => number };
type Fail = { ok: false; status: number; error: string };
const fail = (status: number, error: string): Fail => ({ ok: false, status, error });
const short = (w: string) => `${w.slice(0, 6)}…${w.slice(-4)}`;

export async function queue(kind: PixelKind, input: PixelInput, chat: string, replyTo: number | null, d: Pick<PixelDeps, "store" | "id">) {
  await d.store.add({ id: d.id?.() ?? crypto.randomUUID(), kind, input: { ...input, kind }, chat, replyTo, checkOf: null });
  return d.store.status();
}

export async function claim(wallet: string, d: PixelDeps): Promise<{ ok: true; job: PixelJob | null } | Fail> {
  if (!(await d.access(wallet))) return fail(403, "Pixel share is for holders: 1,000,000 $LUMEO in the signed-in wallet.");
  const r = await d.store.claim(wallet);
  return { ok: true, job: r && { id: r.id, kind: r.kind, input: r.input, check: !!r.checkOf } };
}

/** A drawn job back: sent to its chat, or, for a check, compared with the first render. Points for both when they agree. */
export async function finish(wallet: string, id: string, thumb: string | null, file: Blob, d: PixelDeps): Promise<{ ok: true; points: number; agreed?: boolean } | Fail> {
  const job = await d.store.finish(id, wallet, thumb);
  if (!job) return fail(409, "That job is not yours any more: it took too long and went back in the queue.");
  const now = d.now?.() ?? new Date(), day = new Date(now.getTime() - 86_400_000);
  const pay = async (ref: string) => ((await d.points.since(wallet, day)) < PIXELS_A_DAY ? (await d.points.add(ref, wallet, POINTS.pixel), POINTS.pixel) : 0);
  if (job.checkOf) {
    const first = await d.store.get(job.checkOf), a = readThumb(thumb), b = readThumb(first?.thumb ?? null);
    if (!first || !a || !b || !thumbsAgree(a, b)) {
      await d.store.setStatus([job.id, ...(first ? [first.id] : [])], "disputed");
      if (first) await d.points.take(first.id);
      return { ok: true, points: 0, agreed: false };
    }
    return { ok: true, points: await pay(job.id), agreed: true };
  }
  const sent = await d.send(job, file, `${PIXEL_LABEL[job.kind]} in ${job.input.name}'s scene, drawn by a holder's browser (${short(wallet)}). Lend yours: lumeo.technology/pixels`);
  await d.store.forget(job.id);
  if (!sent) return fail(502, "Telegram did not take the file. It is not counted.");
  const points = await pay(job.id);
  // Some images are drawn a second time by someone else, to keep everyone honest.
  if (job.kind !== "intro" && thumb && (d.random?.() ?? Math.random()) < 1 / CHECK_EVERY) await d.store.add({ id: d.id?.() ?? crypto.randomUUID(), kind: job.kind, input: job.input, chat: null, replyTo: null, checkOf: job.id });
  return { ok: true, points };
}

/** The cron's tick: jobs nobody drew in time are given up, and their chat is told where to make it instead. */
export async function tick(d: Pick<PixelDeps, "store" | "say">): Promise<number> {
  const gone = await d.store.expire(JOB_TTL_MINUTES);
  for (const j of gone) if (j.chat) await d.say(j, `No holder's browser was free to draw this one. Make it yourself, nothing is uploaded: https://lumeo.technology/wear`);
  return gone.length;
}
