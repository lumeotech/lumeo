import "server-only";
import { neon } from "@neondatabase/serverless";
import type { Shared } from "@/lib/community";
import { MIN_GAMES, pairKey } from "@/lib/taste";
import type { TasteStore } from "./service";

export type Ranked = Shared & { wins: number; games: number };
/** `next dev` without DATABASE_URL keeps votes in memory, beside the gallery's own dev designs. */
type Vote = { wallet: string; pair: string; winner: string; loser: string; at: number };
const g = globalThis as { __lumeoTaste?: Vote[]; __lumeoCommunity?: Map<string, Shared & { hidden: boolean }> };
function devStore(): NonNullable<ReturnType<typeof tasteStore>> {
  const v = (g.__lumeoTaste ??= []), shown = () => [...(g.__lumeoCommunity?.values() ?? [])].filter((d) => !d.hidden);
  const pub = (d: Shared): Shared => { const { hidden: _h, reports: _r, accountId: _a, ...s } = d as Shared & { hidden?: boolean; reports?: number; accountId?: string }; return s; };
  return {
    sample: async (n) => shown().map((d) => d.id).sort(() => Math.random() - 0.5).slice(0, n),
    judged: async (wallet, pairs) => new Set(v.filter((x) => x.wallet === wallet && pairs.includes(x.pair)).map((x) => x.pair)),
    visible: async (ids) => shown().filter((d) => ids.includes(d.id)).length,
    put: async (wallet, winner, loser) => (v.some((x) => x.wallet === wallet && x.pair === pairKey(winner, loser)) ? false : (v.push({ wallet, pair: pairKey(winner, loser), winner, loser, at: Date.now() }), true)),
    votesSince: async (wallet, since) => v.filter((x) => x.wallet === wallet && x.at >= since.getTime()).length,
    designs: async (ids) => ids.map((id) => shown().find((d) => d.id === id)).filter((d) => !!d).map(pub),
    top: async (n) => shown().map((d) => ({ ...pub(d), wins: v.filter((x) => x.winner === d.id).length, games: v.filter((x) => x.winner === d.id || x.loser === d.id).length }))
      .filter((d) => d.games >= MIN_GAMES).sort((a, b) => (b.wins + 1) / (b.games + 2) - (a.wins + 1) / (a.games + 2) || b.games - a.games).slice(0, n),
  };
}

let ready: Promise<unknown> | null = null;
const shared = (r: Record<string, unknown>): Shared => ({
  id: String(r.id), title: String(r.title), tags: r.tags as Shared["tags"], type: r.type as Shared["type"], format: r.format as Shared["format"],
  credit: (r.credit as string) ?? null, hub: (r.hub as string) ?? null, template: r.template as Shared["template"], uses: Number(r.uses), createdAt: new Date(r.created_at as string).toISOString(),
});

/** Taste votes in Neon (db/014_taste.sql, also created on first use), next to the community designs. Null without DATABASE_URL. */
export function tasteStore(): (TasteStore & { designs(ids: string[]): Promise<Shared[]>; top(n: number): Promise<Ranked[]> }) | null {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return process.env.NODE_ENV === "development" ? devStore() : null;
  const sql = neon(url);
  ready ??= sql`create table if not exists lumeo_taste (wallet text not null, pair text not null, winner text not null, loser text not null, at timestamptz not null default now(), primary key (wallet, pair))`.catch((e) => { ready = null; throw e; });
  return {
    sample: async (n) => { await ready; return (await sql`select id from lumeo_community where not hidden order by random() limit ${n}`).map((r) => String(r.id)); },
    judged: async (wallet, pairs) => { await ready; return new Set((await sql`select pair from lumeo_taste where wallet = ${wallet} and pair = any(${pairs})`).map((r) => String(r.pair))); },
    visible: async (ids) => { await ready; return Number((await sql`select count(*)::int n from lumeo_community where id = any(${ids}) and not hidden`)[0]?.n ?? 0); },
    put: async (wallet, winner, loser) => { await ready; return (await sql`insert into lumeo_taste (wallet, pair, winner, loser) values (${wallet}, ${pairKey(winner, loser)}, ${winner}, ${loser}) on conflict do nothing returning 1`).length > 0; },
    votesSince: async (wallet, since) => { await ready; return Number((await sql`select count(*)::int n from lumeo_taste where wallet = ${wallet} and at >= ${since.toISOString()}`)[0]?.n ?? 0); },
    designs: async (ids) => { await ready; const rows = (await sql`select * from lumeo_community where id = any(${ids}) and not hidden`).map(shared); return ids.map((id) => rows.find((r) => r.id === id)).filter((x): x is Shared => !!x); },
    top: async (n) => {
      await ready;
      return (await sql`with g as (select winner id, 1 w from lumeo_taste union all select loser, 0 from lumeo_taste)
        select c.*, sum(g.w)::int wins, count(*)::int games from g join lumeo_community c on c.id = g.id where not c.hidden
        group by c.id having count(*) >= ${MIN_GAMES} order by (sum(g.w) + 1.0) / (count(*) + 2) desc, count(*) desc limit ${n}`).map((r) => ({ ...shared(r), wins: Number(r.wins), games: Number(r.games) }));
    },
  };
}
