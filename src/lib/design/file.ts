import { CHART_URL } from "../chart.ts";
import { formatById } from "../formats.ts";
import { BG_STYLES, type BgStyle } from "../layout.ts";
import { isAddress, isTxHash } from "../agent.ts";
import { MAX_TEXT } from "../parse.ts";
import { isLang } from "../translate.ts";
import { cleanPlan } from "./timeline.ts";
import { MATERIAL_LOOKS, kindOf, validGpuSrc } from "./materials.ts";
import { MAX_DOTS } from "../holder-mosaic.ts";
import { WEIGHTS, type AutoLayout, type ChainSource, type Doc, type Fade, type MaterialLook, type SizeLink, type Stroke, type Node, type Paint } from "./model.ts";

/**
 * Saving and opening designs. A `.lumeo` file is JSON: the document and, optionally, the kit it was made with (the
 * studio's kit file format). Opening checks every field: unknown node types, colors that are not kit roles, fonts that
 * are not kit faces, broken trees and images that are not data URLs are dropped or refused, so a file cannot carry an
 * off-brand color, a remote image or a script into the editor.
 */

/**
 * 1: every design up to brand materials. 2: a design with a material layer, written as 2 only when it has one, so an
 * editor from before materials refuses it instead of opening it with its materials silently gone. Both open here.
 * 3: the same for a design with a device mockup. 4: the same for a design with a holder mosaic.
 */
export const FILE_VERSION = 4;
export type DesignFile = { lumeoDesign: number; doc: Doc; kit?: unknown };

export const fileVersionOf = (doc: Doc) => { const has = (t: Node["type"]) => Object.values(doc.nodes).some((n) => n.type === t); return has("mosaic") ? 4 : has("device") ? 3 : has("material") ? 2 : 1; };
export const designFile = (doc: Doc, kit?: unknown) => JSON.stringify({ lumeoDesign: fileVersionOf(doc), doc, ...(kit ? { kit } : {}) } satisfies DesignFile);

const PAINTS: Paint[] = ["ground", "accent", "text", "extra"];
const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
const str = (v: unknown, max: number, d: string) => (typeof v === "string" ? v.slice(0, max) : d);
const paint = (v: unknown, d: Paint): Paint => (PAINTS.includes(v as Paint) ? (v as Paint) : d);
const isId = (v: unknown): v is string => typeof v === "string" && /^[\w-]{1,48}$/.test(v);
/** Pictures live in the file as data URLs (PNG, JPEG, WebP, GIF), never as links to other sites. */
export const validImageSrc = (v: unknown): v is string => typeof v === "string" && v.length < 12_000_000 && (/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v) || /^\/materials\/[a-z]+-\d\.webp$/.test(v));
/**
 * A card's chart, rules and badges, and a partner's logo, are SVG pictures. They are only ever painted as an image,
 * where a browser runs no script and loads nothing else, so any inline SVG is safe to keep.
 */
