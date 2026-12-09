import { barHeights, chartUrl, chartWords, METRIC_LABEL, symbolOf, utcTime, type ChartData } from "../chart.ts";
import { formatById, type FormatId } from "../formats.ts";
import type { Kit } from "../kit.ts";
import { QUIET, qrFor } from "../qr.ts";
import { nextSpot } from "./adapt.ts";
import { autoFixFrame, checkFrame, minTextSize } from "./checks.ts";
import { hasPaint, safeOf, type Doc, type FrameNode, type Node, type TextNode } from "./model.ts";
import { addNode, makeNode, normalize } from "./ops.ts";

/**
 * The onchain chart card (update 22) as a /design frame made of ordinary layers, so it is edited, checked, previewed
 * on X and exported like any frame: the headline with the total as counted, a supporting line with the time window,
 * one bar per block range (kit-colored rectangles), the first and last time under the bars, the block range, and the
 * QR to /chart, where the same blocks are read again in the visitor's browser.
 *
 * Wide formats put the words on the left and the chart on the right; the others stack them.
 */
export const CHART_FORMATS: FormatId[] = ["post-16x9", "square", "story", "link-preview"];

export function chartFrame(d: Doc, kit: Kit, data: ChartData, format: FormatId, at?: { x: number; y: number }): { doc: Doc; id: string } | null {
  const fm = formatById(format);
  if (!fm || !fm.text) return null;
  const words = chartWords(data);
  const url = chartUrl(data.spec);
  const pos = at ?? nextSpot(d);
  const frame = makeNode(kit, { type: "frame", format, name: `${METRIC_LABEL[data.spec.metric]} · ${symbolOf(data.token)}`, fill: "ground", scene: null }, pos.x, pos.y, null) as FrameNode;
  let out = addNode(d, kit, frame);
  const W = frame.w, H = frame.h, u = Math.min(W, H), S = safeOf(frame);
  const minT = minTextSize(frame);
  const wide = W / H >= 1.6;
  const bar: "accent" | "text" = hasPaint(kit, "accent") ? "accent" : "text";

  const add = (n: Node) => { out = addNode(out, kit, n); return n; };
  const text = (t: string, o: { size: number; x: number; y: number; w?: number; font?: TextNode["font"]; weight?: TextNode["weight"]; role?: TextNode["role"]; name: string }) => {
    const n = makeNode(kit, { type: "text", text: t, size: o.size, font: o.font ?? "body", weight: o.weight ?? 500, role: o.role ?? "body", color: "text", w: o.w }, o.x, o.y, frame.id) as TextNode;
    n.name = o.name;
    return add(n) as TextNode;
  };

  // The QR's side is a whole number of modules, as in the engine's proof layouts.
  const module = Math.max(3, Math.round(u / 225));
  const q = (qrFor(url).size + 2 * QUIET) * module;
  const logoW = Math.round(u * 0.085), logoH = logoW / kit.logo.aspect, clear = kit.rules.logoClearSpace * logoH;
  const gap = u * 0.035;

  const col = wide ? S.w * 0.44 : S.w;
  // Words, top left: logo, headline, supporting line, block range. The lower left stays empty: X draws its ALT label
  // (and a profile photo on headers) there.
  let y = S.y + logoH + clear + u * 0.01;
  const head = text(words.headline, { size: Math.round(u * (wide ? 0.09 : 0.075)), x: S.x, y, w: col, font: "display", weight: 800, role: "headline", name: "Headline" });
  y += head.h + u * 0.012;
  const sub = text(words.support, { size: Math.max(minT, Math.round(u * 0.03)), x: S.x, y, w: col, name: "Supporting line" });
  y += sub.h + u * 0.012;
  const src = text(words.source, { size: minT, x: S.x, y, w: col, name: "Source line" });
  y += src.h;

  // The chart: right column when wide, else between the words and the bottom row.
  const cx = wide ? S.x + col + gap * 1.5 : S.x;
  const cw = wide ? S.x + S.w - cx : S.w;
  const top = wide ? S.y + u * 0.02 : y + gap * 1.2;
  const label = minT * 1.3;
  const bottom = S.y + S.h - q - gap - label;
  if (bottom - top < u * 0.1) return null;
  const n = data.buckets.length, bw = cw / (n + 0.3 * (n - 1)), step = bw * 1.3, stub = Math.max(2, u * 0.004);
  const hs = barHeights(data.spec.metric, data.buckets);
  // Bars go under everything else in paint order (they are added first among the chart's layers, behind the words).
  const bars: Node[] = hs.map((h, i) => {
    const bh = Math.max(stub, h * (bottom - top));
    const r = makeNode(kit, { type: "rect", w: bw, h: bh, fill: bar }, cx + i * step, bottom - bh, frame.id);
    return { ...r, name: `Bar ${i + 1}`, radius: Math.min(bw * 0.18, u * 0.008) } as Node;
  });
  const base = { ...makeNode(kit, { type: "rect", w: cw, h: Math.max(2, u * 0.003), fill: "text" }, cx, bottom, frame.id), name: "Baseline", opacity: 0.3 } as Node;
  // Times under the first and last bar.
  text(utcTime(data.time.from), { size: minT, x: cx, y: bottom + u * 0.012, name: "Start time" });
  const end = text(`${utcTime(data.time.to)} UTC`, { size: minT, x: cx, y: bottom + u * 0.012, name: "End time" });
  out = { ...out, nodes: { ...out.nodes, [end.id]: { ...end, x: cx + cw - end.w } } };

  add(makeNode(kit, { type: "logo", w: logoW }, S.x, S.y, frame.id));
  add(makeNode(kit, { type: "qr", data: url, w: q }, S.x + S.w - q, S.y + S.h - q, frame.id));
  // Paint order: bars and baseline at the back of the frame.
  const f0 = out.nodes[frame.id] as FrameNode;
  for (const b of [...bars, base]) out = { ...out, nodes: { ...out.nodes, [b.id]: b } };
  out = { ...out, nodes: { ...out.nodes, [frame.id]: { ...f0, children: [...bars.map((b) => b.id), base.id, ...f0.children] } } };
  out = normalize(out, kit);
  if (!checkFrame(out, kit, frame.id).pass) out = autoFixFrame(out, kit, frame.id);
  return { doc: out, id: frame.id };
}
