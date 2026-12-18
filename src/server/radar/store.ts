import "server-only";
import { neon } from "@neondatabase/serverless";
import type { Call, Checked, Launch, Verdict } from "@/lib/radar";
import { checkedAfter } from "@/lib/radar-api";

export type RadarStore = {
  /** New launches; ones already kept stay as they are. */
  add(launches: Launch[]): Promise<number>;
  /** Launches of the last two days never checked, oldest first: an original is checked before its copy. */
  due(limit: number): Promise<Launch[]>;
  checked(token: string, v: Verdict, now: Date): Promise<void>;
  /** Newest first; only checked ones, of these calls when given. */
  recent(limit: number, calls?: Call[]): Promise<Checked[]>;
  /** Checked launches by contract (exact) or by name or ticker (contains, case ignored), newest first. */
  find(q: string, limit: number): Promise<Checked[]>;
  /** The newest checked launch that lists this X account (lowercase), for the browser extension. */
  byHandle(handle: string): Promise<Checked | null>;
  /** These launches as the radar holds them, checked (with a verdict) or not; those it does not hold are left out. */
  lookup(tokens: string[]): Promise<Checked[]>;
  /** Checked launches of these calls after (checkedAt, token), oldest check first; with no cursor the newest `limit`, in the same order. */
  checkedAfter(after: { at: string; token: string } | null, calls: Call[], limit: number): Promise<Checked[]>;
  /** The cursor of the most recent check, or null when nothing was checked yet. */
  newestCheck(): Promise<{ at: string; token: string } | null>;
  /** These launches, checked or not: the originals that copies on the page point to. */
  byTokens(tokens: string[]): Promise<Launch[]>;
  counts(since: Date): Promise<Record<Call, number>>;
  /** Checked launches before this time that have a logo fingerprint, newest first. */
  logos(before: string, limit: number): Promise<{ token: string; symbol: string; deployer: string | null; hash: string; logo: string | null }[]>;
  /** The picture fingerprints of brands' X accounts. */
  marks(): Promise<{ handle: string; hash: string; avatar: string | null }[]>;
  /** Of these handles, the ones with no fingerprint yet, one older than a week, or one kept without its picture's address. */
  marksDue(handles: string[], limit: number): Promise<string[]>;
  setMark(handle: string, hash: string | null, now: Date, avatar?: string | null): Promise<void>;
};

