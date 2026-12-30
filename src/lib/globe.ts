import { random } from "./brand-material.ts";
import { smoothDistanceAt, type Mark } from "./logo-mark.ts";

/**
 * /globe: a logo in a ball of water, and what falls on it. The water is carried along by the glass only slowly, so a
 * shake leaves it turning and rolling over; the flakes ride it, sink, and lie down where they land, on the floor and on
 * the logo's own top edges. A fixed step and no clock: the same shake always gives the same snowfall.
 * The glass has radius 1 and its middle at 0, x right, y up, z towards the viewer. Pure, no browser.
 */
export type V3 = [number, number, number];
/** Turned by q (x, y, z, w), then moved by p. */
export type Pose = { p: V3; q: [number, number, number, number] };
/** What the water feels, as seen from inside the glass: the push, the turning, and which way is down. */
export type Motion = { a: V3; w: V3; g: V3 };
export const KINDS = ["snow", "gold", "logos"] as const;
export type Kind = (typeof KINDS)[number];

export const DT = 1 / 60, FLOOR = -0.6;
export const STILL: Motion = { a: [0, 0, 0], w: [0, 0, 0], g: [0, -1, 0] };
/** How fast each kind sinks, how big a flake is, how much it adds to a pile, and how much it flutters. */
const KIND: Record<Kind, { sink: number; size: number; rise: number; flutter: number }> = {
  snow: { sink: 0.3, size: 0.025, rise: 0.02, flutter: 0.9 },
  gold: { sink: 0.36, size: 0.03, rise: 0.016, flutter: 1.3 },
  logos: { sink: 0.42, size: 0.036, rise: 0.02, flutter: 1 },
};
/** Columns the piles are counted in; how long the water keeps turning, rolling and churning, in seconds. */
const CELL = 0.034, SIDE = Math.ceil(2 / CELL), TURN = 2.1, ROLL = 1.1, CHURN = 1.5;
/** A flake is lifted off a pile by water faster than this. */
const LIFT = 0.42;

/** How the logo stands on the floor: its longer side, its middle, half its thickness. */
export type Stand = { s: number; y: number; half: number };
export function standOf(m: Mark): Stand {
  const reach = 0.8;
  let lo = 0.1, hi = 2;
  for (let i = 0; i < 30; i++) { const s = (lo + hi) / 2; if (Math.hypot((m.w * s) / 2, FLOOR + m.h * s) < reach && Math.hypot((m.w * s) / 2, FLOOR) < 0.93) lo = s; else hi = s; }
  return { s: lo, y: FLOOR - 0.012 + (m.h * lo) / 2, half: 0.16 };
}

/** Whether the logo has a part bold enough to see and to hold a flake. A hairline drawing has none. */
export const bold = (m: Mark) => m.field.some((d) => d < -0.01);

export type Globe = {
  n: number; kind: Kind; size: number; stand: Stand | null;
  pos: Float32Array; vel: Float32Array;
  /** Each flake's turn, x y z w. */
  rot: Float32Array;
  /** The pile a flake lies on, or -1 while it is in the water. */
  on: Int32Array;
  resting: () => number;
  /** Takes flakes out until `to` are left, for a slow phone. */
  thin: (to: number) => void;
  step: (m?: Motion) => void;
};

