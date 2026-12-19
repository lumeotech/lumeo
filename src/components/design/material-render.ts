"use client";

import { surfaceSrc } from "@/lib/background";
import { openCast } from "@/lib/cast";
import { isDeviceKey } from "@/lib/design/devices";
import { isMaterialKey, parseMaterialKey, renderSide } from "@/lib/design/materials";
import { openScene, type Scene } from "@/lib/finish";
import type { Layout } from "@/lib/layout";
import { picture } from "@/lib/picture";
import { openShader } from "@/lib/shader-scene";

/**
 * Turns a material key (lib/design/materials.ts) into pixels with the renderers Lumeo already has: shader-scene for
 * the looks, cast for the 3D logo, finish for a GPU picture in the kit's colors. Each picture is drawn once per key
 * and size and kept, so the canvas only copies bitmaps; renders run one at a time, a screen frame apart, so the
 * editor keeps drawing while three new materials come in. What is on the canvas is drawn before the panel's tiles.
 */

type Pic = Promise<HTMLCanvasElement>;
const kept = new Map<string, { side: number; pic: Pic }>();
/** About 100 MB of bitmaps at most; the least recently used go first. */
const BUDGET = 25_000_000;
type Job = { key: string; run: () => Promise<void> };
const jobs: Job[] = [];
let working = false;

const frame = () => new Promise((ok) => requestAnimationFrame(() => ok(null)));

async function work() {
  if (working) return;
  working = true;
  for (let job; (job = jobs.shift()); ) { await frame(); await job.run(); }
  working = false;
}

async function draw(key: string, side: number, logoSrc: string): Promise<HTMLCanvasElement> {
  if (isDeviceKey(key)) return (await import("./device-render")).drawDevice(key, side, logoSrc);
  const m = parseMaterialKey(key);
  if (!m) throw new Error("This material's address is not complete");
  const { palette, spec } = m;
  let scene: Scene;
  if (spec.kind === "shader") scene = openShader(spec.scene, palette, side);
  else if (spec.kind === "logo3d") {
    if (!logoSrc) throw new Error("Add a logo to this kit for the 3D logo");
    scene = await openCast(logoSrc, { src: surfaceSrc(spec.look), look: spec.look, back: spec.back }, palette, side);
  } else scene = await openScene(spec.src, palette);
  try {
    // A big shader render is smoothed by its own size; antialiasing it too would only cost time.
    scene.draw(spec.kind === "logo3d" ? spec.at : 1, side <= 2600);
    const out = document.createElement("canvas");
    out.width = scene.canvas.width; out.height = scene.canvas.height;
    out.getContext("2d")!.drawImage(scene.canvas, 0, 0);
    return out;
  } finally {
    scene.close();
  }
}

/** The picture of a material key at least `need` pixels a side (one already kept that big is reused). `first`: ahead of what waits. */
export function materialPicture(key: string, need: number, logoSrc: string, first = false): Pic {
  const spec = parseMaterialKey(key)?.spec, side = renderSide(spec?.kind ?? "shader", need);
  const hit = kept.get(key);
  if (hit && hit.side >= side) {
    kept.delete(key); kept.set(key, hit);
    const at = first ? jobs.findIndex((j) => j.key === key) : -1;
    if (at > 0) jobs.unshift(...jobs.splice(at, 1));
    return hit.pic;
  }
  // A 3D logo reads its files while it waits, so a slow one does not hold up the others for longer than it must.
  const files = spec?.kind === "logo3d" && logoSrc ? Promise.all([picture(logoSrc), picture(surfaceSrc(spec.look))]) : null;
  files?.catch(() => null);
  const pic: Pic = new Promise((ok, fail) => {
    const job = { key, run: async () => { try { await files; ok(await draw(key, side, logoSrc)); } catch (e) { fail(e); } } };
    if (first) jobs.unshift(job); else jobs.push(job);
  });
  void work();
  kept.set(key, { side, pic });
  pic.catch(() => { if (kept.get(key)?.pic === pic) kept.delete(key); });
  let px = 0;
  for (const [k, v] of [...kept].reverse()) { px += v.side * v.side; if (px > BUDGET && k !== key) kept.delete(k); }
  return pic;
}

const thumbs = new Map<string, Promise<string>>();
/** A small JPEG of a material, for SVG previews (the frame strip, template cards). */
export function materialThumb(key: string, logoSrc: string): Promise<string> {
  let t = thumbs.get(key);
  if (!t) {
    t = materialPicture(key, 512, logoSrc).then((c) => (isDeviceKey(key) ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.85)));
    thumbs.set(key, t);
    t.catch(() => thumbs.delete(key));
    if (thumbs.size > 48) thumbs.delete(thumbs.keys().next().value!);
  }
  return t;
}

/** The pictures a layout's materials need, at their full exported size (`scale` for PNG@2x). */
export async function materialPictures(l: Layout, logoSrc: string, scale = 1): Promise<Map<string, HTMLCanvasElement>> {
  const need = new Map<string, number>();
  for (const x of l.layers) if (x.type === "image" && isMaterialKey(x.src)) need.set(x.src, Math.max(need.get(x.src) ?? 0, Math.max(x.rect.w, x.rect.h) * scale));
  const out = new Map<string, HTMLCanvasElement>();
  for (const [key, n] of need) out.set(key, await materialPicture(key, n, logoSrc));
  return out;
}

/** The layout with every material as a PNG data URL, for the SVG export (which cannot draw a shader). */
export async function inlineMaterials(l: Layout, logoSrc: string): Promise<Layout> {
  const pics = await materialPictures(l, logoSrc, 2);
  if (!pics.size) return l;
  const urls = new Map([...pics].map(([k, c]) => [k, c.toDataURL("image/png")]));
  return { ...l, layers: l.layers.map((x) => (x.type === "image" && urls.has(x.src) ? { ...x, src: urls.get(x.src)! } : x)) };
}
