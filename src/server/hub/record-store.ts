import "server-only";
import type { Ship } from "@/lib/build-record";
import type { Draft, RecordState, RecordStore } from "./record";
import { hubDbHandle } from "./store";

/** Build Record and drafts in Neon (db/006_build_record.sql); in memory under next dev without DATABASE_URL. */
const EPOCH = Date.parse("1970-01-02T00:00:00Z");
const mem = { states: new Map<string, RecordState & { claimedAt: number }>(), ships: new Map<string, Ship>(), drafts: new Map<string, Draft>() };

function devRecordStore(): RecordStore {
  const clone = <T,>(v: T): T => structuredClone(v);
  return {
    state: async (s) => { const v = mem.states.get(s); return v && Date.parse(v.refreshedAt) > EPOCH ? { refreshedAt: v.refreshedAt, nonce: v.nonce } : null; },
    claim: async (s, now, ttl) => {
      const v = mem.states.get(s);
      if (v && now.getTime() - v.claimedAt < ttl) return false;
      mem.states.set(s, { refreshedAt: v?.refreshedAt ?? new Date(0).toISOString(), nonce: v?.nonce ?? null, claimedAt: now.getTime() });
      return true;
    },
    setState: async (s, st) => { mem.states.set(s, { ...st, claimedAt: mem.states.get(s)?.claimedAt ?? 0 }); },
    addShips: async (list) => list.filter((x) => { const k = `${x.slug}:${x.id}`; if (mem.ships.has(k)) return false; mem.ships.set(k, clone(x)); return true; }),
    ships: async (s, n) => [...mem.ships.values()].filter((x) => x.slug === s).sort((a, b) => b.at.localeCompare(a.at)).slice(0, n).map(clone),
    addDraft: async (d) => { mem.drafts.set(d.id, clone(d)); },
    drafts: async (s, n) => [...mem.drafts.values()].filter((x) => x.slug === s).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, n).map(clone),
    updateDraft: async (id, p) => { const x = mem.drafts.get(id); if (x) Object.assign(x, clone(p)); },
    removeDraft: async (id) => { mem.drafts.delete(id); },
    gpuToday: async (s) => [...mem.drafts.values()].filter((x) => x.slug === s && x.gpu.mode === "live" && Date.parse(x.createdAt) > Date.now() - 86_400_000).length,
  };
}

const ship = (r: Record<string, unknown>): Ship => ({ id: String(r.id), slug: String(r.slug), kind: r.kind as Ship["kind"], repo: (r.repo as string) ?? null, ref: String(r.ref), title: String(r.title), url: String(r.url), at: new Date(r.at as string).toISOString() });
const draft = (r: Record<string, unknown>): Draft => ({
  id: String(r.id), slug: String(r.slug), shipId: String(r.ship_id), headline: String(r.headline), caption: String(r.caption), format: r.format as Draft["format"],
  sourceUrl: String(r.source_url), sourceLabel: String(r.source_label), createdAt: new Date(r.created_at as string).toISOString(), status: r.status === "done" ? "done" : "new", gpu: r.gpu as Draft["gpu"],
});

export function recordStore(): RecordStore | null {
  const h = hubDbHandle();
  if (!h) return process.env.NODE_ENV === "development" ? devRecordStore() : null;
  const { sql, ready } = h;
  return {
    async state(slug) {
      await ready;
      const [r] = await sql`select refreshed_at, nonce from lumeo_hub_record_state where slug = ${slug}`;
      if (!r || Date.parse(r.refreshed_at as string) <= EPOCH) return null;
      return { refreshedAt: new Date(r.refreshed_at as string).toISOString(), nonce: r.nonce == null ? null : Number(r.nonce) };
    },
    async claim(slug, now, ttl) {
      await ready;
      const before = new Date(now.getTime() - ttl).toISOString();
      const rows = await sql`insert into lumeo_hub_record_state (slug, refreshed_at, claimed_at) values (${slug}, to_timestamp(0), ${now.toISOString()})
        on conflict (slug) do update set claimed_at = excluded.claimed_at
        where lumeo_hub_record_state.claimed_at is null or lumeo_hub_record_state.claimed_at < ${before} returning slug`;
      return rows.length > 0;
    },
    async setState(slug, s) { await ready; await sql`update lumeo_hub_record_state set refreshed_at = ${s.refreshedAt}, nonce = ${s.nonce} where slug = ${slug}`; },
    async addShips(list) {
      if (!list.length) return [];
      await ready;
      const rows = await sql`insert into lumeo_hub_ships (id, slug, kind, repo, ref, title, url, at)
        select x.id, x.slug, x.kind, x.repo, x.ref, x.title, x.url, x.at from jsonb_to_recordset(${JSON.stringify(list)}::jsonb)
        as x(id text, slug text, kind text, repo text, ref text, title text, url text, at timestamptz)
        on conflict (slug, id) do nothing returning id`;
      const fresh = new Set(rows.map((r) => String(r.id)));
      return list.filter((s) => fresh.has(s.id));
    },
    async ships(slug, n) { await ready; return (await sql`select * from lumeo_hub_ships where slug = ${slug} order by at desc limit ${n}`).map(ship); },
    async addDraft(d) {
      await ready;
      await sql`insert into lumeo_hub_drafts (id, slug, ship_id, headline, caption, format, source_url, source_label, status, gpu, created_at)
        values (${d.id}, ${d.slug}, ${d.shipId}, ${d.headline}, ${d.caption}, ${d.format}, ${d.sourceUrl}, ${d.sourceLabel}, ${d.status}, ${JSON.stringify(d.gpu)}::jsonb, ${d.createdAt})
        on conflict (id) do nothing`;
    },
    async drafts(slug, n) { await ready; return (await sql`select * from lumeo_hub_drafts where slug = ${slug} order by created_at desc limit ${n}`).map(draft); },
    async updateDraft(id, p) {
      await ready;
      if (p.status) await sql`update lumeo_hub_drafts set status = ${p.status} where id = ${id}`;
      if (p.gpu) await sql`update lumeo_hub_drafts set gpu = ${JSON.stringify(p.gpu)}::jsonb where id = ${id}`;
    },
    async removeDraft(id) { await ready; await sql`delete from lumeo_hub_drafts where id = ${id}`; },
    async gpuToday(slug) {
      await ready;
      const [r] = await sql`select count(*)::int as n from lumeo_hub_drafts where slug = ${slug} and gpu->>'mode' = 'live' and created_at > now() - interval '1 day'`;
      return Number(r?.n ?? 0);
    },
  };
}
