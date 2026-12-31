import { SWEEP, SYM, type Part } from "@/lib/chirp";
import { layerPath, sidesOf } from "@/lib/tiny";

/** The two pictures of /chirp: the notes on a chart of pitch and time, and the logo as far as it is known. */

export const LEAF = "#C9EFAE", INK = "#10203A", IVORY = "#FFF8E7";
/** One color for each of the four registers, low to high. */
export const TONE = ["#FF4A2B", "#FFB400", "#2E46FF", "#EC1C8D"];
const SWEPT = SWEEP / SYM;
type G = CanvasRenderingContext2D;
export type Note = { byte: number; voice: number; n: number; at: number };

const darker = (hex: string) => { const n = parseInt(hex.slice(1), 16); return `rgb(${[16, 8, 0].map((s) => Math.round(((n >> s) & 255) * 0.76)).join(",")})`; };
const pill = (g: G, x: number, y: number, w: number, h: number) => { g.beginPath(); g.roundRect(x, y, Math.max(0, w), Math.max(0, h), Math.max(0, Math.min(w, h) / 2)); };
/** A bar of hard candy: a crisp shadow, a darker belly, a window of light on its shoulder. */
export function candy(g: G, x: number, y: number, w: number, h: number, color: string, hot = 0): void {
  if (w < 1 || h < 1) return;
  const r = Math.min(w, h);
  g.fillStyle = "rgba(16,32,58,.2)"; pill(g, x + h * 0.05, y + h * 0.17, w, h); g.fill();
  g.save(); pill(g, x, y, w, h); g.clip();
  g.fillStyle = darker(color); g.fillRect(x, y, w, h);
  g.fillStyle = color; pill(g, x - h * 0.04, y - h * 0.2, w + h * 0.08, h); g.fill();
  if (hot > 0) { g.fillStyle = `rgba(255,255,255,${hot})`; g.fillRect(x, y, w, h); }
  g.restore();
  g.fillStyle = "rgba(255,255,255,.78)"; pill(g, x + r * 0.26, y + h * 0.13, Math.max(r * 0.2, w - r * 0.62), h * 0.17); g.fill();
}

/** The canvas at the size it is shown, sharp, cleared. Null while it has no size. */
export function sheet(canvas: HTMLCanvasElement): { g: G; w: number; h: number } | null {
  const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(2, devicePixelRatio || 1), g = canvas.getContext("2d");
  if (!g || !w || !h) return null;
  const W = Math.round(w * dpr), H = Math.round(h * dpr);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  return { g, w, h };
}

/**
 * The notes, sixteen pitches high. The chart is written from left to right again and again and nothing is wiped, so by the
 * end the whole message stands there as one wall of bars. `t` is how many seconds of it have played, or null for all of it.
 */
