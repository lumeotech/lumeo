"use client";

import { useEffect, useRef } from "react";
import { rulerTicks, type View } from "@/lib/design/view";
import type { Rect } from "@/lib/layout";

/**
 * Rulers along the top and left of the canvas, drawn on two small canvases. They count from the focused frame's corner
 * (or the canvas origin) and shade the selection's extent in the accent, as in other design tools.
 */

const SIZE = 20;
const BG = "#1b1a19", LINE = "rgba(255,255,255,0.09)", TICK = "#5b5752", TEXT = "#8f8a83", BAND = "rgba(255,138,76,0.2)", BAND_TEXT = "#ffb38a";

function draw(c: HTMLCanvasElement, axis: "x" | "y", len: number, v: View, origin: number, band: [number, number] | null) {
  const dpr = window.devicePixelRatio || 1;
  const W = axis === "x" ? len : SIZE, H = axis === "x" ? SIZE : len;
  if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
  const g = c.getContext("2d")!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = BG;
  g.fillRect(0, 0, W, H);
  const off = axis === "x" ? v.x : v.y;
  if (band) {
    const a = band[0] * v.zoom + off, b = band[1] * v.zoom + off;
    g.fillStyle = BAND;
    if (axis === "x") g.fillRect(a, 0, b - a, SIZE); else g.fillRect(0, a, SIZE, b - a);
  }
  const mono = getComputedStyle(document.documentElement).getPropertyValue("--font-jetbrains").trim();
  g.font = `500 11px ${mono ? `${mono}, ` : ""}ui-monospace, monospace`;
  g.textBaseline = "top";
  const ticks = rulerTicks(off, v.zoom, len, origin);
  const step = ticks.length > 1 ? ticks[1].at - ticks[0].at : 100;
  g.strokeStyle = TICK;
  g.lineWidth = 1;
  g.beginPath();
  for (const t of ticks) {
    // Ten minor ticks between labels, the middle one longer.
    for (let k = 1; k < 10; k++) {
      const p = Math.round(t.at + (step * k) / 10) + 0.5, l = k === 5 ? 6 : 3;
      if (axis === "x") { g.moveTo(p, SIZE - l); g.lineTo(p, SIZE); } else { g.moveTo(SIZE - l, p); g.lineTo(SIZE, p); }
    }
    const p = Math.round(t.at) + 0.5;
    if (axis === "x") { g.moveTo(p, 4); g.lineTo(p, SIZE); } else { g.moveTo(4, p); g.lineTo(SIZE, p); }
  }
  g.stroke();
  g.fillStyle = TEXT;
  // Labels the selection's edge labels would cover are left out.
  const edges = band ? band.map((e) => e * v.zoom + off) : [];
  for (const t of ticks) {
    const label = String(t.label), w = g.measureText(label).width;
    if (edges.some((e) => t.at + 3 < e + 34 && t.at + 3 + w > e - 34)) continue;
    if (axis === "x") g.fillText(label, Math.round(t.at) + 3, 3);
    else { g.save(); g.translate(3, Math.round(t.at) - 3); g.rotate(-Math.PI / 2); g.textAlign = "right"; g.fillText(label, 0, 0); g.restore(); }
  }
  // The selection's two edges, labelled in the accent.
  if (band) {
    g.fillStyle = BAND_TEXT;
    for (const e of band) {
      const p = e * v.zoom + off, label = String(Math.round((e - origin) * 100) / 100);
      if (axis === "x") { const w = g.measureText(label).width; g.fillStyle = BG; g.fillRect(p - w / 2 - 3, 2, w + 6, 13); g.fillStyle = BAND_TEXT; g.fillText(label, p - w / 2, 3); }
      else { g.save(); g.translate(3, p); g.rotate(-Math.PI / 2); g.textAlign = "center"; const w = g.measureText(label).width; g.fillStyle = BG; g.fillRect(-w / 2 - 3, -1, w + 6, 13); g.fillStyle = BAND_TEXT; g.fillText(label, 0, 0); g.restore(); }
    }
  }
  g.fillStyle = LINE;
  if (axis === "x") g.fillRect(0, SIZE - 1, W, 1); else g.fillRect(SIZE - 1, 0, 1, H);
}

export default function Rulers({ view, w, h, origin, band }: { view: View; w: number; h: number; origin: { x: number; y: number }; band: Rect | null }) {
  const top = useRef<HTMLCanvasElement>(null), left = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (top.current) draw(top.current, "x", w - SIZE, { ...view, x: view.x - SIZE }, origin.x, band ? [band.x, band.x + band.w] : null);
    if (left.current) draw(left.current, "y", h - SIZE, { ...view, y: view.y - SIZE }, origin.y, band ? [band.y, band.y + band.h] : null);
  }, [view, w, h, origin.x, origin.y, band]);
  return (
    <>
      <canvas ref={top} aria-hidden="true" className="pointer-events-none absolute top-0 right-0 z-10" style={{ left: SIZE, width: Math.max(0, w - SIZE), height: SIZE }} />
      <canvas ref={left} aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 z-10" style={{ top: SIZE, width: SIZE, height: Math.max(0, h - SIZE) }} />
      <div aria-hidden="true" className="pointer-events-none absolute top-0 left-0 z-10 border-r border-b border-white/[0.09] bg-[#1b1a19]" style={{ width: SIZE, height: SIZE }} />
    </>
  );
}
