import assert from "node:assert/strict";
import { test } from "node:test";
import { airAt, balloonLink, balloonOf, burst, BURST, CLIP, finer, FULL, patternOf, readBalloonLink, refine, skins, type Balloon, type Pattern } from "../src/lib/balloon.ts";
import { markOf, type Mark } from "../src/lib/logo-mark.ts";

function logo(at: (x: number, y: number) => boolean, w = 240, h = 240): Mark {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y)) rgba.set([20, 20, 20, 255], (y * w + x) * 4);
  return markOf({ w, h, rgba }, ["#141414"]);
}
const disc = (x: number, y: number, cx: number, cy: number, r: number) => Math.hypot(x - cx, y - cy) < r;
const LOGOS: Record<string, Mark> = {
  disc: logo((x, y) => disc(x, y, 120, 120, 120)),
  ring: logo((x, y) => disc(x, y, 120, 120, 120) && !disc(x, y, 120, 120, 70)),
  two: logo((x, y) => x < 100 || x > 150),
  checkers: logo((x, y) => ((x / 60 | 0) + (y / 60 | 0)) % 2 === 0),
  rays: logo((x, y) => { const r = Math.hypot(x - 120, y - 120), a = Math.atan2(y - 120, x - 120); return r > 50 && r < 120 && Math.abs(((a / Math.PI) * 6 + 100.5) % 1 - 0.5) < 0.24; }),
  wide: logo((x, y) => (x % 120) < 80 && (y > 120 || x % 120 < 30), 600),
  triangle: logo((x, y) => Math.abs(x - 120) < y / 2),
  hairline: logo((x, y) => Math.abs(x - 120) < 2 || y > 236 || y < 4),
};
const few = (m: Mark, points = 700) => { const p = patternOf(m, points); assert.ok(p); return p; };
const pump = (b: Balloon, air: number) => { while (b.air < air) b.step(1 / 200); for (let i = 0; i < 40; i++) b.step(); return b; };
/** How often each edge of a mesh is used, by direction. */
const edges = (tri: ArrayLike<number>) => { const m = new Map<string, number>(); for (let t = 0; t < tri.length; t += 3) for (let k = 0; k < 3; k++) { const e = `${tri[t + k]}>${tri[t + ((k + 1) % 3)]}`; m.set(e, (m.get(e) ?? 0) + 1); } return m; };
const inside = (p: Pattern): Int32Array => Int32Array.from([...p.sheet, ...Array.from(p.sheet, (_, i) => p.back[p.sheet[i - (i % 3) + [0, 2, 1][i % 3]]])]);

test("balloon: the two sheets close every logo airtight, and each separate shape is its own balloon", () => {
  const pieces: Record<string, number> = { disc: 1, ring: 1, two: 2, rays: 12, triangle: 1 };
  for (const [name, m] of Object.entries(LOGOS)) {
    const p = few(m), e = edges(inside(p));
    for (const [k, n] of e) { const [a, b] = k.split(">"); assert.equal(n, 1, `${name}: an edge is used twice`); assert.ok(e.has(`${b}>${a}`), `${name}: an edge has air behind it`); }
    if (pieces[name]) assert.equal(p.pieces, pieces[name], name);
    assert.ok(p.room.every((v) => v > 0));
  }
  assert.equal(few(LOGOS.hairline).bolder, true);
  assert.equal(few(LOGOS.disc).bolder, false);
});

