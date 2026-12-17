import "server-only";
import { neon } from "@neondatabase/serverless";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { kitFromStored } from "@/lib/design/kits";
import { palette, SAMPLE_KIT } from "@/lib/kit";
import { vary, type PixelInput, type PixelKind } from "@/lib/pixels";
import { parseShader, SHADER_LOOKS } from "@/lib/shader-scene";
import type { Library } from "./service";

/**
 * The library (2026-12-17): pictures holders' tabs draw for Hub brands while no group asks for anything, kept in R2
 * (binding LIBRARY) with one row each in Neon. A brand's Hub page offers them as ready backgrounds; each download is a
 * pick, and the picked looks steer the next library jobs for that brand. Null without storage or the bucket.
 */
type Bucket = {
  put(key: string, value: ArrayBuffer, o?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(key: string): Promise<{ body: ReadableStream; httpMetadata?: { contentType?: string } } | null>;
  delete(key: string): Promise<void>;
};
export type LibraryItem = { id: string; kind: PixelKind; picks: number; at: string };
export type LibraryStore = Library & {
  list(slug: string, n: number): Promise<LibraryItem[]>;
  file(id: string): Promise<{ body: ReadableStream; type: string } | null>;
  pick(id: string): Promise<void>;
};

/** The library slug for Lumeo's own pictures. */
export const LUMEO = "lumeo";
const KINDS: PixelKind[] = ["scene", "desktop", "phone", "banner", "post"];
/** Lumeo's whole palette, with the purple its sample kit leaves out. */
const LUMEO_COLORS = ["#0B0A0A", "#FF6B35", "#F4F1EA", "#7B3FE4"];
/** One logo intro in this many library jobs, for brands whose logo is a file on the site. */
const INTRO_SHARE = 0.15;
const any = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

const EXT: Record<string, string> = { "image/jpeg": "jpg", "video/mp4": "mp4", "video/webm": "webm" };
const bucket = (): Bucket | null => { try { return (getCloudflareContext().env as { LIBRARY?: Bucket }).LIBRARY ?? null; } catch { return null; } };
// A flag, not a shared promise: on Workers a request awaiting a promise another request started can hang for good.
let ready = false;

export function libraryStore(): LibraryStore | null {
  const url = process.env.DATABASE_URL?.trim(), b = bucket();
  if (!url || !b) return null;
  const sql = neon(url, { fetchOptions: { signal: AbortSignal.timeout(10_000) } });
  const go = async () => {
    if (ready) return;
    await sql`create table if not exists lumeo_pixel_library (id text primary key, slug text not null, kind text not null, scene text not null, colors jsonb not null, key text not null, type text not null, wallet text not null, picks int not null default 0, created_at timestamptz not null default now())`;
    await sql`create index if not exists lumeo_pixel_library_slug on lumeo_pixel_library (slug, picks desc, created_at desc)`;
    ready = true;
  };
  return {
    async next(): Promise<PixelInput | null> {
      await go();
      // A brand on the Hub; while the Hub has none, Lumeo's own kit (its pictures show on /pixels).
      const h = (await sql`select slug, content from lumeo_hubs order by random() limit 1`.catch(() => []))[0];
      const c = h ? (h.content as { name: string; kit: Parameters<typeof kitFromStored>[0] }) : null, slug = h ? String(h.slug) : LUMEO;
      const kit = c ? kitFromStored(c.kit) : SAMPLE_KIT, colors = vary(c ? palette(kit) : LUMEO_COLORS);
      // Half the time a look this brand's visitors picked before, at a new seed; otherwise any look.
      const liked = Math.random() < 0.5 ? (await sql`select scene from lumeo_pixel_library where slug = ${slug} and picks > 0 order by picks desc, random() limit 1`)[0] : undefined;
      const scene = `shader:${(liked && parseShader(String(liked.scene))?.look) || any(SHADER_LOOKS)}:${Math.floor(Math.random() * 100)}`;
      // An uploaded logo is a data: URL too big for a job row; only a logo served by the site goes into an intro.
      const logo = kit.logo.src.startsWith("/") ? kit.logo.src : null, kind = logo && Math.random() < INTRO_SHARE ? "intro" : any(KINDS);
      if (kind !== "intro") return { kind, scene, colors, name: c?.name ?? kit.name, logo: null, slug };
      // Half the intros are Gather, over the Pixels look; the rest the chrome one over the scene.
      const gather = Math.random() < 0.5;
      return { kind, scene: gather ? `shader:pixels:${Math.floor(Math.random() * 100)}` : scene, colors, name: c?.name ?? kit.name, logo, slug, intro: gather ? "gather" : "chrome" };
    },
    async save(job, wallet, file) {
      if (!job.input.slug) return false;
      await go();
      const key = `library/${job.input.slug}/${job.id}.${EXT[file.type] ?? "bin"}`;
      await b.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: file.type } });
      await sql`insert into lumeo_pixel_library (id, slug, kind, scene, colors, key, type, wallet) values (${job.id}, ${job.input.slug}, ${job.kind}, ${job.input.scene}, ${JSON.stringify(job.input.colors)}::jsonb, ${key}, ${file.type}, ${wallet}) on conflict (id) do nothing`;
      return true;
    },
    async drop(id) {
      await go();
      const r = (await sql`delete from lumeo_pixel_library where id = ${id} returning key`)[0];
      if (r) await b.delete(String(r.key));
    },
    async list(slug, n) {
      await go();
      return (await sql`select id, kind, picks, created_at from lumeo_pixel_library where slug = ${slug} order by picks desc, created_at desc limit ${n}`)
        .map((r) => ({ id: String(r.id), kind: r.kind as PixelKind, picks: Number(r.picks), at: new Date(r.created_at as string).toISOString() }));
    },
    async file(id) {
      await go();
      const r = (await sql`select key, type from lumeo_pixel_library where id = ${id}`)[0];
      const o = r ? await b.get(String(r.key)) : null;
      return o ? { body: o.body, type: String(r!.type) } : null;
    },
    async pick(id) { await go(); await sql`update lumeo_pixel_library set picks = picks + 1 where id = ${id}`; },
  };
}
