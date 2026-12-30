"use client";

import { echoes, type Look, type Puzzle } from "@/lib/jigsaw";
import type { Mark } from "@/lib/logo-mark";
import type { Loop } from "@/lib/morph";

const sheet = (p: Puzzle, px: number) => { const c = document.createElement("canvas"); c.width = p.cols * px; c.height = p.rows * px; const g = c.getContext("2d")!; g.scale(px, px); return [c, g] as const; };
const fill = (g: CanvasRenderingContext2D, loops: Loop[], hex: string) => {
  const path = new Path2D();
  for (const l of loops) { l.forEach(([x, y], i) => { const [u, v] = l[(i + 1) % l.length]; if (i) path.quadraticCurveTo(x, y, (x + u) / 2, (y + v) / 2); else path.moveTo((x + u) / 2, (y + v) / 2); }); path.closePath(); }
  g.fillStyle = hex; g.fill(path, "evenodd");
};

/** The logo inside lines that echo its outline to the border, `px` pixels to a cell. `logo`: its picture, cut out and cropped to what shows. */
export function paintFront(m: Mark, p: Puzzle, look: Omit<Look, "table">, logo: CanvasImageSource, px: number, rings = echoes(m, p, look.step)): HTMLCanvasElement {
  const [c, g] = sheet(p, px), hex = (k: number) => look.rings[k % look.rings.length];
  g.fillStyle = hex(rings.length); g.fillRect(0, 0, p.cols, p.rows);
  rings.forEach((loops, i) => fill(g, loops, hex(rings.length - 1 - i)));
  g.imageSmoothingQuality = "high"; g.drawImage(logo, (p.cols - m.w * p.scale) / 2, (p.rows - m.h * p.scale) / 2, m.w * p.scale, m.h * p.scale);
  return c;
}

/** The message, as large as it fits, broken where the lines come out even. */
export function paintBack(p: Puzzle, message: string, look: Omit<Look, "table">, font: string, px: number): HTMLCanvasElement {
  const [c, g] = sheet(p, px), words = message.split(" "), W = p.cols * 0.84, H = p.rows * 0.76, LINE = 1.04;
  g.fillStyle = look.back; g.fillRect(0, 0, p.cols, p.rows);
  g.font = font.replace("1px", "100px");
  const wide = (s: string) => g.measureText(s).width / 100;
  let best = { size: 0, lines: [message] };
  for (let n = 1; n <= Math.min(words.length, 9); n++) {
    // The narrowest measure that still breaks into n lines.
    let lo = Math.max(...words.map(wide)), hi = wide(message), lines: string[] = [];
    const wrap = (most: number) => words.reduce<string[]>((l, w) => { const last = l.at(-1); if (last !== undefined && wide(`${last} ${w}`) <= most) l[l.length - 1] = `${last} ${w}`; else l.push(w); return l; }, []);
    for (let k = 0; k < 22; k++) { const mid = (lo + hi) / 2; if (wrap(mid).length <= n) hi = mid; else lo = mid; }
    lines = wrap(hi + 1e-6);
    const size = Math.min(W / Math.max(...lines.map(wide)), H / (lines.length * LINE));
    if (size > best.size) best = { size, lines };
  }
  g.fillStyle = look.ink; g.textAlign = "center"; g.textBaseline = "alphabetic";
  g.save(); g.scale(best.size / 100, best.size / 100);
  const k = 100 / best.size;
  best.lines.forEach((l, i) => g.fillText(l, (p.cols / 2) * k, (p.rows / 2) * k + ((i - (best.lines.length - 1) / 2) * LINE + 0.355) * 100));
  g.restore();
  return c;
}

/** The front with its cuts drawn on, for the moment before the real pieces are there. */
export function paintFlat(p: Puzzle, front: HTMLCanvasElement, px: number): HTMLCanvasElement {
  const [c, g] = sheet(p, px), line = new Path2D();
  g.drawImage(front, 0, 0, p.cols, p.rows);
  for (const e of p.edges) if (e.a >= 0 && e.b >= 0) e.flat.forEach(([x, y], i) => (i ? line.lineTo(x, y) : line.moveTo(x, y)));
  g.lineWidth = 0.05; g.strokeStyle = "rgba(255,255,255,.28)"; g.stroke(line); g.lineWidth = 0.022; g.strokeStyle = "rgba(12,6,24,.7)"; g.stroke(line);
  return c;
}
