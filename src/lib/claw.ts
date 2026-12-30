/**
 * /claw: an arcade claw machine full of toys made from a logo. The heap, the claw on its cable and its three fingers are
 * one simulation of bodies that touch: a toy comes up only if the fingers get under it and rub hard enough to keep it.
 * Every finger is closed by the same motor with the same push on every try, and nothing else ever holds a toy or lets it go.
 * The same seed and the same keys give the same game on every device. Pure, no browser.
 *
 * Centimeters and seconds; x to the right, y up from the floor of the box, z towards the player. A toy weighs about 1.
 */
import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import { cleanWords, from64, to64 } from "./game/link.ts";
import { area, perimeter, resample, smooth, trace, type Loop } from "./morph.ts";
import type { Mark } from "./logo-mark.ts";

export const HZ = 120;
const SUB = 4, H = 1 / HZ / SUB, G = 981;
/** Half the box's width and depth, and its height. */
export const BOX = { x: 28, z: 14, h: 48 } as const;
/** The chute in the front left corner: its right and back edge, how tall and thick its walls are, how deep it goes. */
export const CHUTE = { x: -14.5, z: 0.5, tall: 15, thick: 0.6, deep: 17 } as const;
export const HOME = { x: -21.2, z: 7 } as const;
/** Where the claw's carriage runs, and the lengths of cable between which it works. */
export const RAIL = { y: BOX.h - 1, x: 21.2, z: 7, up: 5, down: 36 } as const;
const SPEED = { steer: 22, push: 110, down: 34, up: 19 } as const;
export const KEYS = { left: 1, right: 2, back: 4, front: 8, drop: 16 } as const;
export const COUNT = 40;

// ---- the toys -------------------------------------------------------------------------------------------------

/** Half as thick as a logo toy, and its longest side. */
export const THICK = 1.75, LONG = 10.6, BALL = 4;
/** A solid made of balls of one size: x, y, z of each. `wide`: how far it reaches from its middle. */
export type Shape = { balls: Float64Array; n: number; r: number; mass: number; inertia: number; wide: number };
/** The logo as a toy: the logo's outline, grown by `grow` where it would fall apart, and everything within `THICK` of it. */
export type LogoToy = { shape: Shape; /** Centimeters to one length of the logo's longer side. */ k: number; grow: number; /** The toy's middle, in the logo's own lengths. */ mx: number; my: number; /** The core's outline in centimeters, y up, round the toy's middle, and the logo's own shapes by color. */ core: Loop[]; inks: { color: string; loops: Loop[] }[] };

const distAt = (m: Mark, u: number, v: number) => m.field[Math.min(m.n - 1, Math.max(0, Math.floor((v * 0.8 + 0.5) * m.n))) * m.n + Math.min(m.n - 1, Math.max(0, Math.floor((u * 0.8 + 0.5) * m.n)))];

/** Makes the toy, or null for an empty logo. A logo of loose pieces is grown until its plastic holds together. */
export function toyOf(m: Mark): LogoToy | null {
  const N = 96, S = 1.24;
  for (let grow = 0; grow < 3.2; grow += 0.2) {
    const k = LONG - 2 * THICK - 2 * grow, near = new Float32Array(N * N), at = (i: number) => ((i + 0.5) / N - 0.5) * S;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) near[y * N + x] = distAt(m, at(x), at(y)) * k - grow;
    // One piece? Flood the plastic from its first cell.
    const solid = near.map((d) => (d < THICK * 0.72 ? 1 : 0)), seen = new Uint8Array(N * N), first = solid.indexOf(1);
    if (first < 0) return null;
    const todo = [first]; seen[first] = 1;
    for (let q = 0; q < todo.length; q++) for (const d of [1, -1, N, -N]) { const j = todo[q] + d; if (j >= 0 && j < N * N && solid[j] && !seen[j]) { seen[j] = 1; todo.push(j); } }
    if (todo.length < solid.reduce((a, b) => a + b, 0) && grow < 3) continue;
    // Its middle and how hard it is to turn, from the plastic itself.
    let n = 0, mx = 0, my = 0, turn = 0;
    for (let i = 0; i < N * N; i++) if (near[i] < THICK * 0.7) { n++; mx += at(i % N); my += at(Math.floor(i / N)); }
    mx /= n; my /= n;
    for (let i = 0; i < N * N; i++) if (near[i] < THICK * 0.7) turn += ((at(i % N) - mx) ** 2 + (at(Math.floor(i / N)) - my) ** 2) * k * k;
    const mass = Math.min(1.35, Math.max(0.7, (n * ((k * S) / N) ** 2 * 2 * THICK) / 190)), cells: number[][] = [];
    for (let i = 0; i < N * N; i++) if (near[i] <= 0) cells.push([(at(i % N) - mx) * k, -(at(Math.floor(i / N)) - my) * k]);
    if (!cells.length) return null;
    // The farthest cell from all the balls so far gets the next one, until none is far from its ball.
    const balls: number[] = [], gap = cells.map((c) => 1e9 - Math.sqrt(c[0] * c[0] + c[1] * c[1]));
    let far = 0;
    cells.forEach((c, i) => { if (c[0] * c[0] + c[1] * c[1] > cells[far][0] ** 2 + cells[far][1] ** 2) far = i; });
    while (balls.length < 22 * 3) {
      const [x, y] = cells[far]; balls.push(x, y, 0);
      let next = 0; cells.forEach((c, i) => { gap[i] = Math.min(gap[i], Math.sqrt((c[0] - x) ** 2 + (c[1] - y) ** 2)); if (gap[i] > gap[next]) next = i; });
      far = next; if (gap[far] < THICK * 0.72) break;
    }
    let wide = 0; for (let i = 0; i < balls.length; i += 3) wide = Math.max(wide, Math.sqrt(balls[i] ** 2 + balls[i + 1] ** 2) + THICK);
    const lines = (f: Float32Array) => trace(f, m.n, m.n, 10).map((l) => l.map(([x, y]) => [(((x + 0.5) / m.n - 0.5) / 0.8 - mx) * k, -(((y + 0.5) / m.n - 0.5) / 0.8 - my) * k] as [number, number])).filter((l) => Math.abs(area(l)) > 0.05).map((l) => smooth(resample([...l].reverse(), Math.max(16, Math.round(perimeter(l) / 0.14))), 3)), core = lines(Float32Array.from(m.field, (d) => 10 - (d * k - grow)));
    const inks = m.colors.map((color, c) => ({ color, loops: lines(Float32Array.from(m.field, (d, i) => (m.label[i] === c ? 10 + Math.min(0.5, Math.max(0.02, -d * m.n * 0.8 * 0.5)) : 9.5))) })).filter((v) => v.loops.length);
    // The mean of its three ways to turn. One number keeps the heap calm, and nobody can tell from the outside.
    return { shape: { balls: Float64Array.from(balls), n: balls.length / 3, r: THICK, mass, inertia: mass * ((turn / n) * 0.72 + THICK * THICK * 0.3), wide }, k, grow, mx, my, core, inks };
  }
  return null;
}
export const ROUND: Shape = { balls: new Float64Array(3), n: 1, r: BALL, mass: 0.95, inertia: 0.95 * BALL * BALL * 0.5, wide: BALL };

