import { DISC, HOLE, LABEL, POST, radiusAt, RIM, TURN, type Side } from "@/lib/vinyl";
import { cross, linear, pipes, unit, type V3 } from "./shots";
import type { View, Vinyl } from "./stage";

/**
 * The deck as a plain canvas drawing, up at once while the graphics programs of the real one are built, and all there is
 * where they cannot run. Same camera, same lamps and same colors as stage.ts, so the real record can fade in over it.
 */
export type FlatLook = {
  view: View; side: Side; vinyl: Vinyl; paper: string;
  /** What is printed, as far as it is there; until then the plain color. By slot for the sleeves. */
  print: { label: HTMLCanvasElement | null; sleeves: (HTMLCanvasElement | null)[]; spine: HTMLCanvasElement | null; ground: string };
};
export type Flat = (look: FlatLook) => void;
type P2 = [number, number];
const SUN = unit([-0.42, 0.5, 1.05]), HALF_S = 157.15, TAU = Math.PI * 2, SHADOW = "rgba(24,12,30,.36)", STEPS = 90;
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const byte = (v: number) => { const c = Math.min(1, Math.max(0, v)); return Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)); }, paint = (c: number[]) => `rgb(${c.map(byte).join()})`;
const hash = (x: number, y: number) => { const f = (v: number) => v - Math.floor(v); let a = f(x * 0.1031), b = f(y * 0.1031), c = f(x * 0.1031); const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return f((a + b) * c); };

/** The lamps on the ceiling, as lamps() in stage.ts: how bright they are in a mirror. */
const PANELS = [[-560, 620, 330, 120, 0.5, 1], [-350, 940, 330, 26, 0.5, 1], [860, 60, 70, 520, -0.12, 0.8], [300, -980, 560, 60, 0.1, 0.55]].map(([x, y, w, h, a, k]) => ({ x, y, w, h, s: Math.sin(a), c: Math.cos(a), k }));
function lamps(x: number, y: number, R: V3, blur: number, moved: readonly number[]) {
  if (R[2] < 0.02) return 0;
  const qx = x + (R[0] * 900) / R[2] - moved[0], qy = y + (R[1] * 900) / R[2] - moved[1]; let l = 0;
  for (const p of PANELS) { const a = qx - p.x, b = qy - p.y; l += p.k * smooth(blur, -blur, Math.abs(p.c * a + p.s * b) - p.w) * smooth(blur, -blur, Math.abs(p.c * b - p.s * a) - p.h); }
  return l + 0.035;
}
function chrome(up: number, paper: number[]) {
  const k = smooth(-0.05, 0.02, up) * (1 - smooth(0.02, 0.55, up)), below = smooth(-0.3, -0.04, up), add = 1.05 * smooth(0.62, 0.66, up) * (1 - smooth(0.86, 0.9, up)) + 0.35 * smooth(0.97, 0.99, up);
  return paper.map((p, i) => (p * 0.55 * (1 - below) + (0.06 + 0.56 * k) * below + add) * [0.98, 0.97, 0.95][i]);
}

/** The camera as a drawing needs it: where a point falls, and which way the eye looks at it. */
function lensOf(v: View, W: number, H: number) {
  const f = unit([v.at[0] - v.eye[0], v.at[1] - v.eye[1], v.at[2] - v.eye[2]]), s = unit(cross(f, v.up ?? [0, 1, 0])), t = cross(s, f), k = (0.5 / Math.tan((v.fov * Math.PI) / 360)) * H;
  const far = (x: number, y: number, z: number) => (x - v.eye[0]) * f[0] + (y - v.eye[1]) * f[1] + (z - v.eye[2]) * f[2];
  return {
    far, k, at: (x: number, y: number, z: number): P2 => { const a = x - v.eye[0], b = y - v.eye[1], c = z - v.eye[2], d = Math.max(1, a * f[0] + b * f[1] + c * f[2]); return [W / 2 + ((a * s[0] + b * s[1] + c * s[2]) * k) / d, H / 2 - ((a * t[0] + b * t[1] + c * t[2]) * k) / d]; },
    /** The ray through a pixel. */
    ray: (px: number, py: number): V3 => { const a = (px - W / 2) / k, b = (H / 2 - py) / k; return unit([s[0] * a + t[0] * b + f[0], s[1] * a + t[1] * b + f[1], s[2] * a + t[2] * b + f[2]]); },
  };
}
type Lens = ReturnType<typeof lensOf>;