test("balloon: a disc takes the shape of a real mylar balloon, without stretching the foil", () => {
  const p = few(LOGOS.disc, 2200), b = pump(balloonOf(p), 1.05), r: number[] = [];
  let long = 0, was = 0, top = 0;
  for (let i = 0; i < p.n; i++) { if (p.back[i] === i) r.push(Math.hypot(b.pos[i * 3], b.pos[i * 3 + 1])); top = Math.max(top, b.pos[i * 3 + 2]); }
  for (let t = 0; t < p.sheet.length; t += 3) { const [i, j] = [p.sheet[t], p.sheet[t + 1]]; long += Math.hypot(...[0, 1, 2].map((k) => b.pos[i * 3 + k] - b.pos[j * 3 + k])); was += Math.hypot(p.flat[i * 2] - p.flat[j * 2], p.flat[i * 2 + 1] - p.flat[j * 2 + 1]); }
  const flat = 0.5 - 0.011, mean = r.reduce((a, c) => a + c, 0) / r.length;
  // Paulsen's mylar balloon: 0.7627 of the flat radius wide, 0.599 of that high on each side.
  assert.ok(Math.abs(mean / flat - 0.7627) < 0.05, `radius ${mean / flat}`);
  assert.ok(Math.abs(top / mean - 0.599) < 0.08, `height ${top / mean}`);
  assert.ok(Math.abs(long / was - 1) < 0.02, `stretch ${long / was}`);
});

test("balloon: every logo fills, stays whole and in the end bursts", () => {
  for (const [name, m] of Object.entries(LOGOS)) {
    const p = few(m), b = pump(balloonOf(p), 0.5);
    assert.ok(b.tight < 1, `${name} is full at half: ${b.tight}`);
    let n = 0;
    while (b.tight * FULL < BURST && n++ < 400) b.step(1 / 200);
    assert.ok(b.air > 0.8 && b.air < 2, `${name} burst at ${b.air}`);
    assert.ok(b.pos.every((v) => Math.abs(v) < 1), `${name} flew apart`);
    const s = burst(b), y = () => s.pos.reduce((a, v, i) => (i % 3 === 1 ? a + v : a), 0) / (s.pos.length / 3);
    assert.equal(s.tri.length, p.sheet.length * 2 + p.rim.length);
    for (let i = 0; i < 120; i++) s.step();
    assert.ok(s.pos.every(Number.isFinite) && y() < -0.5, `${name}: scraps fall`);
  }
});

test("balloon: the same air gives the same balloon", () => {
  const p = few(LOGOS.ring), a = pump(balloonOf(p), 0.8), b = pump(balloonOf(p), 0.8);
  assert.deepEqual(a.pos, b.pos);
});

test("balloon: the smooth surface keeps flat foil flat and in place", () => {
  const p = few(LOGOS.ring), s = skins(p), f = finer(s.tri, s.from.length), flat = Float32Array.from(s.from, (v) => p.flat[v * 2] * 3 - p.flat[v * 2 + 1]);
  assert.equal(f.tri.length, s.tri.length * 4);
  for (let v = 0; v < f.count; v++) { let w = 0; for (let i = f.start[v]; i < f.start[v + 1]; i++) w += f.weight[i]; assert.ok(Math.abs(w - 1) < 1e-5); }
  const out = refine(f, flat, 1);
  assert.ok(Math.max(...out) <= Math.max(...flat) + 1e-5 && Math.min(...out) >= Math.min(...flat) - 1e-5);
});

test("balloon: the pump of the clip only ever adds air, and is done before the end", () => {
  let last = 0;
  for (let t = 0; t <= CLIP; t += 1 / 60) { assert.ok(airAt(t) >= last - 1e-9); last = airAt(t); }
  assert.equal(airAt(0), 0);
  assert.equal(airAt(6.2), airAt(CLIP));
});

test("balloon: the link brings back the logo, the foil and the backdrop", () => {
  const back = (l: string) => { const u = new URL(l); return readBalloonLink(u.search, u.hash); };
  assert.deepEqual(back(balloonLink("https://x.y", { id: "one" }, "satin", true)), { kit: "one", packed: null, finish: "satin", clear: true });
  assert.deepEqual(back(balloonLink("https://x.y", { packed: "1.ab-_.cd" }, "mirror", false)), { kit: null, packed: "1.ab-_.cd", finish: "mirror", clear: false });
});