// ---- the machine ----------------------------------------------------------------------------------------------

/** A finger as it hangs when closed: out from the claw's middle and up, bent under the toy. Then the pin it turns on. */
export const FINGER = { r: 0.46, path: [[1.7, -0.9], [5.1, -2.6], [5.9, -5.8], [4.6, -8.8], [1.5, -10.4]], open: 0.66, hub: 2.1 } as const;
const PIN = FINGER.path[0], SEGS = FINGER.path.length - 1, TURN = [[-0.5, 0.8660254037844386], [-0.5, -0.8660254037844386], [1, 0]] as const, HUB = 24, ARM = 34;
/** What the motor of each finger pushes with, the same on every try. */
export const GRIP = 26000;
const RUB = { toy: 0.34, wall: 0.3, finger: 0.7 };

export type Phase = "steer" | "down" | "close" | "up" | "carry" | "open";
export type Knock = { kind: "toy" | "wall" | "claw" | "chute" | "grab" | "let go" | "won"; hard: number; x: number; toy: number };
export type Machine = {
  seed: number; tick: number; n: number; shapes: Shape[]; kind: Uint8Array;
  p: Float64Array; q: Float64Array; v: Float64Array; w: Float64Array; calm: Uint16Array; asleep: Uint8Array;
  /** 1 once a toy has come out of the chute: it is no longer in the machine. */
  out: Uint8Array;
  claw: { phase: Phase; since: number; /** The carriage. */ x: number; z: number; vx: number; vz: number; /** Cable let out, and how fast. */ cable: number; reel: number; pull: number; /** The claw itself, and how it moves. */ p: Float64Array; v: Float64Array; /** How far each finger is open, and how fast it opens. */ a: Float64Array; w: Float64Array; slack: number };
  tries: number; won: number[]; knocks: Knock[]; keys: number;
  touch: Touch;
};
type Touch = { n: number; a: Int32Array; i: Int32Array; b: Int32Array; j: Int32Array; key: Float64Array; jn: Float64Array; jt: Float64Array; g: Float64Array; was: Map<number, number>; oldN: Float64Array; oldT: Float64Array };
const MOST = 6000, F = 26;
/** What stands still: the floor, four walls, the chute's two walls, its bottom. */
const FLOOR = 0, LEFT = 1, RIGHT = 2, REAR = 3, FRONT = 4, SIDE = 5, BACK = 6, TRAY = 7, LID = 8;

