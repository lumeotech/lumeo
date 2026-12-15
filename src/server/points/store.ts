import "server-only";
import { neon } from "@neondatabase/serverless";
import { noStanding, type PointKind, type Standing } from "@/lib/points";

export type PointStore = {
  /** One award per kind and ref (a job, a report, a vote): false when it was already given. */
  add(kind: PointKind, ref: string, wallet: string, points: number): Promise<boolean>;
  /** Takes an award back (a pixel job that a second render disagreed with). */
  take(kind: PointKind, ref: string): Promise<void>;
  since(wallet: string, kind: PointKind, since: Date): Promise<number>;
  /** The top wallets, counting points from `since` on (all of them without it). */
  board(n: number, since?: Date): Promise<Standing[]>;
  of(wallet: string): Promise<Standing>;
};

/** `next dev` without DATABASE_URL keeps points in memory. */
const g = globalThis as { __lumeoPoints?: Map<string, { kind: PointKind; wallet: string; points: number; at: number }> };
function devStore(): PointStore {
  const m = (g.__lumeoPoints ??= new Map());
  const sum = (wallet: string, since = 0) => [...m.values()].filter((p) => p.wallet === wallet && p.at >= since).reduce((s, p) => ({ ...s, total: s.total + p.points, [p.kind]: s[p.kind] + p.points }), noStanding(wallet));
  return {
    add: async (kind, ref, wallet, points) => (m.has(`${kind}:${ref}`) ? false : (m.set(`${kind}:${ref}`, { kind, wallet, points, at: Date.now() }), true)),
    take: async (kind, ref) => { m.delete(`${kind}:${ref}`); },
    since: async (wallet, kind, since) => [...m.values()].filter((p) => p.wallet === wallet && p.kind === kind && p.at >= since.getTime()).length,
    board: async (n, since) => [...new Set([...m.values()].filter((p) => !since || p.at >= since.getTime()).map((p) => p.wallet))].map((w) => sum(w, since?.getTime())).sort((a, b) => b.total - a.total).slice(0, n),
    of: async (wallet) => sum(wallet),
  };
}

let ready: Promise<unknown> | null = null;
const standing = (r: Record<string, unknown>): Standing => ({ wallet: String(r.wallet), total: Number(r.total), pixel: Number(r.pixel), watch: Number(r.watch), taste: Number(r.taste) });

/** Points in Neon (db/013_points.sql, also created on first use). Null without DATABASE_URL. */
export function pointStore(): PointStore | null {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return process.env.NODE_ENV === "development" ? devStore() : null;
  const sql = neon(url);
  ready ??= sql`create table if not exists lumeo_points (kind text not null, ref text not null, wallet text not null, points int not null, at timestamptz not null default now(), primary key (kind, ref))`
    .then(() => sql`create index if not exists lumeo_points_wallet on lumeo_points (wallet, kind, at)`).catch((e) => { ready = null; throw e; });
  return {
    add: async (kind, ref, wallet, points) => { await ready; return (await sql`insert into lumeo_points (kind, ref, wallet, points) values (${kind}, ${ref}, ${wallet}, ${points}) on conflict do nothing returning 1`).length > 0; },
    take: async (kind, ref) => { await ready; await sql`delete from lumeo_points where kind = ${kind} and ref = ${ref}`; },
    since: async (wallet, kind, since) => { await ready; return Number((await sql`select count(*)::int n from lumeo_points where wallet = ${wallet} and kind = ${kind} and at >= ${since.toISOString()}`)[0]?.n ?? 0); },
    board: async (n, since) => {
      await ready;
      return (await sql`select wallet, sum(points)::int total, coalesce(sum(points) filter (where kind = 'pixel'), 0)::int pixel, coalesce(sum(points) filter (where kind = 'watch'), 0)::int watch, coalesce(sum(points) filter (where kind = 'taste'), 0)::int taste
        from lumeo_points where at >= ${(since ?? new Date(0)).toISOString()} group by wallet order by total desc, min(at) limit ${n}`).map(standing);
    },
    of: async (wallet) => {
      await ready;
      const r = await sql`select wallet, sum(points)::int total, coalesce(sum(points) filter (where kind = 'pixel'), 0)::int pixel, coalesce(sum(points) filter (where kind = 'watch'), 0)::int watch, coalesce(sum(points) filter (where kind = 'taste'), 0)::int taste
        from lumeo_points where wallet = ${wallet} group by wallet`;
      return r[0] ? standing(r[0]) : noStanding(wallet);
    },
  };
}
