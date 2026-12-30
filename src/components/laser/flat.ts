import type { Scan, Wall } from "@/lib/laser";
import { PLACE, PROJECTOR, type Shot, type V3 } from "./views";

/**
 * The street as a plain canvas drawing, up at once while the graphics programs of the real one are built, and all there is
 * where they cannot run. Same camera, same paint and evening light as street.ts, so the real picture can fade in over it.
 */
type RGB3 = [number, number, number];
const SUNLIT: RGB3 = [2.2, 0.495, 0.066], SHADE: RGB3 = [0.053, 0.123, 0.14];
const mul = (a: RGB3, b: RGB3 | number): RGB3 => a.map((v, i) => v * (typeof b === "number" ? b : b[i])) as RGB3, add = (a: RGB3, b: RGB3): RGB3 => a.map((v, i) => v + b[i]) as RGB3;
const byte = (v: number) => { const c = 1 - Math.exp(-v * 1.35); return Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)); };
const paint = (c: RGB3, a = 1) => `rgba(${c.map(byte).join()},${a})`;
const hash = (x: number, y: number) => { const v = Math.fround(Math.fround(Math.sin(Math.fround(x * 127.1 + y * 311.7))) * 43758.5453); return v - Math.floor(v); };
const near = (v: number, lo: number, hi: number) => { const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo))); return t * t * (3 - 2 * t); };

function sky(d: V3): RGB3 {
  const h = Math.max(d[1], 0), w = Math.max(0, 0.5 - 0.5 * d[0]) ** 1.5, k = near(h, 0, 0.6), e = Math.exp(-h * (15 - 8 * w)) * (0.12 + 0.9 * w), y = h * 9 + d[0] * 1.3, f = y - Math.floor(y);
  const blade = y >= 1 && y <= 4 ? 0.22 * w * near(f, 0, 0.02) * (1 - near(f, 0.02, 0.34)) * (1 - near(h, 0.1, 0.7)) : 0;
  return ([[0.008, 0.002, 0.95, 0.5], [0.115, 0.024, 0.27, 0.15], [0.145, 0.04, 0.05, 0.03]] as const).map(([a, b, c, cloud]) => (a + (b - a) * k) * (1 - e) + c * e + blade * cloud) as RGB3;
}

type Look = Pick<Shot, "view" | "projector">;
/** Where a place in the street falls on a picture W by H. The camera looks straight ahead, so what faces it stays a rectangle. */
const lensOf = ({ view: { eye, lens, shift } }: Look, W: number, H: number) => (x: number, y: number, z: number): [number, number] => {
  const far = Math.max(0.5, eye[2] - z); return [W / 2 + ((lens * (x - eye[0])) / far - shift[0]) * (H / 2), H / 2 - ((lens * (y - eye[1])) / far - shift[1]) * (H / 2)];
};

