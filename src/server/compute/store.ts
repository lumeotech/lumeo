import "server-only";
import { neon } from "@neondatabase/serverless";
import { allowedOutputUrl, getJob, submitJob } from "@/lib/gpunode";
import { memoryJobStore, median, type JobDeps, type JobParams, type JobPatch, type JobRow, type JobStore } from "./jobs";

/**
 * The GPU job store in Neon (db/009_gpu_jobs.sql, created on first use). Without DATABASE_URL (next dev) it is kept in
 * memory per instance.
 */
let ready: Promise<unknown> | null = null;
// On globalThis: next dev bundles routes and pages apart, and they must see one memory store.
const g = globalThis as { __lumeoGpuJobs?: JobStore };

const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
const row = (r: Record<string, unknown> | undefined): JobRow | null => r ? {
  id: String(r.id), key: String(r.key), team: String(r.team), params: r.params as JobParams, status: String(r.status),
  outputUrl: (r.output_url as string) ?? null, outputSha256: (r.output_sha256 as string) ?? null, note: (r.note as string) ?? null,
  createdAt: iso(r.created_at)!, endedAt: iso(r.ended_at), retryOf: (r.retry_of as string) ?? null, retriedAs: (r.retried_as as string) ?? null,
  upscaledAs: (r.upscaled_as as string) ?? null,
} : null;

export function jobStore(): JobStore {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return (g.__lumeoGpuJobs ??= memoryJobStore());
  const sql = neon(url);
  ready ??= (async () => {
    await sql`create table if not exists lumeo_gpu_jobs (id text primary key, key text not null, team text not null, params jsonb not null, status text not null, output_url text, output_sha256 text, note text, created_at timestamptz not null default now(), ended_at timestamptz, retry_of text, retried_as text)`;
    await sql`create index if not exists lumeo_gpu_jobs_key on lumeo_gpu_jobs (key) where status = 'verified'`;
    await sql`create index if not exists lumeo_gpu_jobs_created on lumeo_gpu_jobs (created_at)`;
    await sql`alter table lumeo_gpu_jobs add column if not exists upscaled_as text`;
  })().catch((e) => { ready = null; throw e; });
  return {
    async add(r) {
      await ready;
      await sql`insert into lumeo_gpu_jobs (id, key, team, params, status, created_at, retry_of, retried_as, upscaled_as) values (${r.id}, ${r.key}, ${r.team}, ${JSON.stringify(r.params)}::jsonb, ${r.status}, ${r.createdAt}, ${r.retryOf}, ${r.retriedAs}, ${r.upscaledAs}) on conflict (id) do nothing`;
    },
    async get(id) { await ready; return row((await sql`select * from lumeo_gpu_jobs where id = ${id}`)[0]); },
    async update(id, p: JobPatch) {
      await ready;
      // coalesce: a field left out of the patch keeps its value.
      await sql`update lumeo_gpu_jobs set status = coalesce(${p.status ?? null}, status), output_url = coalesce(${p.outputUrl ?? null}, output_url),
        output_sha256 = coalesce(${p.outputSha256 ?? null}, output_sha256), note = coalesce(${p.note ?? null}, note),
        ended_at = coalesce(${p.endedAt ?? null}::timestamptz, ended_at), retried_as = coalesce(${p.retriedAs ?? null}, retried_as),
        upscaled_as = coalesce(${p.upscaledAs ?? null}, upscaled_as) where id = ${id}`;
    },
    async claim(id, field) {
      await ready;
      const rows = field === "retriedAs"
        ? await sql`update lumeo_gpu_jobs set retried_as = 'pending' where id = ${id} and retried_as is null returning id`
        : await sql`update lumeo_gpu_jobs set upscaled_as = 'pending' where id = ${id} and upscaled_as is null returning id`;
      return rows.length === 1;
    },
    async active(n) {
      await ready;
      return (await sql`select * from lumeo_gpu_jobs where status not in ('verified', 'failed', 'disputed', 'refunded') and created_at > now() - interval '1 hour' order by created_at desc limit ${n}`).map((r) => row(r)!);
    },
    async cached(key) {
      await ready;
      return row((await sql`select * from lumeo_gpu_jobs where key = ${key} and status = 'verified' and output_sha256 is not null and output_url is not null order by ended_at desc limit 1`)[0]);
    },
    async filedSince(since, team) {
      await ready;
      const [c] = await sql`select count(*) filter (where team = ${team})::int as team, count(*)::int as total from lumeo_gpu_jobs where created_at >= ${since} and retry_of is null and key not like 'up:%'`;
      return { team: Number(c?.team ?? 0), all: Number(c?.total ?? 0) };
    },
    async stats(n) {
      await ready;
      const [c] = await sql`select count(*)::int as n from lumeo_gpu_jobs where status = 'verified' and key not like 'up:%'`;
      const last = await sql`select extract(epoch from ended_at - created_at)::float as s from lumeo_gpu_jobs where status = 'verified' and ended_at is not null and key not like 'up:%' order by ended_at desc limit 200`;
      const recent = await sql`select * from lumeo_gpu_jobs where status = 'verified' and output_sha256 is not null and key not like 'up:%' order by ended_at desc limit ${n}`;
      return { verified: Number(c?.n ?? 0), medianSeconds: median(last.map((r) => Number(r.s)).filter(Number.isFinite)), recent: recent.map((r) => row(r)!) };
    },
  };
}

/** GPU nodes as the job flow sees them. */
export function jobDeps(): JobDeps {
  return {
    store: jobStore(),
    upscale: process.env.GPU_UPSCALE?.trim() !== "off",
    net: {
      submit: (spec, nonce) => submitJob(spec, nonce),
      async job(id) {
        const j = await getJob(id);
        return { status: j.status, outputUrl: j.output_url, note: j.note };
      },
      async output(raw) {
        const u = allowedOutputUrl(raw);
        if (!u) return null;
        const r = await fetch(u, { redirect: "manual", signal: AbortSignal.timeout(10_000) }).catch(() => null);
        if (!r?.ok || !/^image\/(png|jpeg|webp)/.test(r.headers.get("content-type") ?? "")) return null;
        const b = new Uint8Array(await r.arrayBuffer());
        return b.byteLength <= 12_000_000 ? b : null;
      },
    },
  };
}

/** The same-origin address of a stored output, for <img> and the canvas. */
export const outputPath = (raw: string | null) => {
  const u = raw ? allowedOutputUrl(raw) : null;
  return u ? `/api/compute/output?u=${encodeURIComponent(u.toString())}` : null;
};
