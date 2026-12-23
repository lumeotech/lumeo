import type { LOOKS as CAST_LOOKS } from "../cast.ts";
import { formatById, type FormatId } from "../formats.ts";
import type { ColorRole, FontKey, Kit } from "../kit.ts";
import { measure, wrap, type BgStyle, type Rect } from "../layout.ts";
import type { ShaderLook } from "../shader-scene.ts";
import type { VideoPlan } from "./timeline.ts";

/**
 * Lumeo Design: the document model of the canvas editor (/design). An infinite canvas holds frames; a frame is one
 * visual (a Lumeo format or a free size) and holds text, shapes, images, the kit logo, the proof QR and other frames.
 *
 * The brand is locked by the model itself, not by the UI: a color is a kit role ("ground", "accent", "text",
 * "extra"), never a hex value, and a typeface is the kit's display or body face. So an off-brand color or font cannot
 * be stored, and switching the kit re-colors every design at once. Positions are relative to the parent frame (root
 * nodes are in canvas coordinates). Every function here is pure; the editor keeps documents immutable.
 */

export type Paint = ColorRole;
/** The kit's display and body faces, and mono for labels, tags and URLs (the same JetBrains Mono on every kit). */
export type FontRole = "display" | "body" | "mono";
export type Weight = 400 | 500 | 600 | 700 | 800;
export const WEIGHTS: Weight[] = [400, 500, 600, 700, 800];

/** A figure read from a Robinhood Chain transaction: the text that carries it cannot be retyped. */
export type ChainSource = { tx: string; exact: string; figure: string; mustRead: string; block: number | null; token?: string; kind: "figure" | "proof" };

export type AutoLayout = { dir: "row" | "column"; gap: number; pad: number; align: "start" | "center" | "end"; hug: boolean };

type Base = {
  id: string;
  name: string;
  parent: string | null;
  x: number;
  y: number;
  w: number;
  h: number;
  opacity: number;
  hidden?: boolean;
  locked?: boolean;
  /** Degrees about the node's centre (update 37). A frame turns everything in it, about its own centre. The logo never turns. */
  rotate?: number;
  /** A soft drop shadow, 0 to 1, in the darker of the kit's text and ground (update 37). */
  shadow?: number;
};
/** An outline in a kit color (update 37): chips, cards and window edges. */
export type Stroke = { paint: Paint; width: number; opacity: number };

export type FrameNode = Base & {
  type: "frame";
  /** A Lumeo format (its size, safe area and text limits) or null for a free size. */
  format: FormatId | null;
  fill: Paint | null;
  /** A seeded scene in the kit's colors behind the content (the studio's preview backgrounds). */
  scene: BgStyle | null;
  seed: number;
  radius: number;
  stroke?: Stroke | null;
  layout: AutoLayout | null;
  children: string[];
  /** The day this frame is planned for in the content calendar (YYYY-MM-DD), when it is part of a week. */
  day?: string;
  /** The sentence the layout engine laid this frame out from, so Write can show it and lay it out another way. */
  sentence?: string;
  /** The post that goes out with this frame on its day, one per language (the first is the main one), and its alt text. */
  posts?: { lang: string; text: string }[];
  alt?: string;
  /** A copy made by "Every size" (sizes.ts): its source frame and how its layers map to the source's. */
  size?: SizeLink;
};
/**
 * The link from a sized copy to its source: `ids` maps a copy layer to the source layer it came from, `at` is where
 * the last reflow put each copy layer ([x, y, w, h]), so a layer moved by hand since then can be told apart.
 * `variant` is the engine layout the copy was planned in, or null when it was flowed.
 */
export type SizeLink = { of: string; variant: string | null; ids: Record<string, string>; at: Record<string, number[]> };
export type TextNode = Base & {
  type: "text";
  text: string;
  font: FontRole;
  size: number;
  weight: Weight;
  color: Paint;
  align: "start" | "middle";
  lineHeight: number;
  letterSpacing: number;
  /** headline: counted against the format's character limit. */
  role: "headline" | "body";
  /** The box grows with the words (a text placed with a click); resizing its width turns this off. */
  autoWidth?: boolean;
  source?: ChainSource;
  /** A card's gain or loss figure: drawn in signal green or red, tuned to the kit (update 31). */
  signal?: "gain" | "loss";
  /** The kit's color sweep (accent to extra) across the words instead of one color (update 37), as the ads' last line. */
  sweep?: boolean;
};
/** A fill that fades: one kit color whose opacity changes along x, y or outward (`stops` are [offset, opacity]). */
export type Fade = { dir: "x" | "y" | "r"; stops: [number, number][] };
export type ShapeNode = Base & {
  type: "rect" | "ellipse"; fill: Paint; radius: number; fade?: Fade | null; stroke?: Stroke | null; sweep?: boolean;
  /** A PnL share card's figure block or side chip: solid signal green or red, tuned to the kit (update 40). */
  signal?: "gain" | "loss";
};
export type ImageNode = Base & { type: "image"; src: string; radius: number; stroke?: Stroke | null };
/** The kit logo file, always at the kit's own ratio. */
export type LogoNode = Base & { type: "logo" };
/** The proof QR: opens a proof page; drawn in the kit's text and ground pair. */
export type QrNode = Base & { type: "qr"; data: string };

