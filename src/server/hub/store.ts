import "server-only";
import { neon } from "@neondatabase/serverless";
import { hashKey, NO_RECORD, underSite, type HubContent } from "@/lib/hub";
import { toMapHub, type MapHub } from "@/lib/map";
import type { RemixRow, RemixStore } from "./remix";
import type { HubStore, StoredHub } from "./service";

type Stores = { hubs: HubStore; remixes: RemixStore };

/**
 * Development only (next dev without DATABASE_URL): Hubs and remixes live in memory, starting with one demo Hub,
 * /b/demo, that takes remixes and whose owner key is DEV_HUB_KEY. Production builds never take this path.
 */
export const DEV_HUB_KEY = "lh_" + "devonlydevonlydevonlydevonlydevonlydevonlyd";
const DEV_LOGO = "data:image/svg+xml;base64," + btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="none" stroke="#FF6B35" stroke-width="12"/><circle cx="50" cy="50" r="12" fill="#F4F1EA"/></svg>');
let mem: { hubs: Map<string, StoredHub>; remixes: Map<string, RemixRow> } | null = null;
async function devMem() {
  if (!mem) {
    const now = new Date().toISOString();
    const demo: StoredHub = {
      slug: "demo", domain: "demo.lumeo.invalid", keyHash: await hashKey(DEV_HUB_KEY), verifiedAt: now, updatedAt: now, name: "Orbit (demo)", tagline: "A demo Hub for local development",
      kit: { name: "Orbit", colors: ["#0B0A0A", "#FF6B35", "#F4F1EA", "#7B3FE4"], useExtra: false, display: "display", body: "text", logo: { src: DEV_LOGO, aspect: 1, name: "orbit.svg" } },
      links: [{ label: "Website", url: "https://lumeo.technology" }], posts: [], remix: true,
      record: { repos: ["vercel/next.js"], deployer: null, hey: null, autopilot: true },
    };
    mem = { hubs: new Map([["demo", demo]]), remixes: new Map() };
  }
  return mem;
}
const clone = <T,>(v: T): T => structuredClone(v);
function devStores(): Stores {
  return {
    hubs: {
      bySlug: async (s) => clone((await devMem()).hubs.get(s) ?? null),
      byDomain: async (site) => clone([...(await devMem()).hubs.values()].find((h) => underSite(h.domain, site)) ?? null),
      save: async (h) => { (await devMem()).hubs.set(h.slug, clone(h)); },
      remove: async (s) => { const m = await devMem(); m.hubs.delete(s); for (const [id, r] of m.remixes) if (r.slug === s) m.remixes.delete(id); },
    },
    remixes: {
      add: async (r) => { (await devMem()).remixes.set(r.id, clone(r)); },
      counts: async (s) => {
        const all = [...(await devMem()).remixes.values()].filter((r) => r.slug === s);
        const day = Date.now() - 86_400_000;
        return { pending: all.filter((r) => r.status === "pending").length, today: all.filter((r) => Date.parse(r.createdAt) > day).length };
      },
      list: async (s, status, limit, withImages) => {
        const rows = [...(await devMem()).remixes.values()].filter((r) => r.slug === s && r.status === status).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        if (status === "approved") rows.reverse();
        return rows.slice(0, limit).map((r) => clone({ ...r, image: withImages ? r.image : null }));
      },
      get: async (id) => clone((await devMem()).remixes.get(id) ?? null),
      approve: async (id) => { const r = (await devMem()).remixes.get(id); if (r) r.status = "approved"; },
      remove: async (id) => { (await devMem()).remixes.delete(id); },
    },
  };
}

/** Hubs and remixes in Neon (db/003_hubs.sql, db/004_hub_remix.sql). Missing tables are created once per instance. */
let ready: Promise<unknown> | null = null;