function streetOf(wall: Wall, look: Look, W: number, H: number): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d")!, at = lensOf(look, W, H), { eye, lens, shift } = look.view, horizon = at(0, 0, -4000)[1];
  let flip = 1; // -1 draws everything upside down, for the wet ground
  const shape = (color: string, ...p: V3[]) => { g.fillStyle = color; g.beginPath(); p.forEach((v) => g.lineTo(...at(v[0], v[1] * flip, v[2]))); g.fill(); };
  const front = (x0: number, y0: number, x1: number, y1: number, z: number, color: string) => shape(color, [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]);
  const floor = (x0: number, x1: number, z0: number, z1: number, y: number, color: string) => shape(color, [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]);

  const small = document.createElement("canvas"); small.width = 240; small.height = 135;
  const s = small.getContext("2d")!, img = s.createImageData(240, 135);
  for (let j = 0; j < 135; j++) for (let i = 0; i < 240; i++) { const d = [((i + 0.5) / 120 - 1) * (W / H) + shift[0], 1 - (j + 0.5) / 67.5 + shift[1], -lens], l = Math.hypot(...d); img.data.set([...sky(d.map((v) => v / l) as V3).map(byte), 255], (j * 240 + i) * 4); }
  s.putImageData(img, 0, 0);

  const house = (x0: number, x1: number, h: number, z: number) => {
    front(x0, 0, x1, h, z, paint(mul(SHADE, 0.12))); if ((x1 - x0) * lens * H < 8 * (eye[2] - z)) return;
    for (let i = Math.floor(x0 / 4.2); i * 4.2 < x1; i++) for (let j = 0; j * 6 < h; j++) {
      const a = Math.max(x0, (i + 0.14) * 4.2), b = Math.min(x1, (i + 0.86) * 4.2), top = Math.min(h, (j + 0.84) * 6); if (b <= a || top <= (j + 0.16) * 6) continue;
      front(a, (j + 0.16) * 6, b, top, z, paint(mul(hash(i + 7.3, j + 7.3) < 0.15 ? mul([1, 0.3, 0.05], 0.2 + 0.8 * hash(i + 1.7, j + 1.7)) : [0.006, 0.045, 0.055], 0.8)));
    }
  };
  const concrete: RGB3 = [0.3, 0.29, 0.275], day = (a: RGB3, sun: number) => paint(mul(a, add(mul(SUNLIT, sun), SHADE)));
  const scene = () => {
    for (const [x, h, z, w] of [[-70, 104, -330, 24], [24, 66, -330, 17], [250, 60, -260, 17], [-150, 70, -230, 24], [176, 92, -210, 24], [66, 40, -190, 17], [118, 58, -150, 17]]) house(x - w, x + w, h, z + 16);
    for (let j = -9; j < 14; j++) house((j + 0.5) * 27 - 13.4, (j + 0.5) * 27 + 13.4, 12 + 24 * hash(j, 3.1), -106 - 9 * hash(j, 8));
    if (wall === "tower") {
      front(-30.5, 0, -26, 124, -6, paint(mul(mul(concrete, SHADE), 0.55)));
      for (let y = 6; y < 124; y += 12) front(-28.9, y - 0.7, -26, y + 0.7, -1, day(concrete, 0.25));
      const bays = (sun: number) => {
        for (let i = -3; i < 3; i++) for (let j = 0; j < 13; j++) front(i * 8.667, Math.max(0, j * 10 - 5), (i + 1) * 8.667, j * 10 + 5, 0, day(mul(concrete, 0.84 + 0.3 * hash(i, j)), sun));
        const line = day(mul(concrete, 0.28), sun); for (let i = -2; i < 3; i++) front(i * 8.667 - 0.08, 0, i * 8.667 + 0.08, 124, 0, line); for (let y = 5; y < 124; y += 10) front(-26, y - 0.08, 26, y + 0.08, 0, line);
      };
      bays(0); g.save(); g.beginPath(); for (const [x, y] of [[-26, 51.5], [26, 104.5], [26, 124], [-26, 124]]) g.lineTo(...at(x, y * flip, 0)); g.clip(); bays(0.675); g.restore();
      front(26.5, 0.5, 77, 6.4, -7, "#04151B"); for (let i = 6; i < 19; i++) front(i * 4.15 + 0.12, 0.6, (i + 1) * 4.15 - 0.12, 6.4, -7, paint(mul([1, 0.27, 0.04], 0.32 + 0.5 * hash(i, 0))));
      front(26.5, 6.4, 77.5, 8.6, -2, day(concrete, 0)); for (let k = -3; k <= 3; k++) front(51.6 + k * 8.3, 0, 52.4 + k * 8.3, 6.8, -3, day(concrete, 0));
    } else if (wall === "brick") {
      const bricks = (sun: number) => {
        front(-74, 0, 74, 60, 0, day([0.26, 0.085, 0.047], sun)); g.fillStyle = day([0.075, 0.07, 0.066], sun); g.globalAlpha = 0.75; g.beginPath();
        for (let r = 0; r < 97; r++) { const [x0, y0] = at(-74, r * 0.62 * flip, 0), [x1, y1] = at(74, (r * 0.62 + 0.13) * flip, 0); g.rect(x0, y0, x1 - x0, y1 - y0); for (let x = -74 + (r % 2) * 0.95; x < 74; x += 1.9) { const [a, b] = at(x, r * 0.62 * flip, 0), [e, f] = at(x + 0.13, (r + 1) * 0.62 * flip, 0); g.rect(a, b, e - a, f - b); } }
        g.fill(); g.globalAlpha = 1;
      };
      bricks(0); g.save(); g.beginPath(); for (const [x, y] of [[-74, 6.72], [0, 60], [-74, 60]]) g.lineTo(...at(x, y * flip, 0)); g.clip(); bricks(0.675); g.restore();
      for (const x of [-72, -27, 27, 72]) { front(x - 2, 0, x + 2, 58, 1.5, day([0.24, 0.078, 0.043], 0)); front(x + 1.8, 0, x + 2.2, 58, 1.5, "rgba(4,14,18,.6)"); }
      for (const m of [-62.5, -49.5, -36.5, 36.5, 49.5, 62.5]) {
        front(m - 4.6, 6, m + 4.6, 40, 0, "#04151B");
        for (let y = 6; y < 40; y = Math.min(40, (Math.floor(y / 11) + 1) * 11)) { const r = hash(Math.floor((m + 200) / 13), Math.floor(y / 11)); front(m - 4.5, y, m + 4.5, Math.min(39.8, (Math.floor(y / 11) + 1) * 11), -1.4, paint(r < 0.55 ? mul([1, 0.32, 0.06], 0.4 + r * 0.9) : [0.01, 0.06, 0.07])); }
        for (let x = Math.ceil((m - 5.9) / 2.3) * 2.3 + 1.3; x < m + 4.5; x += 2.3) front(x - 0.12, 6, x + 0.12, 40, -1.4, "#04151B"); for (let y = 8.2; y < 40; y += 3.6) front(m - 4.6, y - 0.12, m + 4.6, y + 0.12, -1.4, "#04151B");
      }
      front(-75.5, 57.1, 75.5, 60.1, 3, day([0.3, 0.27, 0.24], 0)); front(-74.8, 55, 74.8, 56.2, 2, day([0.3, 0.27, 0.24], 0)); front(-74.6, 0, 74.6, 3.2, 0.9, day([0.3, 0.27, 0.24], 0));
    } else front(-9, 0, 9, 1, 1.6, day([0.04, 0.04, 0.04], 0));
  };
  g.drawImage(small, 0, 0, W, H);
  // ---- the ground, with the street upside down in it, and then the street
  g.save(); g.beginPath(); g.rect(0, horizon, W, H); g.clip(); g.fillStyle = "#06161B"; g.fillRect(0, horizon, W, H); g.globalAlpha = wall === "water" ? 0.4 : 0.3;
  g.save(); g.translate(0, 2 * horizon); g.scale(1, -1); g.drawImage(small, 0, 0, W, H); g.restore();
  flip = -1; scene(); flip = 1; g.restore();
  if (wall !== "water") for (let k = -9; k < 12; k++) floor(k * 6 + 1.55, k * 6 + 4.45, 17, 31, 0, paint([0.17, 0.12, 0.1]));
  scene();
  if (wall === "water") {
    floor(-200, 200, 55, 73, 2.5, paint([0.012, 0.024, 0.028])); for (let k = -8; k <= 8; k++) front(k * 14 - 0.12, 2.4, k * 14 + 0.12, 5.6, 56.5, "#0B1D22"); front(-140, 5.37, 140, 5.63, 56.5, "#0B1D22");
    const [mx, my] = at(0, -1, 0), r = Math.abs(at(0, 59, 0)[1] - my), fan = (a: number, l: number) => g.lineTo(mx + Math.sin(a) * r * l, my - Math.cos(a) * r * l);
    g.save(); g.beginPath(); g.rect(0, 0, W, at(0, 0, 0)[1]); g.clip(); g.fillStyle = "rgba(14,74,84,.42)"; g.beginPath(); g.moveTo(mx, my); for (let a = -1.2; a <= 1.2; a += 0.01) fan(a, 0.985 - 0.02 * Math.sin(a * 90) - 0.013 * Math.sin(a * 37)); g.fill();
    g.strokeStyle = "rgba(70,160,170,.2)"; g.lineWidth = Math.max(1, H / 420); g.beginPath(); for (let a = -1.19; a < 1.2; a += 0.03) { g.moveTo(mx, my); fan(a, 0.95); } g.stroke(); g.restore();
  } else floor(-130, 130, -7, wall === "tower" ? 11 : 9, 0.48, day([0.1, 0.105, 0.11], 0));
  const [bx, by, bz] = look.projector ?? PROJECTOR;
  front(bx - 0.8, by - 4.2, bx + 0.8, by - 0.6, bz + 1.5, "#04090B"); shape(paint([0.05, 0.016, 0.005]), [bx - 1.2, by - 0.9, bz - 0.1], [bx - 1.2, by - 0.9, bz + 3.1], [bx - 1.2, by + 0.7, bz + 3.1], [bx - 1.2, by + 0.7, bz - 0.1]); front(bx - 1.2, by - 0.9, bx + 1.2, by + 0.7, bz + 3.1, "#04090B");
  return c;
}

