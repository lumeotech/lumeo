import { signalBlock, signalColor } from "../cards.ts";
import { contrast, hexToRgb, luminance } from "../color.ts";
import type { Kit } from "../kit.ts";
import { measure, mockBackground, translatePath, turnPoint, type Fx, type Layer, type Layout, type PathLayer, type Rect } from "../layout.ts";
import { isRtl } from "../scripts.ts";
import { dotsPath } from "../holder-mosaic.ts";
import { deviceKey } from "./devices.ts";
import { materialKey } from "./materials.ts";
import { ASCENT, absRect, fontOf, paintHex, safeOf, sweepPaints, textLines, type Doc, type FrameNode, type Node, type Stroke, type TextNode } from "./model.ts";

/**
 * A top-level frame as a studio Layout: every visible node becomes a layer in paint order, in the frame's own
 * pixels. The PNG and SVG exports, the short and 3D videos, receipts and the brand checks all work on this one
 * Layout, so what is checked is exactly what is downloaded. `owners[i]` is the node that layer i came from.
 */
export type Flat = { layout: Layout; owners: (string | null)[]; frame: FrameNode };

export const kitPalette = (kit: Kit) => {
  const ground = paintHex(kit, "ground"), accent = paintHex(kit, "accent"), text = paintHex(kit, "text");
  const extra = kit.colors.find((c) => c.role === "extra")?.value;
  return extra ? [ground, accent, text, extra] : [ground, accent, text];
};

/** The QR's two colors: the kit's text and ground pair, dark modules on the lighter of the two. */
export function qrColors(kit: Kit) {
  const text = paintHex(kit, "text"), ground = paintHex(kit, "ground");
  const [light, dark] = luminance(hexToRgb(text)) >= luminance(hexToRgb(ground)) ? [text, ground] : [ground, text];
  return { light, dark, ratio: contrast(light, dark) };
}

export function textBlockOf(kit: Kit, t: TextNode, at: { x: number; y: number }) {
  const lines = textLines(kit, t);
  const x = t.align === "middle" ? at.x + t.w / 2 : at.x;
  // Arabic (update 34): flush right in its box; each line's x is still its estimated left edge.
  const rtl = t.align === "start" && isRtl(t.text);
  const font = fontOf(kit, t.font);
  return {
    ...(rtl ? { dir: "rtl" as const } : {}),
    role: t.source?.kind === "proof" ? ("proof" as const) : t.role === "headline" ? ("headline" as const) : ("support" as const),
    font: fontOf(kit, t.font), weight: t.weight, size: t.size, letterSpacing: t.letterSpacing, color: (t.signal && signalColor(kit, t.signal)) || paintHex(kit, t.color), anchor: t.align, ...(t.signal ? { signal: t.signal } : {}),
    lines: lines.map((text, i) => ({ text, x: rtl ? at.x + t.w - measure(text, t.size, font, t.letterSpacing) : x, y: at.y + t.size * ASCENT + i * t.size * t.lineHeight })),
    box: { x: at.x, y: at.y, w: t.w, h: t.h },
    ...(t.sweep && !t.signal ? { sweep: sweepPaints(kit).map((p) => paintHex(kit, p)) } : {}),
  };
}

type Turn = Fx["rotate"];
/** The darker of the kit's text and ground: shadows stay in the kit. */
export const shadowHex = (kit: Kit) => { const a = paintHex(kit, "text"), b = paintHex(kit, "ground"); return luminance(hexToRgb(a)) <= luminance(hexToRgb(b)) ? a : b; };
/** A node's own turn combined with the one its frames give it (a frame turns its content about the frame's centre). */
const turnOf = (n: Node, r: Rect, inherited: Turn): Turn =>
  n.rotate ? (inherited ? { ...inherited, deg: inherited.deg + n.rotate } : { deg: n.rotate, cx: r.x + r.w / 2, cy: r.y + r.h / 2 }) : inherited;
