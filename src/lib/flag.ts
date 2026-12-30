import { contrast, hexToRgb, hsl, isHex, luminance } from "./color.ts";

/**
 * A brand's own flag: how it is set (proportions, bands, how big the logo is and where it sits, colors that can be told
 * apart from far away) and how it flies (a sheet of cloth on a pole in a wind). Pure, no browser. Lengths are in
 * heights of the 2:3 flag: x away from the pole, y up, z toward the viewer.
 */
export const LAYOUTS = ["plain", "bands", "banner"] as const;
export type Layout = (typeof LAYOUTS)[number];
export type Box = { x: number; y: number; w: number; h: number };
export type FlagDesign = {
  layout: Layout; w: number; h: number; field: string;
  /** Painted on the field, in flag lengths from the top corner at the pole. */
  bands: (Box & { color: string })[];
  logo: Box;
  /** The one color the logo is printed in, or null for its own colors. */
  ink: string | null;
  /** The line round a logo of several colors that do not all stand out from the cloth. */
  edge: string | null;
};
/** 2:3 and 3:5 are what most flags are cut to; the banner hangs long side on the pole. */
export const SIZE: Record<Layout, { w: number; h: number; name: string; ratio: string }> = {
  plain: { w: 1.5, h: 1, name: "Plain field", ratio: "2:3" },
  bands: { w: 5 / 3, h: 1, name: "Bands", ratio: "3:5" },
  banner: { w: 0.8, h: 2, name: "Long banner", ratio: "5:2" },
};
/** A shape that has to be read against the sky from a street away needs 3:1; one color on its own gets more. */
export const LEAST = 3;
const WHITE = "#FFFFFF", INK = "#14101C";
const vivid = (c: string) => { const [, s, l] = hsl(hexToRgb(c)); return s * (1 - Math.abs(2 * l - 1)); };

/** `size`: the logo's own width and height. `field` forces the color of the cloth. */
export function designFlag(layout: Layout, size: { w: number; h: number }, logo: string[], brand: string[], field?: string): FlagDesign {
  const { w, h } = SIZE[layout], all = [...new Set([...brand, ...logo].map((c) => c.toUpperCase()))];
  const reads = (on: string) => logo.length > 0 && logo.every((c) => contrast(c, on) >= LEAST), bright = [...all].sort((a, b) => vivid(b) - vivid(a)), several = logo.length > 1;
  // One color can be printed in another; a logo of several keeps them, so its cloth is one they all stand out from.
  const cloth = field ?? (several ? [...bright, INK, WHITE].find(reads) : null) ?? bright[0] ?? INK, own = reads(cloth);
  const best = (list: string[]) => [...list].sort((a, b) => contrast(b, cloth) - contrast(a, cloth))[0];
  const apart = (c: string) => Math.min(...logo.map((l) => contrast(l, c)));
  const edge = own || !several ? null : [WHITE, INK].filter((c) => contrast(c, cloth) >= LEAST).sort((a, b) => apart(b) - apart(a))[0];
  // The brand's own light or dark color first, then white or ink: one of the last two always reads.
  const ink = own || several ? null : [best(all), best([WHITE, INK])].find((c) => c && contrast(c, cloth) >= 4.5) ?? best([WHITE, INK, ...all]);
  const bands: FlagDesign["bands"] = [];
  if (layout !== "plain") {
    const free = all.filter((c) => c !== cloth && contrast(c, cloth) >= 1.6), color = free.find((c) => c !== ink && vivid(c) > 0.3) ?? free[0] ?? ink ?? best([WHITE, INK]);
    if (layout === "bands") { const t = h / 7; bands.push({ x: 0, y: 0, w, h: t, color }, { x: 0, y: h - t, w, h: t, color }); }
    else bands.push({ x: 0, y: h * 0.62, w, h: h * 0.05, color }, { x: 0, y: h * 0.7, w, h: h * 0.3, color });
  }
  // Emblems fill half to three fifths of a flag's height, a little nearer the pole: the far end folds away and frays.
  const [bw, bh, cx, cy] = layout === "plain" ? [w * 0.56, h * 0.6, w * 0.485, h * 0.5] : layout === "bands" ? [w * 0.5, h * 0.52, w * 0.485, h * 0.5] : [w * 0.62, h * 0.4, w * 0.52, h * 0.31];
  const k = Math.min(bw / size.w, bh / size.h);
  return { layout, w, h, field: cloth, bands, logo: { x: cx - (size.w * k) / 2, y: cy - (size.h * k) / 2, w: size.w * k, h: size.h * k }, ink, edge };
}