export type Flat = (s: Omit<Shot, "scan"> & { scan: Scan | null }) => void;
export function openFlat(canvas: HTMLCanvasElement): Flat {
  const g = canvas.getContext("2d")!; let kept = "", back: HTMLCanvasElement | null = null;
  return (s) => {
    const W = canvas.width, H = canvas.height, now = [s.wall, W, H].join();
    if (now !== kept || !back) { kept = now; back = streetOf(s.wall, s, W, H); }
    g.globalCompositeOperation = "source-over"; g.drawImage(back, 0, 0);
    const { scan } = s; if (!scan) return;
    const at = lensOf(s, W, H), { x, y, r } = PLACE[s.wall], spot = (i: number) => at(x + scan.x[i] * r, y + scan.y[i] * r, 0.03), from = at(...(s.projector ?? PROJECTOR)), wide = (s.view.lens / s.view.eye[2]) * (H / 2) * 0.1 * (s.thick ?? 1);
    // lines: one path for every color and strength, eight strengths. Light in the air: one fan an outline, as strong as its
    // points are together, since fans that come and go in steps would flicker where they all meet at the projector
    const lines = new Map<string, Path2D>(), air = scan.strokes.map((q) => ({ color: scan.colors[q.ink], path: new Path2D(), sum: 0, n: 0 }));
    const line = (ink: number, v: number) => { const k = `${ink},${Math.ceil(Math.min(1, v) * 8) / 8}`; let p = lines.get(k); if (!p) lines.set(k, (p = new Path2D())); return p; };
    for (let i = 1; i < scan.n; i++) {
      const ink = scan.ink[i], l = s.line ? s.line(i) : 1, a = s.air ? s.air(i) : 1; if (ink < 0 || scan.ink[i - 1] < 0) continue;
      if (l > 0.02) { const p = line(ink, l); p.moveTo(...spot(i - 1)); p.lineTo(...spot(i)); }
      const f = air[scan.stroke[i]]; f.sum += a; f.n++;
      if (a > 0.02 && i % 3 === 0) { const b = spot(scan.stroke[i - 3] === scan.stroke[i] && scan.ink[i - 3] >= 0 ? i - 3 : i - 1), c = spot(i), turned = (b[0] - from[0]) * (c[1] - from[1]) < (b[1] - from[1]) * (c[0] - from[0]); f.path.moveTo(...from); f.path.lineTo(...(turned ? c : b)); f.path.lineTo(...(turned ? b : c)); f.path.closePath(); }
    }
    g.globalCompositeOperation = "lighter"; g.lineCap = "round";
    for (const f of air) if (f.sum > 0.02) { g.globalAlpha = (f.sum / f.n) * 0.22; g.fillStyle = f.color; g.fill(f.path); }
    for (const [w, v0] of [[5, 0.4], [3.2, 1]] as const) for (const [k, p] of lines) { const [ink, v] = k.split(","); g.globalAlpha = +v * v0; g.strokeStyle = scan.colors[+ink]; g.lineWidth = Math.max(1.5, wide * w); g.stroke(p); }
    g.strokeStyle = "#FFFFFF"; g.lineWidth = Math.max(1, wide * 1.2); for (const [k, p] of lines) { g.globalAlpha = +k.split(",")[1]; g.stroke(p); }
    if (s.dot !== undefined && s.dot !== null) { const i = Math.min(scan.n - 1, Math.round(s.dot)); if (scan.ink[i] >= 0) { g.globalAlpha = s.ray ?? 1; g.strokeStyle = g.fillStyle = scan.colors[scan.ink[i]]; g.lineWidth = Math.max(1, wide * 1.2); g.beginPath(); g.moveTo(...from); g.lineTo(...spot(i)); g.stroke(); g.beginPath(); g.arc(...spot(i), wide * 4, 0, 7); g.fill(); } }
    g.globalAlpha = 1;
  };
}