function fxOf(kit: Kit, n: Node, r: Rect, turn: Turn, opts: { shadow?: boolean; stroke?: Stroke | null } = {}): Fx | undefined {
  const fx: Fx = {};
  if (turn && turn.deg) fx.rotate = turn;
  const s = opts.shadow ? Math.max(0, Math.min(1, n.shadow ?? 0)) : 0;
  if (s > 0) { const blur = Math.max(8, Math.min(160, Math.max(r.w, r.h) * 0.1 * s)); fx.shadow = { color: shadowHex(kit), alpha: 0.3 * s, blur, dy: blur * 0.4 }; }
  if (opts.stroke && opts.stroke.width > 0) fx.stroke = { color: paintHex(kit, opts.stroke.paint), width: opts.stroke.width, opacity: opts.stroke.opacity };
  return Object.keys(fx).length ? fx : undefined;
}

export function flattenFrame(d: Doc, kit: Kit, frameId: string, opts: { skip?: Set<string> } = {}): Flat {
  const frame = d.nodes[frameId] as FrameNode; // any node may be flattened (a loose shape on the canvas); frame-only fields are guarded below
  const origin = absRect(d, frameId);
  const palette = kitPalette(kit);
  const layers: Layer[] = [];
  const owners: (string | null)[] = [];
  const push = (x: Layer, owner: string | null) => { layers.push(x); owners.push(owner); };
  const qr = qrColors(kit);

  const visit = (id: string, inherited: Turn = undefined) => {
    const n: Node = d.nodes[id];
    if (!n || n.hidden || opts.skip?.has(id)) return;
    const a = absRect(d, id);
    const r: Rect = { x: a.x - origin.x, y: a.y - origin.y, w: a.w, h: a.h };
    const root = id === frameId;
    const turn = root ? undefined : turnOf(n, r, inherited);
    const fx = (o?: { shadow?: boolean; stroke?: Stroke | null }) => { const f = fxOf(kit, n, r, turn, o); return f ? { fx: f } : {}; };
    // The logo and the proof QR move with a turning frame but stay upright: the kit file is never redrawn at an angle.
    const upright = (): Rect => { const [cx, cy] = turnPoint(r.x + r.w / 2, r.y + r.h / 2, turn); return { ...r, x: cx - r.w / 2, y: cy - r.h / 2 }; };
    switch (n.type) {
      case "frame":
        if (n.fill) push({ type: "fill", shape: "rect", rect: r, color: paintHex(kit, n.fill), opacity: n.opacity, radius: root ? 0 : n.radius, ...(root ? {} : fx({ shadow: true, stroke: n.stroke })) }, id);
        else if (!root && (n.shadow || n.stroke)) push({ type: "fill", shape: "rect", rect: r, color: paintHex(kit, "ground"), opacity: 0, radius: n.radius, ...fx({ shadow: false, stroke: n.stroke }) }, id);
        // shortcut: a logo pattern scene (from a file) draws its ground only; Design's checks expect one logo layer.
        if (n.scene) for (const x of mockBackground(palette, r.w, r.h, n.seed, n.scene)) if (x.type !== "logo") push(shift(x, r.x, r.y), id);
        n.children.forEach((c) => visit(c, turn));
        return;
      case "rect":
      case "ellipse":
        if (n.fade) { push({ type: "gradient", rect: r, color: paintHex(kit, n.fill), dir: n.fade.dir, stops: n.fade.stops.map(([o, a]) => [o, a * n.opacity]), ...fx() }, id); return; }
        push({
          type: "fill", shape: n.type === "ellipse" ? "circle" : "rect", rect: r, color: (n.signal && signalBlock(kit, n.signal)?.fill) || paintHex(kit, n.fill), opacity: n.opacity, radius: n.type === "rect" ? Math.min(n.radius, r.w / 2, r.h / 2) : 0,
          ...fx({ shadow: true, stroke: n.stroke }), ...(n.sweep ? { sweep: sweepPaints(kit).map((p) => paintHex(kit, p)) } : {}),
        }, id);
        return;
      case "image":
        push({ type: "image", rect: r, src: n.src, radius: Math.min(n.radius, r.w / 2, r.h / 2), opacity: n.opacity, ...fx({ shadow: true, stroke: n.stroke }) }, id);
        return;
      case "material":
        // Drawn as a picture in the kit's colors: its key names the look, the seed and the kit (materials.ts).
        push({ type: "image", rect: r, src: materialKey(n, palette, kit.logo.src), radius: Math.min(n.radius, r.w / 2, r.h / 2), opacity: n.opacity, ...fx({ shadow: true }) }, id);
        return;
      case "device":
        push({ type: "image", rect: r, src: deviceKey(n, paintHex(kit, n.paint), palette, kit.logo.src), radius: 0, opacity: n.opacity, ...fx({ shadow: true }) }, id);
        return;
      case "mosaic": {
        // Empty cells faint in the text color so the shape reads, holders in their paint, the signed-in wallet ringed.
        const path = (name: string, d: string, o: Partial<PathLayer>) => { if (d) push({ type: "path", name, d, rect: r, fill: null, fillOpacity: 1, stroke: null, strokeWidth: 0, opacity: n.opacity, ...o }, id); };
        const you = n.you !== null && n.you < n.filled ? n.you : -1;
        path("Empty cells", dotsPath(n.cells, n.dot, r, n.filled, Infinity), { fill: paintHex(kit, "text"), opacity: n.opacity * 0.16 });
        path("Holders", dotsPath(n.cells, n.dot, r, 0, you < 0 ? n.filled : you) + dotsPath(n.cells, n.dot, r, you + 1, you < 0 ? 0 : n.filled), { fill: paintHex(kit, n.paint) });
        if (you >= 0) path("You", dotsPath(n.cells, n.dot * 1.35, r, you, you + 1), { fill: paintHex(kit, "extra"), stroke: paintHex(kit, "text"), strokeWidth: Math.max(1.5, n.dot * r.w * 0.5) });
        return;
      }
      case "logo":
        push({ type: "logo", rect: upright() }, id);
        return;
      case "qr":
        push({ type: "qr", rect: upright(), data: n.data, dark: qr.dark, light: qr.light }, id);
        return;
      case "text":
        push({ type: "text", block: textBlockOf(kit, n, { x: r.x, y: r.y }), ...fx() }, id);
        return;
    }
  };
  // The root frame's fill and scene, then its children (its own origin is 0,0 in its pixels).
  visit(frameId);

  const safe = frame.type === "frame" ? safeOf(frame) : { x: 0, y: 0, w: frame.w, h: frame.h };
  const firstLogo = layers.find((x) => x.type === "logo");
  const clear = firstLogo?.type === "logo" ? inflate(firstLogo.rect, kit.rules.logoClearSpace * firstLogo.rect.h) : { x: 0, y: 0, w: 0, h: 0 };
  const layout: Layout = {
    id: `design-${frameId}`, variant: "stack", format: (frame.type === "frame" && frame.format) || "post-16x9", width: Math.round(frame.w), height: Math.round(frame.h),
    ground: frame.type === "frame" && frame.fill ? paintHex(kit, frame.fill) : paintHex(kit, "ground"), usesBackground: false, layers, safe, logoClear: clear, checks: [], pass: true,
  };
  return { layout, owners, frame };
}

export const inflate = (r: Rect, d: number): Rect => ({ x: r.x - d, y: r.y - d, w: r.w + 2 * d, h: r.h + 2 * d });

function shift(x: Layer, dx: number, dy: number): Layer {
  if (x.type === "path") return { ...x, d: translatePath(x.d, dx, dy), rect: { ...x.rect, x: x.rect.x + dx, y: x.rect.y + dy } };
  if ("rect" in x) return { ...x, rect: { ...x.rect, x: x.rect.x + dx, y: x.rect.y + dy } } as Layer;
  return x;
}
