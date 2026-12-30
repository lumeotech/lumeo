import { blur } from "./cast.ts";
import type { Mark } from "./logo-mark.ts";

/**
 * /jelly: a logo as a jelly turned out of its mould. The thick logo is filled with a coarse lattice of soft cubes; each
 * cube pulls its corners back to the nearest turned copy of its rest shape and pushes back when its volume changes, so
 * the whole body shakes, bulges and settles. The picture is drawn from the smoothed lattice, not from a mesh: `sheet`
 * is how far every point has moved, and the stage bends the logo's exact shape by it.
 * The logo's longer side is 1, x right, y up from the plate, z towards the viewer (the logo's foot). A length of 1 is
 * about 10 cm, times are seconds. Fixed steps and no clock, so the same pokes always give the same motion. Pure, no browser.
 */

export type Vec = [number, number, number];
/** The moulded shape: the logo's smoothed outline, its height, the round of its upper edge. */
export type Mould = { n: number; field: Float32Array; tall: number; round: number; /** How much bolder than the logo, each side. */ grow: number };
/** How far a side leans out on its way down, so it would slide out of a mould. */
export const DRAFT = 0.1;
const FILL = 0.8, NARROW = 0.085, MARGIN = 3, HEADROOM = 3;

export const tallOf = (mark: Mark) => Math.min(0.29, Math.max(0.17, Math.max(NARROW, mark.stroke) * 1.6));
export function mouldOf(mark: Mark): Mould {
  const grow = Math.max(0, (NARROW - mark.stroke) / 2), stroke = Math.max(NARROW, mark.stroke), tall = tallOf(mark);

  return { n: mark.n, field: blur(blur(mark.field, mark.n, mark.n, 3), mark.n, mark.n, 3).map((d) => d - grow), tall, round: Math.min(0.06, stroke * 0.36), grow };
}

/** Distance to the logo's outline on the flat, below zero inside. */
export function flatAt({ n, field }: Mould, x: number, z: number): number {
  const u = Math.min(n - 1.001, Math.max(0, (x * FILL + 0.5) * n - 0.5)), v = Math.min(n - 1.001, Math.max(0, (z * FILL + 0.5) * n - 0.5)), a = Math.floor(u), b = Math.floor(v), i = b * n + a, p = u - a, q = v - b;
  return (field[i] * (1 - p) + field[i + 1] * p) * (1 - q) + (field[i + n] * (1 - p) + field[i + n + 1] * p) * q;
}
/** Distance to the still jelly's skin, below zero inside. The stage's shader has the same lines. */
export function restAt(m: Mould, x: number, y: number, z: number): number {
  const a = flatAt(m, x, z) - (m.tall - y) * DRAFT + m.round, b = y - m.tall + m.round;
  return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - m.round;
}

/** A coin or a fingertip: a stiff disc that falls, turns and bounces off the jelly. `turn` is its frame, three columns, the last one its axis. */
export type Disc = { r: number; half: number; mass: number; at: Vec; go: Vec; spin: Vec; turn: number[]; /** How far from the middle the plate's lip turns it back. */ fence?: number };
export type Jelly = {
  mould: Mould;
  /** Lattice points along x, y, z, their spacing, and where the first one is. */
  size: Vec; h: number; from: Vec;
  /** Points in soft cubes, and how far each has moved. */
  pos: Float64Array; rest: Float64Array; vel: Float64Array;
  disc: Disc | null;
  /** Runs `seconds` of the jelly's own time. */
  advance: (seconds: number) => void;
  /** The plate is knocked: everything that is not stuck to it is thrown by this speed. */
  slap: (by: Vec) => void;
  /** Pushes the body near a point (of the still shape) by this speed. */
  poke: (at: Vec, by: Vec, reach?: number) => void;
  /** Holds the body near a point of the still shape and pulls it to `to`; null lets go. */
  hold: (at: Vec | null, to?: Vec) => void;
  /** Volume now over volume at rest. */
  volume: () => number;
  /** Mean distance from the still shape. */
  stir: () => number;
  /** How far it is through the skin at a point of the room, below zero inside. */
  depthAt: (x: number, y: number, z: number) => number;
  /** The point of the still shape that is now at a point of the room. */
  under: (x: number, y: number, z: number) => Vec;
};

