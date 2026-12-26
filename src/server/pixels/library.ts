import "server-only";
import { neon } from "@neondatabase/serverless";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { kitFromStored } from "@/lib/design/kits";
import { palette, SAMPLE_KIT } from "@/lib/kit";
import { vary, type PixelInput, type PixelKind } from "@/lib/pixels";
import { parseShader, SHADER_LOOKS } from "@/lib/shader-scene";
import { d1 } from "@/server/d1";
import { rows } from "@/server/d1/sql";
import type { Library } from "./service";

/**
 * The library (2026-12-17): pictures holders' tabs draw for Hub brands while no group asks for anything, kept in R2
 * (binding LIBRARY) with one row each in D1. A brand's Hub page offers them as ready backgrounds; each download is a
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
const url = () => process.env.DATABASE_URL?.trim();

/** A random brand on the Hub. None while Neon, which holds the Hub, can't be read. */
async function hubBrand(): Promise<{ slug: string; content: { name: string; kit: Parameters<typeof kitFromStored>[0] } } | null> {
  if (!url()) return null;
  const sql = neon(url()!, { fetchOptions: { signal: AbortSignal.timeout(5_000) } });
  const h = (await sql`select slug, content from lumeo_hubs order by random() limit 1`.catch(() => []))[0];
  return h ? { slug: String(h.slug), content: h.content } : null;
}

export function libraryStore(): LibraryStore | null {
  const db = d1(), b = bucket();
  if (!db || !b) return null;
  return {
    async next(): Promise<PixelInput | null> {
      // A brand on the Hub; while there is none, Lumeo's own kit (its pictures show on /pixels).
      const h = await hubBrand(), c = h?.content, slug = h?.slug ?? LUMEO;
      const kit = c ? kitFromStored(c.kit) : SAMPLE_KIT, colors = vary(c ? palette(kit) : LUMEO_COLORS);
      // Half the time a look this brand's visitors picked before, at a new seed; otherwise any look.
      const liked = Math.random() < 0.5 ? (await rows(db, "select scene from pixel_library where slug = ? and picks > 0 order by picks desc, random() limit 1", slug))[0] : undefined;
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
      const key = `library/${job.input.slug}/${job.id}.${EXT[file.type] ?? "bin"}`;
      await b.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: file.type } });
      await rows(db, "insert into pixel_library (id, slug, kind, scene, colors, key, type, wallet, at) values (?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict (id) do nothing", job.id, job.input.slug, job.kind, job.input.scene, JSON.stringify(job.input.colors), key, file.type, wallet, Date.now());
      return true;
    },
    async drop(id) {
      const r = (await rows(db, "delete from pixel_library where id = ? returning key", id))[0];
      if (r) await b.delete(String(r.key));
    },
    async list(slug, n) {
      return (await rows(db, "select id, kind, picks, at from pixel_library where slug = ? order by picks desc, at desc limit ?", slug, n))
        .map((r) => ({ id: String(r.id), kind: r.kind as PixelKind, picks: Number(r.picks), at: new Date(Number(r.at)).toISOString() }));
    },
    async file(id) {
      const r = (await rows(db, "select key, type from pixel_library where id = ?", id))[0];
      const o = r ? await b.get(String(r.key)) : null;
      return o ? { body: o.body, type: String(r!.type) } : null;
    },
    async pick(id) { await rows(db, "update pixel_library set picks = picks + 1 where id = ?", id); },
  };
}