/** Everything on the disc that stands still while it turns: the lamps in it and the lines of the groove. */
function shine({ view, side, vinyl }: FlatLook, z: number, W: number, H: number): HTMLCanvasElement {
  const small = Math.max(1, W / 560), w = Math.ceil(W / small), h = Math.ceil(H / small), low = document.createElement("canvas"), c = document.createElement("canvas"), lens = lensOf(view, w, h), full = lensOf(view, W, H);
  low.width = w; low.height = h; c.width = W; c.height = H;
  const x = low.getContext("2d")!, img = x.createImageData(w, h), body = linear(vinyl.style === "black" ? "#1C1A1D" : vinyl.colors[0]).map((v) => v * (vinyl.style === "clear" ? 0.32 : 1)), moved = view.lamps ?? [0, 0], from: V3[] = [[-560, 620, 900], [860, 60, 900], [300, -980, 900]], power = [1.15, 0.62, 0.5];
  const box = Array.from({ length: 24 }, (_, i) => lens.at((DISC + 1) * Math.cos((i / 24) * TAU), (DISC + 1) * Math.sin((i / 24) * TAU), z)), y0 = Math.max(0, Math.floor(Math.min(...box.map((p) => p[1])))), y1 = Math.min(h, Math.ceil(Math.max(...box.map((p) => p[1]))) + 1), x0 = Math.max(0, Math.floor(Math.min(...box.map((p) => p[0])))), x1 = Math.min(w, Math.ceil(Math.max(...box.map((p) => p[0]))) + 1);
  const segAt = (r: number) => side.segs.findLast((g) => g.r >= r) ?? side.segs[0], one = vinyl.style === "solid" || vinyl.style === "black";
  for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
    const V = lens.ray(i + 0.5, j + 0.5); if (V[2] >= 0) continue;
    const d = (z - view.eye[2]) / V[2], px = view.eye[0] + V[0] * d, py = view.eye[1] + V[1] * d, r = Math.hypot(px, py);
    if (r > DISC + 2 || r < LABEL - 3) continue;
    const tx = -py / r, ty = px / r, near = [segAt(r - 0.8), segAt(r + 0.8)], music = near[0].track >= 0, cover = (r < RIM ? 1 : 0) * near.reduce((m, s) => m + Math.min(0.8, (2 * side.half) / s.pitch) / 2, 0), spread = music ? 0.055 : 0.03;
    let fan = 0;
    from.forEach((l, n) => { const L = unit([l[0] - px, l[1] - py, l[2] - z]), e = unit([L[0] - V[0], L[1] - V[1], L[2] - V[2]]), k = Math.abs(e[0] * tx + e[1] * ty); fan += power[n] * (smooth(spread + 0.012, spread - 0.012, k) * 0.62 + 0.38 * Math.exp((-k * k) / (spread * spread * 7))); });
    const shiny = lamps(px, py, [V[0], V[1], -V[2]], 5, moved) * (0.16 + 0.84 * (1 + V[2]) ** 5) * (1 - cover), bow = r < RIM ? fan * (0.11 + 0.5 * cover) : 0;
    const under = body.map((b) => b * (1 - cover * 0.4)), lit = under.map((b, n) => b + shiny + bow * ([1, 0.97, 0.93][n] * 0.7 + body[n] * 0.3)), a = under.map(byte), b = lit.map(byte), room = a.map((v) => 255 - v), much = room.reduce((m, v, n) => m + (b[n] - a[n]) * v, 0) / Math.max(1, room.reduce((m, v) => m + v * v, 0));
    // A disc of one color gets its finished color; over a pattern the light is laid as a white film.
    img.data.set(one ? [...b, 255] : [255, 252, 246, 255 * Math.min(1, much)], (j * w + i) * 4);
  }
  x.putImageData(img, 0, 0);
  const g = c.getContext("2d")!; g.imageSmoothingQuality = "high"; g.drawImage(low, 0, 0, W, H);
  // The groove, one line for each turn, where a turn is wide enough to be seen as one.
  const wide = (full.k / Math.max(1, full.far(0, 0, z))) * side.pitch, dark = smooth(1.2, 3, wide) * 0.3;
  if (dark > 0.01) for (let n = 0; n < side.total; n += TURN) { const r = radiusAt(side, n + TURN / 2); ring(g, full, 0, 0, z, r); g.strokeStyle = `rgba(16,8,18,${dark})`; g.lineWidth = Math.max(0.6, (wide / side.pitch) * side.half * 1.6); g.stroke(); }
  return c;
}
function ring(g: CanvasRenderingContext2D, l: Lens, x: number, y: number, z: number, r: number, fresh = true) { if (fresh) g.beginPath(); for (let i = 0; i <= STEPS; i++) { const a = (i / STEPS) * TAU, p = l.at(x + r * Math.cos(a), y + r * Math.sin(a), z); if (i) g.lineTo(...p); else g.moveTo(...p); } g.closePath(); }
const shape = (g: CanvasRenderingContext2D, fill: string, points: P2[]) => { g.fillStyle = fill; g.beginPath(); points.forEach((p) => g.lineTo(...p)); g.closePath(); g.fill(); };