export function globeOf(mark: Mark | null, { count = 2600, kind = "gold" as Kind, seed = 7 } = {}): Globe {
  const { sink, size, rise, flutter } = KIND[kind], rnd = random(seed), stand = mark && standOf(mark);
  let n = count;
  const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3), rot = new Float32Array(n * 4), aim = new Float32Array(n * 4), spin = new Float32Array(n * 4), on = new Int32Array(n).fill(-1);

  /** How far a point is outside the logo's outline, in the glass's own measure. */
  const out = (x: number, y: number) => (mark && stand ? smoothDistanceAt(mark, x / stand.s, (stand.y - y) / stand.s) * stand.s : 1);

  // Every column's places to land, from the top down.
  const first = new Int32Array(SIDE * SIDE + 1), ys: number[] = [], mid = (i: number) => (i + 0.5) * CELL - 1;
  for (let k = 0; k < SIDE * SIDE; k++) {
    const x = mid(k % SIDE), z = mid(Math.floor(k / SIDE)), r2 = x * x + z * z;
    first[k] = ys.length;
    if (r2 >= 0.98) continue;
    const low = Math.max(FLOOR, -Math.sqrt(1 - r2)), slab = stand && Math.abs(z) < stand.half;
    if (slab) for (let y = 0.98, was = out(x, y); y > low; y -= 0.006) { const d = out(x, y); if (d < 0 && was >= 0) ys.push(y + (0.006 * -d) / (was - d)); was = d; }
    if (!slab || out(x, low + 0.01) > 0) ys.push(low);
  }
  first[SIDE * SIDE] = ys.length;
  const heap = new Float32Array(ys.length), piles: number[][] = ys.map(() => []);
  const column = (x: number, z: number) => { const i = Math.floor((x + 1) / CELL), j = Math.floor((z + 1) / CELL); return i < 0 || j < 0 || i >= SIDE || j >= SIDE ? -1 : j * SIDE + i; };
  /** The highest place to land in a column that is not above y, whatever lies on it. */
  const under = (k: number, y: number) => { if (k < 0) return -1; for (let s = first[k]; s < first[k + 1]; s++) if (ys[s] <= y) return s; return -1; };
  /** The place next to s, one column over, when the logo's edge or the floor simply goes on there. */
  const next = (k: number, s: number) => { for (let t = first[k]; t < first[k + 1]; t++) if (Math.abs(ys[t] - ys[s]) < CELL * 2.2) return t; return -1; };

  const turn = (out4: Float32Array, i: number, ax: number, ay: number, az: number, angle: number) => { const s = Math.sin(angle / 2); out4[i] = ax * s; out4[i + 1] = ay * s; out4[i + 2] = az * s; out4[i + 3] = Math.cos(angle / 2); };
  for (let i = 0; i < n; i++) {
    let x = 0, y = 0, z = 0;
    do { x = rnd() * 2 - 1; y = rnd() * 2 - 1; z = rnd() * 2 - 1; } while (x * x + y * y + z * z > 0.9 || y < FLOOR + 0.05 || (stand && Math.abs(z) < stand.half + size && out(x, y) < size));
    pos.set([x, y, z], i * 3);
    const u = rnd() * 2 - 1, a = rnd() * 6.2832, c = Math.sqrt(1 - u * u);
    spin.set([Math.cos(a) * c, u, Math.sin(a) * c, 0.6 + rnd()], i * 4);
    turn(rot, i * 4, spin[i * 4], spin[i * 4 + 1], spin[i * 4 + 2], rnd() * 6.2832);
    // Lying down: a quarter turn onto its back, a little askew, any way round.
    const yaw = rnd() * 3.14159, tilt = -1.5708 + (rnd() - 0.5) * 0.75, lean = (rnd() - 0.5) * 0.5, cy = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tilt / 2), st = Math.sin(tilt / 2), cl = Math.cos(lean / 2), sl = Math.sin(lean / 2);
    const [px, py, pz, pw] = [st * cl, st * sl, ct * sl, ct * cl];
    aim.set([cy * px + sy * pz, cy * py + sy * pw, cy * pz - sy * px, cy * pw - sy * py], i * 4);
  }

  // The water: how it turns against the glass, how it rolls over, and how much it churns.
  const swirl: V3 = [0, 0, 0], roll: V3 = [0, 0, 0], had: V3 = [0, 0, 0];
  let churn = 0, time = 0;
  const leave = (i: number) => {
    const s = on[i], p = piles[s], at = p.indexOf(i);
    p.splice(at, 1); heap[s] = Math.max(0, heap[s] - rise); on[i] = -1;
    for (let k = at; k < p.length; k++) pos[p[k] * 3 + 1] -= rise;
  };

  function step({ a, w, g }: Motion = STILL) {
    time += DT;
    let jerk = 0;
    for (let c = 0; c < 3; c++) {
      const d = w[c] - had[c]; had[c] = w[c];
      swirl[c] = Math.max(-4.4, Math.min(4.4, (swirl[c] - d) * Math.exp(-DT / TURN)));
      roll[c] = Math.max(-2, Math.min(2, (roll[c] - a[c] * DT * 0.6) * Math.exp(-DT / ROLL)));
      jerk += Math.abs(d) * 0.05 + Math.abs(a[c]) * DT * 0.12;
    }
    churn = Math.min(1.5, (churn + jerk) * Math.exp(-DT / CHURN));
    const upright = g[1] < -0.8, pull = 1 - Math.exp(-DT / 0.07), p1 = time * 1.3, p2 = time * 1.7 + 2, p3 = time * 1.1 + 4, busy = Math.hypot(...swirl) + Math.hypot(...roll) + churn > LIFT * 0.6;
    for (let i = 0; i < n; i++) {
      const o = i * 3, q = i * 4;
      let x = pos[o], y = pos[o + 1], z = pos[o + 2];
      const rests = on[i] >= 0;
      if (!rests || (busy && upright) || !upright) {
        const r2 = x * x + y * y + z * z, e = churn * (1.1 - r2), along = x * roll[0] + y * roll[1] + z * roll[2], in2 = 1 - 2 * r2;
        // A turning ball of water, Hill's vortex for the roll (neither crosses the glass), and small eddies.
        const ux = swirl[1] * z - swirl[2] * y + roll[0] * in2 + along * x + e * (Math.sin(5.1 * y + p1) + 0.6 * Math.cos(9.7 * z + p2));
        const uy = swirl[2] * x - swirl[0] * z + roll[1] * in2 + along * y + e * (Math.sin(5.1 * z + p2) + 0.6 * Math.cos(9.7 * x + p3));
        const uz = swirl[0] * y - swirl[1] * x + roll[2] * in2 + along * z + e * (Math.sin(5.1 * x + p3) + 0.6 * Math.cos(9.7 * y + p1));
        if (rests) {
          const pile = piles[on[i]];
          if (upright && (Math.hypot(ux, uy, uz) < LIFT * (0.7 + spin[q + 3] * 0.6) || pile.length - pile.indexOf(i) > 2)) continue;
          leave(i);
          vel[o + 1] = 0.3; y += 0.004;
        }
        // Its own flutter, and the eddies too small to be drawn one by one, which part flakes that started together.
        const sway = spin[q + 3] * flutter, own = time * (1.1 + spin[q + 3]), wob = Math.sin(time * 3.1 * sway + i) * sink * 0.45 * flutter + e * Math.sin(own + i * 2.4), wob1 = e * Math.sin(own * 0.9 + i * 4.1), wob2 = Math.cos(time * 2.6 * sway + i * 1.7) * sink * 0.45 * flutter + e * Math.cos(own * 1.1 + i * 3.3), down = sink * (0.75 + spin[q + 3] * 0.25);
        const vx = (vel[o] += (ux + g[0] * down + wob - vel[o]) * pull), vy = (vel[o + 1] += (uy + g[1] * down + wob1 - vel[o + 1]) * pull), vz = (vel[o + 2] += (uz + g[2] * down + wob2 - vel[o + 2]) * pull);
        const wasZ = z;
        x += vx * DT; y += vy * DT; z += vz * DT;

        // The logo: off its faces, or off its outline.
        if (stand && Math.abs(z) < stand.half + size * 0.5) {
          const d = out(x, y);
          if (d < size * 0.4) {
            if (Math.abs(wasZ) >= stand.half + size * 0.49) { z = Math.sign(wasZ) * (stand.half + size * 0.5); vel[o + 2] = 0; }
            else {
              const h = 0.008, gx = out(x + h, y) - out(x - h, y), low = out(x, y + h) - out(x, y - h), gy = y < FLOOR + 0.1 ? Math.max(0, low) : low, l = Math.hypot(gx, gy) || 1;
              x += (gx / l) * (size * 0.4 - d); y += (gy / l) * (size * 0.4 - d);
            }
          }
        }
        if (y < FLOOR + size * 0.4) { y = FLOOR + size * 0.4; vel[o + 1] = Math.max(0, vel[o + 1]); }
        const r = Math.hypot(x, y, z), most = 1 - size * 1.1;
        if (r > most) { const k = most / r, nx = x / r, ny = y / r, nz = z / r, away = Math.max(0, vel[o] * nx + vel[o + 1] * ny + vel[o + 2] * nz); x *= k; y *= k; z *= k; vel[o] -= nx * away; vel[o + 1] -= ny * away; vel[o + 2] -= nz * away; }

        // Landing, or sliding on to a lower neighbour.
        const k = column(x, z), s = under(k, pos[o + 1] + size);
        if (s >= 0 && y <= ys[s] + heap[s] + Math.max(rise, size) * 0.5) {
          // One that got in under a pile works its way up to the top of it.
          const crest = ys[s] + heap[s] + rise * 0.5; y = Math.min(crest, Math.max(y, pos[o + 1]) + 0.012);
          let slide = 0, sx = 0, sz = 0;
          for (let c = 0; c < 4; c++) {
            const dx = c === 0 ? 1 : c === 1 ? -1 : 0, dz = c === 2 ? 1 : c === 3 ? -1 : 0, nk = column(x + dx * CELL, z + dz * CELL);
            if (nk < 0 || first[nk] === first[nk + 1]) continue;
            const t = next(nk, s), nx = x + dx * CELL, nz = z + dz * CELL;
            if (nx * nx + y * y + nz * nz > most * most) continue;
            let fall: number;
            if (t >= 0) fall = ys[s] + heap[s] - ys[t] - heap[t] - CELL * 0.85;
            else if (!(stand && Math.abs(nz) < stand.half && out(nx, ys[s] + 0.02) < 0)) fall = heap[s] - CELL * 0.9;
            else continue;
            if (fall > slide) { slide = fall; sx = dx; sz = dz; }
          }
          const calm = Math.hypot(ux, uy, uz) < LIFT * 0.8;
          // One that leans on the glass stays where it is.
          if (slide > 0 && r < most - CELL * 2) { x += sx * CELL * 0.3; z += sz * CELL * 0.3; vel[o + 1] = 0; }
          else if (upright && calm && y === crest) { on[i] = s; piles[s].push(i); heap[s] += rise; vel[o] = vel[o + 1] = vel[o + 2] = 0; }
          else vel[o + 1] = Math.max(0, vel[o + 1]);
        }
        pos[o] = x; pos[o + 1] = y; pos[o + 2] = z;
        const rate = (spin[q + 3] * flutter * 2 + Math.hypot(vx, vy, vz) * 3.4) * DT * 0.5, ax = spin[q] * rate, ay = spin[q + 1] * rate, az = spin[q + 2] * rate, bx = rot[q], by = rot[q + 1], bz = rot[q + 2], bw = rot[q + 3];
        rot[q] = bx + ax * bw + ay * bz - az * by; rot[q + 1] = by + ay * bw + az * bx - ax * bz; rot[q + 2] = bz + az * bw + ax * by - ay * bx; rot[q + 3] = bw - ax * bx - ay * by - az * bz;
      } else {
        const side = rot[q] * aim[q] + rot[q + 1] * aim[q + 1] + rot[q + 2] * aim[q + 2] + rot[q + 3] * aim[q + 3] < 0 ? -0.22 : 0.22;
        for (let c = 0; c < 4; c++) rot[q + c] = rot[q + c] * 0.78 + aim[q + c] * side;
      }
      const l = 1 / Math.hypot(rot[q], rot[q + 1], rot[q + 2], rot[q + 3]);
      rot[q] *= l; rot[q + 1] *= l; rot[q + 2] *= l; rot[q + 3] *= l;
    }
  }
  const thin = (to: number) => { while (n > to) { n--; if (on[n] >= 0) leave(n); } };
  return { get n() { return n; }, kind, size, stand, pos, vel, rot, on, step, thin, resting: () => on.reduce((c, s) => c + (s >= 0 ? 1 : 0), 0) };
}