/**
 * A brand material (materials.ts): a shader look (shader-scene.ts), the kit logo cast in 3D in a finish (cast.ts), or a
 * GPU node picture put in the kit's colors (finish.ts). Stored as its look and seed, never as pixels or hex values, so
 * it is drawn again in whatever kit the design is in. Same look, seed and kit: same picture.
 */
export type MaterialLook = ShaderLook | (typeof CAST_LOOKS)[number] | "gpu";
export type MaterialAngle = "front" | "turned" | "side";
export type MaterialNode = Base & {
  type: "material";
  look: MaterialLook;
  /** 0 to 99: which picture of the look. */
  seed: number;
  /** The 3D logo's camera. */
  angle?: MaterialAngle;
  /** "gpu" only: the picture's address on this site, or the fallback renderer's picture as a data URL. */
  src?: string;
  radius: number;
};

/**
 * A screenshot inside a device (devices.ts): the kind, the angle, the finish, the body's kit color and the picture on its
 * screen. Drawn in 3D in whatever kit the design is in; it always keeps the device's own ratio.
 */
export type DeviceKind = "phone" | "laptop" | "browser";
export type DeviceAngle = "front" | "left" | "right";
export type DeviceNode = Base & {
  type: "device";
  device: DeviceKind;
  angle: DeviceAngle;
  finish: "chrome" | "satin";
  paint: Paint;
  /** The screenshot as a data URL, or null: the screen then shows the kit's logo. */
  src: string | null;
  /** fill covers the screen; fit shows the whole picture. */
  fit: "fill" | "fit";
  /** How far down a tall screenshot is scrolled, 0 to 1. */
  scroll: number;
};

/**
 * A holder mosaic (holder-mosaic.ts): a token's holders as the brand's logo or a word, one dot per wallet. Stores the
 * dot centres in fill order (shares of the box) and how many are filled, never an address or a balance. Filled dots
 * are drawn in `paint`, the rest faint in the kit's text color, and `you` (the signed-in wallet's dot) in the extra color.
 */
export type MosaicNode = Base & {
  type: "mosaic";
  token: string;
  symbol: string;
  shape: "logo" | "word";
  word: string;
  paint: Paint;
  cells: number[];
  /** A dot's radius as a share of the box's width. */
  dot: number;
  filled: number;
  you: number | null;
  /** All current holders, or those active in the last hours read (holder-mosaic-read.ts). */
  mode: "all" | "recent";
  /** More holders than dots: the most recently active are drawn. */
  capped: boolean;
  holders: number;
  /** The block read up to, and when (ISO). */
  block: number;
  at: string;
};

export type Node = FrameNode | TextNode | ShapeNode | ImageNode | LogoNode | QrNode | MaterialNode | DeviceNode | MosaicNode;
export type NodeType = Node["type"];

/** video: how the frames play as a video (lib/design/timeline.ts); absent until someone edits it. */
export type Doc = { version: 1; name: string; nodes: Record<string, Node>; roots: string[]; video?: VideoPlan };

export const emptyDoc = (name = "Untitled design"): Doc => ({ version: 1, name, nodes: {}, roots: [] });