const g = globalThis as { __lumeoRadar?: { l: Map<string, Checked>; m: Map<string, { hash: string | null; at: number; avatar?: string | null }> } };
function devStore(): RadarStore {
  const d = (g.__lumeoRadar ??= { l: new Map(), m: new Map() }), all = () => [...d.l.values()].sort((a, b) => b.at.localeCompare(a.at));
  return {
    add: async (ls) => { let n = 0; for (const l of ls) if (!d.l.has(l.token)) { d.l.set(l.token, { ...l, verdict: null, checkedAt: null }); n++; } return n; },
    due: async (n) => all().filter((l) => !l.checkedAt && Date.parse(l.at) > Date.now() - 2 * 86_400_000).reverse().slice(0, n),
    checked: async (t, v, now) => { const l = d.l.get(t); if (l) Object.assign(l, { verdict: v, checkedAt: now.toISOString() }); },
    recent: async (n, calls) => all().filter((l) => l.verdict && (!calls || calls.includes(l.verdict.call))).slice(0, n),
    find: async (q, n) => { const t = q.toLowerCase(); return all().filter((l) => l.verdict && (/^0x[0-9a-f]{40}$/.test(t) ? l.token === t : `${l.name} ${l.symbol}`.toLowerCase().includes(t.replace(/^\$/, "")))).slice(0, n); },
    byHandle: async (h) => all().find((l) => l.verdict && l.x === h) ?? null,
    lookup: async (ts) => ts.flatMap((t) => (d.l.has(t) ? [d.l.get(t)!] : [])),
    checkedAfter: async (after, calls, n) => checkedAfter([...d.l.values()], after, calls, n),
    newestCheck: async () => { const l = [...d.l.values()].filter((x) => x.checkedAt).sort((a, b) => b.checkedAt!.localeCompare(a.checkedAt!) || b.token.localeCompare(a.token))[0]; return l ? { at: l.checkedAt!, token: l.token } : null; },
    byTokens: async (ts) => ts.flatMap((t) => (d.l.has(t) ? [d.l.get(t)!] : [])),
    counts: async (since) => { const c: Record<Call, number> = { official: 0, lifted: 0, copycat: 0, unclear: 0 }; for (const l of all() as Checked[]) if (l.verdict && l.at >= since.toISOString()) c[l.verdict.call]++; return c; },
    logos: async (before, n) => all().filter((l) => l.at < before && l.verdict?.logo).slice(0, n).map((l) => ({ token: l.token, symbol: l.symbol, deployer: l.deployer, hash: l.verdict!.logo!, logo: l.logo })),
    marks: async () => [...d.m].flatMap(([handle, m]) => (m.hash ? [{ handle, hash: m.hash, avatar: m.avatar ?? null }] : [])),
    marksDue: async (hs, n) => hs.filter((h) => { const m = d.m.get(h); return !m || m.at < Date.now() - 7 * 86_400_000 || (!!m.hash && !m.avatar); }).slice(0, n),
    setMark: async (h, hash, now, avatar = null) => { d.m.set(h, { hash, at: now.getTime(), avatar }); },
  };
}

let ready: Promise<unknown> | null = null;
const row = (r: Record<string, unknown>): Checked => ({ ...(r.data as Launch), verdict: (r.verdict as Verdict) ?? null, checkedAt: r.checked_at ? new Date(r.checked_at as string).toISOString() : null });

