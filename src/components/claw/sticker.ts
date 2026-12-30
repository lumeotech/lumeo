import type { LogoToy } from "@/lib/claw";
import { contrast } from "@/lib/color";
import type { Dress } from "./stage";

/** The line in one to three rows, at the largest size that fits. */
export function fitText(x: CanvasRenderingContext2D, text: string, font: string, w: number, h: number, most = 3): { rows: string[]; size: number } {
  let best = { rows: [text], size: 0 };
  const words = text.split(" ");
  for (let n = 1; n <= Math.min(most, words.length); n++) {
    const long = text.length / n, rows: string[] = [""];
    for (const v of words) { const i = rows.length - 1; if (rows[i] && rows.length < n && rows[i].length + v.length / 2 > long) rows.push(v); else rows[i] += (rows[i] ? " " : "") + v; }
    x.font = `900 100px ${font}`;
    const size = Math.min((w / Math.max(...rows.map((r) => x.measureText(r).width))) * 100, h / (rows.length * 1.12));
    if (size > best.size) best = { rows, size };
  }
  return best;
}
export function paintLine(x: CanvasRenderingContext2D, text: string, font: string, cx: number, cy: number, w: number, h: number) {
  const { rows, size } = fitText(x, text, font, w, h);
  x.font = `900 ${size}px ${font}`; x.textAlign = "center"; x.textBaseline = "middle";
  rows.forEach((r, i) => x.fillText(r, cx, cy + (i - (rows.length - 1) / 2) * size * 1.12 + size * 0.04));
}

/** The outline is traced in short straight lines: small turns between them are a curve, big ones are real corners. */
function rounded(p: Path2D, l: number[][]) {
  const n = l.length, mid = (i: number) => [(l[i % n][0] + l[(i + 1) % n][0]) / 2, (l[i % n][1] + l[(i + 1) % n][1]) / 2];
  const [x0, y0] = mid(n - 1); p.moveTo(x0, y0);
  for (let i = 0; i < n; i++) {
    const [ax, ay] = l[(i + n - 1) % n], [bx, by] = l[i], [cx, cy] = l[(i + 1) % n], [mx, my] = mid(i);
    const turn = Math.abs(Math.atan2((bx - ax) * (cy - by) - (by - ay) * (cx - bx), (bx - ax) * (cx - bx) + (by - ay) * (cy - by)));
    if (turn < 0.7) p.quadraticCurveTo(bx, by, mx, my); else { p.lineTo(bx, by); p.lineTo(mx, my); }
  }
  p.closePath();
}

/** The prize: the logo as a die-cut sticker on nothing, with its line on a strip across the foot. */
export function sticker(logo: LogoToy, d: Dress, line: string, font: string): HTMLCanvasElement {
  const c = document.createElement("canvas"), S = 1400; c.width = c.height = S;
  const x = c.getContext("2d")!, pts = logo.core.flat(), wide = Math.max(...pts.map((p) => Math.abs(p[0]))), tall = Math.max(...pts.map((p) => Math.abs(p[1]))), k = Math.min(560 / wide, (line ? 440 : 560) / tall), cy = line ? 540 : 700;
  const path = (loops: LogoToy["core"]) => { const p = new Path2D(); for (const l of loops) rounded(p, l.map(([a, b]) => [700 + a * k, cy - b * k])); return p; };
  const strip = () => { x.beginPath(); x.roundRect(170, 1060, 1060, 230, 60); };
  x.lineJoin = "round";
  // One white edge round everything, cast as one shadow.
  const edge = document.createElement("canvas"); edge.width = edge.height = S;
  { const e = edge.getContext("2d")!; e.lineJoin = "round"; e.fillStyle = e.strokeStyle = "#fff"; e.lineWidth = 110; for (const v of [logo.core, ...logo.inks.map((i) => i.loops)]) { e.stroke(path(v)); e.fill(path(v)); } if (line) { e.beginPath(); e.roundRect(170, 1060, 1060, 230, 60); e.lineWidth = 60; e.stroke(); e.fill(); } }
  x.save(); x.shadowColor = "rgba(20,16,40,.35)"; x.shadowBlur = 26; x.shadowOffsetY = 12; x.drawImage(edge, 0, 0); x.restore();
  // A pale logo would vanish on the white edge, so it lies on a dark plate.
  if (logo.inks.some((v) => contrast(v.color, "#ffffff") < 1.3)) { x.strokeStyle = x.fillStyle = d.ink; x.lineWidth = 56; for (const v of [logo.core, ...logo.inks.map((i) => i.loops)]) { x.stroke(path(v)); x.fill(path(v)); } }
  for (const v of logo.inks) { x.fillStyle = v.color; x.fill(path(v.loops), "evenodd"); }
  if (line) { x.fillStyle = d.ink; strip(); x.fill(); x.fillStyle = "#fff"; paintLine(x, line, font, 700, 1175, 960, 180); }
  return c;
}