/** The vector as seen from inside something turned by q. */
const inside = ([x, y, z]: V3, [qx, qy, qz, qw]: Pose["q"]): V3 => {
  const tx = 2 * (z * qy - y * qz), ty = 2 * (x * qz - z * qx), tz = 2 * (y * qx - x * qy);
  return [x + qw * tx + (tz * qy - ty * qz), y + qw * ty + (tx * qz - tz * qx), z + qw * tz + (ty * qx - tx * qy)];
};
/** What the water feels from three poses of the glass, one step apart. */
export function motionOf(a: Pose, b: Pose, c: Pose): Motion {
  const push = b.p.map((v, i) => (c.p[i] - 2 * v + a.p[i]) / (DT * DT)) as V3, [x, y, z, w] = b.q, [u, v, s, t] = c.q;
  // The turn from b to c, in the glass's own axes: twice the vector part of b⁻¹c.
  const sign = x * u + y * v + z * s + w * t < 0 ? -2 / DT : 2 / DT;
  return { a: inside(push, b.q), w: [(w * u - x * t - y * s + z * v) * sign, (w * v - y * t - z * u + x * s) * sign, (w * s - z * t - x * v + y * u) * sign], g: inside([0, -1, 0], b.q) };
}
/** Leaning sideways (about z), nodding (about x) and turning (about y), in radians. */
export function poseOf(p: V3, lean = 0, nod = 0, yaw = 0): Pose {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(nod / 2), Math.sin(nod / 2), Math.cos(yaw / 2), Math.sin(yaw / 2), Math.cos(lean / 2), Math.sin(lean / 2)];
  return { p, q: [sx * cy * cz - cx * sy * sz, cx * sy * cz + sx * cy * sz, cx * cy * sz - sx * sy * cz, cx * cy * cz + sx * sy * sz] };
}

