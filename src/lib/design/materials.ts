import { LOOKS as CAST_LOOKS } from "../cast.ts";
import type { Rect } from "../layout.ts";
import { SHADER_LOOKS, type ShaderLook } from "../shader-scene.ts";
import { absRect, descendants, newNodeId, overlaps, safeOf, type Doc, type FrameNode, type MaterialAngle, type MaterialLook, type MaterialNode } from "./model.ts";
import { addNode } from "./ops.ts";
import type { Kit } from "../kit.ts";

/**
 * Brand materials as layers of a design: Lumeo's own shader looks, the kit logo cast in 3D, and a GPU node picture,
 * all drawn by the renderers that already make them elsewhere (shader-scene.ts, cast.ts, finish.ts). A material node
 * stores only its look and seed (and a 3D logo's camera, or a GPU picture's address). In a frame it flattens to an
 * image layer whose src is a key, "material:<kit colors>|<address>": the canvas, the PNG and SVG exports and the
 * videos resolve that key to pixels (components/design/material-render.ts). Same key: same picture.
 */

export const MATERIAL_PREFIX = "material:";
export const isMaterialKey = (src: string) => src.startsWith(MATERIAL_PREFIX);

export type CastLook = (typeof CAST_LOOKS)[number];
export type MaterialKind = "shader" | "logo3d" | "gpu";
export const isShaderLook = (l: string): l is ShaderLook => (SHADER_LOOKS as readonly string[]).includes(l);
export const isCastLook = (l: string): l is CastLook => (CAST_LOOKS as readonly string[]).includes(l);
export const kindOf = (look: MaterialLook): MaterialKind => (isShaderLook(look) ? "shader" : look === "gpu" ? "gpu" : "logo3d");
export const MATERIAL_LOOKS: MaterialLook[] = [...SHADER_LOOKS, ...CAST_LOOKS, "gpu"];

/** What the panel offers, in its order. */
export const MATERIALS: { look: MaterialLook; name: string }[] = [
  { look: "silk", name: "Silk" }, { look: "glass", name: "Fluted glass" }, { look: "twist", name: "Twist" }, { look: "orbit", name: "Orbit" },
  { look: "pillars", name: "Pillars" }, { look: "tiles", name: "Tiles" }, { look: "pixels", name: "Pixels" },
  { look: "chrome", name: "Chrome" }, { look: "liquid", name: "Liquid" }, { look: "satin", name: "Satin" }, { look: "holo", name: "Holo" },
  { look: "gpu", name: "GPU scene" },
];
export const materialName = (look: MaterialLook) => MATERIALS.find((m) => m.look === look)?.name ?? "Material";

export const ANGLES: { id: MaterialAngle; name: string }[] = [{ id: "front", name: "Front" }, { id: "turned", name: "Turned" }, { id: "side", name: "Side" }];
/** Where the 3D logo's turn stops: cast.ts draws it at rest at 1 and turned further the lower `at` is. */
export const ANGLE_AT: Record<MaterialAngle, number> = { front: 1, turned: 0.4, side: 0.15 };
/** The scenes a 3D logo floats before and mirrors, picked by its seed. */
const BACKS: ShaderLook[] = ["silk", "glass", "twist", "orbit"];
export const castBack = (seed: number) => `shader:${BACKS[seed % BACKS.length]}:${seed}`;

