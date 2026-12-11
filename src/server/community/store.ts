import "server-only";
import { neon } from "@neondatabase/serverless";
import { seedDesigns } from "@/lib/community-seed";
import type { Shared } from "@/lib/community";
import type { CommunityStore, ModRow } from "./service";

/**
 * Community designs in Neon (db/010_community.sql); the table is created on first use and filled with Lumeo's own
 * designs once. Without DATABASE_URL, `next dev` keeps them in memory and production has no gallery (503).
 */
type Row = ModRow & { accountId: string };
const g = globalThis as { __lumeoCommunity?: Map<string, Row> };
const SEED_ACCOUNT = "lumeo";

function devStore(): CommunityStore {
  const m = (g.__lumeoCommunity ??= new Map(seedDesigns().map((s) => [s.id, { ...s, reports: 0, hidden: false, accountId: SEED_ACCOUNT }])));
  const pub = ({ reports: _r, hidden: _h, accountId: _a, ...s }: Row): Shared => structuredClone(s);
  return {
    list: async (q, size) => {
      const all = [...m.values()].filter((r) => !r.hidden && (!q.type || r.type === q.type) && (!q.format || r.format === q.format) && (!q.tag || r.tags.includes(q.tag)))
        .sort((a, b) => (q.sort === "used" ? b.uses - a.uses : 0) || b.createdAt.localeCompare(a.createdAt));
      return { items: all.slice(q.page * size, (q.page + 1) * size).map(pub), more: all.length > (q.page + 1) * size };
    },
    add: async (s, accountId) => { m.set(s.id, { ...structuredClone(s), reports: 0, hidden: false, accountId }); },
    sharedSince: async (a, since) => [...m.values()].filter((r) => r.accountId === a && r.createdAt > since.toISOString()).length,
    use: async (id) => { const r = m.get(id); if (!r || r.hidden) return null; return ++r.uses; },
    report: async (id, hideAt) => { const r = m.get(id); if (!r || r.hidden) return false; if (++r.reports >= hideAt) r.hidden = true; return true; },
    setHidden: async (id, hidden) => { const r = m.get(id); if (!r) return false; r.hidden = hidden; if (!hidden) r.reports = 0; return true; },
    moderation: async () => [...m.values()].filter((r) => r.hidden || r.reports > 0).map(({ accountId: _a, ...r }) => structuredClone(r)),
  };
}

let ready: Promise<unknown> | null = null;

export function communityStore(): CommunityStore | null {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return process.env.NODE_ENV === "development" ? devStore() : null;
  const sql = neon(url);
  ready ??= (async () => {
    await sql`create table if not exists lumeo_community (id text primary key, account_id text not null, title text not null, tags text[] not null, type text not null, format text not null, credit text, hub text, template jsonb not null, uses int not null default 0, reports int not null default 0, hidden boolean not null default false, created_at timestamptz not null default now())`;
    await sql`create index if not exists lumeo_community_new on lumeo_community (hidden, created_at desc)`;
    await sql`create index if not exists lumeo_community_used on lumeo_community (hidden, uses desc)`;
    await sql`create index if not exists lumeo_community_account on lumeo_community (account_id, created_at)`;
    const [c] = await sql`select count(*)::int as n from lumeo_community where account_id = ${SEED_ACCOUNT}`;
    if (!Number(c?.n)) {
      for (const s of seedDesigns()) {
        await sql`insert into lumeo_community (id, account_id, title, tags, type, format, credit, hub, template, created_at)
          values (${s.id}, ${SEED_ACCOUNT}, ${s.title}, ${s.tags}, ${s.type}, ${s.format}, ${s.credit}, ${s.hub}, ${JSON.stringify(s.template)}::jsonb, ${s.createdAt}) on conflict (id) do nothing`;
      }
    }
  })().catch((e) => { ready = null; throw e; });
  const row = (r: Record<string, unknown>): ModRow => ({
    id: String(r.id), title: String(r.title), tags: (r.tags as string[]) as Shared["tags"], type: r.type as Shared["type"], format: r.format as Shared["format"],
    credit: (r.credit as string) ?? null, hub: (r.hub as string) ?? null, template: r.template as Shared["template"], uses: Number(r.uses), createdAt: new Date(r.created_at as string).toISOString(),
    reports: Number(r.reports ?? 0), hidden: r.hidden === true,
  });
  const pub = ({ reports: _r, hidden: _h, ...s }: ModRow): Shared => s;
  return {
    async list(q, size) {
      await ready;
      const off = q.page * size, lim = size + 1;
      const rows = q.sort === "used"
        ? await sql`select * from lumeo_community where not hidden and (${q.type}::text is null or type = ${q.type}) and (${q.format}::text is null or format = ${q.format}) and (${q.tag}::text is null or ${q.tag} = any(tags)) order by uses desc, created_at desc limit ${lim} offset ${off}`
        : await sql`select * from lumeo_community where not hidden and (${q.type}::text is null or type = ${q.type}) and (${q.format}::text is null or format = ${q.format}) and (${q.tag}::text is null or ${q.tag} = any(tags)) order by created_at desc limit ${lim} offset ${off}`;
      return { items: rows.slice(0, size).map((r) => pub(row(r))), more: rows.length > size };
    },
    async add(s, accountId) {
      await ready;
      await sql`insert into lumeo_community (id, account_id, title, tags, type, format, credit, hub, template, created_at)
        values (${s.id}, ${accountId}, ${s.title}, ${s.tags}, ${s.type}, ${s.format}, ${s.credit}, ${s.hub}, ${JSON.stringify(s.template)}::jsonb, ${s.createdAt})`;
    },
    async sharedSince(accountId, since) { await ready; const [c] = await sql`select count(*)::int as n from lumeo_community where account_id = ${accountId} and created_at > ${since.toISOString()}`; return Number(c?.n ?? 0); },
    async use(id) { await ready; const r = await sql`update lumeo_community set uses = uses + 1 where id = ${id} and not hidden returning uses`; return r[0] ? Number(r[0].uses) : null; },
    async report(id, hideAt) { await ready; const r = await sql`update lumeo_community set reports = reports + 1, hidden = reports + 1 >= ${hideAt} where id = ${id} and not hidden returning id`; return !!r[0]; },
    async setHidden(id, hidden) { await ready; const r = hidden ? await sql`update lumeo_community set hidden = true where id = ${id} returning id` : await sql`update lumeo_community set hidden = false, reports = 0 where id = ${id} returning id`; return !!r[0]; },
    async moderation() { await ready; return (await sql`select * from lumeo_community where hidden or reports > 0 order by created_at desc limit 60`).map(row); },
  };
}