/** The painted wall behind the flag, in the sun: another color of the brand, bright enough for a shadow to show on it. */
export function wallFor({ field, bands }: FlagDesign, brand: string[]): string {
  const deep = (c: string) => luminance(hexToRgb(c)), own = brand.map((c) => c.toUpperCase()).filter((c) => contrast(c, field) >= 1.4 && deep(c) > 0.1 && deep(c) < 0.75 && vivid(c) > 0.4);
  const clear = (c: string) => bands.every((b) => contrast(c, b.color) >= 1.4);
  return own.sort((a, b) => +clear(b) - +clear(a) || contrast(b, field) - contrast(a, field))[0] ?? (deep(field) > 0.45 ? "#3E6FE0" : "#F2C14B");
}

/** Steps in a second. */
export const RATE = 240;
const G = 4.6, TAU = Math.PI * 2;
/** The gusts come round after this many seconds, so a flag in a steady wind can loop. */
export const LOOP = 6;
/** Pole: how far from the hoist it stands and how thick it is. */
export const POLE = { gap: 0.045, r: 0.02 } as const;
/** `force` 0 calm to 1 storm; `turn`: where it blows to, in radians from +x toward the viewer; `gust`: how unsteady, 1 as outdoors. */
export type Wind = { force: number; turn?: number; gust?: number };
export type Cloth = {
  nx: number; ny: number; w: number; h: number; cell: number;
  /** (nx + 1) points a row from the hoist out, (ny + 1) rows from the top down, three numbers each. */
  pos: Float32Array;
  step: (wind: Wind) => void;
  /** Moves the hoist up or down the pole. */
  lift: (y: number) => void;
};
/** Crosswind waves that run along with the wind: length along it, slant, share. */
const EDDIES = [[0.95, 0.35, 1], [0.62, -0.6, 0.62], [0.41, 1.1, 0.4], [1.9, -0.2, 0.7]] as const;
export const windSpeed = (force: number) => 5 * Math.max(0, force) ** 1.35;

