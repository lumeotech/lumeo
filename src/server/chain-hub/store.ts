import "server-only";
import { neon } from "@neondatabase/serverless";
import { DRAFT_READER, listColors, type ListItem } from "@/lib/chain-hub";
import type { ChainStore, PoolRow, StoredProject, Takedown } from "./service";

/**
 * Robinhood Chain Hub storage. Neon in production (tables made on first use); in next dev without DATABASE_URL, memory,
 * seeded with Lumeo's own token as a claimed page so the claimed view can be looked at locally. Production builds
 * never take the memory path.
 */

const LUMEO_TOKEN = "0x5be717bedbd31be918e7ba830da24b851055454d";
const DAY = 86_400_000;
const hasLogo = (p: StoredProject) => !!(p.team?.kit.logo.src || (p.draft?.ok && p.draft.logos.length));
const item = (p: StoredProject): ListItem => ({ token: p.token, name: p.team?.name ?? p.name, symbol: p.symbol, market: p.market, claimed: !!p.claim, hasLogo: hasLogo(p), colors: listColors(p.team?.kit ?? null, p.draft?.ok ? p.draft.colors : null), face: p.team?.kit.display ?? (p.draft?.ok ? p.draft.fonts?.display : null) ?? "display", x: p.links.x, listedAt: p.createdAt });
const clone = <T,>(v: T): T => structuredClone(v);

type Mem = { state: Map<string, string>; pools: Map<string, PoolRow>; projects: Map<string, StoredProject>; takedowns: Takedown[] };
// On globalThis: next dev bundles each route on its own, and they must share one memory.
const g = globalThis as { __lumeoChainHub?: Mem };
async function devMem() {
  if (!g.__lumeoChainHub) {
    const now = new Date().toISOString();
    // Lumeo's own icon and colors (public/lumeo-icon.svg, SAMPLE_KIT): a claimed page to look at in dev.
    const { readFile } = await import("node:fs/promises");
    let logo = "";
    try { logo = `data:image/svg+xml;base64,${(await readFile(`${process.cwd()}/public/lumeo-icon.svg`)).toString("base64")}`; } catch { /* no logo */ }
    const lumeo: StoredProject = {
      token: LUMEO_TOKEN, status: "listed", name: "Lumeo", symbol: "LUMEO", market: null, links: { website: "https://lumeo.technology/", x: "lumeotechnology" }, launch: null, draft: null,
      claim: { method: "dns", subject: "lumeo.technology", at: now }, keyHash: null, belowSince: null, createdAt: now, updatedAt: now,
      team: logo ? {
        name: "Lumeo", tagline: "The brand studio for crypto teams that post every day",
        kit: { name: "Lumeo", colors: ["#0B0A0A", "#FF6B35", "#F4F1EA", "#7B3FE4"], useExtra: false, display: "display", body: "text", logo: { src: logo, aspect: 1, name: "lumeo-icon.svg" } },
        links: [{ label: "Website", url: "https://lumeo.technology" }, { label: "X", url: "https://x.com/lumeotechnology" }],
      } : null,
    };
    g.__lumeoChainHub = { state: new Map(), pools: new Map(), projects: new Map([[LUMEO_TOKEN, lumeo]]), takedowns: [] };
  }
  return g.__lumeoChainHub;
}

function devStore(): ChainStore {
  return {
    getState: async (k) => (await devMem()).state.get(k) ?? null,
    setState: async (k, v) => { (await devMem()).state.set(k, v); },
    addPools: async (rows) => {
      const m = (await devMem()).pools;
      for (const r of rows) { const had = m.get(r.pool); m.set(r.pool, had ? { ...had, token: had.token ?? r.token, launch: had.launch ?? r.launch } : clone(r)); }
    },
    duePools: async (seen, now, limit) => {
      const day = now.getTime() - DAY, s = new Set(seen);
      return [...(await devMem()).pools.values()]
        .filter((p) => (!p.checkedAt && Date.parse(p.foundAt) <= day) || (s.has(p.pool) && (!p.checkedAt || Date.parse(p.checkedAt) < day)))
        .sort((a, b) => Number(s.has(b.pool)) - Number(s.has(a.pool))).slice(0, limit).map(clone);
    },
    markChecked: async (pools, now) => { const m = (await devMem()).pools; for (const p of pools) { const r = m.get(p); if (r) r.checkedAt = now.toISOString(); } },
    project: async (t) => clone((await devMem()).projects.get(t) ?? null),
    projects: async (ts) => { const m = (await devMem()).projects; return ts.flatMap((t) => (m.has(t) ? [clone(m.get(t)!)] : [])); },
    saveProjects: async (ps) => { const m = (await devMem()).projects; for (const p of ps) m.set(p.token, clone(p)); },
    saveFigures: async (ps) => {
      const m = (await devMem()).projects;
      for (const { token, status, market, links, launch, belowSince, updatedAt } of ps) { const cur = m.get(token); if (cur && cur.status !== "removed") m.set(token, clone({ ...cur, status, market, links, launch, belowSince, updatedAt })); }
    },
    stale: async (before, limit) => [...(await devMem()).projects.values()]
      .filter((p) => p.status !== "removed" && Date.parse(p.updatedAt) < before.getTime())
      .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt)).slice(0, limit).map(clone),
    needsDraft: async (retry) => clone([...(await devMem()).projects.values()]
      .filter((p) => p.status === "listed" && !p.claim && (!p.draft || (p.draft.ok ? (p.draft.reader ?? 1) < DRAFT_READER : Date.parse(p.draft.readAt) < retry.getTime())))
      .sort((a, b) => Number(!!a.draft) - Number(!!b.draft) || (b.market?.liquidityUsd ?? 0) - (a.market?.liquidityUsd ?? 0))[0] ?? null),
    logo: async (t) => { const p = (await devMem()).projects.get(t), src = p?.team?.kit.logo.src ?? (p?.draft?.ok ? p.draft.logos[0]?.src : undefined); return p && p.status !== "removed" && src ? { name: p.name, links: p.links, src } : null; },
    listed: async (limit) => [...(await devMem()).projects.values()].filter((p) => p.status === "listed")
      .sort((a, b) => (b.market?.liquidityUsd ?? 0) - (a.market?.liquidityUsd ?? 0)).slice(0, limit).map(item),
    tokensOfX: async (x) => [...(await devMem()).projects.values()].filter((p) => p.status !== "removed" && p.links.x === x).map((p) => p.token),
    tokensOfSymbol: async (y) => [...(await devMem()).projects.values()].filter((p) => p.status !== "removed" && p.symbol.toUpperCase() === y).map((p) => p.token),
    addTakedown: async (t) => { (await devMem()).takedowns.push(clone(t)); },
  };
}

