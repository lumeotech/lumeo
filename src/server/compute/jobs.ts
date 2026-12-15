/**
 * Studio backgrounds on GPU nodes, with the job store, the cache, the daily quota and one retry passed in, so it is
 * tested without the network or the database.
 *
 * A job is filed once per distinct request: the cache key is the SHA-256 of the exact params a GPU sees (model, prompt,
 * size, steps, seed), and a verified job with the same key is served again without a new job. Each team (one access
 * code) may file GPU_DAILY_JOBS jobs a UTC day, and the deployment GPU_DAILY_TOTAL. Anyone else is a visitor:
 * GPU_DAILY_VISITOR jobs a day each, until the day's jobs reach GPU_DAILY_OPEN, so visitors can never use up the team's
 * share. The webhook and the studio's poll both settle a job through `settle`: once verified, Lumeo fetches the output and stores its SHA-256 for the receipt.
 * A failed, disputed or refunded job is filed again once; a retry that fails too ends there.
 *
 * Upscale: a verified SD 1.5 background (512 to 768 px a side) is sent once more as an upscale job (Real-ESRGAN x4, at
 * 2x or 4x, at most 2048 × 2048), so a 1600 × 900 post is not a blown-up small picture. Its input is the background the
 * network already rendered and shows in its public Explorer, so nothing new about the brand leaves Lumeo. If the
 * upscale fails, the SD 1.5 picture stays. Upscale jobs have the key "up:<job id>", no retry and no quota of their own.
 */
import type { ImageJobParams } from "../../lib/background.ts";
import { sha256Hex } from "../../lib/receipt.ts";

export const UPSCALE_MODEL = "realesrgan-x4plus";
/** The network takes at most this many bytes of input picture for an upscale. */
export const UPSCALE_MAX_INPUT_BYTES = 500_000;
/** What is stored for an upscale job (the picture itself is not: it is the output of job `of`). */
export type UpscaleJobParams = { model: typeof UPSCALE_MODEL; scale: 2 | 4; width: number; height: number; of: string };
export type JobParams = ImageJobParams | UpscaleJobParams;
export const isUpscale = (p: JobParams): p is UpscaleJobParams => p.model === UPSCALE_MODEL;

/** What the network is sent: the image job as is, or an upscale of a picture given as raw base64. */
export type JobSpec =
  | { kind: "image"; params: ImageJobParams }
  | { kind: "upscale"; params: { model: typeof UPSCALE_MODEL; image: string; scale: 2 | 4; width: number; height: number } };

export type JobRow = {
  id: string;
  key: string;
  team: string;
  params: JobParams;
  status: string;
  outputUrl: string | null;
  outputSha256: string | null;
  note: string | null;
  createdAt: string;
  endedAt: string | null;
  retryOf: string | null;
  /** The retry's job id; "pending" while it is being filed, "none" when filing it failed. */
  retriedAs: string | null;
  /** The upscale job filed from this one's output; "pending" while it is filed, "none" when there is none. */
  upscaledAs: string | null;
};
export type JobPatch = Partial<Pick<JobRow, "status" | "outputUrl" | "outputSha256" | "note" | "endedAt" | "retriedAs" | "upscaledAs">>;

export type JobStats = { verified: number; medianSeconds: number | null; recent: JobRow[] };

export type JobStore = {
  add(row: JobRow): Promise<void>;
  get(id: string): Promise<JobRow | null>;
  update(id: string, patch: JobPatch): Promise<void>;
  /** Sets the field to "pending" only when it is empty: true for the one caller that may file that job. */
  claim(id: string, field: "retriedAs" | "upscaledAs"): Promise<boolean>;
  /** The newest verified job with this key and a stored output hash. */
  cached(key: string): Promise<JobRow | null>;
  /** Background jobs (not upscales, not the free second try) filed since `since` (ISO), by this team and by everyone. */
  filedSince(since: string, team: string): Promise<{ team: number; all: number }>;
  /** Verified backgrounds (not upscales): how many, the median seconds to verified (last 200), the newest `n`. */
  stats(n: number): Promise<JobStats>;
  /** Pictures still on a GPU node (not ended, filed in the last hour), newest first. Upscales included. */
  active(n: number): Promise<JobRow[]>;
};