const GRAVITY = 98, FRAME = 1 / 60, /** Steps a frame: with fewer, a coin on a very soft jelly is thrown harder than it fell. */ LEAST = 8;
/** 0 barely sets, 1 is a gummy. Gives the shear stiffness and how fast a wobble dies. */
const stiffOf = (firm: number) => 9 * 9 ** firm, dampOf = (firm: number) => 0.035 + 0.11 * firm;
/** How long a cube is, how much harder it is to squeeze than to bend, and the longest step it stays calm at. On the page the cubes are larger and give in a little: a tenth of the work, the same wobble. */
const FILM = { cube: 0.062, least: 3, squeeze: 12, pace: 0.26 }, LIVE = { cube: 0.1, least: 2, squeeze: 6, pace: 0.4 };

export function jellyOf(mark: Mark, firm = 0.4, live = false): Jelly | null {
  const by = live ? LIVE : FILM, mould = mouldOf(mark), { tall } = mould, up = Math.max(by.least, Math.round(tall / by.cube)), h = tall / up;
  const half = [mark.w / 2 + mould.grow + tall * DRAFT, mark.h / 2 + mould.grow + tall * DRAFT], cx = Math.ceil(half[0] / h), cz = Math.ceil(half[1] / h);
  const NX = 2 * (cx + MARGIN) + 1, NY = up + HEADROOM + 1, NZ = 2 * (cz + MARGIN) + 1, count = NX * NY * NZ, from: Vec = [-(cx + MARGIN) * h, 0, -(cz + MARGIN) * h];
  const at = (i: number, j: number, k: number) => (k * NY + j) * NX + i;

  // The cubes the logo fills, each as heavy and as stiff as the part of it that is jelly.
  const cubes: number[] = [], part: number[] = [];
  for (let k = 0; k < NZ - 1; k++) for (let j = 0; j < up; j++) for (let i = 0; i < NX - 1; i++) {
    let inside = 0;
    for (let c = 0; c < 64; c++) if (restAt(mould, from[0] + (i + ((c & 3) + 0.5) / 4) * h, (j + (((c >> 2) & 3) + 0.5) / 4) * h, from[2] + (k + ((c >> 4) + 0.5) / 4) * h) < 0) inside++;
    if (inside < 5) continue;
    for (let c = 0; c < 8; c++) cubes.push(at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2)));
    part.push(Math.max(0.25, inside / 64));
  }
  const m = part.length;
  if (m < 8) return null;
  const pos = new Float64Array(count * 3), mass = new Float64Array(count), vel = new Float64Array(count * 3), force = new Float64Array(count * 3), quat = new Float64Array(m * 4), V = h * h * h;
  for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const p = at(i, j, k) * 3; pos[p] = from[0] + i * h; pos[p + 1] = j * h; pos[p + 2] = from[2] + k * h; }
  const rest = pos.slice(), real: number[] = [], free: number[] = [];
  for (let c = 0; c < m; c++) { quat[c * 4 + 3] = 1; for (let q = 0; q < 8; q++) mass[cubes[c * 8 + q]] += (part[c] * V) / 8; }
  for (let p = 0; p < count; p++) if (mass[p]) { real.push(p); if (p % (NX * NY) >= NX) free.push(p); }

  // Points outside the jelly follow their neighbours, from the nearest layer out, so the shape has something to be bent by past its skin.
  const follow: number[][] = [], known = new Uint8Array(count);
  for (const p of real) known[p] = 1;
  // The plate does not move.
  for (let p = 0; p < count; p++) if (p % (NX * NY) < NX) known[p] = 1;
  for (let left = true; left; ) {
    const ring: number[][] = [];
    for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      if (known[at(i, j, k)]) continue;
      const near: number[] = [];
      for (let c = 0; c < 27; c++) { const a = i + (c % 3) - 1, b = j + (((c / 3) | 0) % 3) - 1, d = k + ((c / 9) | 0) - 1; if (a >= 0 && b > 0 && d >= 0 && a < NX && b < NY && d < NZ && known[at(a, b, d)]) near.push(at(a, b, d)); }
      if (near.length) ring.push([at(i, j, k), ...near]);
    }
    for (const r of ring) known[r[0]] = 1;
    follow.push(...ring);
    left = ring.length > 0;
  }
  // Flat, each as: point, how many neighbours, the neighbours.
  const chain = Int32Array.from(follow.flatMap(([p, ...near]) => [p, near.length, ...near]));
  const trail = () => {
    for (let c = 0; c < chain.length; ) {
      const o = chain[c++] * 3, n = chain[c++]; let x = 0, y = 0, z = 0;
      for (const end = c + n; c < end; c++) { const i = chain[c] * 3; x += pos[i] - rest[i]; y += pos[i + 1] - rest[i + 1]; z += pos[i + 2] - rest[i + 2]; }
      const k = 0.96 / n; pos[o] = rest[o] + x * k; pos[o + 1] = rest[o + 1] + y * k; pos[o + 2] = rest[o + 2] + z * k;
    }
  };

  const mu = stiffOf(firm), squeeze = mu * by.squeeze, dt = FRAME / Math.max(LEAST, Math.ceil((FRAME * Math.sqrt(squeeze + 2 * mu)) / (by.pace * h))), spring = mu * h, thick = dampOf(firm) * Math.sqrt(mu) * 0.2 * h, drag = Math.exp(-0.35 * dt), fastest = (0.35 * h) / dt, home = 500 * mu;
  const corner = Float64Array.from({ length: 24 }, (_, i) => ((((i / 3) | 0) >> i % 3) & 1 ? 0.5 : -0.5) * h), slot = Int32Array.from(cubes, (p) => p * 3), weight = Float64Array.from(part), P = new Float64Array(24), U = new Float64Array(24);

  let owed = 0, /** The highest point of the jelly now. */ peak = tall, grip: { p: number; w: number; off: Vec }[] | null = null, pull: Vec = [0, 0, 0];

  function soft() {
    for (let c = 0; c < m; c++) {
      const o = c * 8, w = weight[c];
      let x = 0, y = 0, z = 0, vx = 0, vy = 0, vz = 0;
      for (let q = 0, i = 0; q < 8; q++, i += 3) { const p = slot[o + q]; x += P[i] = pos[p]; y += P[i + 1] = pos[p + 1]; z += P[i + 2] = pos[p + 2]; vx += U[i] = vel[p]; vy += U[i + 1] = vel[p + 1]; vz += U[i + 2] = vel[p + 2]; }
      x *= 0.125; y *= 0.125; z *= 0.125; vx *= 0.125; vy *= 0.125; vz *= 0.125;
      // How the cube is stretched: F, its columns a, b, c.
      let ax = 0, ay = 0, az = 0, bx = 0, by = 0, bz = 0, gx = 0, gy = 0, gz = 0, wx = 0, wy = 0, wz = 0, wide = 0;
      for (let i = 0; i < 24; i += 3) {
        const X = (P[i] -= x), Y = (P[i + 1] -= y), Z = (P[i + 2] -= z), A = (U[i] -= vx), B = (U[i + 1] -= vy), C = (U[i + 2] -= vz), r = corner[i], s = corner[i + 1], t = corner[i + 2];
        ax += X * r; ay += Y * r; az += Z * r; bx += X * s; by += Y * s; bz += Z * s; gx += X * t; gy += Y * t; gz += Z * t;
        wx += Y * C - Z * B; wy += Z * A - X * C; wz += X * B - Y * A; wide += X * X + Y * Y + Z * Z;
      }
      const f = 1 / (2 * h * h);
      ax *= f; ay *= f; az *= f; bx *= f; by *= f; bz *= f; gx *= f; gy *= f; gz *= f;
      // The nearest turn, followed from the last step's (Müller, Bender and others, 2016).
      let qx = quat[c * 4], qy = quat[c * 4 + 1], qz = quat[c * 4 + 2], qw = quat[c * 4 + 3], r00 = 1, r01 = 0, r02 = 0, r10 = 0, r11 = 1, r12 = 0, r20 = 0, r21 = 0, r22 = 1;
      for (let it = 0; it < 3; it++) {
        r00 = 1 - 2 * (qy * qy + qz * qz); r01 = 2 * (qx * qy - qw * qz); r02 = 2 * (qx * qz + qw * qy); r10 = 2 * (qx * qy + qw * qz); r11 = 1 - 2 * (qx * qx + qz * qz); r12 = 2 * (qy * qz - qw * qx); r20 = 2 * (qx * qz - qw * qy); r21 = 2 * (qy * qz + qw * qx); r22 = 1 - 2 * (qx * qx + qy * qy);
        if (it === 2) break;
        const d = 1 / (Math.abs(r00 * ax + r10 * ay + r20 * az + r01 * bx + r11 * by + r21 * bz + r02 * gx + r12 * gy + r22 * gz) + 1e-6);
        const ox = (r10 * az - r20 * ay + r11 * bz - r21 * by + r12 * gz - r22 * gy) * d, oy = (r20 * ax - r00 * az + r21 * bx - r01 * bz + r22 * gx - r02 * gz) * d, oz = (r00 * ay - r10 * ax + r01 * by - r11 * bx + r02 * gy - r12 * gx) * d;
        const nx = qx + 0.5 * (ox * qw + oy * qz - oz * qy), ny = qy + 0.5 * (oy * qw + oz * qx - ox * qz), nz = qz + 0.5 * (oz * qw + ox * qy - oy * qx), nw = qw - 0.5 * (ox * qx + oy * qy + oz * qz), l = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz + nw * nw);
        qx = nx * l; qy = ny * l; qz = nz * l; qw = nw * l;
      }
      // Stuck to its plate, no part of it can lie on its head: a cube that thinks so was turned inside out and starts over.
      if (Math.abs(qw) < 0.72) { qx = qy = qz = 0; qw = 1; }
      quat[c * 4] = qx; quat[c * 4 + 1] = qy; quat[c * 4 + 2] = qz; quat[c * 4 + 3] = qw;
      // Volume: the change of J with each column of F is the cross product of the other two.
      const ux = by * gz - bz * gy, uy = bz * gx - bx * gz, uz = bx * gy - by * gx, sx = gy * az - gz * ay, sy = gz * ax - gx * az, sz = gx * ay - gy * ax, tx = ay * bz - az * by, ty = az * bx - ax * bz, tz = ax * by - ay * bx;
      // A cube pulled far out of shape would answer with the square of it and throw the next one: past that it only answers as much.
      const J = ax * ux + ay * uy + az * uz, press = -squeeze * Math.max(-0.7, Math.min(0.7, J - 1)) * V * f * w * Math.min(1, 6 / (ux * ux + uy * uy + uz * uz + sx * sx + sy * sy + sz * sz + tx * tx + ty * ty + tz * tz + 1e-9));

      // Its spin, never read too high: taking out more than there is would feed the wobble instead of calming it.
      const roll = 1 / wide, k = spring * 2 * w, d = thick * w;
      wx *= roll; wy *= roll; wz *= roll;
      for (let q = 0, n = 0; q < 8; q++, n += 3) {
        const p = slot[o + q], i = corner[n], j = corner[n + 1], l = corner[n + 2], X = P[n], Y = P[n + 1], Z = P[n + 2];
        force[p] += k * (r00 * i + r01 * j + r02 * l - X) + press * (ux * i + sx * j + tx * l) - d * (U[n] - (wy * Z - wz * Y));
        force[p + 1] += k * (r10 * i + r11 * j + r12 * l - Y) + press * (uy * i + sy * j + ty * l) - d * (U[n + 1] - (wz * X - wx * Z));
        force[p + 2] += k * (r20 * i + r21 * j + r22 * l - Z) + press * (uz * i + sz * j + tz * l) - d * (U[n + 2] - (wx * Y - wy * X));
      }

    }
  }

  /** The cube of the still lattice around a point: its first corner, and how far into it. */
  const cell = (x: number, y: number, z: number): [number, number, number, number] => {
    const u = Math.min(NX - 1.001, Math.max(0, (x - from[0]) / h)), v = Math.min(NY - 1.001, Math.max(0, y / h)), w = Math.min(NZ - 1.001, Math.max(0, (z - from[2]) / h)), i = u | 0, j = v | 0, k = w | 0;
    return [at(i, j, k), u - i, v - j, w - k];
  };
  const STEP = [0, 1, NX, NX + 1, NX * NY, NX * NY + 1, NX * NY + NX, NX * NY + NX + 1], weigh = (c: number, a: number, b: number, d: number) => (c & 1 ? a : 1 - a) * (c & 2 ? b : 1 - b) * (c & 4 ? d : 1 - d);
  /** The point of the still jelly that is now at a point of the room. */
  const back = (x: number, y: number, z: number): Vec => {
    let q0 = x, q1 = y, q2 = z;
    // Asked for many times a step, so written without a single array.
    for (let t = 0; t < 3; t++) {
      const u = Math.min(NX - 1.001, Math.max(0, (q0 - from[0]) / h)), v = Math.min(NY - 1.001, Math.max(0, q1 / h)), w = Math.min(NZ - 1.001, Math.max(0, (q2 - from[2]) / h)), i = u | 0, j = v | 0, k = w | 0, a = u - i, b = v - j, d = w - k, p = at(i, j, k);
      let s0 = 0, s1 = 0, s2 = 0;
      for (let c = 0; c < 8; c++) { const m = (c & 1 ? a : 1 - a) * (c & 2 ? b : 1 - b) * (c & 4 ? d : 1 - d), o = (p + STEP[c]) * 3; s0 += m * (pos[o] - rest[o]); s1 += m * (pos[o + 1] - rest[o + 1]); s2 += m * (pos[o + 2] - rest[o + 2]); }
      q0 = x - s0; q1 = y - s1; q2 = z - s2;
    }
    return [q0, q1, q2];
  };
  const depthAt = (x: number, y: number, z: number) => restAt(mould, ...back(x, y, z));

  // Where a disc touches: its rim on both faces, and two rings and the middle of each face.
  const touch: Vec[] = [];
  for (const s of [-1, 1]) { touch.push([0, 0, s]); for (const [n, r] of [[8, 0.38], [12, 0.72], [18, 1]]) for (let i = 0; i < n; i++) touch.push([Math.cos((i * 2 * Math.PI) / n) * r, Math.sin((i * 2 * Math.PI) / n) * r, s]); }
  function press(d: Disc) {
    if (d.fence) { const r = Math.hypot(d.at[0], d.at[2]), out = (d.at[0] * d.go[0] + d.at[2] * d.go[2]) / (r || 1); if (r > d.fence && out > 0) { d.go[0] -= (1.4 * out * d.at[0]) / r; d.go[2] -= (1.4 * out * d.at[2]) / r; } }
    // Lying over the jelly, it can only leave the way it came: up. Else a coin that sank halfway into a thin stroke would slip through it.
    const over = Math.abs(d.turn[7]) > 0.5 && d.at[1] > tall * 0.45;
    const T = d.turn, f: Vec = [0, -GRAVITY * d.mass, 0], t: Vec = [0, 0, 0], K = 60 * d.mass / 0.05;
    for (const [a, b, c] of touch) {
      const rx = (T[0] * a + T[3] * b) * d.r + T[6] * c * d.half, ry = (T[1] * a + T[4] * b) * d.r + T[7] * c * d.half, rz = (T[2] * a + T[5] * b) * d.r + T[8] * c * d.half, x = d.at[0] + rx, y = d.at[1] + ry, z = d.at[2] + rz;
      const vx = d.go[0] + d.spin[1] * rz - d.spin[2] * ry, vy = d.go[1] + d.spin[2] * rx - d.spin[0] * rz, vz = d.go[2] + d.spin[0] * ry - d.spin[1] * rx;
      let fx = 0, fy = 0, fz = 0;
      if (y < 0) { const n = -y * 400 - vy * 0.12; if (n > 0) { const s = Math.hypot(vx, vz) + 1e-6, g = Math.min(0.3 * n, 0.1 * s) / s; fy = n; fx = -vx * g; fz = -vz * g; } }
      else if (y < peak) {
        const q = back(x, y, z), deep = restAt(mould, ...q);
        if (deep < 0) {
          const e = 0.01, nx = over ? 0 : restAt(mould, q[0] + e, q[1], q[2]) - restAt(mould, q[0] - e, q[1], q[2]), ny = over ? 1 : restAt(mould, q[0], q[1] + e, q[2]) - restAt(mould, q[0], q[1] - e, q[2]), nz = over ? 0 : restAt(mould, q[0], q[1], q[2] + e) - restAt(mould, q[0], q[1], q[2] - e), l = 1 / (Math.hypot(nx, ny, nz) || 1), [p, u, v, w] = cell(...q);
          let gx = 0, gy = 0, gz = 0, heavy = 0;
          for (let i = 0; i < 8; i++) { const s = weigh(i, u, v, w), o = p + STEP[i]; if (mass[o]) { heavy += s; gx += s * vel[o * 3]; gy += s * vel[o * 3 + 1]; gz += s * vel[o * 3 + 2]; } }
          if (heavy > 0.05) {
            const n = Math.min(0.06, over ? Math.min(-3 * deep, tall - q[1]) : -deep) * K, slow = 0.025;
            fx = nx * l * n - (vx - gx / heavy) * slow; fy = ny * l * n - (vy - gy / heavy) * slow; fz = nz * l * n - (vz - gz / heavy) * slow;
            for (let i = 0; i < 8; i++) { const s = weigh(i, u, v, w) / heavy, o = p + STEP[i]; if (mass[o]) { force[o * 3] -= fx * s; force[o * 3 + 1] -= fy * s; force[o * 3 + 2] -= fz * s; } }
          }
        }
      }
      f[0] += fx; f[1] += fy; f[2] += fz; t[0] += ry * fz - rz * fy; t[1] += rz * fx - rx * fz; t[2] += rx * fy - ry * fx;
    }
    // A disc is half as heavy to spin about its edge as about its axis.
    const flat = (d.mass * d.r * d.r) / 4, along = t[0] * T[6] + t[1] * T[7] + t[2] * T[8];
    for (let a = 0; a < 3; a++) { d.go[a] += (f[a] / d.mass) * dt; d.at[a] += d.go[a] * dt; d.spin[a] += ((t[a] - along * T[6 + a]) / flat + (along * T[6 + a]) / (2 * flat)) * dt; }
    // The jelly's push changes with the way the coin lies, which can wind it up like a top: no coin spins faster than this.
    const wild = Math.hypot(...d.spin); if (wild > 30) for (let a = 0; a < 3; a++) d.spin[a] *= 30 / wild;
    const s = Math.hypot(...d.spin) || 1e-9, A = s * dt, C = Math.cos(A), S = Math.sin(A), [kx, ky, kz] = d.spin.map((v) => v / s);
    for (let c = 0; c < 9; c += 3) { const x = T[c], y = T[c + 1], z = T[c + 2], n = (kx * x + ky * y + kz * z) * (1 - C); T[c] = x * C + (ky * z - kz * y) * S + kx * n; T[c + 1] = y * C + (kz * x - kx * z) * S + ky * n; T[c + 2] = z * C + (kx * y - ky * x) * S + kz * n; }
  }

  function step() {
    force.fill(0);
    soft();
    if (j.disc) press(j.disc);
    if (grip) for (const g of grip) for (let a = 0; a < 3; a++) force[g.p * 3 + a] += g.w * mass[g.p] * ((pull[a] + g.off[a] - pos[g.p * 3 + a]) * 7000 - vel[g.p * 3 + a] * 100);
    // Far from its place, a part is also drawn straight home: cubes tangled by a wild throw would otherwise hold each other there.
    for (const p of free) { const i = p * 3, x = pos[i] - rest[i], y = pos[i + 1] - rest[i + 1], z = pos[i + 2] - rest[i + 2], l = Math.sqrt(x * x + y * y + z * z), far = l - tall * 0.4; if (far > 0) { const s = (-home * far * mass[p]) / l; force[i] += x * s; force[i + 1] += y * s; force[i + 2] += z * s; } }
    for (const p of free) for (let i = p * 3; i < p * 3 + 3; i++) { vel[i] = Math.max(-fastest, Math.min(fastest, (vel[i] + (force[i] / mass[p]) * dt) * drag)); pos[i] += vel[i] * dt; }
    // Nothing goes through the plate, and no part gets further from its place than the jelly is tall.
    peak = 0;
    for (const p of free) {
      const i = p * 3, x = pos[i] - rest[i], y = pos[i + 1] - rest[i + 1], z = pos[i + 2] - rest[i + 2], l = Math.sqrt(x * x + y * y + z * z);
      if (l > tall) { const s = tall / l; pos[i] = rest[i] + x * s; pos[i + 1] = rest[i + 1] + y * s; pos[i + 2] = rest[i + 2] + z * s; vel[i] *= 0.5; vel[i + 1] *= 0.5; vel[i + 2] *= 0.5; }
      if (pos[i + 1] < 0.004) { pos[i + 1] = 0.004; vel[i + 1] = Math.max(0, vel[i + 1]); }
      if (pos[i + 1] > peak) peak = pos[i + 1];
    }
  }
  const j: Jelly = {
    mould, size: [NX, NY, NZ], h, from, pos, rest, vel, disc: null, depthAt, under: back,
    advance(seconds) { owed += seconds; for (; owed >= dt - 1e-9; owed -= dt) step(); trail(); },
    slap(by) { for (const p of free) for (let a = 0; a < 3; a++) vel[p * 3 + a] += by[a]; },
    poke(o, by, reach = 0.2) { for (const p of free) { const w = Math.exp(-((rest[p * 3] - o[0]) ** 2 + (rest[p * 3 + 1] - o[1]) ** 2 + (rest[p * 3 + 2] - o[2]) ** 2) / (reach * reach)); if (w > 0.01) for (let a = 0; a < 3; a++) vel[p * 3 + a] += by[a] * w; } },
    hold(o, to) {
      if (o && !grip) grip = free.map((p) => ({ p, w: Math.exp(-((rest[p * 3] - o[0]) ** 2 + (rest[p * 3 + 1] - o[1]) ** 2 + (rest[p * 3 + 2] - o[2]) ** 2) / 0.02), off: [rest[p * 3] - o[0], rest[p * 3 + 1] - o[1], rest[p * 3 + 2] - o[2]] as Vec })).filter((g) => g.w > 0.02);
      if (!o) grip = null; else pull = to ?? o;
    },
    volume() {
      let now = 0, was = 0;
      for (let c = 0; c < m; c++) {
        const e = [1, 2, 4].map((b) => { const s = [0, 0, 0]; for (let q = 0; q < 8; q++) for (let a = 0; a < 3; a++) s[a] += (q & b ? 0.25 : -0.25) * pos[cubes[c * 8 + q] * 3 + a]; return s; });
        now += part[c] * (e[0][0] * (e[1][1] * e[2][2] - e[1][2] * e[2][1]) + e[0][1] * (e[1][2] * e[2][0] - e[1][0] * e[2][2]) + e[0][2] * (e[1][0] * e[2][1] - e[1][1] * e[2][0])); was += part[c] * V;
      }
      return now / was;
    },
    stir: () => real.reduce((s, p) => s + Math.hypot(pos[p * 3] - rest[p * 3], pos[p * 3 + 1] - rest[p * 3 + 1], pos[p * 3 + 2] - rest[p * 3 + 2]), 0) / real.length,
  };
  return j;
}