/** `solves`: how often the cloth is solved within a step; one is enough to watch it live. `from`: goes on from how that cloth lies. */
export function clothOf(w: number, h: number, { cells = 48, turn = 0, solves = 4, from }: { cells?: number; turn?: number; solves?: number; from?: Cloth } = {}): Cloth {
  const s = Math.max(w, h) > 1.8 ? 2 / (cells * 1.6) : 1 / cells, nx = Math.round(w / s), ny = Math.round(h / s), sx = w / nx, sy = h / ny, row = nx + 1, n = row * (ny + 1), dt = 1 / RATE / solves, bend = 1 - 0.9 ** (4 / solves), skew = 1 - 0.8 ** (4 / solves);
  const sides = new Float64Array(nx * ny), rises = new Float64Array(nx * ny);
  let solve = 0;
  const p = new Float64Array(n * 3), q = new Float64Array(n * 3), v = new Float64Array(n * 3), acc = new Float64Array(n * 3), out = new Float32Array(n * 3), phase = EDDIES.map((_, i) => i * 2.4 + 0.7);
  let up = 0, tick = 0, blow = 0, aim = turn, pairs = new Int32Array(4096), near = 0;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const k = (j * row + i) * 3; p[k] = i * sx * Math.cos(turn); p[k + 1] = h - j * sy; p[k + 2] = i * sx * Math.sin(turn) + 0.004 * Math.sin(i * 0.4 + j * 0.23) * Math.min(1, i / 6); }
  if (from) {
    const get = (i: number, j: number, k: number) => from.pos[(j * (from.nx + 1) + i) * 3 + k];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const u = (i / nx) * from.nx, t = (j / ny) * from.ny, a = Math.min(from.nx - 1, Math.floor(u)), b = Math.min(from.ny - 1, Math.floor(t)), x = u - a, y = t - b;
      for (let k = 0; k < 3; k++) p[(j * row + i) * 3 + k] = (get(a, b, k) * (1 - x) + get(a + 1, b, k) * x) * (1 - y) + (get(a, b + 1, k) * (1 - x) + get(a + 1, b + 1, k) * x) * y;
    }
    up = p[1] - h;
  }
  q.set(p); out.set(p);
  const thick = Math.min(sx, sy) * 0.92, fast = (thick * 0.45) / dt, rub = Math.min(0.015 / (sx * sy), 0.2 / dt);

  /** Brings a and b back to `rest` apart, `give` of the way; `held`: a is on the pole. */
  const link = (a: number, b: number, rest: number, give: number, held: boolean) => {
    const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], l = Math.sqrt(x * x + y * y + z * z);
    if (l < 1e-9) return;
    const k = ((l - rest) / l) * give * (held ? 1 : 0.5);
    if (!held) { p[a] += x * k; p[a + 1] += y * k; p[a + 2] += z * k; }
    p[b] -= x * k; p[b + 1] -= y * k; p[b + 2] -= z * k;
  };
  /** Pulls b back to within `rest` of a, b going `lead` of the way. */
  const tight = (a: number, b: number, rest: number, lead: number) => {
    const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], l2 = x * x + y * y + z * z;
    if (l2 <= rest * rest) return;
    const k = 1 - rest / Math.sqrt(l2), m = k * lead, o = k - m;
    p[b] -= x * m; p[b + 1] -= y * m; p[b + 2] -= z * m; p[a] += x * o; p[a + 1] += y * o; p[a + 2] += z * o;
  };
  const size = Math.max(64, n * 2), head = new Int32Array(size), next = new Int32Array(n);
  /** The points that may touch before the next step, from a grid of boxes twice as wide as they reach. */
  const meet = () => {
    const reach = thick * 1.7, box = reach * 2;
    head.fill(-1);
    const key = (x: number, y: number, z: number) => Math.abs((x * 92837111) ^ (y * 689287499) ^ (z * 283923481)) % size;
    near = 0;
    for (let a = 0; a < n; a++) {
      const px = p[a * 3], py = p[a * 3 + 1], pz = p[a * 3 + 2], x = Math.round(px / box), y = Math.round(py / box), z = Math.round(pz / box), ai = a % row, aj = (a - ai) / row;
      for (let e = 0; e < 8; e++) {
        for (let b = head[key(x - (e & 1), y - ((e >> 1) & 1), z - (e >> 2))]; b >= 0; b = next[b]) {
          const bi = b % row, bj = (b - bi) / row;
          if (Math.abs(ai - bi) <= 1 && Math.abs(aj - bj) <= 1) continue;
          const rx = px - p[b * 3], ry = py - p[b * 3 + 1], rz = pz - p[b * 3 + 2];
          if (rx * rx + ry * ry + rz * rz > reach * reach) continue;
          if (near + 2 > pairs.length) { const more = new Int32Array(pairs.length * 2); more.set(pairs); pairs = more; }
          pairs[near++] = a * 3; pairs[near++] = b * 3;
        }
      }
      const c = key(Math.floor(px / box), Math.floor(py / box), Math.floor(pz / box)); next[a] = head[c]; head[c] = a;
    }
  };
  const substep = (turnTo: number, gust: number) => {
    const U = windSpeed(blow), cx = Math.cos(turnTo), cz = Math.sin(turnTo);
    for (let e = 0; e < EDDIES.length; e++) phase[e] = (phase[e] + (TAU * Math.round((U * 0.62 * LOOP) / EDDIES[e][0]) * dt) / LOOP) % TAU;
    acc.fill(0);
    const puff = 1 + 0.16 * Math.sin(phase[3]);
    const fresh = solve++ % 4 === 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = (j * row + i) * 3, b = a + 3, c = a + row * 3, d = c + 3, face = j * nx + i;
      const ux = p[d] - p[a], uy = p[d + 1] - p[a + 1], uz = p[d + 2] - p[a + 2], wx = p[c] - p[b], wy = p[c + 1] - p[b + 1], wz = p[c + 2] - p[b + 2];
      let mx = uy * wz - uz * wy, my = uz * wx - ux * wz, mz = ux * wy - uy * wx;
      const l = Math.sqrt(mx * mx + my * my + mz * mz) || 1; mx /= l; my /= l; mz /= l;
      // The air changes far slower than the cloth: every fourth solve is enough.
      if (fresh) {
        const y = (p[a + 1] + p[d + 1]) / 2 - up, along = ((p[a] + p[d]) * cx + (p[a + 2] + p[d + 2]) * cz) / 2;
        let s = 0;
        for (let e = 0; e < EDDIES.length; e++) s += EDDIES[e][2] * Math.sin((TAU * along) / EDDIES[e][0] + EDDIES[e][1] * y * 2.6 - phase[e]);
        sides[face] = s * U * 0.26 * gust; rises[face] = U * 0.06 * gust * Math.sin((TAU * along) / 1.3 + 2 * y - phase[0]);
      }
      const side = sides[face], rise = rises[face];
      const ax = U * puff * cx - side * cz - (v[a] + v[b] + v[c] + v[d]) / 4, ay = rise - (v[a + 1] + v[b + 1] + v[c + 1] + v[d + 1]) / 4, az = U * puff * cz + side * cx - (v[a + 2] + v[b + 2] + v[c + 2] + v[d + 2]) / 4;
      // Air pushes a face square on; along the face it only drags a little.
      const push = ax * mx + ay * my + az * mz, air = Math.sqrt(ax * ax + ay * ay + az * az), k = 3 * Math.abs(push) * push * 0.25, drag = 1.2 * air * 0.25 + 0.06;
      const fx = mx * k + ax * drag, fy = my * k + ay * drag, fz = mz * k + az * drag;
      acc[a] += fx; acc[a + 1] += fy; acc[a + 2] += fz; acc[b] += fx; acc[b + 1] += fy; acc[b + 2] += fz; acc[c] += fx; acc[c + 1] += fy; acc[c + 2] += fz; acc[d] += fx; acc[d + 1] += fy; acc[d + 2] += fz;
    }
    // Threads that rub on each other: neighbors share their speed, so short ripples die and long waves run on.
    for (let j = 0; j <= ny; j++) for (let i = 1; i <= nx; i++) {
      const o = (j * row + i) * 3, l = o - 3, r = i < nx ? o + 3 : l, u = j ? o - row * 3 : o + row * 3, d = j < ny ? o + row * 3 : u;
      for (let e = 0; e < 3; e++) acc[o + e] += (v[l + e] + v[r + e] + v[u + e] + v[d + e] - 4 * v[o + e]) * rub;
    }
    q.set(p);
    for (let j = 0; j <= ny; j++) {
      const o = j * row * 3; p[o] = 0; p[o + 1] = up + h - j * sy; p[o + 2] = 0;
      for (let k = o + 3; k < o + row * 3; k += 3) {
        v[k] += acc[k] * dt; v[k + 1] += (acc[k + 1] - G) * dt; v[k + 2] += acc[k + 2] * dt;
        const m = Math.sqrt(v[k] * v[k] + v[k + 1] * v[k + 1] + v[k + 2] * v[k + 2]), g = m > fast ? fast / m : 1;
        p[k] += v[k] * g * dt; p[k + 1] += v[k + 1] * g * dt; p[k + 2] += v[k + 2] * g * dt;
      }
    }
    const d1 = Math.hypot(sx, sy), R = row * 3;
    for (let j = 0; j <= ny; j++) for (let i = 1; i <= nx; i++) {
      const k = (j * row + i) * 3;
      if (i > 1) link(k - 6, k, sx * 2, bend, i === 2);
      if (j > 1) link(k - R * 2, k, sy * 2, bend, false);
      if (j) { link(k - R - 3, k, d1, skew, i === 1); link(k - 3, k - R, d1, skew, i === 1); }
    }
    for (let i = 1; i <= nx; i++) for (let j = 1; j <= ny; j++) { const k = (j * row + i) * 3; link(k - R, k, sy, 1, false); }
    // From the pole out, so a pull reaches the far end within one go.
    for (let i = 1; i <= nx; i++) for (let j = 0; j <= ny; j++) { const k = (j * row + i) * 3; link(k - 3, k, sx, 1, i === 1); }
    for (let c = 0; c < near; c += 2) {
      const a = pairs[c], b = pairs[c + 1], x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], l2 = x * x + y * y + z * z;
      if (l2 >= thick * thick || l2 < 1e-12) continue;
      const l = Math.sqrt(l2), k = ((thick - l) / l) * 0.5, fa = a % R === 0, fb = b % R === 0;
      if (!fa) { p[a] -= x * k; p[a + 1] -= y * k; p[a + 2] -= z * k; }
      if (!fb) { p[b] += x * k; p[b + 1] += y * k; p[b + 2] += z * k; }
    }
    const clear = POLE.r + thick * 0.5, px = -POLE.gap * Math.cos(aim), pz = -POLE.gap * Math.sin(aim);
    for (let j = 0; j <= ny; j++) for (let i = 1; i <= nx; i++) {
      const k = (j * row + i) * 3, x = p[k] - px, z = p[k + 2] - pz, l = Math.sqrt(x * x + z * z);
      if (l < clear && l > 1e-9) { p[k] = px + (x / l) * clear; p[k + 2] = pz + (z / l) * clear; }
      // No thread is longer than it was cut: never farther from the pole than flat cloth reaches.
      const y = p[k + 1] - (up + h - j * sy), far = Math.sqrt(p[k] * p[k] + y * y + p[k + 2] * p[k + 2]), most = i * sx * 1.012;
      if (far > most) { const m = most / far; p[k] *= m; p[k + 1] = up + h - j * sy + y * m; p[k + 2] *= m; }
    }
    // The last pulls only take back what is over two percent, the outer point giving way first.
    for (let r = 0; r < 3; r++) {
      for (let e = 1; e <= ny; e++) { const j = r % 2 ? e : ny + 1 - e; for (let i = 1; i <= nx; i++) { const k = (j * row + i) * 3; tight(k - R, k, sy * 1.02, 0.5); } }
      for (let i = 1; i <= nx; i++) for (let j = 0; j <= ny; j++) { const k = (j * row + i) * 3; tight(k - 3, k, sx * 1.02, i === 1 ? 1 : 0.7); }
    }
    const keep = (1 - 0.6 * dt) / dt;
    for (let k = 0; k < p.length; k++) v[k] = (p[k] - q[k]) * keep;
  };
  return {
    nx, ny, w, h, cell: s, pos: out,
    lift: (y) => { up = y; },
    step(wind) {
      if (tick++ % 4 === 0) meet();
      blow = wind.force; aim = turn;
      for (let i = 0; i < solves; i++) substep(wind.turn ?? turn, wind.gust ?? 1);
      out.set(p);
    },
  };
}

