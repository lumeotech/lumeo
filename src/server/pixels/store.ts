import "server-only";
import { neon } from "@neondatabase/serverless";
import { LEASE_SECONDS } from "@/lib/pixels";
import type { Drawn, JobRow, PixelStore } from "./service";

/** `next dev` without DATABASE_URL keeps the queue in memory. */
const g = globalThis as { __lumeoPixels?: Map<string, JobRow & { claimedAt: number; doneAt: number }> };
function devStore(): PixelStore {
  const m = (g.__lumeoPixels ??= new Map()), all = () => [...m.values()].sort((a, b) => a.at.localeCompare(b.at)), copy = (j: JobRow | undefined) => (j ? { ...j } : null);
  return {
    add: async (j) => { m.set(j.id, { ...j, status: "queued", wallet: null, thumb: null, at: new Date().toISOString(), claimedAt: 0, doneAt: 0 }); },
    claim: async (wallet) => {
      const j = [...all().filter((x) => !x.checkOf), ...all().filter((x) => x.checkOf)].find((x) => (x.status === "queued" || (x.status === "running" && x.claimedAt < Date.now() - LEASE_SECONDS * 1000)) && (!x.checkOf || m.get(x.checkOf)?.wallet !== wallet));
      if (!j) return null;
      Object.assign(j, { status: "running", wallet, claimedAt: Date.now() });
      return copy(j);
    },
    get: async (id) => copy(m.get(id)),
    finish: async (id, wallet, thumb) => { const j = m.get(id); if (!j || j.wallet !== wallet || j.status !== "running") return null; Object.assign(j, { status: "done", thumb, doneAt: Date.now() }); return copy(j); },
    setStatus: async (ids, status) => { for (const id of ids) { const j = m.get(id); if (j) j.status = status; } },
    forget: async (id) => { const j = m.get(id); if (j) Object.assign(j, { chat: null, replyTo: null }); },
    expire: async (minutes) => all().filter((j) => (j.status === "queued" || j.status === "running") && Date.parse(j.at) < Date.now() - minutes * 60_000).map((j) => (Object.assign(j, { status: "failed" }), { ...j })),
    toGpu: async (id, gpu) => { const j = m.get(id); if (j) Object.assign(j, { status: "gpu", gpu }); },
    onGpu: async () => all().filter((j) => j.status === "gpu").map((j) => ({ ...j })),
    doneSince: async (since) => all().filter((j) => j.status === "done" && j.doneAt >= since.getTime()).length,
    mine: async (wallet, n) => {
      const own = all().filter((j) => j.wallet === wallet && j.doneAt).reverse();
      return { total: own.length, rows: own.slice(0, n).map((j): Drawn => ({ id: j.id, kind: j.kind, brand: j.input.name, check: !!j.checkOf, status: j.status, doneAt: new Date(j.doneAt).toISOString() })) };
    },
    status: async () => ({ queued: all().filter((j) => j.status === "queued").length, sharers: new Set(all().filter((j) => j.claimedAt > Date.now() - 180_000).map((j) => j.wallet)).size, doneToday: all().filter((j) => j.status === "done" && j.doneAt > Date.now() - 86_400_000).length }),
  };
}

let ready: Promise<unknown> | null = null;
const row = (r: Record<string, unknown>): JobRow => ({
  id: String(r.id), kind: r.kind as JobRow["kind"], input: r.input as JobRow["input"], chat: (r.chat as string) ?? null, replyTo: r.reply_to == null ? null : Number(r.reply_to),
  status: r.status as JobRow["status"], wallet: (r.wallet as string) ?? null, thumb: (r.thumb as string) ?? null, checkOf: (r.check_of as string) ?? null, at: new Date(r.at as string).toISOString(), gpu: (r.gpu as string) ?? null,
});