/** A flat picture lying in the room, its top left at `from`: in as many upright strips as the camera's slant needs. */
function lay(g: CanvasRenderingContext2D, l: Lens, pic: HTMLCanvasElement, from: V3, u: V3, v: V3, strips: number) {
  const at = (i: number, j: number) => l.at(from[0] + u[0] * i + v[0] * j, from[1] + u[1] * i + v[1] * j, from[2] + u[2] * i + v[2] * j), w = pic.width / strips;
  for (let i = 0; i < strips; i++) {
    const a = at(i / strips, 0), b = at((i + 1) / strips, 0), c = at(i / strips, 1);
    g.save(); g.transform((b[0] - a[0]) / w, (b[1] - a[1]) / w, (c[0] - a[0]) / pic.height, (c[1] - a[1]) / pic.height, a[0], a[1]);
    // A strip runs on under the next one, so no seam shows.
    const wide = Math.min(pic.width - i * w, strips > 1 ? w * 2 : w); g.drawImage(pic, i * w, 0, wide, pic.height, 0, 0, wide, pic.height); g.restore();
  }
}

function drops(g: CanvasRenderingContext2D, l: Lens, z: number, spin: number, [, B, C]: string[]) {
  for (let f = 0; f < 4; f++) for (let i = 0, rays = 17 + f * 14, tall = 46 - f * 9; i < rays; i++) for (let j = 0; j < 6; j++) {
    const y = j + f * 31, h = hash(i + 7.3, y + 7.3), h2 = hash(i + 91.7, y + 91.7), h3 = hash(i + 17.1, y + 17.1); if (h < 0.42) continue;
    const a = ((i + 0.2 + 0.6 * h2) / rays) * TAU + spin, mid = (j + 0.2 + 0.6 * h3 - f * 0.37) * tall; if (mid < LABEL - 14 || mid > DISC + 10) continue;
    const w = (1.1 + (6.1 - f * 1.3) * h2 * h2) * (mid / 150 + 0.35), len = w * (1.3 + 3.3 * h3), ca = Math.cos(a), sa = Math.sin(a), edge: P2[] = [];
    for (let k = 0; k < 20; k++) {
      const q = k / 10 - 1, d = (q < 0 ? -Math.cos(((q + 1) * Math.PI)) : Math.cos((q * Math.PI))) * len, rest = Math.max(0, Math.abs(d) - len + w), half = Math.sqrt(Math.max(0, (w * (1 - 0.62 * smooth(-1, 1, d / len))) ** 2 - rest * rest)) * (q < 0 ? 1 : -1), r = Math.min(DISC, Math.max(LABEL - 1, mid + d));
      edge.push(l.at(r * ca - half * sa, r * sa + half * ca, z));
    }
    shape(g, h3 > 0.55 ? C : B, edge);
  }
}