/** The database and the promise that its Hub tables exist, or null without DATABASE_URL. */
export function hubDbHandle() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return null;
  const sql = neon(url);
  ready ??= (async () => {
    await sql`create table if not exists lumeo_hubs (slug text primary key, domain text not null unique, key_hash text not null, content jsonb not null, verified_at timestamptz not null, updated_at timestamptz not null default now(), created_at timestamptz not null default now())`;
    await sql`create table if not exists lumeo_hub_remix (id text primary key, slug text not null, text text not null, format text not null, credit text not null, tx text, figure text, image text, status text not null, created_at timestamptz not null default now())`;
    await sql`create index if not exists lumeo_hub_remix_slug on lumeo_hub_remix (slug, status, created_at)`;
    await sql`create table if not exists lumeo_hub_ships (id text not null, slug text not null, kind text not null, repo text, ref text not null, title text not null, url text not null, at timestamptz not null, seen_at timestamptz not null default now(), primary key (slug, id))`;
    await sql`create table if not exists lumeo_hub_record_state (slug text primary key, refreshed_at timestamptz not null, claimed_at timestamptz, nonce bigint)`;
    await sql`create table if not exists lumeo_hub_drafts (id text primary key, slug text not null, ship_id text not null, headline text not null, caption text not null, format text not null, source_url text not null, source_label text not null, status text not null, gpu jsonb not null, created_at timestamptz not null default now())`;
  })().catch((e) => { ready = null; throw e; });
  return { sql, ready: ready as Promise<unknown> };
}

export function hubStores(): Stores | null {
  if (!process.env.DATABASE_URL?.trim()) return process.env.NODE_ENV === "development" ? devStores() : null;
  const { sql, ready } = hubDbHandle()!;
  const hub = (r: Record<string, unknown> | undefined): StoredHub | null => {
    if (!r) return null;
    const c: HubContent = { ...(r.content as HubContent) };
    c.remix = c.remix === true;
    c.record = { ...NO_RECORD, ...(c.record ?? {}) };
    return { ...c, slug: String(r.slug), domain: String(r.domain), keyHash: String(r.key_hash), verifiedAt: new Date(r.verified_at as string).toISOString(), updatedAt: new Date(r.updated_at as string).toISOString() };
  };
  const remix = (r: Record<string, unknown> | undefined): RemixRow | null => r ? {
    id: String(r.id), slug: String(r.slug), text: String(r.text), format: r.format as RemixRow["format"], credit: String(r.credit), tx: (r.tx as string) ?? null, figure: (r.figure as string) ?? null,
    image: (r.image as string) ?? null, hasImage: !!r.image || r.has_image === true, status: r.status as RemixRow["status"], createdAt: new Date(r.created_at as string).toISOString(),
  } : null;
  return {
    hubs: {
      async bySlug(slug) { await ready; return hub((await sql`select * from lumeo_hubs where slug = ${slug}`)[0]); },
      async byDomain(site) { await ready; return hub((await sql`select * from lumeo_hubs where domain = ${site} or domain like ${`%.${site}`} order by created_at limit 1`)[0]); },
      async save(h) {
        await ready;
        const content: HubContent = { name: h.name, tagline: h.tagline, kit: h.kit, links: h.links, posts: h.posts, remix: h.remix, record: h.record };
        await sql`insert into lumeo_hubs (slug, domain, key_hash, content, verified_at, updated_at)
          values (${h.slug}, ${h.domain}, ${h.keyHash}, ${JSON.stringify(content)}::jsonb, ${h.verifiedAt}, ${h.updatedAt})
          on conflict (slug) do update set domain = excluded.domain, key_hash = excluded.key_hash, content = excluded.content, verified_at = excluded.verified_at, updated_at = excluded.updated_at`;
      },
      async remove(slug) {
        await ready;
        for (const q of [sql`delete from lumeo_hub_remix where slug = ${slug}`, sql`delete from lumeo_hub_drafts where slug = ${slug}`, sql`delete from lumeo_hub_ships where slug = ${slug}`, sql`delete from lumeo_hub_record_state where slug = ${slug}`]) await q;
        await sql`delete from lumeo_hubs where slug = ${slug}`;
      },
    },
    remixes: {
      async add(r) { await ready; await sql`insert into lumeo_hub_remix (id, slug, text, format, credit, tx, figure, image, status, created_at) values (${r.id}, ${r.slug}, ${r.text}, ${r.format}, ${r.credit}, ${r.tx}, ${r.figure}, ${r.image}, ${r.status}, ${r.createdAt})`; },
      async counts(slug) {
        await ready;
        const [c] = await sql`select count(*) filter (where status = 'pending')::int as pending, count(*) filter (where created_at > now() - interval '1 day')::int as today from lumeo_hub_remix where slug = ${slug}`;
        return { pending: Number(c?.pending ?? 0), today: Number(c?.today ?? 0) };
      },
      async list(slug, status, limit, withImages) {
        await ready;
        const rows = withImages
          ? await sql`select * from lumeo_hub_remix where slug = ${slug} and status = ${status} order by created_at asc limit ${limit}`
          : status === "approved"
            ? await sql`select id, slug, text, format, credit, tx, figure, status, created_at, image is not null as has_image from lumeo_hub_remix where slug = ${slug} and status = 'approved' order by created_at desc limit ${limit}`
            : await sql`select id, slug, text, format, credit, tx, figure, status, created_at, image is not null as has_image from lumeo_hub_remix where slug = ${slug} and status = ${status} order by created_at asc limit ${limit}`;
        return rows.map((r) => remix(r)!);
      },
      async get(id) { await ready; return remix((await sql`select * from lumeo_hub_remix where id = ${id}`)[0]); },
      async approve(id) { await ready; await sql`update lumeo_hub_remix set status = 'approved' where id = ${id}`; },
      async remove(id) { await ready; await sql`delete from lumeo_hub_remix where id = ${id}`; },
    },
  };
}

