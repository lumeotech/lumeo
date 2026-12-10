import { signalColor } from "../cards.ts";
import { contrast, hexToRgb, luminance } from "../color.ts";
import type { Kit } from "../kit.ts";
import { measure, mockBackground, translatePath, type Layer, type Layout, type Rect } from "../layout.ts";
import { isRtl } from "../scripts.ts";
import { ASCENT, absRect, fontOf, paintHex, safeOf, textLines, type Doc, type FrameNode, type Node, type TextNode } from "./model.ts";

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
  };
}

export function flattenFrame(d: Doc, kit: Kit, frameId: string, opts: { skip?: Set<string> } = {}): Flat {
  const frame = d.nodes[frameId] as FrameNode; // any node may be flattened (a loose shape on the canvas); frame-only fields are guarded below
  const origin = absRect(d, frameId);
  const palette = kitPalette(kit);
  const layers: Layer[] = [];
  const owners: (string | null)[] = [];
  const push = (x: Layer, owner: string | null) => { layers.push(x); owners.push(owner); };
  const qr = qrColors(kit);

  const visit = (id: string) => {
    const n: Node = d.nodes[id];
    if (!n || n.hidden || opts.skip?.has(id)) return;
    const a = absRect(d, id);
    const r: Rect = { x: a.x - origin.x, y: a.y - origin.y, w: a.w, h: a.h };
    switch (n.type) {
      case "frame":
        if (n.fill) push({ type: "fill", shape: "rect", rect: r, color: paintHex(kit, n.fill), opacity: n.opacity, radius: id === frameId ? 0 : n.radius }, id);
        if (n.scene) for (const x of mockBackground(palette, r.w, r.h, n.seed, n.scene)) push(shift(x, r.x, r.y), id);
        n.children.forEach(visit);
        return;
      case "rect":
      case "ellipse":
        if (n.fade) { push({ type: "gradient", rect: r, color: paintHex(kit, n.fill), dir: n.fade.dir, stops: n.fade.stops.map(([o, a]) => [o, a * n.opacity]) }, id); return; }
        push({ type: "fill", shape: n.type === "ellipse" ? "circle" : "rect", rect: r, color: paintHex(kit, n.fill), opacity: n.opacity, radius: n.type === "rect" ? Math.min(n.radius, r.w / 2, r.h / 2) : 0 }, id);
        return;
      case "image":
        push({ type: "image", rect: r, src: n.src, radius: Math.min(n.radius, r.w / 2, r.h / 2), opacity: n.opacity }, id);
        return;
      case "logo":
        push({ type: "logo", rect: r }, id);
        return;
      case "qr":
        push({ type: "qr", rect: r, data: n.data, dark: qr.dark, light: qr.light }, id);
        return;
      case "text":
        push({ type: "text", block: textBlockOf(kit, n, { x: r.x, y: r.y }) }, id);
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
