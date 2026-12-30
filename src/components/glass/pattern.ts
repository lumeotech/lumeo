import { hexToRgb, luminance } from "@/lib/color";
import { LEAD, type Glass, type Pt } from "@/lib/glass";

/**
 * The window taken apart on a white table: every piece of glass with its number, its own light on the table under it,
 * and the same pieces laid back as the pattern they are cut from. `apart` 0 is the window, 1 the pieces over the whole
 * picture; `paper` 0 is glass, 1 the pattern.
 */
export type Laid = { apart: number; paper: number; /** Moves the reflections. */ time?: number; /** How far right of the middle the window lies, in picture widths. */ aside?: number; font?: string };
const rgb = (c: string, a = 1) => { const [r, g, b] = hexToRgb(c); return `rgba(${r},${g},${b},${a})`; };

export function layOut(x: CanvasRenderingContext2D, g: Glass, w: number, h: number, { apart, paper, time = 0, aside = 0, font: face = "Young, Georgia, serif" }: Laid) {
  const top = Math.max(...g.rim.map((p) => p[1])), low = Math.min(...g.rim.map((p) => p[1])), across = Math.max(...g.rim.map((p) => p[0])) * 2, k = Math.min((h * 0.84) / (top - low), (w * 0.9) / across), my = (top + low) / 2, wide = Math.max(0, (w * 0.93) / ((across + 0.25) * k) - 1);
  x.save();
  x.fillStyle = "#F4F5F7"; x.fillRect(0, 0, w, h);
  if (paper > 0) {
    // A cutting mat's grid: every line a centimeter of the real window.
    x.globalAlpha = paper;
    for (const [step, ink] of [[k * 0.05, "#E3E6EB"], [k * 0.25, "#C9CFD8"]] as const) { x.strokeStyle = ink; x.lineWidth = h / 900; x.beginPath(); for (let i = -Math.ceil(w / step); i <= w / step; i++) { x.moveTo(w * (0.5 + aside) + i * step, 0); x.lineTo(w * (0.5 + aside) + i * step, h); } for (let i = -Math.ceil(h / step / 2); i <= h / step / 2; i++) { x.moveTo(0, h / 2 + i * step); x.lineTo(w, h / 2 + i * step); } x.stroke(); }
    x.globalAlpha = 1;
  }
  const put = g.pieces.map((p, i) => {
    const s = Math.sin(i * 12.9898) * 43758.5453, r = s - Math.floor(s), lift = apart * (0.55 + 0.45 * r), X = p.at[0] * (1 + wide * apart), Y = (p.at[1] - my) * (1 + 0.03 * apart);
    return { p, r, lift, cx: w * (0.5 + aside) + X * k, cy: h / 2 - Y * k, turn: apart * (r - 0.5) * 0.62 + Math.sin(time * 1.4 + i) * 0.02 * apart, size: k * (1 + 0.05 * lift - 0.14 * apart) };
  }).sort((a, b) => a.lift - b.lift);
  const path = (loop: number[], at: Pt, size: number) => { x.beginPath(); loop.forEach((v, j) => x[j ? "lineTo" : "moveTo"]((g.points[v][0] - at[0]) * size, (at[1] - g.points[v][1]) * size)); x.closePath(); };
  // The light each piece throws on the table, first: it lies under all of them.
  if (paper < 1) { x.globalCompositeOperation = "multiply"; for (const q of put) if (q.lift > 0.001) { x.save(); x.globalAlpha = (1 - paper) * 0.85; x.translate(q.cx + q.lift * h * 0.045, q.cy + q.lift * h * 0.062); x.rotate(q.turn); path(q.p.loop, q.p.at, q.size); x.fillStyle = q.p.color; x.fill(); x.restore(); } x.globalCompositeOperation = "source-over"; }
  for (const { p, cx, cy, turn, size, r, lift } of put) {
    x.save(); x.translate(cx, cy); x.rotate(turn); path(p.loop, p.at, size); x.lineJoin = "round";
    x.fillStyle = "#FFFFFF"; x.fill();
    x.fillStyle = rgb(p.color, 1 - paper * 0.74); x.fill();
    x.save(); x.clip();
    if (paper < 1) {
      x.globalAlpha = 1 - paper;
      // The ground edge: bright where it looks up to the lamp, deep where it looks away.
      const loop = p.loop, e = size * 0.017;
      for (let i = 0; i < loop.length; i++) { const a = g.points[loop[i]], b = g.points[loop[(i + 1) % loop.length]], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, up = (-dx / l) * Math.cos(turn) * 0.8 - (dy / l) * 0.6; x.strokeStyle = up > 0 ? `rgba(255,255,255,${0.75 * up})` : `rgba(8,10,40,${-0.42 * up})`; x.lineWidth = e * 2; x.beginPath(); x.moveTo((a[0] - p.at[0]) * size, (p.at[1] - a[1]) * size); x.lineTo((b[0] - p.at[0]) * size, (p.at[1] - b[1]) * size); x.stroke(); }
      // Two lamps in the flat face, sliding over it as it turns.
      const slide = (((cx / w) * 1.7 + (cy / h) * 0.9 + turn * 2.4 + r + time * 0.35) % 1) * 2 - 1, far = size * 0.7;
      x.rotate(-0.62 - turn * 0.5); x.fillStyle = "rgba(255,255,255,.34)"; x.fillRect(slide * size * 0.34 - size * 0.05, -far, size * 0.075, far * 2); x.fillStyle = "rgba(255,255,255,.22)"; x.fillRect(slide * size * 0.34 + size * 0.05, -far, size * 0.018, far * 2);
      x.globalAlpha = 1;
    }
    x.restore();
    path(p.loop, p.at, size);
    if (lift < 0.02 || paper > 0) { x.strokeStyle = "#14161C"; x.globalAlpha = Math.max(paper, 1 - lift * 50); x.lineWidth = size * LEAD * (2 - paper * 1.5); x.stroke(); x.globalAlpha = 1; }
    const room = Math.min(p.room * size, k * 0.12), font = Math.max(k * 0.036, room * (p.no > 9 ? 1.02 : 1.2)), light = luminance(hexToRgb(p.color)) < 0.3 && paper < 0.5;
    x.globalAlpha = Math.min(1, Math.max(apart * 4, paper)); x.fillStyle = light ? "#FFFFFF" : "#14161C"; x.font = `${font}px ${face}`; x.textAlign = "center"; x.textBaseline = "alphabetic"; x.fillText(String(p.no), 0, font * 0.36);
    x.restore();
  }
  x.restore();
}