/** A short stable tag for a logo file: a 3D logo of one kit's logo is never served for another's. */
export function logoTag(src: string): string {
  let h = 2166136261;
  for (let i = 0; i < src.length; i++) h = Math.imul(h ^ src.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

type Look = Pick<MaterialNode, "look" | "seed"> & Partial<Pick<MaterialNode, "angle" | "src">>;

/** What a material is drawn from, without colors: "shader:silk:27", "cast:chrome:turned:27:<logo tag>" or "gpu:<picture>". */
export function materialAddress(n: Look, logoSrc: string): string {
  const seed = Math.max(0, Math.min(99, Math.round(n.seed)));
  if (isShaderLook(n.look)) return `shader:${n.look}:${seed}`;
  if (isCastLook(n.look)) return `cast:${n.look}:${n.angle ?? "front"}:${seed}:${logoTag(logoSrc)}`;
  return `gpu:${n.src ?? ""}`;
}

/** The image layer src of a material in a kit: the kit's colors in role order (ground, accent, text, extra) and the address. */
export const materialKey = (n: Look, palette: string[], logoSrc: string) => `${MATERIAL_PREFIX}${palette.join(",")}|${materialAddress(n, logoSrc)}`;

export type MaterialSpec =
  | { kind: "shader"; scene: string }
  | { kind: "logo3d"; look: CastLook; at: number; back: string }
  | { kind: "gpu"; src: string };

/** Reads a key back into what draws it, or null when it is not a material key. */
export function parseMaterialKey(key: string): { palette: string[]; spec: MaterialSpec } | null {
  if (!isMaterialKey(key)) return null;
  const bar = key.indexOf("|");
  if (bar < 0) return null;
  const palette = key.slice(MATERIAL_PREFIX.length, bar).split(",");
  if (!palette.length || !palette.every((c) => /^#[0-9a-fA-F]{6}$/.test(c))) return null;
  const a = key.slice(bar + 1);
  if (/^shader:\w+:\d{1,2}$/.test(a) && isShaderLook(a.split(":")[1])) return { palette, spec: { kind: "shader", scene: a } };
  const c = /^cast:(\w+):(front|turned|side):(\d{1,2}):\w+$/.exec(a);
  if (c && isCastLook(c[1])) return { palette, spec: { kind: "logo3d", look: c[1], at: ANGLE_AT[c[2] as MaterialAngle], back: castBack(+c[3]) } };
  if (a.startsWith("gpu:") && validGpuSrc(a.slice(4))) return { palette, spec: { kind: "gpu", src: a.slice(4) } };
  return null;
}

/** A GPU picture is the site's own copy of a job's output, or the fallback renderer's picture as a data URL; never a link elsewhere. */
export const validGpuSrc = (v: unknown): v is string =>
  typeof v === "string" && (/^\/api\/compute\/output\?u=[\w%.~!*'()-]{1,2000}$/.test(v) || (v.length < 12_000_000 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v)));

/** A new seed for Shuffle: any other of the hundred. */
export const nextSeed = (seed: number, rand: () => number = Math.random) => (seed + 1 + Math.floor(rand() * 99)) % 100;

/** How many pixels a side a material is rendered at for `need` layout pixels: in steps, so a small resize reuses the picture. */
export function renderSide(look: MaterialLook | MaterialKind, need: number): number {
  const kind = look === "shader" || look === "logo3d" || look === "gpu" ? look : kindOf(look);
  // The 3D logo is one draw call; past 2048 a slow GPU could hold the screen long enough for the browser to drop it.
  const cap = kind === "logo3d" ? 2048 : 4096;
  return Math.min(cap, Math.max(512, Math.ceil(need / 512) * 512));
}
/** The canvas shows materials at most this sharp; exports draw them again at their full size. */
export const PREVIEW_MAX = 1536;

/** The material keys a document needs on the canvas, with the side each is drawn at. */
export function materialNeeds(d: Doc, palette: string[], logoSrc: string): [string, number][] {
  const out = new Map<string, number>();
  for (const n of Object.values(d.nodes)) {
    if (n.type !== "material" || n.hidden) continue;
    const key = materialKey(n, palette, logoSrc), side = renderSide(n.look, Math.min(PREVIEW_MAX, Math.max(n.w, n.h)));
    out.set(key, Math.max(out.get(key) ?? 0, side));
  }
  return [...out];
}

export type Place = "background" | "block";

/** Whether a material fills its frame (a background), so moving it would not uncover anything. */
export const fillsFrame = (r: Rect, frame: Rect) => r.x <= frame.x + 1 && r.y <= frame.y + 1 && r.x + r.w >= frame.x + frame.w - 1 && r.y + r.h >= frame.y + frame.h - 1;

/**
 * Puts a material on a frame: as its background (the full frame, under everything) or as a block: a square in the
 * safe area where it touches none of the frame's words, logo or code (the largest that fits, right side first), drawn
 * under them. When nothing fits it goes on the right and the brand checks say so.
 */
export function addMaterial(d: Doc, kit: Kit, frameId: string, spec: Look, place: Place): { doc: Doc; id: string } {
  const f = d.nodes[frameId] as FrameNode;
  const base = { id: newNodeId(), parent: frameId, opacity: 1, type: "material" as const, look: spec.look, seed: Math.max(0, Math.min(99, Math.round(spec.seed))), radius: 0, name: materialName(spec.look) };
  const extra = { ...(kindOf(spec.look) === "logo3d" ? { angle: spec.angle ?? "front" } : {}), ...(spec.look === "gpu" && spec.src ? { src: spec.src } : {}) };
  let node: MaterialNode, index = 0;
  if (place === "background") node = { ...base, ...extra, x: 0, y: 0, w: f.w, h: f.h };
  else {
    const b = blockSpot(d, frameId);
    node = { ...base, ...extra, ...b.rect, radius: Math.round(b.rect.w * 0.06) };
    index = b.index;
  }
  return { doc: addNode(d, kit, node, index), id: node.id };
}

/**
 * Where a block goes on a frame: a box of the given ratio (w / h) in the safe area that touches none of the frame's
 * words, logo or code (the largest that fits, right side first), and the child index under them. When nothing fits it
 * goes on the right and the brand checks say so.
 */
export function blockSpot(d: Doc, frameId: string, ratio = 1): { rect: Rect; index: number } {
  const f = d.nodes[frameId] as FrameNode;
  const s = safeOf(f), fr = absRect(d, frameId);
  const kept = descendants(d, frameId).filter((c) => ["text", "logo", "qr"].includes(d.nodes[c].type) && !d.nodes[c].hidden)
    .map((c) => { const r = absRect(d, c); return { ...r, x: r.x - fr.x, y: r.y - fr.y }; });
  const box = (k: number) => { const w = Math.round(Math.min(s.w, s.h * ratio) * k); return { w, h: Math.round(w / ratio) }; };
  const spot = (k: number) => {
    const { w, h } = box(k), right = s.x + s.w - w, mid = s.x + (s.w - w) / 2, bottom = s.y + s.h - h, centre = s.y + (s.h - h) / 2;
    return [[right, centre], [right, s.y], [right, bottom], [mid, s.y], [s.x, s.y], [mid, bottom], [s.x, bottom]]
      .map(([x, y]) => ({ x: Math.round(x), y: Math.round(y), w, h })).find((r) => !kept.some((b) => overlaps(b, r)));
  };
  const b0 = box(0.62);
  const rect = spot(0.62) ?? spot(0.45) ?? spot(0.32) ?? { x: Math.round(s.x + s.w - b0.w), y: Math.round(s.y + (s.h - b0.h) / 2), ...b0 };
  const words = f.children.findIndex((c) => ["text", "logo", "qr"].includes(d.nodes[c]?.type));
  return { rect, index: words < 0 ? f.children.length : words };
}