const validSvgSrc = (v: unknown): v is string => typeof v === "string" && v.length < 1_500_000 && /^data:image\/svg\+xml(?:;base64,[A-Za-z0-9+/=]+|;charset=utf-8,[\w%.~!*'()-]+)$/.test(v);
const PROOF = /^https:\/\/lumeo\.technology\/p\/0x[0-9a-f]{64}$/;
const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

function fade(v: unknown): Fade | null {
  const f = v as Fade;
  if (!f || !["x", "y", "r"].includes(f.dir) || !Array.isArray(f.stops) || f.stops.length < 2 || f.stops.length > 8) return null;
  const stops = f.stops.map((s) => [num(s?.[0], 0, 1, 0), num(s?.[1], 0, 1, 0)] as [number, number]);
  return { dir: f.dir, stops };
}

/** An outline in a kit color, 0 to 40 px wide. */
function stroke(v: unknown): Stroke | null {
  const k = v as Stroke;
  if (!k || typeof k !== "object" || !PAINTS.includes(k.paint)) return null;
  const width = num(k.width, 0, 40, 0);
  return width > 0 ? { paint: k.paint, width, opacity: num(k.opacity, 0, 1, 1) } : null;
}

function autoLayout(v: unknown): AutoLayout | null {
  const a = v as AutoLayout;
  if (!a || (a.dir !== "row" && a.dir !== "column")) return null;
  return { dir: a.dir, gap: num(a.gap, 0, 2000, 24), pad: num(a.pad, 0, 2000, 32), align: ["start", "center", "end"].includes(a.align) ? a.align : "start", hug: a.hug === true };
}

function source(v: unknown): ChainSource | undefined {
  const s = v as ChainSource;
  if (!s || !isTxHash(s.tx) || typeof s.figure !== "string" || typeof s.exact !== "string" || !/^\d+(\.\d+)?$/.test(s.exact)) return undefined;
  return { tx: s.tx.toLowerCase(), exact: s.exact, figure: s.figure.slice(0, 40), mustRead: str(s.mustRead, 80, s.figure), block: typeof s.block === "number" ? s.block : null, ...(isAddress(s.token) ? { token: s.token } : {}), kind: s.kind === "proof" ? "proof" : "figure" };
}

/** A sized copy's link to its source (sizes.ts): ids only, at most 2000 layers, boxes as four finite numbers. */
function sizeLink(v: unknown): SizeLink | undefined {
  const l = v as Record<string, unknown>;
  if (!l || typeof l !== "object" || !isId(l.of) || !l.ids || typeof l.ids !== "object" || !l.at || typeof l.at !== "object") return undefined;
  const ids = Object.fromEntries(Object.entries(l.ids as Record<string, unknown>).slice(0, 2000).filter((e): e is [string, string] => isId(e[0]) && isId(e[1])));
  const at = Object.fromEntries(Object.entries(l.at as Record<string, unknown>).slice(0, 2000)
    .filter((e): e is [string, number[]] => isId(e[0]) && Array.isArray(e[1]) && e[1].length === 4 && e[1].every((x) => typeof x === "number" && Number.isFinite(x))));
  return { of: l.of, variant: typeof l.variant === "string" && /^[a-z]{1,16}$/.test(l.variant) ? l.variant : null, ids, at };
}

/** One stored node, checked field by field (also how a template's nodes are read back, update 37). */
export function cleanNode(id: string, v: unknown): Node | null {
  const n = v as Record<string, unknown>;
  if (!n || typeof n !== "object") return null;
  const base = {
    id, name: str(n.name, 80, "Layer"), parent: isId(n.parent) ? n.parent : null,
    x: num(n.x, -1e6, 1e6, 0), y: num(n.y, -1e6, 1e6, 0), w: num(n.w, 1, 20000, 100), h: num(n.h, 1, 20000, 100),
    opacity: num(n.opacity, 0, 1, 1), ...(n.hidden === true ? { hidden: true } : {}), ...(n.locked === true ? { locked: true } : {}),
    ...(typeof n.rotate === "number" && n.rotate ? { rotate: num(n.rotate, -180, 180, 0) } : {}),
    ...(typeof n.shadow === "number" && n.shadow > 0 ? { shadow: num(n.shadow, 0, 1, 0) } : {}),
  };
  const st = stroke(n.stroke), lined = st ? { stroke: st } : {};
  const signal: { signal?: "gain" | "loss" } = n.signal === "gain" || n.signal === "loss" ? { signal: n.signal } : {};
  switch (n.type) {
    case "frame":
      return {
        ...base, type: "frame", format: typeof n.format === "string" && formatById(n.format) ? formatById(n.format)!.id : null,
        fill: n.fill === null ? null : paint(n.fill, "ground"), scene: BG_STYLES.includes(n.scene as BgStyle) ? (n.scene as BgStyle) : null,
        seed: Math.round(num(n.seed, 1, 1e9, 1)), radius: num(n.radius, 0, 5000, 0), layout: autoLayout(n.layout), ...lined,
        children: Array.isArray(n.children) ? n.children.filter(isId) : [],
        ...(typeof n.day === "string" && isDay(n.day) ? { day: n.day } : {}),
        ...(typeof n.sentence === "string" && n.sentence ? { sentence: n.sentence.slice(0, MAX_TEXT) } : {}),
        ...(Array.isArray(n.posts) ? { posts: (n.posts as { lang?: unknown; text?: unknown }[]).filter((p) => isLang(p?.lang) && typeof p.text === "string" && !!p.text.trim()).slice(0, 8).map((p) => ({ lang: p.lang as string, text: (p.text as string).slice(0, 1000) })) } : {}),
        ...(typeof n.alt === "string" && n.alt.trim() ? { alt: n.alt.slice(0, 1000) } : {}),
        ...(sizeLink(n.size) ? { size: sizeLink(n.size) } : {}),
      };
    case "text": {
      const src = source(n.source);
      return {
        ...base, type: "text", text: str(n.text, 2000, "Text"), font: n.font === "body" || n.font === "mono" ? n.font : "display", size: num(n.size, 4, 1000, 48),
        weight: WEIGHTS.includes(n.weight as 400) ? (n.weight as 400) : 700, color: paint(n.color, "text"), align: n.align === "middle" ? "middle" : "start",
        lineHeight: num(n.lineHeight, 0.7, 3, 1.1), letterSpacing: num(n.letterSpacing, -0.2, 1, 0), role: n.role === "body" ? "body" : "headline", ...(n.autoWidth === true ? { autoWidth: true } : {}),
        ...(src ? { source: src } : {}), ...(n.sweep === true ? { sweep: true } : {}), ...signal,
      };
    }
    case "rect":
    case "ellipse": {
      const f = fade(n.fade);
      return { ...base, type: n.type, fill: paint(n.fill, "accent"), radius: num(n.radius, 0, 5000, 0), ...(f ? { fade: f } : {}), ...lined, ...(n.sweep === true ? { sweep: true } : {}), ...signal };
    }
    case "image":
      return validImageSrc(n.src) || validSvgSrc(n.src) ? { ...base, type: "image", src: n.src, radius: num(n.radius, 0, 5000, 0), ...lined } : null;
    case "logo":
      return { ...base, type: "logo" };
    case "qr":
      return typeof n.data === "string" && (PROOF.test(n.data) || CHART_URL.test(n.data)) ? { ...base, type: "qr", data: n.data } : null;
    case "material": {
      const look = n.look as MaterialLook;
      if (!MATERIAL_LOOKS.includes(look) || (look === "gpu" && !validGpuSrc(n.src))) return null;
      const angle = n.angle === "turned" || n.angle === "side" ? n.angle : "front";
      return {
        ...base, type: "material", look, seed: Math.round(num(n.seed, 0, 99, 0)), radius: num(n.radius, 0, 5000, 0),
        ...(kindOf(look) === "logo3d" ? { angle } : {}), ...(look === "gpu" ? { src: n.src as string } : {}),
      };
    }
    case "device":
      return {
        ...base, type: "device", device: n.device === "laptop" || n.device === "browser" ? n.device : "phone", angle: n.angle === "left" || n.angle === "right" ? n.angle : "front",
        finish: n.finish === "satin" ? "satin" : "chrome", paint: paint(n.paint, "text"), src: validImageSrc(n.src) || validSvgSrc(n.src) ? n.src : null,
        fit: n.fit === "fit" ? "fit" : "fill", scroll: num(n.scroll, 0, 1, 0),
      };
    case "mosaic": {
      // Dot centres only (shares of the box): never an address or a balance.
      const cells = Array.isArray(n.cells) ? n.cells.slice(0, MAX_DOTS * 4) : [];
      if (!isAddress(n.token) || cells.length < 2 || cells.length % 2 || !cells.every((c) => typeof c === "number" && c >= 0 && c <= 1)) return null;
      const count = cells.length / 2, filled = Math.round(num(n.filled, 0, count, 0)), you = typeof n.you === "number" ? Math.round(num(n.you, 0, count - 1, 0)) : null;
      return {
        ...base, type: "mosaic", token: (n.token as string).toLowerCase(), symbol: str(n.symbol, 20, ""), shape: n.shape === "word" ? "word" : "logo", word: str(n.word, 24, ""),
        paint: paint(n.paint, "accent"), cells: cells as number[], dot: num(n.dot, 0.0005, 0.25, 0.01), filled, you, mode: n.mode === "recent" ? "recent" : "all",
        capped: n.capped === true, holders: Math.round(num(n.holders, 0, 1e9, filled)), block: Math.round(num(n.block, 0, 1e12, 0)), at: typeof n.at === "string" && !Number.isNaN(Date.parse(n.at)) ? n.at.slice(0, 30) : new Date(0).toISOString(),
      };
    }
    default:
      return null;
  }
}

/** Opens a design file (or a stored document). Returns null when it is not a Lumeo design. Never throws. */
export function parseDesign(text: string): { doc: Doc; kit: unknown } | null {
  let raw: DesignFile;
  try { raw = JSON.parse(text); } catch { return null; }
  if (!raw || typeof raw !== "object" || ![1, 2, 3, FILE_VERSION].includes(raw.lumeoDesign) || !raw.doc || typeof raw.doc !== "object") return null;
  const d = raw.doc as Partial<Doc>;
  const nodes: Record<string, Node> = {};
  for (const [id, v] of Object.entries(d.nodes ?? {}).slice(0, 5000)) {
    if (!isId(id)) continue;
    const n = cleanNode(id, v);
    if (n) nodes[id] = n;
  }
  // Rebuild the tree from the children lists: each node has exactly one parent, no cycles, no dangling ids.
  const seen = new Set<string>();
  const roots = (Array.isArray(d.roots) ? d.roots : []).filter((id): id is string => isId(id) && !!nodes[id]);
  const fixed: Record<string, Node> = {};
  const walk = (id: string, parent: string | null) => {
    if (seen.has(id) || !nodes[id]) return false;
    seen.add(id);
    const n = { ...nodes[id], parent } as Node;
    if (n.type === "frame") n.children = n.children.filter((c) => walk(c, id));
    fixed[id] = n;
    return true;
  };
  const keptRoots = roots.filter((id) => walk(id, null));
  // The video plan is an optional field: an older Lumeo still opens the file and leaves it out. So are its captions
  // (their own version, captions.ts): a file from before them opens without any.
  const video = cleanPlan(d.video, fixed);
  return { doc: { version: 1, name: str(d.name, 80, "Untitled design"), nodes: fixed, roots: keptRoots, ...(video ? { video } : {}) }, kit: raw.kit };
}