/** The hand on the button, and in a saved clip: `u` seconds in, the globe swings quickly to and fro, more and then less. */
export const SHAKE = 1.1, CLIP = 8;
export function handAt(u: number): Pose {
  const s = u <= 0 || u >= SHAKE ? 0 : Math.sin((Math.PI * u) / SHAKE) ** 2 * Math.sin(2 * Math.PI * 4.2 * u);
  return poseOf([0.16 * s, 0.1 * Math.abs(s), 0], -0.2 * s, 0.05 * s, 0.55 * s);
}

export const PLATE = 24;
export type Setup = { kind: Kind; base: string | null; plate: string | null };
/** Ready-made kits go by name, any other logo travels packed after the #. */
export function globeLink(origin: string, kit: { id: string } | { packed: string }, { kind, base, plate }: Setup): string {
  const q = new URLSearchParams({ ...("id" in kit ? { kit: kit.id } : {}), ...(kind === "gold" ? {} : { falls: kind }), ...(base ? { base: base.slice(1).toLowerCase() } : {}), ...(plate === null ? {} : { plate }) }).toString();
  return `${origin}/globe${q ? `?${q}` : ""}${"packed" in kit ? `#${kit.packed}` : ""}`;
}
export function readGlobeLink(search: string, hash: string): Setup & { kit: string | null; packed: string | null } {
  const q = new URLSearchParams(search), base = q.get("base") ?? "", falls = q.get("falls") as Kind;
  return { kit: q.get("kit"), packed: hash.replace(/^#/, "") || null, kind: KINDS.includes(falls) ? falls : "gold", base: /^[0-9a-f]{6}$/i.test(base) ? `#${base.toLowerCase()}` : null, plate: q.get("plate")?.replace(/\p{Cc}/gu, "").slice(0, PLATE) ?? null };
}