/** The tonearm: each round part as strips along it, each with the light its own side catches. */
function armOver(g: CanvasRenderingContext2D, l: Lens, v: View, paper: number[], shell: string) {
  const n = v.needle!, T: V3 = [n.x, n.y, n.z], post: V3 = [POST[0] + (n.ox ?? 0), POST[1] + (n.oy ?? 0), 0], list = pipes(T, post), d = unit([post[0] - T[0], post[1] - T[1], 0]), side: V3 = [-d[1], d[0], 0];
  const mirror = (N: V3, x: number, y: number, z: number): V3 => { const V = unit([x - v.eye[0], y - v.eye[1], z - v.eye[2]]), k = 2 * dot(V, N); return [V[0] - k * N[0], V[1] - k * N[1], V[2] - k * N[2]]; };
  const bar = ([ax, ay, az, ra, bx, by, bz, rb]: number[], color?: string) => {
    const eye = unit([v.eye[0] - ax, v.eye[1] - ay, v.eye[2] - az]), axis = unit([bx - ax, by - ay, bz - az]), across = unit(cross(axis, eye)), up = cross(across, axis), px = (l.k / Math.max(1, l.far(ax, ay, az))) * Math.max(ra, rb), many = color ? 1 : Math.max(3, Math.min(22, Math.ceil(px * 1.6)));
    const edge = (q: number) => { const h = Math.sqrt(Math.max(0, 1 - q * q)), [x, y, z] = [0, 1, 2].map((i) => across[i] * q + up[i] * h); return [l.at(ax + x * ra, ay + y * ra, az + z * ra), l.at(bx + x * rb, by + y * rb, bz + z * rb)]; };
    for (let i = 0; i < many; i++) {
      const q = ((i + 0.5) / many) * 2 - 1, h = Math.sqrt(1 - q * q), N: V3 = [across[0] * q + up[0] * h, across[1] * q + up[1] * h, across[2] * q + up[2] * h], [a, b] = edge((i / many) * 2 - 1), [e, f] = edge(Math.min(1, ((i + 1.35) / many) * 2 - 1));
      shape(g, color ?? paint(chrome(mirror(N, ax, ay, az)[2], paper)), [a, b, f, e]);
    }
  };
  const brick = (k: number, z: number, [hx, hy, hz]: V3, top: string, wall: string) => {
    const c: V3 = [T[0] + d[0] * k, T[1] + d[1] * k, T[2] + z], at = (a: number, b: number, e: number) => l.at(c[0] + d[0] * hx * a + side[0] * hy * b, c[1] + d[1] * hx * a + side[1] * hy * b, c[2] + hz * e), way: P2[] = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
    way.forEach((a, i) => { const b = way[(i + 1) % 4]; shape(g, wall, [at(...a, -1), at(...b, -1), at(...b, 1), at(...a, 1)]); }); shape(g, top, way.map((a) => at(...a, 1)));
  };
  // The shadow first, on the disc: the sun moves it down and to the right of what is high up.
  const drop = (x: number, y: number, z: number): P2 => { const h = Math.max(0, z - 2.1); return l.at(x - (SUN[0] / SUN[2]) * h, y - (SUN[1] / SUN[2]) * h, 2.1); };
  g.fillStyle = SHADOW; g.beginPath();
  for (const [ax, ay, az, ra, bx, by, bz, rb] of [...list, [T[0] + d[0] * 5, T[1] + d[1] * 5, T[2] + 10, 9.2, T[0] + d[0] * 35, T[1] + d[1] * 35, T[2] + 10, 9.2]]) {
    const flat = Math.hypot(bx - ax, by - ay); if (flat < 1) { for (let i = 0; i <= 24; i++) { const a = -(i / 24) * TAU, p = drop(ax + ra * Math.cos(a), ay + ra * Math.sin(a), bz); if (i) g.lineTo(...p); else g.moveTo(...p); } g.closePath(); continue; }
    const s: P2 = [-(by - ay) / flat, (bx - ax) / flat]; [drop(ax + s[0] * ra, ay + s[1] * ra, az), drop(bx + s[0] * rb, by + s[1] * rb, bz), drop(bx - s[0] * rb, by - s[1] * rb, bz), drop(ax - s[0] * ra, ay - s[1] * ra, az)].forEach((p, i) => { if (i) g.lineTo(...p); else g.moveTo(...p); }); g.closePath();
  }
  g.fill();
  const [needle, cantilever, tube, collar, back, weight, , foot] = list, [fx, fy, , fr, , , fz] = foot;
  g.fillStyle = "#1B1B1B"; ring(g, l, fx, fy, 0, fr); g.fill(); g.fillStyle = "#353436"; ring(g, l, fx, fy, fz, fr); g.fill(); ring(g, l, fx, fy, fz, 25); g.strokeStyle = "#8D8B8D"; g.lineWidth = Math.max(1, (l.k / l.far(fx, fy, fz)) * 1.6); g.stroke();
  bar([fx, fy, fz, 15, fx, fy, 32, 15]);
  bar(needle, "#B9C4CB"); bar(cantilever, "#D9B374"); brick(17, 6.6, [9.5, 7.5, 3.4], shell, shell);
  brick(20, 11, [15, 9.2, 1.1], "#353336", "#201E21"); bar(collar); bar(tube); bar(back); bar(weight);
  g.fillStyle = paint(chrome(mirror([0, 0, 1], fx, fy, 32)[2], paper)); ring(g, l, fx, fy, 32, 15); g.fill();
}

