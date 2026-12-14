import { createTimeline, stagger } from "animejs";
import type { Layout } from "@/lib/layout";
import type { Frame, LayerPose } from "@/lib/motion";
import { drawnText } from "../../lib/scripts.ts";

/** A figure as its sign, number and suffix ("+1,275.5 USDT" → "+", 1275.5, " USDT"), or null when it is not one. */
export function figureParts(s: string): { sign: string; value: number; decimals: number; group: boolean; prefix: string; suffix: string } | null {
  const m = /^([^\d]*?)([+\-−]?)([$€£]?)(\d[\d,]*(?:\.\d+)?)(.*)$/.exec(s.trim());
  if (!m) return null;
  const [, prefix, sign, cur, num, suffix] = m;
  const value = Number(num.replace(/,/g, ""));
  if (!Number.isFinite(value)) return null;
  return { sign, value, decimals: (num.split(".")[1] ?? "").length, group: num.includes(","), prefix: prefix + sign + cur, suffix };
}

/** The figure's text at `v`, in the same shape as the final one. */
export function figureAt(p: NonNullable<ReturnType<typeof figureParts>>, v: number): string {
  const fixed = v.toFixed(p.decimals);
  const [w, d] = fixed.split(".");
  return `${p.prefix}${p.group ? w.replace(/\B(?=(\d{3})+(?!\d))/g, ",") : w}${d ? `.${d}` : ""}${p.suffix}`;
}

const REST: LayerPose = { alpha: 1, dx: 0, dy: 0, scale: 1, wipe: 1 };

/** A card's entrance: one pose per layer (null: it stays put) and the headline's counting text, driven by `tl`. */
export type CardMotion = { tl: ReturnType<typeof createTimeline>; poses: (LayerPose | null)[]; figure: { i: number; text: () => string } | null };

/**
 * A card's entrance as an anime.js timeline (update 40) over plain poses, so the SVG preview and the video draw the
 * same frames: ribbons slide in along their own slant, the logo and words rise in, the figure block wipes in from the
 * left while its number counts up, hairlines draw across, and the QR comes last. Only position, scale, opacity and a
 * left-to-right wipe move, so the end frame is exactly the planned card.
 */
export function cardMotion(layout: Layout, opts: { autoplay: boolean; onUpdate?: () => void }): CardMotion {
  const W = layout.width, H = layout.height, u = Math.min(W, H) / 100;
  const tl = createTimeline({ autoplay: opts.autoplay, defaults: { ease: "outExpo", duration: 900 }, ...(opts.onUpdate ? { onUpdate: opts.onUpdate } : {}) });
  const poses: (LayerPose | null)[] = layout.layers.map(() => null);
  const from = (i: number, p: Partial<LayerPose>) => (poses[i] = { ...REST, ...p });
  const ribbons: LayerPose[] = [], words: LayerPose[] = [], rules: LayerPose[] = [], qrs: LayerPose[] = [];
  let figure: CardMotion["figure"] = null, long = true, order = 0;
  layout.layers.forEach((x, i) => {
    if ("hidden" in x && x.hidden) return;
    if (x.type === "path" && x.name === "Ribbon") {
      // Bands that run on below the frame can slide the whole way; bands cut by the frame (a story's top) only a little.
      if (x.rect.y + x.rect.h <= H + 10) long = false;
      ribbons.push(from(i, { alpha: 0 }));
      return;
    }
    if (x.type === "path" && x.name.startsWith("Tower ")) {
      // The share card's towers rise into place one after another, each tower's faces together.
      const n = Number(x.name.slice(6)) - 1;
      tl.add(from(i, { alpha: 0, dy: u * 5 }), { alpha: [0, 1], dy: [u * 5, 0], duration: 900, ease: "outBack(1.4)" }, 80 + n * 110);
      return;
    }
    if (x.type === "path" && (x.name === "Floor" || x.name === "Dot")) { tl.add(from(i, { alpha: 0 }), { alpha: [0, 1], duration: 900 }, 40); return; }
    if (x.type === "path" && x.name === "Row rule") { rules.push(from(i, { wipe: 0 })); return; }
    if ((x.type === "fill" || x.type === "image") && x.rect.w >= W - 1 && x.rect.h >= H - 1) return; // the card's ground or background picture stays put
    if (x.type === "image" && (x.rect.w >= W - 1 || x.rect.h >= H - 1)) return; // so does the scene beside the words
    if (x.type === "gradient") return;
    const at = 260 + order++ * 70;
    if (x.type === "fill") {
      tl.add(from(i, { wipe: 0 }), { wipe: [0, 1], duration: 700, ease: "inOutQuart" }, at);
    } else if (x.type === "logo") {
      tl.add(from(i, { alpha: 0, scale: 0.6 }), { alpha: [0, 1], scale: [0.6, 1], duration: 800, ease: "outBack(1.6)" }, 120);
    } else if (x.type === "qr") {
      qrs.push(from(i, { alpha: 0, scale: 0.85 }));
    } else if (x.type === "text" && x.block.role === "headline") {
      tl.add(from(i, { alpha: 0, dx: -u * 2 }), { alpha: [0, 1], dx: [-u * 2, 0], duration: 500 }, at + 260);
      const final = x.block.lines[0]?.text ?? "";
      const parts = x.block.lines.length === 1 ? figureParts(final) : null;
      if (parts) {
        const n = { v: 0 };
        figure = { i, text: () => (n.v >= parts.value ? final : figureAt(parts, n.v)) };
        tl.add(n, { v: [0, parts.value], duration: 1300, ease: "outQuart" }, at + 260);
      }
    } else if (x.type === "path" || x.type === "image") {
      tl.add(from(i, { alpha: 0, scale: 0.92 }), { alpha: [0, 1], scale: [0.92, 1], duration: 600 }, at);
    } else words.push(from(i, { alpha: 0, dy: u * 2.4 }));
  });
  if (ribbons.length) {
    // Each ribbon slides in along its 22° slant, from beyond the top right.
    const d = long ? H * 0.9 : u * 12, a = (22 * Math.PI) / 180, sx = d * Math.sin(a), sy = -d * Math.cos(a);
    for (const p of ribbons) { p.dx = sx; p.dy = sy; }
    tl.add(ribbons, { alpha: [0, 1], dx: [sx, 0], dy: [sy, 0], duration: 1200, ease: "outQuint", delay: stagger(90) }, 0);
  }
  if (words.length) tl.add(words, { alpha: [0, 1], dy: [u * 2.4, 0], duration: 700, delay: stagger(60) }, 300);
  if (rules.length) tl.add(rules, { wipe: [0, 1], duration: 800, ease: "inOutQuart", delay: stagger(70) }, 700);
  if (qrs.length) tl.add(qrs, { alpha: [0, 1], scale: [0.85, 1], duration: 600 }, "+=120");
  return { tl, poses, figure };
}

