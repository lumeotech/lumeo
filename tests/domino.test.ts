import assert from "node:assert/strict";
import { test } from "node:test";
import { anglesAt, aspectFor, CELLS, dominoLink, fieldOf, frontAt, leanOn, linesOf, longFor, paintField, PIECE, PITCH, planPdf, readDominoLink, runOf, SIZES, tileOf, type Field, type P2 } from "../src/lib/domino.ts";
import { labelAt, markOf, type Mark } from "../src/lib/logo-mark.ts";

/** A bold two-color mark: a ring with a dot of the other color. */
function ring(): Mark {
  const n = 240, rgba = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const r = Math.hypot(x - 120, y - 120); if (r < 118 && r > 70) rgba.set([230, 60, 30, 255], (y * n + x) * 4); else if (r < 38) rgba.set([20, 60, 220, 255], (y * n + x) * 4); }
  return markOf({ w: n, h: n, rgba }, ["#E63C1E", "#143CDC"]);
}
const mark = ring(), FIELDS = Object.values(SIZES).map((s) => fieldOf(s.count, aspectFor(mark)));
const corners = (f: Field, i: number, w: number, d: number): P2[] => { const c = Math.cos(f.dir[i]), s = Math.sin(f.dir[i]); return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) => [f.x[i] + (a * d * c - b * w * s) / 2, f.y[i] + (a * d * s + b * w * c) / 2]); };
const apart = (a: P2[], b: P2[]) => [[a[0], a[1]], [a[1], a[2]], [b[0], b[1]], [b[1], b[2]]].some(([p, q]) => {
  const nx = q[1] - p[1], ny = p[0] - q[0], on = (l: P2[]) => l.map(([x, y]) => x * nx + y * ny), u = on(a), v = on(b);
  return Math.max(...u) <= Math.min(...v) || Math.max(...v) <= Math.min(...u);
});

test("domino: one chain through exactly the promised number, every domino once, none of them in another's way", () => {
  FIELDS.forEach((f, k) => {
    assert.equal(f.n, Object.values(SIZES)[k].count);
    for (let i = 1; i < f.n; i++) {
      const step = Math.hypot(f.x[i] - f.x[i - 1], f.y[i] - f.y[i - 1]), turn = Math.abs(Math.atan2(Math.sin(f.dir[i] - f.dir[i - 1]), Math.cos(f.dir[i] - f.dir[i - 1])));
      assert.ok(step > PITCH * 0.96 && step < PITCH * 1.01, `step ${i} is ${step}`);
      assert.ok(turn < 0.7, `turn ${i} is ${turn}`);
    }
    const cell = 40, grid = new Map<string, number[]>();
    for (let i = 0; i < f.n; i++) { const key = `${Math.floor(f.x[i] / cell)},${Math.floor(f.y[i] / cell)}`; grid.set(key, [...(grid.get(key) ?? []), i]); }
    for (let i = 0; i < f.n; i++) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of grid.get(`${Math.floor(f.x[i] / cell) + a},${Math.floor(f.y[i] / cell) + b}`) ?? []) if (j > i) assert.ok(apart(corners(f, i, PIECE.wide, PIECE.thick), corners(f, j, PIECE.wide, PIECE.thick)), `dominoes ${i} and ${j} overlap`);
    // The parts of the plan cover the chain from the first to the last without a gap.
    let next = 0;
    for (const l of linesOf(f)) { assert.equal(l.first, next); assert.ok(l.count > 0 && l.count <= CELLS); next += l.count; }
    assert.equal(next, f.n);
  });
});

test("domino: fall times go up along the chain, and none falls before the one before it touches it", () => {
  for (const f of FIELDS) {
    const r = runOf(f), now = new Float32Array(f.n);
    for (let i = 0; i < f.n; i++) assert.ok(r.start[i + 1] > r.start[i]);
    assert.equal(r.seconds, r.start[f.n]);
    for (let i = 1; i < f.n; i += 37) {
      // Just before the touch it stands; at the touch the one before it leans exactly across the gap.
      anglesAt(r, r.start[i] - 1e-4, now);
      assert.equal(now[i], 0);
      assert.ok(now[i - 1] > 0 && now[i - 1] < r.touch[i - 1]);
      anglesAt(r, r.start[i] + 1e-7, now);
      assert.equal(frontAt(r, r.start[i] + 1e-7), i);
      assert.ok(Math.abs(PIECE.tall * Math.sin(now[i - 1]) - r.gap[i - 1]) < 0.02);
    }
    // A wave in real dominoes of this size runs at roughly a meter a second.
    const speed = f.length / 1000 / r.seconds;
    assert.ok(speed > 0.6 && speed < 2, `${speed} m/s`);
  }
});