/** The same numbers everywhere: only what every device rounds alike (no Math.sin, which they don't). */
export function randomFrom(seed: number) { let s = (seed * 2654435761 + 12345) >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const sin = (a: number) => { const b = a * a; return a * (1 - (b / 6) * (1 - (b / 20) * (1 - (b / 42) * (1 - b / 72)))); };
export const cos = (a: number) => { const b = a * a; return 1 - (b / 2) * (1 - (b / 12) * (1 - (b / 30) * (1 - (b / 56) * (1 - b / 90)))); };

/** Where point `i` of finger `k` is, from the claw's middle, with the finger open by `a`. */
export function fingerPoint(k: number, i: number, a: number, out: number[] | Float64Array, o = 0) {
  const r = FINGER.path[i][0] - PIN[0], y = FINGER.path[i][1] - PIN[1], s = sin(a), c = cos(a), u = PIN[0] + r * c - y * s;
  out[o] = TURN[k][0] * u; out[o + 1] = PIN[1] + y * c + r * s; out[o + 2] = TURN[k][1] * u;
}

/** A full machine: the toys fall in one after another and come to rest before anyone plays. `rounds`: how many of them are round capsules. */
export function newMachine(...of: Parameters<typeof emptyMachine>): Machine { const m = emptyMachine(...of); pour(m); return m; }
/** The same machine with its toys still in the air: `pour` lets them fall. */
export function emptyMachine(seed: number, logo: LogoToy, rounds = 12, count = COUNT): Machine {
  const rnd = randomFrom(seed), n = count, m: Machine = {
    seed, tick: 0, n, shapes: [logo.shape, ROUND], kind: new Uint8Array(n), p: new Float64Array(n * 3), q: new Float64Array(n * 4), v: new Float64Array(n * 3), w: new Float64Array(n * 3), calm: new Uint16Array(n), asleep: new Uint8Array(n), out: new Uint8Array(n),
    claw: { phase: "steer", since: 0, x: 4, z: 0, vx: 0, vz: 0, cable: RAIL.up, reel: 0, pull: 0, p: Float64Array.of(4, RAIL.y - RAIL.up, 0), v: new Float64Array(3), a: new Float64Array(3), w: new Float64Array(3), slack: 0 },
    tries: 0, won: [], knocks: [], keys: 0,
    touch: { n: 0, a: new Int32Array(MOST), i: new Int32Array(MOST), b: new Int32Array(MOST), j: new Int32Array(MOST), key: new Float64Array(MOST), jn: new Float64Array(MOST), jt: new Float64Array(MOST * 3), g: new Float64Array(MOST * F), was: new Map(), oldN: new Float64Array(MOST), oldT: new Float64Array(MOST * 3) },
  };
  const order: number[] = Array.from({ length: n }, (_, i) => (i < rounds ? 1 : 0));
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  for (let i = 0; i < n; i++) {
    m.kind[i] = order[i];
    // Layers of seven over the part that is not the chute, high enough apart not to touch.
    const spot = [[-20, -7], [-6, -7], [7, -7], [20, -7], [-5, 6.5], [8, 6.5], [20.5, 6.5]][i % 7], layer = Math.floor(i / 7);
    m.p.set([spot[0] + (rnd() - 0.5) * 3, 8 + layer * 13 + (rnd() - 0.5), spot[1] + (rnd() - 0.5) * 3], i * 3);
    let a = 0, b = 0, c = 0, d = 0, l = 2;
    while (l > 1 || l < 0.05) { a = rnd() * 2 - 1; b = rnd() * 2 - 1; c = rnd() * 2 - 1; d = rnd() * 2 - 1; l = a * a + b * b + c * c + d * d; }
    l = Math.sqrt(l); m.q.set([a / l, b / l, c / l, d / l], i * 4);
  }
  return m;
}
/** Lets the toys fall for some ticks and says whether they lie still. However it is cut up, the heap comes out the same; once it is full, it is not poured again. */
export function pour(m: Machine, ticks = HZ * 10): boolean {
  while (ticks--) {
    if (m.tick >= HZ * 9 || (m.tick > HZ && m.asleep.every(Boolean))) { m.asleep.fill(1); m.v.fill(0); m.w.fill(0); m.tick = 0; m.knocks = []; return true; }
    tick(m, true); m.tick++;
  }
  return false;
}

/** One tick, 1/120 s, with `keys` held down. */
export function step(m: Machine, keys: number): void {
  const c = m.claw, was = m.keys;
  m.tick++; m.knocks = []; m.keys = keys; c.since++;
  const go = (p: Phase) => { c.phase = p; c.since = 0; c.slack = 0; };
  let tx = 0, tz = 0;
  if (c.phase === "steer") {
    tx = ((keys & KEYS.right ? 1 : 0) - (keys & KEYS.left ? 1 : 0)) * SPEED.steer; tz = ((keys & KEYS.front ? 1 : 0) - (keys & KEYS.back ? 1 : 0)) * SPEED.steer;
    if (keys & KEYS.drop && !(was & KEYS.drop)) { go("down"); m.tries++; }
  }
  // Down until the claw lies on something and the cable goes slack, or there is no more cable. Over the chute it stays above its walls.
  const least = c.x < CHUTE.x + 7.5 && c.z > CHUTE.z - 7.5 ? RAIL.y - CHUTE.tall - 11.5 : RAIL.down;
  let reel = 0;
  if (c.phase === "down") { reel = SPEED.down; c.slack = c.pull <= 0 ? c.slack + 1 : 0; if (c.slack > 5 || c.cable >= least) { go("close"); reel = 0; } }
  if (c.phase === "close" && c.since > HZ * 0.85) go("up");
  if (c.phase === "up") { reel = -SPEED.up * Math.min(1, c.since / 24); if (c.cable <= RAIL.up) go("carry"); }
  if (c.phase === "carry") {
    const dx = HOME.x - c.x, dz = HOME.z - c.z, d = Math.sqrt(dx * dx + dz * dz), s = Math.min(SPEED.steer * 0.9, Math.sqrt(2 * 45 * d));
    if (d < 0.15) { if (c.since > 20) go("open"); } else { tx = (dx / d) * s; tz = (dz / d) * s; }
  }
  if (c.phase === "open" && c.since > HZ * 1.3) { go("steer"); }
  const ease = SPEED.push / HZ;
  c.vx += Math.max(-ease, Math.min(ease, tx - c.vx)); c.vz += Math.max(-ease, Math.min(ease, tz - c.vz));
  c.x += c.vx / HZ; c.z += c.vz / HZ;
  if (Math.abs(c.x) > RAIL.x) { c.x = Math.sign(c.x) * RAIL.x; c.vx = 0; }
  if (Math.abs(c.z) > RAIL.z) { c.z = Math.sign(c.z) * (RAIL.z); c.vz = 0; }
  c.reel += Math.max(-1.2, Math.min(1.2, reel - c.reel));
  if (c.phase === "close") c.reel = 0;
  c.cable = Math.max(RAIL.up, Math.min(RAIL.down, c.cable + c.reel / HZ));
  if (c.cable <= RAIL.up && c.reel < 0) c.reel = 0;
  tick(m, false);
  for (let i = 0; i < m.n; i++) if (!m.out[i] && m.p[i * 3 + 1] < -6) { m.out[i] = 1; m.won.push(i); m.knocks.push({ kind: "won", hard: 1, x: m.p[i * 3], toy: i }); }
}

/** Whether the claw is closing or closed: on the way up and over to the chute, and until it lets go there. */
const holding = (p: Phase) => p === "close" || p === "up" || p === "carry" || p === "steer";

function tick(m: Machine, filling: boolean) {
  const { p, q, v, w, touch: t, claw: c } = m, bw = new Float64Array(m.n * 66), at = (i: number) => {
    // Every ball of toy i, turned with it, from its middle.
    const s = m.shapes[m.kind[i]], x = q[i * 4], y = q[i * 4 + 1], z = q[i * 4 + 2], u = q[i * 4 + 3];
    for (let k = 0; k < s.n; k++) {
      const a = s.balls[k * 3], b = s.balls[k * 3 + 1], d = s.balls[k * 3 + 2], e = 2 * (y * d - z * b), f = 2 * (z * a - x * d), g = 2 * (x * b - y * a), o = i * 66 + k * 3;
      bw[o] = a + u * e + y * g - z * f; bw[o + 1] = b + u * f + z * e - x * g; bw[o + 2] = d + u * g + x * f - y * e;
    }
  };
  // ---- who may touch whom in this tick
  t.was.clear(); t.oldN.set(t.jn.subarray(0, t.n)); t.oldT.set(t.jt.subarray(0, t.n * 3));
  for (let k = 0; k < t.n; k++) t.was.set(t.key[k], k);
  t.n = 0;
  const add = (a: number, i: number, b: number, j: number) => {
    if (t.n >= MOST) return;
    const k = t.n++, key = ((a * 22 + i) * 64 + b + 16) * 32 + j, old = t.was.get(key);
    t.a[k] = a; t.i[k] = i; t.b[k] = b; t.j[k] = j; t.key[k] = key; t.jn[k] = old === undefined ? -1 : t.oldN[old];
    for (let d = 0; d < 3; d++) t.jt[k * 3 + d] = old === undefined ? 0 : t.oldT[old * 3 + d];
  };
  for (let i = 0; i < m.n; i++) if (!m.out[i]) at(i);
  const speed = (i: number) => v[i * 3] ** 2 + v[i * 3 + 1] ** 2 + v[i * 3 + 2] ** 2 + 9 * (w[i * 3] ** 2 + w[i * 3 + 1] ** 2 + w[i * 3 + 2] ** 2), wake = (i: number) => { m.asleep[i] = 0; m.calm[i] = 0; };
  const M = 0.45;
  for (let a = 0; a < m.n; a++) {
    if (m.out[a]) continue;
    const A = m.shapes[m.kind[a]], ax = p[a * 3], ay = p[a * 3 + 1], az = p[a * 3 + 2];
    for (let b = a + 1; b < m.n; b++) {
      if (m.out[b] || (m.asleep[a] && m.asleep[b])) continue;
      const B = m.shapes[m.kind[b]], dx = p[b * 3] - ax, dy = p[b * 3 + 1] - ay, dz = p[b * 3 + 2] - az, far = A.wide + B.wide + M;
      if (dx * dx + dy * dy + dz * dz > far * far) continue;
      const r = A.r + B.r, near = (r + M) ** 2;
      let least = 1e9;
      for (let i = 0; i < A.n; i++) for (let j = 0; j < B.n; j++) {
        const o = a * 66 + i * 3, u = b * 66 + j * 3, x = dx + bw[u] - bw[o], y = dy + bw[u + 1] - bw[o + 1], z = dz + bw[u + 2] - bw[o + 2], d = x * x + y * y + z * z;
        if (d < near) { add(a, i, b, j); least = Math.min(least, d); }
      }
      if (least < (r + 0.06) ** 2) { if (m.asleep[a] && speed(b) > 30) wake(a); if (m.asleep[b] && speed(a) > 30) wake(b); }
    }
    const hx = ax - c.p[0], hy = ay - c.p[1] + 5, hz = az - c.p[2], close = !filling && hx * hx + hy * hy + hz * hz < (A.wide + 12) ** 2;
    if (!close && m.asleep[a]) continue;
    for (let i = 0; i < A.n; i++) {
      const o = a * 66 + i * 3, x = ax + bw[o], y = ay + bw[o + 1], z = az + bw[o + 2], r = A.r + M;
      if (!m.asleep[a]) {
        const inside = x < CHUTE.x && z > CHUTE.z;
        if (inside ? y + CHUTE.deep < r : y < r) add(a, i, -1, inside ? TRAY : FLOOR);
        if (x + BOX.x < r) add(a, i, -1, LEFT);
        if (BOX.x - x < r) add(a, i, -1, RIGHT);
        if (z + BOX.z < r) add(a, i, -1, REAR);
        if (BOX.z - z < r) add(a, i, -1, FRONT);
        if (y < CHUTE.tall + r || filling) { if (Math.abs(x - CHUTE.x) < r + CHUTE.thick && z > CHUTE.z - r - 1) add(a, i, -1, SIDE); if (Math.abs(z - CHUTE.z) < r + CHUTE.thick && x < CHUTE.x + r + 1) add(a, i, -1, BACK); }
        // Nothing falls into the chute while the machine is being filled.
        if (filling && x < CHUTE.x + r && z > CHUTE.z - r) add(a, i, -1, LID);
      }
      if (close) for (let k = 0; k < 4; k++) add(a, i, -2 - k, 0);
    }
  }
  // ---- the steps
  const g = t.g, fp = new Float64Array(3 * 15), tight = holding(c.phase), want = tight ? -2.6 : 4.5, most = (tight ? GRIP : 20000) * H;
  const om = 2 * Math.PI * 60, a1 = 20 + H * om, a2 = H * om * a1, a3 = 1 / (1 + a2), rate = om / a1, hold = a2 * a3;
  const ax = c.x - c.vx / HZ, az = c.z - c.vz / HZ;
  const solve = (push: boolean) => {
    for (let k = 0; k < t.n; k++) {
      const o = k * F, sep = g[o + 6];
      if (sep > 0.4) continue;
      const a = t.a[k] * 3, b = t.b[k], nx = g[o], ny = g[o + 1], nz = g[o + 2], rx = g[o + 3], ry = g[o + 4], rz = g[o + 5], still = m.asleep[t.a[k]] ? 0 : 1;
      let ux = v[a] + w[a + 1] * rz - w[a + 2] * ry, uy = v[a + 1] + w[a + 2] * rx - w[a] * rz, uz = v[a + 2] + w[a] * ry - w[a + 1] * rx;
      const sx = g[o + 7], sy = g[o + 8], sz = g[o + 9];
      if (b >= 0) { const d = b * 3; ux -= v[d] + w[d + 1] * sz - w[d + 2] * sy; uy -= v[d + 1] + w[d + 2] * sx - w[d] * sz; uz -= v[d + 2] + w[d] * sy - w[d + 1] * sx; }
      else if (b < -1) { const f = b === -5 ? 0 : c.w[-2 - b]; ux -= c.v[0] + f * sx; uy -= c.v[1] + f * sy; uz -= c.v[2] + f * sz; }
      const vn = ux * nx + uy * ny + uz * nz, jn = t.jn[k];
      let bias = 0, ms = 1, is = 0;
      if (sep > 0) bias = sep / H; else if (push) { bias = Math.max(rate * (sep + 0.015 > 0 ? 0 : sep + 0.015), -90); ms = hold; is = a3; }
      const next = Math.max(0, jn - g[o + 10] * ms * (vn + bias) - is * jn), dn = next - jn;
      t.jn[k] = next;
      // Rubbing: against the way it slides, at most a share of the push.
      const e = k * 3, tx = ux - vn * nx, ty = uy - vn * ny, tz = uz - vn * nz, mt = g[o + 11], cap = g[o + 12] * next, ox = t.jt[e], oy = t.jt[e + 1], oz = t.jt[e + 2];
      let jx = ox - mt * tx, jy = oy - mt * ty, jz = oz - mt * tz;
      const l = Math.sqrt(jx * jx + jy * jy + jz * jz); if (l > cap) { const s = l > 0 ? cap / l : 0; jx *= s; jy *= s; jz *= s; }
      t.jt[e] = jx; t.jt[e + 1] = jy; t.jt[e + 2] = jz;
      const px = dn * nx + jx - ox, py = dn * ny + jy - oy, pz = dn * nz + jz - oz;
      apply(k, px, py, pz);
      // A little drag on rolling, so round capsules come to rest too.
      if (still && next > 0) { const wx = w[a] - (b >= 0 ? w[b * 3] : 0), wy = w[a + 1] - (b >= 0 ? w[b * 3 + 1] : 0), wz = w[a + 2] - (b >= 0 ? w[b * 3 + 2] : 0), wl = Math.sqrt(wx * wx + wy * wy + wz * wz), I = m.shapes[m.kind[t.a[k]]].inertia, J = Math.min(0.06 * next, wl * I * 0.4); if (wl > 1e-9) { const s = J / wl; w[a] -= (wx * s) / I; w[a + 1] -= (wy * s) / I; w[a + 2] -= (wz * s) / I; if (b >= 0 && !m.asleep[b]) { const Ib = m.shapes[m.kind[b]].inertia; w[b * 3] += (wx * s) / Ib; w[b * 3 + 1] += (wy * s) / Ib; w[b * 3 + 2] += (wz * s) / Ib; } } }
    }
    if (filling) return;
    // The motors and the stops of the fingers, then the cable, which can only pull.
    for (let k = 0; k < 3; k++) {
      const d = Math.max(-most, Math.min(most, g[MOTOR + k] + (want - c.w[k]) * ARM)); c.w[k] += (d - g[MOTOR + k]) / ARM; g[MOTOR + k] = d;
      const lo = c.a[k], hi = FINGER.open - c.a[k];
      if (c.w[k] * H < -lo) c.w[k] = -lo / H; if (c.w[k] * H > hi) c.w[k] = hi / H;
    }
    const dx = c.p[0] - ax, dy = c.p[1] - RAIL.y, dz = c.p[2] - az, d = Math.sqrt(dx * dx + dy * dy + dz * dz), ux = dx / d, uy = dy / d, uz = dz / d, gap = c.cable - d, vn = (c.v[0] - c.vx) * ux + c.v[1] * uy + (c.v[2] - c.vz) * uz - c.reel;
    const next = Math.max(0, g[ROPE] + HUB * (vn - (gap > 0 ? gap / H : push ? Math.max(gap * 60, -60) : 0))), j = next - g[ROPE];
    g[ROPE] = next; c.v[0] -= (j / HUB) * ux; c.v[1] -= (j / HUB) * uy; c.v[2] -= (j / HUB) * uz;
  };
  const apply = (k: number, px: number, py: number, pz: number) => {
    const o = k * F, a = t.a[k], b = t.b[k], d = a * 3;
    if (!m.asleep[a]) { const s = m.shapes[m.kind[a]], i = 1 / s.mass, I = 1 / s.inertia, rx = g[o + 3], ry = g[o + 4], rz = g[o + 5]; v[d] += px * i; v[d + 1] += py * i; v[d + 2] += pz * i; w[d] += (ry * pz - rz * py) * I; w[d + 1] += (rz * px - rx * pz) * I; w[d + 2] += (rx * py - ry * px) * I; }
    const sx = g[o + 7], sy = g[o + 8], sz = g[o + 9];
    if (b >= 0) { if (!m.asleep[b]) { const s = m.shapes[m.kind[b]], i = 1 / s.mass, I = 1 / s.inertia, e = b * 3; v[e] -= px * i; v[e + 1] -= py * i; v[e + 2] -= pz * i; w[e] -= (sy * pz - sz * py) * I; w[e + 1] -= (sz * px - sx * pz) * I; w[e + 2] -= (sx * py - sy * px) * I; } }
    else if (b < -1) { c.v[0] -= px / HUB; c.v[1] -= py / HUB; c.v[2] -= pz / HUB; if (b !== -5) c.w[-2 - b] -= (px * sx + py * sy + pz * sz) / ARM; }
  };
  g.fill(0, MOTOR, ROPE + 1);
  let pulled = 0;
  for (let s = 0; s < SUB; s++) {
    for (let i = 0; i < m.n; i++) { if (m.out[i] || m.asleep[i]) continue; const k = i * 3; v[k + 1] -= G * H; for (let d = 0; d < 3; d++) { v[k + d] *= 1 - 0.25 * H; w[k + d] *= 1 - 1.4 * H; } }
    if (!filling) { c.v[1] -= G * H; c.v[0] *= 1 - 1.1 * H; c.v[2] *= 1 - 1.1 * H; for (let k = 0; k < 3; k++) for (let i = 0; i <= SEGS; i++) fingerPoint(k, i, c.a[k], fp, (k * 5 + i) * 3); }
    for (let i = 0; i < m.n; i++) if (!m.out[i] && !m.asleep[i] && s) at(i);
    // Where each pair touches now.
    for (let k = 0; k < t.n; k++) {
      const a = t.a[k], b = t.b[k], o = k * F, A = m.shapes[m.kind[a]], u = a * 66 + t.i[k] * 3, bx = bw[u], by = bw[u + 1], bz = bw[u + 2], x = p[a * 3] + bx, y = p[a * 3 + 1] + by, z = p[a * 3 + 2] + bz;
      let nx = 0, ny = 0, nz = 0, sep = 0, sx = 0, sy = 0, sz = 0, inv = m.asleep[a] ? 0 : 1 / A.mass, spin = m.asleep[a] ? 0 : 1 / A.inertia, im = 0, tm = 0, rub = RUB.wall;
      if (b >= 0) {
        const B = m.shapes[m.kind[b]], e = b * 66 + t.j[k] * 3; nx = x - p[b * 3] - bw[e]; ny = y - p[b * 3 + 1] - bw[e + 1]; nz = z - p[b * 3 + 2] - bw[e + 2];
        const d = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1e-9; nx /= d; ny /= d; nz /= d; sep = d - A.r - B.r;
        sx = bw[e] + nx * B.r; sy = bw[e + 1] + ny * B.r; sz = bw[e + 2] + nz * B.r; rub = RUB.toy;
        if (!m.asleep[b]) { const c1 = sy * nz - sz * ny, c2 = sz * nx - sx * nz, c3 = sx * ny - sy * nx; im = 1 / B.mass + (c1 * c1 + c2 * c2 + c3 * c3) / B.inertia; tm = 1 / B.mass + (sx * sx + sy * sy + sz * sz) / B.inertia; }
      } else if (b === -1) {
        const j = t.j[k];
        if (j === FLOOR) { ny = 1; sep = y - A.r; } else if (j === TRAY) { ny = 1; sep = y + CHUTE.deep - A.r; }
        else if (j === LEFT) { nx = 1; sep = x + BOX.x - A.r; } else if (j === RIGHT) { nx = -1; sep = BOX.x - x - A.r; }
        else if (j === REAR) { nz = 1; sep = z + BOX.z - A.r; } else if (j === FRONT) { nz = -1; sep = BOX.z - z - A.r; }
        else if (j === LID) { const dx = x - CHUTE.x, dz = CHUTE.z - z; if (dx > dz) { nx = 1; sep = dx - A.r; } else { nz = -1; sep = dz - A.r; } }
        else { // the nearest point of a thin upright wall
          const side = j === SIDE, T = CHUTE.thick / 2, qx = side ? Math.max(CHUTE.x - T, Math.min(CHUTE.x + T, x)) : Math.min(CHUTE.x + T, x), qz = side ? Math.max(CHUTE.z - T, z) : Math.max(CHUTE.z - T, Math.min(CHUTE.z + T, z)), qy = Math.min(CHUTE.tall, y);
          nx = x - qx; ny = y - qy; nz = z - qz; const d = Math.sqrt(nx * nx + ny * ny + nz * nz);
          if (d < 1e-6) { nx = side ? 1 : 0; ny = 0; nz = side ? 0 : -1; sep = -A.r; } else { nx /= d; ny /= d; nz /= d; sep = d - A.r; }
        }
      } else {
        const f = -2 - b, hx = x - c.p[0], hy = y - c.p[1], hz = z - c.p[2]; let best = 1e9, qx = 0, qy = 0, qz = 0, R: number = FINGER.r;
        if (f === 3) { R = FINGER.hub; best = hx * hx + hy * hy + hz * hz; }
        else for (let i = 0; i < SEGS; i++) { const e = (f * 5 + i) * 3, dx = fp[e + 3] - fp[e], dy = fp[e + 4] - fp[e + 1], dz = fp[e + 5] - fp[e + 2], h = Math.max(0, Math.min(1, ((hx - fp[e]) * dx + (hy - fp[e + 1]) * dy + (hz - fp[e + 2]) * dz) / (dx * dx + dy * dy + dz * dz))), X = fp[e] + dx * h, Y = fp[e + 1] + dy * h, Z = fp[e + 2] + dz * h, d = (hx - X) ** 2 + (hy - Y) ** 2 + (hz - Z) ** 2; if (d < best) { best = d; qx = X; qy = Y; qz = Z; } }
        const d = Math.sqrt(best) || 1e-9; nx = (hx - qx) / d; ny = (hy - qy) / d; nz = (hz - qz) / d; sep = d - R - A.r; rub = RUB.finger;
        im = tm = 1 / HUB;
        // How the spot moves when the finger opens.
        if (f < 3) { const px = qx + nx * R, py = qy + ny * R - PIN[1], pz = qz + nz * R, out = px * TURN[f][0] + pz * TURN[f][1] - PIN[0]; sx = -py * TURN[f][0]; sy = out; sz = -py * TURN[f][1]; const sn = sx * nx + sy * ny + sz * nz; im += (sn * sn) / ARM; tm += (sx * sx + sy * sy + sz * sz) / ARM; }
        if (sep < 0.02 && m.asleep[a]) { wake(a); inv = 1 / A.mass; spin = 1 / A.inertia; }
      }
      const rx = bx - nx * A.r, ry = by - ny * A.r, rz = bz - nz * A.r, c1 = ry * nz - rz * ny, c2 = rz * nx - rx * nz, c3 = rx * ny - ry * nx, N = inv + (c1 * c1 + c2 * c2 + c3 * c3) * spin + im, T = inv + (rx * rx + ry * ry + rz * rz) * spin + tm;
      g[o] = nx; g[o + 1] = ny; g[o + 2] = nz; g[o + 3] = rx; g[o + 4] = ry; g[o + 5] = rz; g[o + 6] = sep; g[o + 7] = sx; g[o + 8] = sy; g[o + 9] = sz; g[o + 10] = N > 0 ? 1 / N : 0; g[o + 11] = T > 0 ? 1 / T : 0; g[o + 12] = rub;
      if (t.jn[k] < 0) {
        // A new touch: worth a sound when it is quick.
        t.jn[k] = 0;
        if (sep < 0.3 && !filling) { const e = a * 3, un = (v[e] - (b >= 0 ? v[b * 3] : b < -1 ? c.v[0] : 0)) * nx + (v[e + 1] - (b >= 0 ? v[b * 3 + 1] : b < -1 ? c.v[1] : 0)) * ny + (v[e + 2] - (b >= 0 ? v[b * 3 + 2] : b < -1 ? c.v[2] : 0)) * nz; if (un < -26) m.knocks.push({ kind: b >= 0 ? "toy" : b < -1 ? "claw" : y < 0 ? "chute" : "wall", hard: Math.min(1, -un / 220), x, toy: a }); }
      }
      if (sep > 0.4) { t.jn[k] = 0; t.jt[k * 3] = t.jt[k * 3 + 1] = t.jt[k * 3 + 2] = 0; continue; }
      const jt = t.jt[k * 3] * nx + t.jt[k * 3 + 1] * ny + t.jt[k * 3 + 2] * nz; t.jt[k * 3] -= jt * nx; t.jt[k * 3 + 1] -= jt * ny; t.jt[k * 3 + 2] -= jt * nz;
      if (t.jn[k]) apply(k, t.jn[k] * nx + t.jt[k * 3], t.jn[k] * ny + t.jt[k * 3 + 1], t.jn[k] * nz + t.jt[k * 3 + 2]);
    }
    if (!filling) { g[MOTOR] = g[MOTOR + 1] = g[MOTOR + 2] = 0; g[ROPE] = 0; }
    solve(true); solve(true);
    for (let i = 0; i < m.n; i++) {
      if (m.out[i] || m.asleep[i]) continue;
      const k = i * 3, e = i * 4; for (let d = 0; d < 3; d++) p[k + d] += v[k + d] * H;
      const x = q[e], y = q[e + 1], z = q[e + 2], u = q[e + 3], wx = (w[k] * H) / 2, wy = (w[k + 1] * H) / 2, wz = (w[k + 2] * H) / 2, X = x + wx * u + wy * z - wz * y, Y = y + wy * u + wz * x - wx * z, Z = z + wz * u + wx * y - wy * x, U = u - wx * x - wy * y - wz * z, l = 1 / Math.sqrt(X * X + Y * Y + Z * Z + U * U);
      q[e] = X * l; q[e + 1] = Y * l; q[e + 2] = Z * l; q[e + 3] = U * l;
    }
    if (!filling) { for (let d = 0; d < 3; d++) c.p[d] += c.v[d] * H; for (let k = 0; k < 3; k++) c.a[k] = Math.max(0, Math.min(FINGER.open, c.a[k] + c.w[k] * H)); }
    solve(false);
    pulled = Math.max(pulled, g[ROPE]);
  }
  c.pull = pulled;
  // ---- rest: what has hardly moved for a while stands still until something moves it.
  for (let i = 0; i < m.n; i++) {
    if (m.out[i] || m.asleep[i]) continue;
    m.calm[i] = speed(i) < 5 ? m.calm[i] + 1 : 0;
    if (m.calm[i] > 40) { m.asleep[i] = 1; v.fill(0, i * 3, i * 3 + 3); w.fill(0, i * 3, i * 3 + 3); }
  }
}
const MOTOR = MOST * F - 8, ROPE = MOTOR + 3;

/** The fingers that touch toy `i` now: how many, for the page's words and for finding a good moment. */
export function fingersOn(m: Machine, i: number): number {
  let on = 0;
  for (let k = 0; k < m.touch.n; k++) if (m.touch.a[k] === i && m.touch.b[k] <= -2 && m.touch.b[k] >= -4 && m.touch.jn[k] > 0) on |= 1 << (-2 - m.touch.b[k]);
  return (on & 1) + ((on >> 1) & 1) + (on >> 2);
}

// ---- the player -----------------------------------------------------------------------------------------------

export type Input = [tick: number, keys: number];
/** A game as the list of its key changes: from `tick` on, `keys` are held. */
export function play(m: Machine, inputs: Input[], ticks: number, see?: (m: Machine) => void): Machine {
  for (let i = 0, keys = 0; m.tick < ticks; ) { while (i < inputs.length && inputs[i][0] <= m.tick) keys = inputs[i++][1]; step(m, keys); see?.(m); }
  return m;
}
/** The keys that bring the carriage over a spot, allowing for the way it takes to stop; 0 when it is there. */
export function steerTo(m: Machine, x: number, z: number): number {
  const c = m.claw, stop = (v: number) => (v * Math.abs(v)) / (2 * SPEED.push), dx = Math.max(-RAIL.x, Math.min(RAIL.x, x)) - c.x - stop(c.vx), dz = Math.max(-RAIL.z, Math.min(RAIL.z, z)) - c.z - stop(c.vz);
  return (dx > 0.25 ? KEYS.right : dx < -0.25 ? KEYS.left : 0) | (dz > 0.25 ? KEYS.front : dz < -0.25 ? KEYS.back : 0);
}
/** The toys worth going for: near the top and clear of the walls, best first. */
export function targets(m: Machine): number[] {
  return Array.from({ length: m.n }, (_, i) => i).filter((i) => !m.out[i] && Math.abs(m.p[i * 3]) < RAIL.x + 1 && Math.abs(m.p[i * 3 + 2]) < RAIL.z + 1 && !(m.p[i * 3] < CHUTE.x + 6 && m.p[i * 3 + 2] > CHUTE.z - 6)).sort((a, b) => m.p[b * 3 + 1] - m.p[a * 3 + 1]);
}
/** What the claw would come down on: the highest point straight below it, the toy it belongs to (-1 is the floor), and how far that toy's middle is to the side. */
export function under(m: Machine, x = m.claw.x, z = m.claw.z): { y: number; toy: number; off: number } {
  let y = 0, toy = -1;
  for (let i = 0; i < m.n; i++) {
    if (m.out[i]) continue;
    const s = m.shapes[m.kind[i]], dx = x - m.p[i * 3], dz = z - m.p[i * 3 + 2];
    if (dx * dx + dz * dz > s.wide * s.wide) continue;
    // Over the hole of a ring the ring still counts.
    if (dx * dx + dz * dz < 2.6 && m.p[i * 3 + 1] + s.r > y) { y = m.p[i * 3 + 1] + s.r; toy = i; }
    const X = m.q[i * 4], Y = m.q[i * 4 + 1], Z = m.q[i * 4 + 2], W = m.q[i * 4 + 3];
    for (let k = 0; k < s.n; k++) {
      const a = s.balls[k * 3], b = s.balls[k * 3 + 1], d = s.balls[k * 3 + 2], e = 2 * (Y * d - Z * b), f = 2 * (Z * a - X * d), g = 2 * (X * b - Y * a);
      const u = a + W * e + Y * g - Z * f - dx, w = d + W * g + X * f - Y * e - dz, h = s.r * s.r - u * u - w * w;
      if (h > 0) { const top = m.p[i * 3 + 1] + b + W * f + Z * e - X * g + Math.sqrt(h); if (top > y) { y = top; toy = i; } }
    }
  }
  return { y, toy, off: toy < 0 ? 0 : Math.hypot(x - m.p[toy * 3], z - m.p[toy * 3 + 2]) };
}
/** Where the claw lines itself up when the player lets go: over the middle of the toy below it, or of the toy that lies on top of that middle. Over the floor or the chute it stays where it stops. */
export function settle(m: Machine): { x: number; y: number; z: number; toy: number } {
  const c = m.claw, stop = (v: number) => (v * Math.abs(v)) / (2 * SPEED.push), on = (v: number, most: number) => Math.max(-most, Math.min(most, v));
  let x = on(c.x + stop(c.vx), RAIL.x), z = on(c.z + stop(c.vz), RAIL.z), u = under(m, x, z);
  for (let n = 0, was = -1; n < 4 && u.toy >= 0 && u.toy !== was; n++) {
    const a = on(m.p[u.toy * 3], RAIL.x), b = on(m.p[u.toy * 3 + 2], RAIL.z);
    if (chuteAt(x, z) || chuteAt(a, b)) break;
    was = u.toy; x = a; z = b; u = under(m, x, z);
  }
  return { x, y: u.y, z, toy: u.toy };
}
/** Over the chute there is nothing to pick up. */
export const overChute = (m: Machine) => chuteAt(m.claw.x, m.claw.z);
const chuteAt = (x: number, z: number) => x < CHUTE.x + 1.5 && z > CHUTE.z - 1.5;
/** The claw hangs straight below its carriage. Dropped while it still swings, it comes down up to 2 cm beside its mark. */
export const still = ({ claw: c }: Machine) => Math.hypot(c.p[0] - c.x, c.p[2] - c.z, c.v[0] / 9, c.v[2] / 9) < 0.35;
/** Plays one whole try at a spot, dropping when the claw hangs still, and says which toys came out. */
export function tryAt(m: Machine, x: number, z: number, see?: (m: Machine) => void, keys?: Input[]): number[] {
  const had = m.won.length; let last = -1;
  const press = (k: number) => { if (k !== last) keys?.push([m.tick, k]); last = k; step(m, k); see?.(m); };
  for (let calm = 0, left = HZ * 12; (calm < 12 || !still(m)) && left--; ) { const k = steerTo(m, x, z); calm = k ? 0 : calm + 1; press(k);  }
  press(KEYS.drop); press(0);
  for (let i = 0; i < HZ * 14 && m.claw.phase !== "steer"; i++) press(0);
  return m.won.slice(had);
}

// ---- the link -------------------------------------------------------------------------------------------------

/** What the host puts in the toys: up to five short lines, dealt round to all of them. */
export type Setup = { seed: number; /** Which of the logo's colors the cabinet has. */ lead: number; lines: string[] };
export const LINES = { most: 5, long: 48 } as const;
export const cleanSetup = (s: { seed: unknown; lead: unknown; lines: unknown }): Setup => ({ lead: Number.isInteger(s.lead) && (s.lead as number) >= 0 && (s.lead as number) < 8 ? (s.lead as number) : 0, seed: Number.isInteger(s.seed) && (s.seed as number) > 0 && (s.seed as number) < 1e6 ? (s.seed as number) : 1, lines: (Array.isArray(s.lines) ? s.lines : []).slice(0, LINES.most).map((l) => cleanWords(l, LINES.long)).filter(Boolean) });
/** The line in toy `i`, or "" when the host wrote none. */
export const lineIn = (s: Pick<Setup, "lines">, i: number) => (s.lines.length ? s.lines[i % s.lines.length] : "");

/** Everything is behind the #, which browsers do not send to a server: `packed` is the logo (lib/game/link), then the seed, the cabinet's color and the lines. */
export const clawLink = (origin: string, packed: string, s: Setup) => { const c = cleanSetup(s); return `${origin}/claw#${packed}~${to64(deflateSync(strToU8(JSON.stringify([c.seed, c.lead, ...c.lines])), { level: 9 }))}`; };
export function readClawLink(hash: string): { packed: string | null; setup: Setup | null } {
  const [packed, words] = hash.replace(/^#/, "").split("~");
  if (!packed || packed.length < 2) return { packed: null, setup: null };
  try {
    if (!words || words.length > 1200) return { packed, setup: null };
    const v: unknown = JSON.parse(strFromU8(inflateSync(from64(words), { out: new Uint8Array(4096) })));
    return { packed, setup: Array.isArray(v) ? cleanSetup({ seed: v[0], lead: v[1], lines: v.slice(2) }) : null };
  } catch { return { packed, setup: null }; }
}
