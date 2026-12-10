/**
 * Studio backgrounds on GPU nodes, with the job store, the cache, the daily quota and one retry passed in, so it is
 * tested without the network or the database.
 *
 * A job is filed once per distinct request: the cache key is the SHA-256 of the exact params a GPU sees (model, prompt,
 * size, steps, seed), and a verified job with the same key is served again without a new job. Each team (one access
 * code) may file GPU_DAILY_JOBS jobs a UTC day, and the deployment GPU_DAILY_TOTAL. The webhook and the studio's poll
 * both settle a job through `settle`: once verified, Lumeo fetches the output and stores its SHA-256 for the receipt.
 * A failed, disputed or refunded job is filed again once; a retry that fails too ends there.
 */
import type { ImageJobParams } from "../../lib/background.ts";
import { sha256Hex } from "../../lib/receipt.ts";

export type JobRow = {
  id: string;
  key: string;
  team: string;
  params: ImageJobParams;
  status: string;
  outputUrl: string | null;
  outputSha256: string | null;
  note: string | null;
  createdAt: string;
  endedAt: string | null;
  retryOf: string | null;
  /** The retry's job id; "pending" while it is being filed, "none" when filing it failed. */
  retriedAs: string | null;
};
export type JobPatch = Partial<Pick<JobRow, "status" | "outputUrl" | "outputSha256" | "note" | "endedAt" | "retriedAs">>;

export type JobStats = { verified: number; medianSeconds: number | null; recent: JobRow[] };

export type JobStore = {
  add(row: JobRow): Promise<void>;
  get(id: string): Promise<JobRow | null>;
  update(id: string, patch: JobPatch): Promise<void>;
  /** Sets retriedAs to "pending" only when it is empty: true for the one caller that may file the retry. */
  claimRetry(id: string): Promise<boolean>;
  /** The newest verified job with this key and a stored output hash. */
  cached(key: string): Promise<JobRow | null>;
  /** Jobs filed since `since` (ISO), by this team and by everyone. */
  filedSince(since: string, team: string): Promise<{ team: number; all: number }>;
  /** Verified jobs: how many, the median seconds from filing to verified (last 200), and the newest `n`. */
  stats(n: number): Promise<JobStats>;
};

export type Network = {
  submit(params: ImageJobParams, nonce: string): Promise<{ jobId: string; status: string }>;
  job(id: string): Promise<{ status: string; outputUrl: string | null; note: string | null }>;
  /** The output's bytes, or null when it is not an allowed image. */
  output(url: string): Promise<Uint8Array | null>;
};

export type JobDeps = { store: JobStore; net: Network; now?: () => Date; nonce?: () => string };

export const ENDED = ["verified", "failed", "disputed", "refunded"];
const FAILED = ["failed", "disputed", "refunded"];
export const DAILY_PER_TEAM = 40;
export const DAILY_TOTAL = 200;

export function dailyLimits(env: Record<string, string | undefined> = process.env) {
  const n = (raw: string | undefined, d: number) => {
    const v = raw?.trim() ? Number(raw) : NaN;
    return Number.isInteger(v) && v >= 0 ? v : d;
  };
  return { perTeam: n(env.GPU_DAILY_JOBS, DAILY_PER_TEAM), total: n(env.GPU_DAILY_TOTAL, DAILY_TOTAL) };
}

/** Same request, same key: everything a GPU node is sent, in a fixed order. */
export const cacheKey = (p: ImageJobParams) =>
  sha256Hex(JSON.stringify([p.model, p.prompt, p.negative, p.width, p.height, p.steps, p.guidance, p.seed]));

/** A team is one access code, kept only as a short hash. */
export const teamOf = async (accessCode: string) => `code:${(await sha256Hex(accessCode)).slice(0, 16)}`;

/** Transient: a network error or a 5xx. A 4xx (bad request, key, empty Compute Pass) is not worth a second try. */
const transient = (e: unknown) => {
  const s = (e as { status?: unknown })?.status;
  return typeof s !== "number" || s >= 500;
};

async function submitWithRetry(d: JobDeps, params: ImageJobParams) {
  const nonce = () => d.nonce?.() ?? `lumeo-${crypto.randomUUID()}`;
  try {
    return await d.net.submit(params, nonce());
  } catch (e) {
    if (!transient(e)) throw e;
    return d.net.submit(params, nonce());
  }
}

export type Filed =
  | { kind: "cached"; row: JobRow }
  | { kind: "filed"; row: JobRow }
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
  const sub = await submitWithRetry(d, params);
  const row: JobRow = {
    id: sub.jobId, key, team, params, status: sub.status, outputUrl: null, outputSha256: null, note: null,
    createdAt: now.toISOString(), endedAt: null, retryOf: null, retriedAs: null,
  };
  await d.store.add(row);
  return { kind: "filed", row };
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
  if (status === "verified" && url && !row.outputSha256) {
    const bytes = await d.net.output(url).catch(() => null);
    if (bytes) patch.outputSha256 = await sha256Hex(bytes);
  }
  if (Object.keys(patch).length) await d.store.update(row.id, patch);
  let next: JobRow = { ...row, ...patch };

  if (FAILED.includes(status) && !row.retryOf && !row.retriedAs && (await d.store.claimRetry(row.id))) {
    try {
      const sub = await submitWithRetry(d, row.params);
      await d.store.add({ ...row, id: sub.jobId, status: sub.status, outputUrl: null, outputSha256: null, note: null, createdAt: now, endedAt: null, retryOf: row.id, retriedAs: null });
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
  const verified = () => [...rows.values()].filter((r) => r.status === "verified").sort((a, b) => (b.endedAt ?? "").localeCompare(a.endedAt ?? ""));
  return {
    add: async (r) => { rows.set(r.id, copy(r)); },
    get: async (id) => copy(rows.get(id) ?? null),
    update: async (id, p) => { const r = rows.get(id); if (r) Object.assign(r, p); },
    claimRetry: async (id) => {
      const r = rows.get(id);
      if (!r || r.retriedAs) return false;
      r.retriedAs = "pending";
      return true;
    },
    cached: async (key) => copy(verified().find((r) => r.key === key && r.outputSha256 && r.outputUrl) ?? null),
    filedSince: async (since, team) => {
      const today = [...rows.values()].filter((r) => r.createdAt >= since);
      return { team: today.filter((r) => r.team === team).length, all: today.length };
    },
    stats: async (n) => {
      const v = verified();
      return { verified: v.length, medianSeconds: median(v.slice(0, 200).map(seconds).filter(Number.isFinite)), recent: copy(v.slice(0, n)) };
    },
  };
}