/** The Pixel share queue in Neon (db/016_pixels.sql, also created on first use). Null without DATABASE_URL. */
export function pixelStore(): PixelStore | null {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return process.env.NODE_ENV === "development" ? devStore() : null;
  const sql = neon(url);
  ready ??= sql`create table if not exists lumeo_pixel_jobs (id text primary key, kind text not null, input jsonb not null, chat text, reply_to bigint, status text not null default 'queued', wallet text, thumb text, check_of text, claimed_at timestamptz, done_at timestamptz, at timestamptz not null default now())`
    .then(() => sql`create index if not exists lumeo_pixel_jobs_open on lumeo_pixel_jobs (status, at)`)
    .then(() => sql`alter table lumeo_pixel_jobs add column if not exists gpu text`).catch((e) => { ready = null; throw e; });
  return {
    add: async (j) => { await ready; await sql`insert into lumeo_pixel_jobs (id, kind, input, chat, reply_to, check_of) values (${j.id}, ${j.kind}, ${JSON.stringify(j.input)}::jsonb, ${j.chat}, ${j.replyTo}, ${j.checkOf})`; },
    claim: async (wallet) => {
      await ready;
      const r = await sql`update lumeo_pixel_jobs set status = 'running', wallet = ${wallet}, claimed_at = now() where id = (
        select j.id from lumeo_pixel_jobs j where (j.status = 'queued' or (j.status = 'running' and j.claimed_at < now() - make_interval(secs => ${LEASE_SECONDS})))
          and (j.check_of is null or (select o.wallet from lumeo_pixel_jobs o where o.id = j.check_of) is distinct from ${wallet})
        order by j.check_of nulls first, j.at limit 1 for update skip locked) returning *`;
      return r[0] ? row(r[0]) : null;
    },
    get: async (id) => { await ready; const r = await sql`select * from lumeo_pixel_jobs where id = ${id}`; return r[0] ? row(r[0]) : null; },
    finish: async (id, wallet, thumb) => { await ready; const r = await sql`update lumeo_pixel_jobs set status = 'done', thumb = ${thumb}, done_at = now() where id = ${id} and wallet = ${wallet} and status = 'running' returning *`; return r[0] ? row(r[0]) : null; },
    setStatus: async (ids, status) => { await ready; await sql`update lumeo_pixel_jobs set status = ${status} where id = any(${ids})`; },
    // The chat is only kept until its file is sent.
    forget: async (id) => { await ready; await sql`update lumeo_pixel_jobs set chat = null, reply_to = null where id = ${id}`; },
    expire: async (minutes) => {
      await ready;
      return (await sql`update lumeo_pixel_jobs set status = 'failed' where status in ('queued', 'running') and at < now() - make_interval(mins => ${minutes}) returning *`).map(row);
    },
    toGpu: async (id, gpu) => { await ready; await sql`update lumeo_pixel_jobs set status = 'gpu', gpu = ${gpu} where id = ${id}`; },
    onGpu: async () => { await ready; return (await sql`select * from lumeo_pixel_jobs where status = 'gpu' order by at limit 10`).map(row); },
    mine: async (wallet, n) => {
      await ready;
      const [rows, total] = await Promise.all([
        sql`select id, kind, input->>'name' brand, check_of, status, done_at from lumeo_pixel_jobs where wallet = ${wallet} and done_at is not null order by done_at desc limit ${n}`,
        sql`select count(*)::int n from lumeo_pixel_jobs where wallet = ${wallet} and done_at is not null`,
      ]);
      return { total: Number(total[0]?.n ?? 0), rows: rows.map((r): Drawn => ({ id: String(r.id), kind: r.kind as Drawn["kind"], brand: String(r.brand ?? ""), check: !!r.check_of, status: r.status as Drawn["status"], doneAt: new Date(r.done_at as string).toISOString() })) };
    },
    doneSince: async (since) => { await ready; return Number((await sql`select count(*)::int n from lumeo_pixel_jobs where status = 'done' and done_at >= ${since.toISOString()}`)[0]?.n ?? 0); },
    status: async () => {
      await ready;
      const r = (await sql`select count(*) filter (where status = 'queued')::int queued, count(distinct wallet) filter (where claimed_at > now() - interval '3 minutes')::int sharers, count(*) filter (where status = 'done' and done_at > now() - interval '1 day')::int done from lumeo_pixel_jobs`)[0];
      return { queued: Number(r?.queued ?? 0), sharers: Number(r?.sharers ?? 0), doneToday: Number(r?.done ?? 0) };
    },
  };
}