let ready: Promise<unknown> | null = null;

export function chainStore(): ChainStore | null {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return process.env.NODE_ENV === "development" ? devStore() : null;
  const sql = neon(url);
  ready ??= (async () => {
    await sql`create table if not exists lumeo_chain_projects (token text primary key, status text not null, key_hash text, data jsonb not null, liquidity double precision not null default 0, checked_at timestamptz, claimed boolean not null default false, draft_at timestamptz, draft_ok boolean, created_at timestamptz not null default now(), updated_at timestamptz not null default now())`;
    await sql`create index if not exists lumeo_chain_projects_list on lumeo_chain_projects (status, liquidity desc)`;
    await sql`create table if not exists lumeo_chain_pools (pool text primary key, token text, launch jsonb, found_at timestamptz not null, checked_at timestamptz)`;
    await sql`create index if not exists lumeo_chain_pools_due on lumeo_chain_pools (checked_at, found_at)`;
    await sql`create table if not exists lumeo_chain_state (k text primary key, v text not null)`;
    await sql`create table if not exists lumeo_chain_takedowns (id text primary key, token text not null, reason text not null, contact text not null, created_at timestamptz not null default now())`;
  })().catch((e) => { ready = null; throw e; });
  const row = (r: Record<string, unknown> | undefined): StoredProject | null => r ? { ...(r.data as Omit<StoredProject, "token" | "status" | "keyHash">), token: String(r.token), status: r.status as StoredProject["status"], keyHash: (r.key_hash as string) ?? null } : null;
  const upsert = (p: StoredProject) => {
    const { token, status, keyHash, ...data } = p;
    return sql`insert into lumeo_chain_projects (token, status, key_hash, data, liquidity, checked_at, claimed, draft_at, draft_ok, created_at, updated_at)
      values (${token}, ${status}, ${keyHash}, ${JSON.stringify(data)}::jsonb, ${p.market?.liquidityUsd ?? 0}, ${p.market?.checkedAt ?? null}, ${!!p.claim}, ${p.draft?.readAt ?? null}, ${p.draft ? p.draft.ok : null}, ${p.createdAt}, ${p.updatedAt})
      on conflict (token) do update set status = excluded.status, key_hash = excluded.key_hash, data = excluded.data, liquidity = excluded.liquidity, checked_at = excluded.checked_at,
        claimed = excluded.claimed, draft_at = excluded.draft_at, draft_ok = excluded.draft_ok, updated_at = excluded.updated_at`;
  };
  return {
    async getState(k) { await ready; return ((await sql`select v from lumeo_chain_state where k = ${k}`)[0]?.v as string) ?? null; },
    async setState(k, v) { await ready; await sql`insert into lumeo_chain_state (k, v) values (${k}, ${v}) on conflict (k) do update set v = excluded.v`; },
    async addPools(rows) {
      await ready;
      await sql`insert into lumeo_chain_pools (pool, token, launch, found_at)
        select pool, token, launch, found_at from jsonb_to_recordset(${JSON.stringify(rows.map((r) => ({ pool: r.pool, token: r.token, launch: r.launch, found_at: r.foundAt })))}::jsonb) as x(pool text, token text, launch jsonb, found_at timestamptz)
        on conflict (pool) do update set token = coalesce(lumeo_chain_pools.token, excluded.token), launch = coalesce(lumeo_chain_pools.launch, excluded.launch)`;
    },
    async duePools(seen, now, limit) {
      await ready;
      const day = new Date(now.getTime() - DAY).toISOString();
      const rows = await sql`select * from lumeo_chain_pools where (checked_at is null and found_at <= ${day}) or (pool = any(${seen}) and (checked_at is null or checked_at < ${day}))
        order by (pool = any(${seen})) desc, found_at limit ${limit}`;
      return rows.map((r) => ({ pool: String(r.pool), token: (r.token as string) ?? null, launch: (r.launch as PoolRow["launch"]) ?? null, foundAt: new Date(r.found_at as string).toISOString(), checkedAt: r.checked_at ? new Date(r.checked_at as string).toISOString() : null }));
    },
    async markChecked(pools, now) { await ready; await sql`update lumeo_chain_pools set checked_at = ${now.toISOString()} where pool = any(${pools})`; },
    async project(t) { await ready; return row((await sql`select * from lumeo_chain_projects where token = ${t}`)[0]); },
    async projects(ts) { await ready; return ts.length ? (await sql`select token, status, key_hash, data - 'draft' - 'team' as data from lumeo_chain_projects where token = any(${ts})`).map((r) => row(r)!) : []; },
    async saveProjects(ps) { await ready; if (ps.length) await sql.transaction(ps.map(upsert)); },
    async saveFigures(ps) {
      await ready;
      if (ps.length) await sql.transaction(ps.map(({ token, status, market, links, launch, belowSince, updatedAt }) => sql`update lumeo_chain_projects set status = ${status}, liquidity = ${market?.liquidityUsd ?? 0}, checked_at = ${updatedAt},
        updated_at = ${updatedAt}, data = data || ${JSON.stringify({ market, links, launch, belowSince, updatedAt })}::jsonb where token = ${token} and status <> 'removed'`));
    },
    async stale(before, limit) {
      await ready;
      return (await sql`select token, status, key_hash, data - 'draft' - 'team' as data from lumeo_chain_projects where status <> 'removed' and (checked_at is null or checked_at < ${before.toISOString()}) order by checked_at nulls first limit ${limit}`).map((r) => row(r)!);
    },
    async needsDraft(retry) {
      await ready;
      return row((await sql`select * from lumeo_chain_projects where status = 'listed' and not claimed and (draft_at is null or (draft_ok = false and draft_at < ${retry.toISOString()})
        or (draft_ok and coalesce((data->'draft'->>'reader')::int, 1) < ${DRAFT_READER})) order by (draft_at is null) desc, liquidity desc limit 1`)[0]);
    },
    async logo(t) {
      await ready;
      const r = (await sql`select data->>'name' as name, data->'links' as links, coalesce(nullif(data->'team'->'kit'->'logo'->>'src', ''), data->'draft'->'logos'->0->>'src') as src from lumeo_chain_projects where token = ${t} and status <> 'removed'`)[0];
      return r?.src ? { name: String(r.name), links: r.links as StoredProject["links"], src: String(r.src) } : null;
    },
    async listed(limit) {
      await ready;
      const rows = await sql`select token, data->>'name' as name, data->>'symbol' as symbol, data->'market' as market, claimed, created_at, data->'team'->>'name' as team_name, data->'links'->>'x' as x, coalesce(data->'team'->'kit'->>'display', data->'draft'->'fonts'->>'display') as face,
        data->'draft'->'colors' as found, case when data->'team'->'kit' is null then null else jsonb_build_object('colors', data->'team'->'kit'->'colors', 'useExtra', data->'team'->'kit'->'useExtra') end as team_kit,
        (coalesce(data->'team'->'kit'->'logo'->>'src', '') <> '' or jsonb_array_length(coalesce(data->'draft'->'logos', '[]'::jsonb)) > 0) as has_logo
        from lumeo_chain_projects where status = 'listed' order by liquidity desc limit ${limit}`;
      return rows.map((r) => ({ token: String(r.token), name: String(r.team_name ?? r.name), symbol: String(r.symbol ?? ""), market: (r.market as ListItem["market"]) ?? null, claimed: !!r.claimed, hasLogo: !!r.has_logo, colors: listColors((r.team_kit as Parameters<typeof listColors>[0]) ?? null, (r.found as Parameters<typeof listColors>[1]) ?? null), face: (r.face as ListItem["face"]) ?? "display", x: (r.x as string) ?? null, listedAt: new Date(r.created_at as string).toISOString() }));
    },
    async tokensOfX(x) {
      await ready;
      return (await sql`select token from lumeo_chain_projects where status <> 'removed' and data->'links'->>'x' = ${x} order by liquidity desc limit 10`).map((r) => String(r.token));
    },
    async tokensOfSymbol(y) {
      await ready;
      return (await sql`select token from lumeo_chain_projects where status <> 'removed' and upper(data->>'symbol') = ${y} order by liquidity desc limit 10`).map((r) => String(r.token));
    },
    async addTakedown(t) { await ready; await sql`insert into lumeo_chain_takedowns (id, token, reason, contact, created_at) values (${t.id}, ${t.token}, ${t.reason}, ${t.contact}, ${t.createdAt})`; },
  };
}