export type Network = {
  submit(spec: JobSpec, nonce: string): Promise<{ jobId: string; status: string }>;
  job(id: string): Promise<{ status: string; outputUrl: string | null; note: string | null }>;
  /** The output's bytes, or null when it is not an allowed image. */
  output(url: string): Promise<Uint8Array | null>;
};

/** upscale: file the upscale step after a verified SD 1.5 background (GPU_UPSCALE=off turns it off). */
export type JobDeps = { store: JobStore; net: Network; now?: () => Date; nonce?: () => string; upscale?: boolean };

export const ENDED = ["verified", "failed", "disputed", "refunded"];
const FAILED = ["failed", "disputed", "refunded"];
export const DAILY_PER_TEAM = 40;
export const DAILY_TOTAL = 200;
export const DAILY_PER_VISITOR = 3;
export const DAILY_OPEN = 150;

const whole = (raw: string | undefined, d: number) => {
  const v = raw?.trim() ? Number(raw) : NaN;
  return Number.isInteger(v) && v >= 0 ? v : d;
};
export const dailyLimits = (env: Record<string, string | undefined> = process.env) => ({ perTeam: whole(env.GPU_DAILY_JOBS, DAILY_PER_TEAM), total: whole(env.GPU_DAILY_TOTAL, DAILY_TOTAL) });
/** The same for a visitor without an access code; GPU_DAILY_VISITOR=0 closes rendering to visitors. */
export const visitorLimits = (env: Record<string, string | undefined> = process.env) => ({ perTeam: whole(env.GPU_DAILY_VISITOR, DAILY_PER_VISITOR), total: Math.min(whole(env.GPU_DAILY_OPEN, DAILY_OPEN), dailyLimits(env).total) });

/** Same request, same key: everything a GPU node is sent, in a fixed order. */
export const cacheKey = (p: ImageJobParams) =>
  sha256Hex(JSON.stringify([p.model, p.prompt, p.negative, p.width, p.height, p.steps, p.guidance, p.seed]));

/** A team is one access code, kept only as a short hash. */
export const teamOf = async (accessCode: string) => `code:${(await sha256Hex(accessCode)).slice(0, 16)}`;

/** A visitor is an address, kept only as a hash with a server secret and the UTC day: it cannot be undone or followed to the next day. */
export const visitorOf = async (ip: string, secret: string, now = new Date()) => `visitor:${(await sha256Hex(JSON.stringify([secret, now.toISOString().slice(0, 10), ip]))).slice(0, 16)}`;

/** Transient: a network error or a 5xx. A 4xx (bad request, key, empty Compute Pass) is not worth a second try. */
const transient = (e: unknown) => {
  const s = (e as { status?: unknown })?.status;
  return typeof s !== "number" || s >= 500;
};

async function submitWithRetry(d: JobDeps, spec: JobSpec) {
  const nonce = () => d.nonce?.() ?? `lumeo-${crypto.randomUUID()}`;
  try {
    return await d.net.submit(spec, nonce());
  } catch (e) {
    if (!transient(e)) throw e;
    return d.net.submit(spec, nonce());
  }
}

/**
 * The largest of 4x and 2x that keeps the result within 2048 × 2048 pixels and 4096 px a side; null when neither does
 * or the input is over 2048 a side.
 */
export function upscaleScale(width: number, height: number): 2 | 4 | null {
  if (Math.max(width, height) > 2048) return null;
  for (const s of [4, 2] as const) if (width * s * height * s <= 2048 * 2048 && Math.max(width, height) * s <= 4096) return s;
  return null;
}

export type Filed =
  | { kind: "cached"; row: JobRow }
  | { kind: "filed"; row: JobRow; left: number }
  | { kind: "quota"; scope: "team" | "total"; limit: number };