export function drawChart(canvas: HTMLCanvasElement, notes: Note[], t: number | null, calm: boolean): void {
  const s = sheet(canvas);
  if (!s) return;
  const { g, w, h } = s, ch = h / 16.4, fat = ch * 1.1, per = Math.max(6, Math.min(22, Math.round(w / (ch * 1.75)))), cw = w / (per + 0.75), now = t === null ? Infinity : t / SYM;
  const place = (col: number, voice: number, n: number) => ({ x: ((col % per) + voice * 0.25) * cw + cw * 0.03, y: (15 - n) * ch + ch * 0.05 });
  // Dents where bars will come. Until the notes are known, one of the four in each register.
  g.fillStyle = "rgba(16,32,58,.09)";
  for (let col = 0; col < per; col++) for (let voice = 0; voice < 4; voice++) { const { x, y } = place(col, voice, voice * 4 + ((col * 7 + voice * 5) % 4)); if (!notes.length || (now < per && col >= now)) { pill(g, x, y, cw * 0.94, fat); g.fill(); } }
  if (now < per + 4) {
    const line = (color: string, wide: number, off = 0) => { const k = Math.min(1, now / SWEPT), from = Math.max(0, (now - per) / 4), x0 = fat * 0.6, y0 = h - fat, x1 = SWEPT * cw - fat * 0.4, y1 = fat * 0.8; g.strokeStyle = color; g.lineWidth = wide; g.lineCap = "round"; g.beginPath(); g.moveTo(x0 + (x1 - x0) * from + off, y0 + (y1 - y0) * from + off); g.lineTo(x0 + (x1 - x0) * k + off, y0 + (y1 - y0) * k + off); g.stroke(); };
    if (now > 0) { line(INK, fat * 0.8); line("rgba(255,255,255,.75)", fat * 0.14, -fat * 0.12); }
  }
  // Only the last bar on each spot is seen, so a long message costs no more to draw than a short one.
  const top = new Map<number, Note>();
  for (const note of notes) { const col = note.byte + SWEPT; if (now >= col + note.voice * 0.25) { const at = (col % per) * 16 + note.n; top.delete(at); top.set(at, note); } }
  for (const { byte, voice, n } of top.values()) {
    const col = byte + SWEPT, { x, y } = place(col, voice, n), age = now - col - voice * 0.25, k = calm || age > 4 ? 1 : 1 + 0.3 * (1 - age / 4) ** 2;
    candy(g, x - (cw * 0.94 * (k - 1)) / 2, y - (fat * (k - 1)) / 2, cw * 0.94 * k, fat * k, TONE[voice], calm || age > 3 ? 0 : 0.75 * (1 - age / 3));
  }
}

/** How loud each of the sixteen notes is at the moment, as bars from the left edge. */
export function drawLevels(canvas: HTMLCanvasElement, levels: ArrayLike<number>): void {
  const s = sheet(canvas);
  if (!s) return;
  const { g, w, h } = s, ch = h / 16;
  for (let n = 0; n < 16; n++) candy(g, 0, (15 - n) * ch + ch * 0.12, Math.max(ch * 0.76, w * levels[n]), ch * 0.76, TONE[n >> 2]);
}

/** A logo in a box, whole or as far as it is known: finished shapes are filled, the one being drawn is a line with its pen. */
export function drawLogo(canvas: HTMLCanvasElement, part: Part, done: boolean): void {
  const s = sheet(canvas);
  if (!s || part.logo.w < 2) return;
  const { g, w, h } = s, { logo } = part, pad = 0.04, k = Math.min(w / logo.w, h / logo.h) * (1 - 2 * pad);
  g.translate((w - logo.w * k) / 2, (h - logo.h * k) / 2); g.scale(k, k); g.lineJoin = g.lineCap = "round";
  let left = part.closed;
  const thick = Math.max(logo.w, logo.h) / 22;
  for (const l of logo.layers) {
    const whole = done ? l.shapes : l.shapes.slice(0, left), open = done ? [] : l.shapes.slice(left);
    left = Math.max(0, left - l.shapes.length);
    if (whole.length) { g.fillStyle = l.color; g.fill(new Path2D(layerPath(whole)), "evenodd"); }
    for (const shape of open) {
      const last = shape.at(-1)!, sides = shape.length > 1 ? sidesOf(shape).slice(0, -1) : [];
      g.beginPath(); g.moveTo(shape[0].x, shape[0].y);
      for (const { b, c, d } of sides) if (c && d) g.bezierCurveTo(c.x, c.y, d.x, d.y, b.x, b.y); else g.lineTo(b.x, b.y);
      g.strokeStyle = l.color; g.lineWidth = thick; g.stroke(); g.strokeStyle = "rgba(255,255,255,.8)"; g.lineWidth = thick * 0.2; g.stroke();
      g.fillStyle = INK; g.beginPath(); g.arc(last.x, last.y, thick, 0, 7); g.fill();
      g.fillStyle = "#fff"; g.beginPath(); g.arc(last.x - thick * 0.3, last.y - thick * 0.3, thick * 0.3, 0, 7); g.fill();
    }
  }
}