/** Hubs alone, for routes that need only them. */
export const hubDb = () => hubStores()?.hubs ?? null;

/**
 * Public reads for the map (/map): every Hub without its logo file, oldest first, and one Hub's logo. Plain selects with
 * no table setup, so they never write; null without DATABASE_URL outside development.
 */
export function mapReads(): { list(): Promise<MapHub[]>; logo(slug: string): Promise<string | null> } | null {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    if (process.env.NODE_ENV !== "development") return null;
    return {
      list: async () => [...(await devMem()).hubs.values()].sort((a, b) => a.verifiedAt.localeCompare(b.verifiedAt)).map((h) => toMapHub(h.slug, h.domain, h)),
      logo: async (s) => (await devMem()).hubs.get(s)?.kit.logo.src ?? null,
    };
  }
  const sql = neon(url);
  return {
    // shortcut: one read of up to 1000 Hubs; page it once the map holds more.
    list: async () => (await sql`select slug, domain, content #- '{kit,logo,src}' as content from lumeo_hubs order by verified_at, slug limit 1000`)
      .map((r) => toMapHub(String(r.slug), String(r.domain), r.content as HubContent)),
    logo: async (s) => ((await sql`select content->'kit'->'logo'->>'src' as src from lumeo_hubs where slug = ${s}`)[0]?.src as string | undefined) ?? null,
  };
}

/**
 * Which Hub kit a Telegram chat uses (update 29). Only a SHA-256 of the chat id is stored, never the id. Without
 * DATABASE_URL the choice is kept in memory (dev) or not kept (the sample kit is used).
 */
const devChats = new Map<string, string>();
export function chatKits(): { kitOf(chat: string): Promise<string | null>; setKit(chat: string, slug: string | null): Promise<void> } {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    const keep = process.env.NODE_ENV === "development";
    return {
      kitOf: async (c) => (keep ? devChats.get(await hashKey("tg:" + c)) ?? null : null),
      setKit: async (c, s) => { if (!keep) return; const k = await hashKey("tg:" + c); if (s) devChats.set(k, s); else devChats.delete(k); },
    };
  }
  const sql = neon(url);
  let made: Promise<unknown> | null = null;
  const ensure = () => (made ??= sql`create table if not exists lumeo_tg_chats (chat_hash text primary key, slug text not null, updated_at timestamptz not null default now())`.catch((e) => { made = null; throw e; }));
  return {
    async kitOf(c) { await ensure(); const [r] = await sql`select slug from lumeo_tg_chats where chat_hash = ${await hashKey("tg:" + c)}`; return r ? String(r.slug) : null; },
    async setKit(c, s) {
      await ensure();
      const h = await hashKey("tg:" + c);
      if (s) await sql`insert into lumeo_tg_chats (chat_hash, slug) values (${h}, ${s}) on conflict (chat_hash) do update set slug = excluded.slug, updated_at = now()`;
      else await sql`delete from lumeo_tg_chats where chat_hash = ${h}`;
    },
  };
}
