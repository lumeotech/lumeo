import "server-only";
import { neon } from "@neondatabase/serverless";
import { hashKey, type HubContent } from "@/lib/hub";
import type { HubStore, StoredHub } from "./service";

/** Hubs in Neon (db/003_hubs.sql). The table is created once per worker instance if it is missing. */
let ready: Promise<unknown> | null = null;

/**
 * Development only (next dev without DATABASE_URL): Hubs live in memory, starting with one demo Hub, /b/demo, whose
 * owner key is DEV_HUB_KEY. Production builds never take this path.
 */
export const DEV_HUB_KEY = "lh_" + "devonlydevonlydevonlydevonlydevonlydevonlyd";
const DEV_LOGO = "data:image/svg+xml;base64," + btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="none" stroke="#FF6B35" stroke-width="12"/><circle cx="50" cy="50" r="12" fill="#F4F1EA"/></svg>');
let mem: Map<string, StoredHub> | null = null;
async function devRows() {
  if (!mem) {
    const now = new Date().toISOString();
    mem = new Map([["demo", { slug: "demo", domain: "demo.lumeo.invalid", keyHash: await hashKey(DEV_HUB_KEY), verifiedAt: now, updatedAt: now, name: "Orbit (demo)", tagline: "A demo Hub for local development",
      kit: { name: "Orbit", colors: ["#0B0A0A", "#FF6B35", "#F4F1EA", "#7B3FE4"], useExtra: false, display: "display", body: "text", logo: { src: DEV_LOGO, aspect: 1, name: "orbit.svg" } },
      links: [{ label: "Website", url: "https://lumeo.technology" }], posts: [] }]]);
  }
  return mem;
}
function devStore(): HubStore & { ok: true } {
  return {
    ok: true,
    bySlug: async (s) => structuredClone((await devRows()).get(s) ?? null),
    byDomain: async (dm) => structuredClone([...(await devRows()).values()].find((h) => h.domain === dm) ?? null),
    save: async (h) => { (await devRows()).set(h.slug, structuredClone(h)); },
    remove: async (s) => { (await devRows()).delete(s); },
  };
}

export function hubDb(): (HubStore & { ok: true }) | null {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return process.env.NODE_ENV === "development" ? devStore() : null;
  const sql = neon(url);
  ready ??= sql`create table if not exists lumeo_hubs (slug text primary key, domain text not null unique, key_hash text not null, content jsonb not null, verified_at timestamptz not null, updated_at timestamptz not null default now(), created_at timestamptz not null default now())`.catch((e) => { ready = null; throw e; });
  const row = (r: Record<string, unknown> | undefined): StoredHub | null => {
    if (!r) return null;
    const c = r.content as HubContent;
    return { ...c, slug: String(r.slug), domain: String(r.domain), keyHash: String(r.key_hash), verifiedAt: new Date(r.verified_at as string).toISOString(), updatedAt: new Date(r.updated_at as string).toISOString() };
  };
  return {
    ok: true,
    async bySlug(slug) { await ready; return row((await sql`select * from lumeo_hubs where slug = ${slug}`)[0]); },
    async byDomain(domain) { await ready; return row((await sql`select * from lumeo_hubs where domain = ${domain}`)[0]); },
    async save(h) {
      await ready;
      const content: HubContent = { name: h.name, tagline: h.tagline, kit: h.kit, links: h.links, posts: h.posts };
      await sql`insert into lumeo_hubs (slug, domain, key_hash, content, verified_at, updated_at)
        values (${h.slug}, ${h.domain}, ${h.keyHash}, ${JSON.stringify(content)}::jsonb, ${h.verifiedAt}, ${h.updatedAt})
        on conflict (slug) do update set domain = excluded.domain, key_hash = excluded.key_hash, content = excluded.content, verified_at = excluded.verified_at, updated_at = excluded.updated_at`;
    },
    async remove(slug) { await ready; await sql`delete from lumeo_hubs where slug = ${slug}`; },
  };
}
