import "server-only";
import { neon } from "@neondatabase/serverless";
import type { WatchRow } from "@/lib/watch";
import type { WatchStore } from "./service";

/** `next dev` without DATABASE_URL keeps reports in memory. */
const g = globalThis as { __lumeoWatch?: Map<string, WatchRow> };
function devStore(): WatchStore {
  const m = (g.__lumeoWatch ??= new Map()), all = () => [...m.values()].sort((a, b) => b.at.localeCompare(a.at));
  return {
    byKey: async (key) => all().find((r) => r.key === key) ?? null,
    add: async (r) => (all().some((x) => x.key === r.key) ? false : (m.set(r.id, { ...r }), true)),
    since: async (wallet, since) => all().filter((r) => r.wallet === wallet && r.at >= since.toISOString()).length,
    list: async (status, n) => all().filter((r) => r.status === status).slice(0, n),
    mine: async (wallet, n) => all().filter((r) => r.wallet === wallet).slice(0, n),
    decide: async (id, status) => { const r = m.get(id); if (!r) return null; r.status = status; return { ...r }; },
  };
}

let ready: Promise<unknown> | null = null;
const row = (r: Record<string, unknown>): WatchRow => ({ id: String(r.id), key: String(r.key), input: String(r.input), wallet: String(r.wallet), title: String(r.title), detail: String(r.detail), status: r.status as WatchRow["status"], at: new Date(r.at as string).toISOString() });

/** Brand watch reports in Neon (db/015_watch.sql, also created on first use). Null without DATABASE_URL. */
export function watchStore(): WatchStore | null {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return process.env.NODE_ENV === "development" ? devStore() : null;
  const sql = neon(url);
  ready ??= sql`create table if not exists lumeo_watch (id text primary key, key text not null unique, input text not null, wallet text not null, title text not null, detail text not null, status text not null default 'open', at timestamptz not null default now(), decided_at timestamptz)`.catch((e) => { ready = null; throw e; });
  return {
    byKey: async (key) => { await ready; const r = await sql`select * from lumeo_watch where key = ${key}`; return r[0] ? row(r[0]) : null; },
    add: async (w) => { await ready; return (await sql`insert into lumeo_watch (id, key, input, wallet, title, detail, status, at) values (${w.id}, ${w.key}, ${w.input}, ${w.wallet}, ${w.title}, ${w.detail}, 'open', ${w.at}) on conflict do nothing returning 1`).length > 0; },
    since: async (wallet, since) => { await ready; return Number((await sql`select count(*)::int n from lumeo_watch where wallet = ${wallet} and at >= ${since.toISOString()}`)[0]?.n ?? 0); },
    list: async (status, n) => { await ready; return (await sql`select * from lumeo_watch where status = ${status} order by coalesce(decided_at, at) desc limit ${n}`).map(row); },
    mine: async (wallet, n) => { await ready; return (await sql`select * from lumeo_watch where wallet = ${wallet} order by at desc limit ${n}`).map(row); },
    decide: async (id, status) => { await ready; const r = await sql`update lumeo_watch set status = ${status}, decided_at = now() where id = ${id} returning *`; return r[0] ? row(r[0]) : null; },
  };
}