/** The motion's current state as a canvas frame, with a copy of the layout whose headline shows the counting figure. */
export function frameOf(m: CardMotion, l: Layout): { layout: Layout; frame: Frame } {
  const layers = m.poses.map((p) => p ?? REST);
  const lines = l.layers.map((x, i) => (x.type === "text" ? x.block.lines.map(() => layers[i]) : null));
  let layout = l;
  const x = m.figure ? l.layers[m.figure.i] : null;
  if (m.figure && x?.type === "text") {
    const all = [...l.layers];
    all[m.figure.i] = { ...x, block: { ...x.block, lines: [{ ...x.block.lines[0], text: m.figure.text() }] } };
    layout = { ...l, layers: all };
  }
  return { layout, frame: { bg: { scale: 1, dx: 0, dy: 0 }, layers, lines, wipeLayers: true } };
}

/**
 * Plays a card's entrance on the SVG LayoutSvg drew (its layers tagged data-li). Returns a stop function that puts
 * everything back. Does nothing when the visitor prefers reduced motion.
 */
export function playCard(svg: SVGSVGElement, layout: Layout): () => void {
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return () => {};
  const els = layout.layers.map((_, i) => svg.querySelector<SVGGElement>(`g[data-li="${i}"]`));
  let node: ChildNode | null = null;
  const apply = () => {
    m.poses.forEach((p, i) => {
      const el = els[i];
      if (!el || !p) return;
      el.style.opacity = String(p.alpha);
      el.style.transform = `translate(${p.dx}px, ${p.dy}px) scale(${p.scale})`;
      // The same left-to-right wipe the canvas clips to (generous top and bottom, for hairlines).
      el.style.clipPath = p.wipe < 1 ? `inset(-50% ${(1 - p.wipe) * 100}% -50% 0)` : "";
    });
    // Write to the text node React made, not textContent, so React keeps owning it.
    if (m.figure && node) node.nodeValue = drawnText(m.figure.text());
  };
  const m = cardMotion(layout, { autoplay: true, onUpdate: apply });
  if (m.figure) node = els[m.figure.i]?.querySelector("tspan")?.firstChild ?? null;
  const final = node?.nodeValue ?? "";
  for (const el of els) if (el) { el.style.transformBox = "fill-box"; el.style.transformOrigin = "center"; }
  apply();
  return () => {
    m.tl.pause();
    for (const el of els) if (el) { el.style.opacity = el.style.transform = el.style.clipPath = el.style.transformBox = el.style.transformOrigin = ""; }
    if (node) node.nodeValue = final;
  };
}