/** Opens the drawing on a canvas; every call draws one picture of it, as large as the canvas is now. */
export function openFlat(canvas: HTMLCanvasElement): Flat {
  const g = canvas.getContext("2d")!; let kept: { key: string; pic: HTMLCanvasElement } | null = null;
  return (look) => {
    const { view: v, vinyl, print } = look, W = canvas.width, H = canvas.height, l = lensOf(v, W, H), paper = linear(look.paper), solid = vinyl.style === "black" ? "#1C1A1D" : vinyl.colors[0];
    g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingQuality = "high"; g.fillStyle = look.paper; g.fillRect(0, 0, W, H);
    for (const o of [...v.things].sort((a, b) => a.z - b.z)) {
      if (Math.abs(o.x - v.at[0]) > 500 || Math.abs(o.y - v.at[1]) > 500) continue;
      if (o.kind === "sleeve") {
        const s = HALF_S, x0 = o.x - s, y1 = o.y + s, low = v.up?.[2] === 1, corners = (dx: number, dy: number, z: number) => ([[-s, s], [s, s], [s, -s], [-s, -s]] as P2[]).map(([a, b]) => l.at(o.x + a + dx, o.y + b + dy, z));
        shape(g, SHADOW, corners(1.4, -1.6, 0)); shape(g, print.ground, corners(0, 0, o.z)); const pic = print.sleeves[o.slot];
        if (pic) { g.save(); g.clip(); lay(g, l, pic, [x0, y1, o.z], [2 * s, 0, 0], [0, -2 * s, 0], low ? 240 : 1); g.restore(); }
        if (low) { const down = ([[y1, o.z], [-s + o.y, o.z], [-s + o.y, o.z - 3.2], [y1, o.z - 3.2]] as P2[]).map(([y, z]) => l.at(x0, y, z)); shape(g, print.ground, down); if (print.spine) lay(g, l, print.spine, [x0, y1, o.z], [0, -2 * s, 0], [0, 0, -3.2], 1); shape(g, "rgba(12,6,14,.14)", down); }
        continue;
      }
      const z = o.z, spin = o.spin, key = JSON.stringify([W, H, v.eye, v.at, v.lamps, vinyl, look.side.pitch]);
      if (kept?.key !== key) kept = { key, pic: shine(look, z, W, H) };
      g.fillStyle = SHADOW; ring(g, l, 1.2, -1.4, 0, DISC); g.fill();
      g.fillStyle = vinyl.style === "clear" ? paint(linear(solid).map((c, i) => c * c * paper[i] * 0.6)) : paint(linear(vinyl.style === "split" ? vinyl.colors[1] : solid).map((c) => c * 0.72)); ring(g, l, 0, 0, z - 1.9, DISC); g.fill();
      g.save(); ring(g, l, 0, 0, z, DISC); g.clip();
      const shade = (c: string) => paint(linear(c).map((b, i) => (vinyl.style === "clear" ? b * b * paper[i] * 0.72 + b * 0.27 : b * 0.86)));
      g.fillStyle = shade(solid); g.fillRect(0, 0, W, H);
      if (vinyl.style === "split") shape(g, shade(vinyl.colors[1]), Array.from({ length: STEPS + 1 }, (_, i) => l.at((DISC + 2) * Math.cos((i / STEPS) * Math.PI + spin), (DISC + 2) * Math.sin((i / STEPS) * Math.PI + spin), z)));
      if (vinyl.style === "splatter") drops(g, l, z, spin, vinyl.colors.map(shade));
      g.drawImage(kept.pic, 0, 0); g.restore();
      g.save(); g.fillStyle = print.ground; ring(g, l, 0, 0, z, LABEL); g.fill(); g.clip();
      if (print.label) { const c = Math.cos(spin) * LABEL, s = Math.sin(spin) * LABEL; lay(g, l, print.label, [-c - s, -s + c, z], [2 * c, 2 * s, 0], [2 * s, -2 * c, 0], 1); }
      g.restore();
      g.fillStyle = "#3B3A3B"; ring(g, l, 0, 0, z, HOLE); g.fill();
    }
    if (v.needle && Math.abs(v.at[0]) < 500) armOver(g, l, v, paper, vinyl.colors[1]);
  };
}
