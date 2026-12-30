"use client";

import type { Img } from "@/lib/embroider";
import { trace, type Pt } from "@/lib/morph";
import { cutLines, dashOf, PAGE, type PopUp } from "@/lib/popup";

/** The outlines a sheet's print is filled with, and its lines: read off the card once. */
export type Drawing = { fills: Path2D[]; cuts: { run: Pt[]; length: number }[]; folds: PopUp["folds"] };
export function drawingOf(c: PopUp): Drawing {
  const fills = c.layers.map((l, k) => {
    const path = new Path2D();
    for (const loop of trace(l.paper.map((v) => -v), c.w, c.h, 1e-4)) { loop.forEach(([x, y], i) => path[i ? "lineTo" : "moveTo"]((x + 0.5) / c.p, PAGE.h - (y + 0.5) / c.p + l.depth)); path.closePath(); }
    for (const s of c.straps) if (s.layer === k) path.rect(s.x0 + PAGE.w / 2, PAGE.h - (s.at - s.to), s.x1 - s.x0, s.from - s.to);
    return path;
  });
  return { fills, folds: c.folds, cuts: cutLines(c).map((run) => ({ run, length: run.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - run[i - 1][0], p[1] - run[i - 1][1]) : 0), 0) })) };
}

export type Print = {
  paper: string; /** One per layer, front first. */ inks: string[];
  /** The logo's own picture, printed on the front layer when it has several colors or sits on a plate. */
  logo?: Img | null;
  /** Lines on the sheet, and how much of them is drawn, 0 to 1. */
  lines?: { cut: number; fold: number; ink: string; width?: number; /** A white line under every line, so it shows on dark ink. */ halo?: boolean } | null;
  /** How many layers have their color, front first. */
  layers?: number;
};
/** Draws the open sheet, `canvas.width` pixels for PAGE.w mm, its top edge first. */
export function printSheet(canvas: HTMLCanvasElement, c: PopUp, d: Drawing, p: Print): void {
  const x = canvas.getContext("2d")!, k = canvas.width / PAGE.w;
  x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = p.paper; x.fillRect(0, 0, canvas.width, canvas.height); x.setTransform(k, 0, 0, k, 0, 0);
  for (let i = Math.min(d.fills.length, p.layers ?? 9) - 1; i >= 0; i--) { x.fillStyle = p.inks[i % p.inks.length]; x.fill(d.fills[i], "evenodd"); }
  if (p.logo && (p.layers ?? 9) > 0) {
    const pic = document.createElement("canvas"); pic.width = p.logo.w; pic.height = p.logo.h; pic.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(p.logo.rgba), p.logo.w, p.logo.h), 0, 0);
    x.save(); x.clip(d.fills[0], "evenodd"); x.imageSmoothingQuality = "high"; x.drawImage(pic, PAGE.w / 2 - c.logo.w / 2, PAGE.h + c.layers[0].depth - c.logo.y - c.logo.h, c.logo.w, c.logo.h); x.restore();
  }
  if (!p.lines) return;
  const { cut, fold, ink, width = 0.7, halo } = p.lines; x.lineJoin = "round";
  if (halo) { x.strokeStyle = "#FFFFFF"; x.lineWidth = width * 2.4; x.setLineDash([]); x.beginPath(); for (const { run } of d.cuts) run.forEach(([a, b], i) => x[i ? "lineTo" : "moveTo"](a + PAGE.w / 2, PAGE.h - b)); for (const f of d.folds) { x.moveTo(f.x0 + PAGE.w / 2, PAGE.h - f.v); x.lineTo(f.x1 + PAGE.w / 2, PAGE.h - f.v); } x.stroke(); }
  x.strokeStyle = ink; x.lineWidth = width;
  for (const { run, length } of d.cuts) if (cut > 0) { x.setLineDash(cut >= 1 ? [] : [length * cut, 9999]); x.beginPath(); run.forEach(([a, b], i) => x[i ? "lineTo" : "moveTo"](a + PAGE.w / 2, PAGE.h - b)); x.stroke(); }
  for (const f of d.folds) if (fold > 0) { const mid = (f.x0 + f.x1) / 2, half = ((f.x1 - f.x0) / 2) * fold; x.setLineDash(dashOf(f.kind, 2 * half)); x.beginPath(); x.moveTo(mid - half + PAGE.w / 2, PAGE.h - f.v); x.lineTo(mid + half + PAGE.w / 2, PAGE.h - f.v); x.stroke(); }
  x.setLineDash([]);
}