/** Serves a verified job with the same params, or files a new one within the day's quota. */
export async function fileBackground(d: JobDeps, params: ImageJobParams, team: string, limits = dailyLimits()): Promise<Filed> {
  const key = await cacheKey(params);
  const hit = await d.store.cached(key);
  if (hit) return { kind: "cached", row: hit };
  const now = (d.now ?? (() => new Date()))();
  const used = await d.store.filedSince(`${now.toISOString().slice(0, 10)}T00:00:00.000Z`, team);
  // shortcut: count, then file, so two requests at the same moment can both take the last slot; fine at this volume.
  if (used.team >= limits.perTeam) return { kind: "quota", scope: "team", limit: limits.perTeam };
  if (used.all >= limits.total) return { kind: "quota", scope: "total", limit: limits.total };
  const sub = await submitWithRetry(d, { kind: "image", params });
  const row: JobRow = {
    id: sub.jobId, key, team, params, status: sub.status, outputUrl: null, outputSha256: null, note: null,
    createdAt: now.toISOString(), endedAt: null, retryOf: null, retriedAs: null, upscaledAs: null,
  };
  await d.store.add(row);
  return { kind: "filed", row, left: limits.perTeam - used.team - 1 };
}

/**
 * Records a job's new state (from the webhook or a poll). Verified: fetch the output once and store its SHA-256.
 * Failed, disputed or refunded: file the same params once more. Answers the row as it now stands.
 */
export async function settle(d: JobDeps, row: JobRow, status: string, outputUrl: string | null, note: string | null): Promise<JobRow> {
  const now = (d.now ?? (() => new Date()))().toISOString();
  const patch: JobPatch = {};
  if (status !== row.status) patch.status = status;
  if (note && note !== row.note) patch.note = note.slice(0, 300);
  if (outputUrl && outputUrl !== row.outputUrl) patch.outputUrl = outputUrl;
  if (ENDED.includes(status) && !row.endedAt) patch.endedAt = now;
  const url = patch.outputUrl ?? row.outputUrl;
  let bytes: Uint8Array | null = null;
  if (status === "verified" && url && !row.outputSha256) {
    bytes = await d.net.output(url).catch(() => null);
    if (bytes) patch.outputSha256 = await sha256Hex(bytes);
  }
  if (Object.keys(patch).length) await d.store.update(row.id, patch);
  let next: JobRow = { ...row, ...patch };
  const image = !isUpscale(row.params) ? row.params : null;

  if (image && bytes && d.upscale && !row.upscaledAs) {
    const scale = bytes.byteLength <= UPSCALE_MAX_INPUT_BYTES ? upscaleScale(image.width, image.height) : null;
    if (!scale) {
      await d.store.update(row.id, { upscaledAs: "none" });
      next = { ...next, upscaledAs: "none" };
    } else if (await d.store.claim(row.id, "upscaledAs")) {
      let up = "none";
      try {
        const spec: JobSpec = { kind: "upscale", params: { model: UPSCALE_MODEL, image: Buffer.from(bytes).toString("base64"), scale, width: image.width, height: image.height } };
        const sub = await submitWithRetry(d, spec);
        await d.store.add({
          id: sub.jobId, key: `up:${row.id}`, team: row.team, params: { model: UPSCALE_MODEL, scale, width: image.width * scale, height: image.height * scale, of: row.id },
          status: sub.status, outputUrl: null, outputSha256: null, note: null, createdAt: now, endedAt: null, retryOf: null, retriedAs: "none", upscaledAs: "none",
        });
        up = sub.jobId;
      } catch (e) {
        console.warn("[gpu-jobs] upscale not filed:", (e as Error).message);
      }
      await d.store.update(row.id, { upscaledAs: up });
      next = { ...next, upscaledAs: up };
    }
  }

  if (image && FAILED.includes(status) && !row.retryOf && !row.retriedAs && (await d.store.claim(row.id, "retriedAs"))) {
    try {
      const sub = await submitWithRetry(d, { kind: "image", params: image });
      await d.store.add({ ...row, id: sub.jobId, status: sub.status, outputUrl: null, outputSha256: null, note: null, createdAt: now, endedAt: null, retryOf: row.id, retriedAs: null, upscaledAs: null });
      await d.store.update(row.id, { retriedAs: sub.jobId });
      next = { ...next, retriedAs: sub.jobId };
    } catch (e) {
      console.warn("[gpu-jobs] retry not filed:", (e as Error).message);
      await d.store.update(row.id, { retriedAs: "none" });
      next = { ...next, retriedAs: "none" };
    }
  }
  return next;
}