test("domino: no domino ever passes through the next one, and at the end each rests on the next", () => {
  const f = FIELDS[0], r = runOf(f), a = new Float32Array(f.n), b = new Float32Array(f.n);
  for (let t = 0; t < r.seconds + 0.1; t += r.seconds / 400) {
    anglesAt(r, t, a);
    // The front top edge of i against the back of i + 1.
    for (let i = 0; i < f.n - 1; i++) { const past = PIECE.tall * Math.sin(a[i] - a[i + 1]) - ((r.gap[i] + PIECE.thick) * Math.cos(a[i + 1]) - PIECE.thick); assert.ok(past < 0.05, `${i} is ${past} mm into the next at ${t}`); }
    for (let i = 0; i < f.n; i++) assert.ok(a[i] >= b[i] - 1e-3, "it never stands up again");
    b.set(a);
  }
  assert.ok(Math.abs(a[f.n - 1] - Math.PI / 2) < 1e-6);
  for (let i = 0; i < f.n - 1; i++) assert.ok(Math.abs(a[i] - leanOn(a[i + 1], r.gap[i])) < 1e-5);
});

test("domino: the landed dominoes give back the logo, and the counts add up", () => {
  FIELDS.forEach((f, k) => {
    const p = paintField(f, mark, "#FFC414"), long = longFor(f, mark);
    assert.equal(p.counts.reduce((a, b) => a + b, 0), f.n);
    assert.equal(p.counts.length, 4);
    // Seen from the front it is one color: every domino with another one is nearly edge-on, and so turned along the rows.
    for (let i = 0; i < f.n; i++) if (p.face[i]) assert.ok(Math.abs(Math.sin(f.dir[i])) < 0.2, `domino ${i} shows its back`);
    assert.ok(p.counts.every((c) => c > 0));
    // Look down on it: the color of the domino over each spot against the logo at that spot.
    const cell = 40, grid = new Map<string, number[]>(), tiles = Array.from({ length: f.n }, (_, i) => tileOf(f, i));
    tiles.forEach((t, i) => { const key = `${Math.floor((t[0][0] + t[2][0]) / 2 / cell)},${Math.floor((t[0][1] + t[2][1]) / 2 / cell)}`; grid.set(key, [...(grid.get(key) ?? []), i]); });
    let same = 0, all = 0, bare = 0;
    for (let y = -long / 2; y < long / 2; y += 7) for (let x = -long / 2; x < long / 2; x += 7) {
      const at = [0, 1, 2].flatMap((a) => [0, 1, 2].flatMap((b) => grid.get(`${Math.floor(x / cell) + a - 1},${Math.floor(y / cell) + b - 1}`) ?? [])).find((i) => { const [p0, p1, , p3] = tiles[i], inside = (q: P2) => { const ux = q[0] - p0[0], uy = q[1] - p0[1], l = Math.hypot(ux, uy), v = ((x - p0[0]) * ux + (y - p0[1]) * uy) / l; return v >= 0 && v <= l; }; return inside(p1) && inside(p3); });
      all++;
      if (at === undefined) { bare++; continue; }
      if (p.face[at] === labelAt(mark, x / long, -y / long) + 1 + p.ground) same++;
    }
    assert.ok(bare / all < 0.12, `${bare / all} of the logo has no domino`);
    assert.ok(same / (all - bare) > [0.86, 0.91, 0.94][k], `${same / (all - bare)} of the logo is right`);
  });
});

test("domino: the plan is a PDF with a cell for every domino", () => {
  const f = FIELDS[0], text = new TextDecoder().decode(planPdf(f, paintField(f, mark, "#FFC414"), "Ring", "White"));
  assert.ok(text.startsWith("%PDF-1.4") && text.trimEnd().endsWith("%%EOF"));
  assert.equal(text.match(/\/F1 2\.7 Tf [\d. ]+ rg 1 0 0 -1 [\d. ]+ Tm \([A-D]\) Tj/g)?.length, f.n);
  assert.ok(text.includes("Ring in 1,000 dominoes"));
});

test("domino: the link round trip", () => {
  const u = new URL(dominoLink("https://lumeo.technology", { size: "large", stand: "blue" }, { packed: "abc-_1" }));
  assert.deepEqual(readDominoLink(u.search, u.hash), { size: "large", stand: "blue", kit: null, packed: "abc-_1" });
  assert.equal(readDominoLink(new URL(dominoLink("https://x.y", { size: "small", stand: "white" }, { id: "k1" })).search, "").kit, "k1");
  assert.deepEqual(readDominoLink("?size=huge&stand=toString", ""), { size: "medium", stand: "white", kit: null, packed: null });
});