/** The radar in Neon (db/018_radar.sql, also created on first use). Null without DATABASE_URL outside next dev. */
export function radarStore(): RadarStore | null {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return process.env.NODE_ENV === "development" ? devStore() : null;
  const sql = neon(url);
  ready ??= sql`create table if not exists lumeo_radar_launches (token text primary key, data jsonb not null, at timestamptz not null, call text, verdict jsonb, checked_at timestamptz)`
    .then(() => sql`create index if not exists lumeo_radar_launches_at on lumeo_radar_launches (at desc)`)
    .then(() => sql`create table if not exists lumeo_radar_marks (handle text primary key, hash text, at timestamptz not null)`)
    // The picture's address, for a second look at 16 x 16 before a launch is said to wear it.
    .then(() => sql`alter table lumeo_radar_marks add column if not exists avatar text`)
    .catch((e) => { ready = null; throw e; });
  return {
    async add(ls) {
      await ready;
      if (!ls.length) return 0;
      const r = await sql`insert into lumeo_radar_launches (token, data, at) select x.token, x.data, x.at from jsonb_to_recordset(${JSON.stringify(ls.map((l) => ({ token: l.token, data: l, at: l.at })))}::jsonb) as x(token text, data jsonb, at timestamptz) on conflict (token) do nothing returning token`;
      return r.length;
    },
    async due(n) { await ready; return (await sql`select data from lumeo_radar_launches where checked_at is null and at > now() - interval '2 days' order by at limit ${n}`).map((r) => r.data as Launch); },
    async checked(t, v, now) { await ready; await sql`update lumeo_radar_launches set call = ${v.call}, verdict = ${JSON.stringify(v)}::jsonb, checked_at = ${now.toISOString()} where token = ${t}`; },
    async recent(n, calls) {
      await ready;
      const r = calls ? await sql`select * from lumeo_radar_launches where call = any(${calls}) order by at desc limit ${n}` : await sql`select * from lumeo_radar_launches where call is not null order by at desc limit ${n}`;
      return r.map(row);
    },
    async find(q, n) {
      await ready;
      const t = q.toLowerCase();
      if (/^0x[0-9a-f]{40}$/.test(t)) return (await sql`select * from lumeo_radar_launches where token = ${t} and call is not null`).map(row);
      const like = `%${t.replace(/^\$/, "").replace(/[\\%_]/g, (c) => "\\" + c)}%`;
      return (await sql`select * from lumeo_radar_launches where call is not null and (data->>'name' ilike ${like} or data->>'symbol' ilike ${like}) order by at desc limit ${n}`).map(row);
    },
    async lookup(ts) { await ready; return ts.length ? (await sql`select * from lumeo_radar_launches where token = any(${ts})`).map(row) : []; },
    // shortcut: no index on checked_at; a few thousand rows scan in milliseconds, index (checked_at, token) past ~50,000.
    async checkedAfter(after, calls, n) {
      await ready;
      const r = after
        ? await sql`select * from lumeo_radar_launches where call = any(${calls}) and (checked_at, token) > (${after.at}::timestamptz, ${after.token}) order by checked_at, token limit ${n}`
        : await sql`select * from (select * from lumeo_radar_launches where call = any(${calls}) order by checked_at desc, token desc limit ${n}) s order by checked_at, token`;
      return r.map(row);
    },
    async newestCheck() {
      await ready;
      const r = (await sql`select token, checked_at from lumeo_radar_launches where checked_at is not null order by checked_at desc, token desc limit 1`)[0];
      return r ? { at: new Date(r.checked_at as string).toISOString(), token: r.token as string } : null;
    },
    // shortcut: no index on data->>'x'; the table holds a few thousand rows, index it when a lookup takes more than ~50 ms.
    async byHandle(h) { await ready; return (await sql`select * from lumeo_radar_launches where call is not null and data->>'x' = ${h} order by at desc limit 1`).map(row)[0] ?? null; },
    async byTokens(ts) {
      await ready;
      if (!ts.length) return [];
      return (await sql`select data from lumeo_radar_launches where token = any(${ts})`).map((r) => r.data as Launch);
    },
    async counts(since) {
      await ready;
      const c: Record<Call, number> = { official: 0, lifted: 0, copycat: 0, unclear: 0 };
      for (const r of await sql`select call, count(*)::int n from lumeo_radar_launches where call is not null and at >= ${since.toISOString()} group by call`) c[r.call as Call] = Number(r.n);
      return c;
    },
    async logos(before, n) {
      await ready;
      return (await sql`select token, data->>'symbol' symbol, data->>'deployer' deployer, verdict->>'logo' hash, data->>'logo' logo from lumeo_radar_launches where verdict->>'logo' is not null and at < ${before} order by at desc limit ${n}`)
        .map((r) => ({ token: r.token as string, symbol: (r.symbol as string) ?? "", deployer: (r.deployer as string) ?? null, hash: r.hash as string, logo: (r.logo as string) ?? null }));
    },
    async marks() { await ready; return (await sql`select handle, hash, avatar from lumeo_radar_marks where hash is not null`).map((r) => ({ handle: r.handle as string, hash: r.hash as string, avatar: (r.avatar as string) ?? null })); },
    async marksDue(hs, n) {
      await ready;
      if (!hs.length) return [];
      const fresh = new Set((await sql`select handle from lumeo_radar_marks where handle = any(${hs}) and at > now() - interval '7 days' and (hash is null or avatar is not null)`).map((r) => r.handle as string));
      return hs.filter((h) => !fresh.has(h)).slice(0, n);
    },
    async setMark(h, hash, now, avatar = null) { await ready; await sql`insert into lumeo_radar_marks (handle, hash, at, avatar) values (${h}, ${hash}, ${now.toISOString()}, ${avatar}) on conflict (handle) do update set hash = excluded.hash, at = excluded.at, avatar = excluded.avatar`; },
  };
}