let counter = 0;
export const newNodeId = () => `n${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// ---- tree ------------------------------------------------------------------------------------------------------

export const childrenOf = (d: Doc, id: string | null): string[] => (id === null ? d.roots : (d.nodes[id] as FrameNode | undefined)?.children ?? []);

/** Every node under `id` (not `id` itself), depth first in paint order. */
export function descendants(d: Doc, id: string): string[] {
  const out: string[] = [];
  for (const c of childrenOf(d, id)) out.push(c, ...descendants(d, c));
  return out;
}

export function ancestors(d: Doc, id: string): string[] {
  const out: string[] = [];
  for (let p = d.nodes[id]?.parent ?? null; p; p = d.nodes[p]?.parent ?? null) out.push(p);
  return out;
}

/** The top-level frame a node belongs to (the visual it is part of), or null for a loose node on the canvas. */
export function rootFrameOf(d: Doc, id: string): string | null {
  const chain = [id, ...ancestors(d, id)];
  const top = chain[chain.length - 1];
  return d.nodes[top]?.type === "frame" ? top : null;
}

/** A node's rect in canvas coordinates. */
export function absRect(d: Doc, id: string): Rect {
  const n = d.nodes[id];
  let x = n.x, y = n.y;
  for (const p of ancestors(d, id)) { x += d.nodes[p].x; y += d.nodes[p].y; }
  return { x, y, w: n.w, h: n.h };
}

/** The canvas offset of a node's parent (where its own x/y are measured from). */
export function parentOrigin(d: Doc, id: string): { x: number; y: number } {
  const p = d.nodes[id]?.parent;
  if (!p) return { x: 0, y: 0 };
  const r = absRect(d, p);
  return { x: r.x, y: r.y };
}

export const isHiddenDeep = (d: Doc, id: string) => [id, ...ancestors(d, id)].some((x) => d.nodes[x]?.hidden);
export const isLockedDeep = (d: Doc, id: string) => [id, ...ancestors(d, id)].some((x) => d.nodes[x]?.locked);

// ---- kit -------------------------------------------------------------------------------------------------------

/** The hex value of a kit role; a role the kit lacks falls back to the closest role it has (never a free color). */
export function paintHex(kit: Kit, p: Paint): string {
  const order: Record<Paint, Paint[]> = { ground: ["ground"], accent: ["accent", "extra", "text"], text: ["text", "ground"], extra: ["extra", "accent", "text"] };
  for (const r of order[p]) {
    const c = kit.colors.find((k) => k.role === r);
    if (c) return c.value;
  }
  return kit.colors[0].value;
}

export const hasPaint = (kit: Kit, p: Paint) => kit.colors.some((k) => k.role === p);
export const fontOf = (kit: Kit, f: FontRole): FontKey => (f === "display" ? kit.type.display : f === "mono" ? "mono" : kit.type.text);

/** The kit's color sweep: accent into extra, or accent into text for a three-color kit. */
export const sweepPaints = (kit: Kit): [Paint, Paint] => ["accent", hasPaint(kit, "extra") ? "extra" : "text"];

// ---- text ------------------------------------------------------------------------------------------------------

/** Where the first baseline sits below a text box's top, as a share of the type size. */
export const ASCENT = 0.92;

/** Lines of a text node at its width, as the layout engine measures them (same numbers on canvas, PNG and SVG). */
export function textLines(kit: Kit, t: TextNode): string[] {
  const lines: string[] = [];
  for (const para of t.text.split("\n")) {
    const clean = para.replace(/[ \t]+/g, " ").trim();
    lines.push(...(clean ? wrap(clean, t.size, Math.max(t.size, t.w), fontOf(kit, t.font), t.letterSpacing) : [""]));
  }
  return lines;
}

export const textHeight = (t: TextNode, lines: number) => t.size * (ASCENT + 0.28) + Math.max(0, lines - 1) * t.size * t.lineHeight;

/** The width a text needs on one line per paragraph (for a new text box that hugs its words). */
export function textNaturalWidth(kit: Kit, t: Pick<TextNode, "text" | "size" | "font" | "letterSpacing">) {
  return Math.max(...t.text.split("\n").map((p) => measure(p.trim(), t.size, fontOf(kit, t.font), t.letterSpacing)), t.size);
}

// ---- frames ----------------------------------------------------------------------------------------------------

/** A frame's safe area in its own coordinates: the format's, or 5% inside the edges for a free size. */
export function safeOf(f: FrameNode): Rect {
  const fm = f.format ? formatById(f.format) : null;
  const s = fm?.safe ?? { top: 0.05, right: 0.05, bottom: 0.05, left: 0.05 };
  return { x: f.w * s.left, y: f.h * s.top, w: f.w * (1 - s.left - s.right), h: f.h * (1 - s.top - s.bottom) };
}

export const DEFAULT_SIZE: Record<Exclude<NodeType, "frame">, { w: number; h: number }> = {
  text: { w: 600, h: 80 }, rect: { w: 240, h: 160 }, ellipse: { w: 200, h: 200 }, image: { w: 400, h: 300 }, logo: { w: 120, h: 120 }, qr: { w: 132, h: 132 }, material: { w: 480, h: 480 }, device: { w: 480, h: 480 }, mosaic: { w: 480, h: 480 },
};

export const LABEL: Record<NodeType, string> = { frame: "Frame", text: "Text", rect: "Rectangle", ellipse: "Ellipse", image: "Image", logo: "Logo", qr: "Proof QR", material: "Material", device: "Device", mosaic: "Holder mosaic" };

export const unionRect = (rs: Rect[]): Rect | null => {
  if (!rs.length) return null;
  const x = Math.min(...rs.map((r) => r.x)), y = Math.min(...rs.map((r) => r.y));
  return { x, y, w: Math.max(...rs.map((r) => r.x + r.w)) - x, h: Math.max(...rs.map((r) => r.y + r.h)) - y };
};
export const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
export const insideRect = (a: Rect, b: Rect, tol = 0.5) => a.x >= b.x - tol && a.y >= b.y - tol && a.x + a.w <= b.x + b.w + tol && a.y + a.h <= b.y + b.h + tol;
export const containsPoint = (r: Rect, x: number, y: number) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
