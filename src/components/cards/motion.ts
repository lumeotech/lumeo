import { createTimeline, stagger } from "animejs";
import type { Layout } from "@/lib/layout";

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

/**
 * Plays a card's entrance with anime.js (update 40), on the SVG LayoutSvg drew: ribbons slide in along their own
 * slant, the logo and words rise in, the figure block wipes in from the left while its number counts up, hairlines
 * draw across, and the QR comes last. Only transforms and opacity move, so the end frame is exactly the planned card.
 * Returns a stop function that puts everything back. Does nothing when the visitor prefers reduced motion.
 */
export function playCard(svg: SVGSVGElement, layout: Layout): () => void {
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return () => {};
  const g = (i: number) => svg.querySelector<SVGGElement>(`g[data-li="${i}"]`);
  const W = layout.width, H = layout.height, u = Math.min(W, H) / 100;
  const tl = createTimeline({ defaults: { ease: "outExpo", duration: 900 } });
  const restore: (() => void)[] = [];
  const ribbons: SVGGElement[] = [], words: SVGGElement[] = [], rules: SVGGElement[] = [];
  let order = 0;
  layout.layers.forEach((x, i) => {
    const el = g(i);
    if (!el) return;
    el.style.transformBox = "fill-box";
    if (x.type === "path" && x.name === "Ribbon") { ribbons.push(el); return; }
    if (x.type === "path" && x.name === "Row rule") { el.style.transformOrigin = "left center"; rules.push(el); return; }
    if (x.type === "fill" && x.rect.w >= W - 1 && x.rect.h >= H - 1) return; // the card's ground stays put
    const at = 260 + order++ * 70;
    if (x.type === "fill") {
      el.style.transformOrigin = "left center";
      tl.add(el, { scaleX: [0, 1], duration: 700, ease: "inOutQuart" }, at);
    } else if (x.type === "logo") {
      el.style.transformOrigin = "center";
      tl.add(el, { opacity: [0, 1], scale: [0.6, 1], duration: 800, ease: "outBack(1.6)" }, 120);
    } else if (x.type === "qr") {
      el.style.transformOrigin = "center";
      tl.add(el, { opacity: [0, 1], scale: [0.85, 1], duration: 600 }, "+=120");
    } else if (x.type === "text" && x.block.role === "headline") {
      const tspan = el.querySelector("tspan");
      const node = tspan?.firstChild;
      const final = x.block.lines[0]?.text ?? "";
      const parts = node && x.block.lines.length === 1 ? figureParts(final) : null;
      tl.add(el, { opacity: [0, 1], translateX: [-u * 2, 0], duration: 500 }, at + 260);
      if (parts && node) {
        const n = { v: 0 };
        restore.push(() => { node.nodeValue = final; });
        // Update the text node React made, not textContent, so React keeps owning it.
        tl.add(n, { v: parts.value, duration: 1300, ease: "outQuart", onUpdate: () => { node.nodeValue = figureAt(parts, n.v); }, onComplete: () => { node.nodeValue = final; } }, at + 260);
      }
    } else if (x.type === "path" || x.type === "image") {
      el.style.transformOrigin = "center";
      tl.add(el, { opacity: [0, 1], scale: [0.92, 1], duration: 600 }, at);
    } else words.push(el);
  });
  // The picture side first: each ribbon slides in along its slant, from beyond the top right.
  if (ribbons.length) {
    // Bands that run on below the frame slide the whole way; bands cut by the frame (a story's top) only a little.
    const long = ribbons.every((el) => { const b = el.getBBox(); return b.y + b.height > H + 10; });
    const d = long ? H * 0.9 : u * 12, a = (22 * Math.PI) / 180;
    tl.add(ribbons, { translateX: [d * Math.sin(a), 0], translateY: [-d * Math.cos(a), 0], opacity: [0, 1], duration: 1200, ease: "outQuint", delay: stagger(90) }, 0);
  }
  if (words.length) tl.add(words, { opacity: [0, 1], translateY: [u * 2.4, 0], duration: 700, delay: stagger(60) }, 300);
  if (rules.length) tl.add(rules, { scaleX: [0, 1], duration: 800, ease: "inOutQuart", delay: stagger(70) }, 700);
  return () => {
    tl.revert();
    restore.forEach((f) => f());
  };
}
