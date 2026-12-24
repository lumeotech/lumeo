"use client";

import { hexToRgb, rgbToHex, type RGB } from "@/lib/color";
import { BLACK, linesOf, nailAt, THREAD, type Winding } from "@/lib/thread";

const sheet = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return [c, c.getContext("2d")!] as const;
};

/**
 * The board on a plaster wall in low morning sun. The wall, the board and the shadows its nails throw are painted once;
 * thread is laid on top of that and stays; the nails stand over it. `lay` only adds the lines that are new.
 */
export function openStage(W: number, H: number, nails: number, board: string) {
  const [floor, f] = sheet(W, H), [over, o] = sheet(W, H), S = Math.min(W, H) * 0.9, bx = (W - S) / 2, by = (H - S) / 2 - S * 0.008, R = S * 0.9, rx = (W - R) / 2, ry = by + (S - R) / 2, dark = board === BLACK;
  // Plaster, and the window's light across it: two panes with sharp edges.
  f.fillStyle = "#DDD8CF"; f.fillRect(0, 0, W, H);
  const pane = (x: number, w: number, light: string) => { f.fillStyle = light; f.beginPath(); f.moveTo(x, 0); f.lineTo(x + w, 0); f.lineTo(x + w + H * 0.55, H); f.lineTo(x + H * 0.55, H); f.fill(); };
  pane(-H * 0.32, W * 0.46, "#F1EDE4"); pane(-H * 0.32 + W * 0.5, W * 0.3, "#EBE6DC");
  // The board stands off the wall and throws one hard shadow.
  const r = S * 0.012;
  f.fillStyle = "rgba(72,60,44,.3)"; f.beginPath(); f.moveTo(bx + S, by); f.lineTo(bx + S * 1.045, by + S * 0.06); f.lineTo(bx + S * 1.045, by + S * 1.06); f.lineTo(bx + S * 0.045, by + S * 1.06); f.lineTo(bx, by + S); f.fill();
  const g = f.createLinearGradient(bx, by, bx + S, by + S);
  if (dark) { g.addColorStop(0, "#1D1D21"); g.addColorStop(1, "#0E0E10"); } else { g.addColorStop(0, "#FFFFFF"); g.addColorStop(1, "#F6F4F0"); }
  f.fillStyle = g; f.beginPath(); f.roundRect(bx, by, S, S, r); f.fill();
  f.strokeStyle = dark ? "rgba(255,255,255,.16)" : "rgba(80,66,46,.16)"; f.lineWidth = Math.max(1, S / 900); f.stroke();
  const spot = (k: number) => { const p = nailAt(k, nails); return [rx + p.x * R, ry + p.y * R] as const; };
  const head = Math.max(1.2, Math.min(S * 0.0042, (R * Math.PI) / nails * 0.3));
  f.strokeStyle = dark ? "rgba(0,0,0,.75)" : "rgba(66,54,40,.34)"; f.lineWidth = head * 1.1; f.lineCap = "round";
  for (let k = 0; k < nails; k++) { const [x, y] = spot(k); f.beginPath(); f.moveTo(x, y); f.lineTo(x + S * 0.017, y + S * 0.023); f.stroke(); }
  for (let k = 0; k < nails; k++) {
    const [x, y] = spot(k), shine = o.createRadialGradient(x - head * 0.35, y - head * 0.4, 0, x, y, head);
    shine.addColorStop(0, "#FFFFFF"); shine.addColorStop(0.35, "#E4E6EA"); shine.addColorStop(0.75, "#8D929B"); shine.addColorStop(1, "#4A4E57");
    o.fillStyle = shine; o.beginPath(); o.arc(x, y, head, 0, Math.PI * 2); o.fill();
  }
  const width = Math.max(0.55, R * THREAD);
  let laid = 0;
  /** One line of thread: a thin shadow under it, and a twist of lighter and darker fibre from line to line. */
  const line = (ctx: CanvasRenderingContext2D, a: number, b: number, color: string, n: number, part = 1) => {
    const [x0, y0] = spot(a), [p, q] = spot(b), x1 = x0 + (p - x0) * part, y1 = y0 + (q - y0) * part, light = ((n * 7919) % 13) / 13 - 0.5;
    ctx.lineWidth = width; ctx.lineCap = "round";
    ctx.strokeStyle = dark ? "rgba(0,0,0,.3)" : "rgba(40,30,20,.13)"; ctx.beginPath(); ctx.moveTo(x0 + width * 0.5, y0 + width * 0.7); ctx.lineTo(x1 + width * 0.5, y1 + width * 0.7); ctx.stroke();
    ctx.strokeStyle = rgbToHex(hexToRgb(color).map((v) => Math.round(Math.max(0, Math.min(255, v + light * (light > 0 ? 26 : 20))))) as RGB);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  };
  const find = (w: Winding, n: number) => { for (const r of w.runs) { if (n < r.path.length - 1) return { a: r.path[n], b: r.path[n + 1], color: r.color }; n -= r.path.length - 1; } return null; };
  return {
    /** Lays the lines up to the `count`th (part of one at the end, when it is not whole) and paints the lot. */
    paint(ctx: CanvasRenderingContext2D, w: Winding, count = linesOf(w)) {
      for (; laid < Math.floor(count); laid++) { const l = find(w, laid); if (!l) break; line(f, l.a, l.b, l.color, laid); }
      ctx.drawImage(floor, 0, 0);
      const tip = find(w, laid), part = count - Math.floor(count);
      if (tip && part > 0.02) line(ctx, tip.a, tip.b, tip.color, laid, part);
      ctx.drawImage(over, 0, 0);
    },
    close() { floor.width = over.width = 0; },
  };
}
export type Stage = ReturnType<typeof openStage>;

export const VIDEO_SECONDS = 12;
/** How many lines are on the board a share x into the winding: one by one at first, then faster and faster. */
export const laidAt = (x: number, all: number) => all * Math.max(0, Math.min(1, x)) ** 2.3;