/** How far every point has moved, on a grid `fine` times as fine and smooth across it (cubic B-splines), four numbers each: what the stage bends the shape by. */
export function sheet({ size: [NX, NY, NZ], pos, rest }: Jelly, out?: Float32Array, fine = 4): { size: Vec; data: Float32Array } {
  const size: Vec = [(NX - 1) * fine + 1, (NY - 1) * fine + 1, (NZ - 1) * fine + 1], w = Array.from({ length: fine }, (_, i) => { const t = i / fine, s = 1 - t; return [(s * s * s) / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (3 * s * s * s - 6 * s * s + 4) / 6, (t * t * t) / 6]; });
  let from: Float32Array = new Float32Array(pos.length), dims = [NX, NY, NZ];
  for (let i = 0; i < pos.length; i++) from[i] = pos[i] - rest[i];
  for (let axis = 0; axis < 3; axis++) {
    const n = dims[axis], full = size[axis], next = dims.map((d, a) => (a === axis ? full : d)), to: Float32Array = new Float32Array(next[0] * next[1] * next[2] * 3), run = 3 * (axis === 0 ? 1 : axis === 1 ? dims[0] : dims[0] * dims[1]), blocks = from.length / (run * n);
    for (let f = 0; f < full; f++) {
      const i = (f / fine) | 0, k = w[f % fine], last = n - 1;
      // Under the plate the motion is mirrored, so it is exactly zero on it.
      const p = Math.max(0, i - 1) * run, q = i * run, r = Math.min(last, i + 1) * run, s = Math.min(last, i + 2) * run, kp = i === 0 && axis === 1 ? -k[0] : k[0], kq = k[1], kr = k[2], ks = k[3];
      const under = i === 0 && axis === 1 ? run : p;
      for (let b = 0; b < blocks; b++) for (let c = 0, a = b * run * n, o = (b * full + f) * run; c < run; c++, a++, o++) to[o] = kp * from[a + under] + kq * from[a + q] + kr * from[a + r] + ks * from[a + s];
    }
    from = to; dims = next;
  }
  const n = size[0] * size[1] * size[2], data = out ?? new Float32Array(n * 4);
  for (let i = 0, a = 0, o = 0; i < n; i++, a += 3, o += 4) { data[o] = from[a]; data[o + 1] = from[a + 1]; data[o + 2] = from[a + 2]; }
  return { size, data };
}

/** Clear jelly takes the same little out of every color. */
export type Flavor = "brand" | "clear";
/** Ready-made kits go by name, any other logo travels packed after the #. `firm` in hundredths. */
export function jellyLink(origin: string, kit: { id: string } | { packed: string }, flavor: Flavor, firm: number): string {
  const q = new URLSearchParams({ ...("id" in kit ? { kit: kit.id } : {}), ...(flavor === "clear" ? { flavor } : {}), ...(firm === FIRM ? {} : { firm: String(firm) }) }).toString();
  return `${origin}/jelly${q ? `?${q}` : ""}${"packed" in kit ? `#${kit.packed}` : ""}`;
}
export const FIRM = 30;

export function readJellyLink(search: string, hash: string): { kit: string | null; packed: string | null; flavor: Flavor; firm: number } {
  const q = new URLSearchParams(search), firm = q.get("firm") ?? "";
  return { kit: q.get("kit"), packed: hash.replace(/^#/, "") || null, flavor: q.get("flavor") === "clear" ? "clear" : "brand", firm: /^\d{1,3}$/.test(firm) ? Math.min(100, +firm) : FIRM };
}