/** The most any thread between two neighbors is longer than it was cut, as a share. */
export function stretchOf(c: Cloth): number {
  const { pos, nx, ny, w, h } = c, row = nx + 1;
  let most = 0;
  const len = (a: number, b: number) => Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]);
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const k = j * row + i; if (i) most = Math.max(most, len(k, k - 1) / (w / nx) - 1); if (j) most = Math.max(most, len(k, k - row) / (h / ny) - 1); }
  return most;
}

export const FPS = 30;
/** With less wind than this a flag drops straight down and swings round to the wrong side of its pole. */
export const STILL = 0.2;
/** New cloth brought to how it hangs in this wind: flown out first, then let down. Yields after every step. */
export function* settleOf(c: Cloth, force: number, seconds = 6): Generator<void, void> {
  const from = Math.max(0.6, force);
  for (let i = 0; i < RATE * seconds; i++) { c.step({ force: force + (from - force) * Math.exp((-1.4 * i) / RATE) }); yield; }
}
/** Seconds at the end of a loop in which the flag turns back into the one it began as. */
const JOIN = 1.2;
/** The cloth in a steady wind, frame by frame, the last one leading into the first. Yields how far it is, returns the frames. */
export function* loopOf(c: Cloth, wind: Wind): Generator<number, Float32Array[]> {
  const every = RATE / FPS, lead = Math.round(JOIN * FPS), n = LOOP * FPS, settle = 4 * FPS, before: Float32Array[] = [], frames: Float32Array[] = [];
  for (let f = -settle; f < n; f++) {
    if (f >= 0) frames.push(c.pos.slice()); else if (f >= -lead) before.push(c.pos.slice());
    for (let i = 0; i < every; i++) c.step(wind);
    yield (f + settle + 1) / (n + settle);
  }
  // The gusts repeat, so the flag before the first frame and the one before the last are nearly the same.
  for (let i = 0; i < lead; i++) { const k = (i + 1) / (lead + 1), w = k * k * (3 - 2 * k), a = frames[n - lead + i], b = before[i]; for (let e = 0; e < a.length; e++) a[e] += (b[e] - a[e]) * w; }
  return frames;
}

/** `field`: the cloth's color when it was picked by hand. */
export type FlagLook = { layout: Layout; force: number; field: string | null };
export function flagLink(origin: string, kit: { id: string } | { packed: string }, { layout, force, field }: FlagLook): string {
  const q = new URLSearchParams({ ...("id" in kit ? { kit: kit.id } : {}), as: layout, wind: String(Math.round(force * 100)), ...(field ? { cloth: field.slice(1) } : {}) });
  return `${origin}/flag?${q}${"packed" in kit ? `#${kit.packed}` : ""}`;
}
export function readFlagLink(search: string, hash: string): FlagLook & { kit: string | null; packed: string | null } {
  const q = new URLSearchParams(search), wind = q.has("wind") ? Number(q.get("wind")) : NaN, cloth = `#${q.get("cloth") ?? ""}`;
  return { kit: q.get("kit"), packed: hash.length > 1 ? hash.slice(1) : null, layout: LAYOUTS.find((l) => l === q.get("as")) ?? "bands", force: Number.isFinite(wind) ? Math.min(1, Math.max(STILL, wind / 100)) : 0.6, field: isHex(cloth) ? cloth.toUpperCase() : null };
}