/** One read for the studio: the stored row when it has ended, else one small read of the network, settled. */
export async function readJob(d: JobDeps, id: string): Promise<JobRow | null> {
  const row = await d.store.get(id);
  if (!row) return null;
  const done = row.status === "verified" ? !!row.outputSha256 : ENDED.includes(row.status) && row.retriedAs !== "pending";
  if (done) return row;
  const j = await d.net.job(id);
  return settle(d, row, j.status, j.outputUrl, j.note);
}

/** Has this upscale (or a row that never gets one) finished: verified with its hash, or ended otherwise. */
const ended = (r: JobRow) => (r.status === "verified" ? !!r.outputSha256 : ENDED.includes(r.status));

/**
 * A Studio background as the studio sees it: the job, and its upscale when there is one. Shown: the upscale once it is
 * verified, else the job's own output. Done: the job has ended and its upscale has too (or there is none).
 */
export async function readBackground(d: JobDeps, id: string): Promise<{ row: JobRow; up: JobRow | null; done: boolean } | null> {
  const row = await readJob(d, id);
  if (!row) return null;
  const upId = row.upscaledAs && row.upscaledAs !== "pending" && row.upscaledAs !== "none" ? row.upscaledAs : null;
  const up = upId ? await readJob(d, upId).catch(() => null) : null;
  const waitingUp = row.status === "verified" && (row.upscaledAs === "pending" || (!!upId && !(up && ended(up))));
  const retrying = !!row.retriedAs && row.retriedAs !== "none";
  return { row, up, done: ended(row) && !waitingUp && !retrying };
}

/** A webhook event: settles a job Lumeo filed from the studio; other jobs (Hub drafts) are acknowledged and skipped. */
export async function applyEvent(d: JobDeps, job: { id?: unknown; status?: unknown; output_url?: unknown; note?: unknown } | null | undefined) {
  if (!job || typeof job.id !== "string" || typeof job.status !== "string") return { known: false };
  const row = await d.store.get(job.id);
  if (!row) return { known: false };
  const url = typeof job.output_url === "string" ? job.output_url : null;
  const r = await settle(d, row, job.status, url, typeof job.note === "string" ? job.note : null);
  return { known: true, status: r.status };
}

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const seconds = (r: JobRow) => (r.endedAt ? (Date.parse(r.endedAt) - Date.parse(r.createdAt)) / 1000 : NaN);

/** In memory: tests, next dev, and a production instance without DATABASE_URL (counts per instance then). */
export function memoryJobStore(): JobStore {
  const rows = new Map<string, JobRow>();
  const copy = <T,>(v: T): T => structuredClone(v);
  const verified = () => [...rows.values()].filter((r) => r.status === "verified" && !isUpscale(r.params)).sort((a, b) => (b.endedAt ?? "").localeCompare(a.endedAt ?? ""));
  return {
    add: async (r) => { rows.set(r.id, copy(r)); },
    get: async (id) => copy(rows.get(id) ?? null),
    update: async (id, p) => { const r = rows.get(id); if (r) Object.assign(r, p); },
    claim: async (id, field) => {
      const r = rows.get(id);
      if (!r || r[field]) return false;
      r[field] = "pending";
      return true;
    },
    cached: async (key) => copy(verified().find((r) => r.key === key && r.outputSha256 && r.outputUrl) ?? null),
    filedSince: async (since, team) => {
      const today = [...rows.values()].filter((r) => r.createdAt >= since && !r.retryOf && !isUpscale(r.params));
      return { team: today.filter((r) => r.team === team).length, all: today.length };
    },
    active: async (n) => copy([...rows.values()].filter((r) => !ENDED.includes(r.status) && Date.parse(r.createdAt) > Date.now() - 3_600_000).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, n)),
    stats: async (n) => {
      const v = verified();
      return { verified: v.length, medianSeconds: median(v.slice(0, 200).map(seconds).filter(Number.isFinite)), recent: copy(v.slice(0, n)) };
    },
  };
}

/** Who asked for a job: a Telegram group through Pixel share, or Studio. */
export const askedBy = (team: string) => (team === PIXELS_TEAM ? "Telegram group" : "Studio");
export const PIXELS_TEAM = "pixels:telegram";
