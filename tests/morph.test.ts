import assert from "node:assert/strict";
import { test } from "node:test";
import { contrast } from "../src/lib/color.ts";
import { packLogo, type Pixels } from "../src/lib/game/link.ts";
import { align, area, between, centroid, decodeMorph, encodeMorph, holes, inkFor, mix, normalise, pairUp, perimeter, progress, resample, trace, type Loop, type Morph } from "../src/lib/morph.ts";

/** A w × w field: 1 inside the shapes, with a one-sample soft edge, 0 outside. */
const field = (w: number, inside: (x: number, y: number) => number) => Float32Array.from({ length: w * w }, (_, i) => Math.max(0, Math.min(1, inside(i % w, (i / w) | 0))));
const disc = (cx: number, cy: number, r: number) => (x: number, y: number) => r - Math.hypot(x - cx, y - cy) + 0.5;
const ring = (cx: number, cy: number, r: number, hole: number) => (x: number, y: number) => Math.min(disc(cx, cy, r)(x, y), Math.hypot(x - cx, y - cy) - hole + 0.5);
const square = (n: number): Loop => [...Array(n)].map((_, i) => { const s = (i / n) * 4, k = s % 1; return s < 1 ? [k, 0] : s < 2 ? [1, k] : s < 3 ? [1 - k, 1] : [0, 1 - k]; });

test("morph: tracing a disc gives one closed outline of the right size", () => {
  const loops = trace(field(64, disc(32, 32, 20)), 64, 64);
  assert.equal(loops.length, 1);
  assert.ok(Math.abs(Math.abs(area(loops[0])) - Math.PI * 400) / (Math.PI * 400) < 0.02, `area ${area(loops[0])}`);
  for (const [x, y] of loops[0]) assert.ok(Math.abs(Math.hypot(x - 32, y - 32) - 20) < 0.6);
});

test("morph: a ring traces as an outline and a hole, and two dots as two outlines", () => {
  const r = trace(field(80, ring(40, 40, 30, 14)), 80, 80);
  assert.equal(r.length, 2);
  assert.deepEqual(holes(r).sort(), [false, true]);
  // Outlines run with the inside on their right, so the hole runs the other way round.
  assert.notEqual(Math.sign(area(r[0])), Math.sign(area(r[1])));
  const two = trace(field(80, (x, y) => Math.max(disc(20, 40, 10)(x, y), disc(60, 40, 10)(x, y))), 80, 80);
  assert.equal(two.length, 2);
  assert.deepEqual(holes(two), [false, false]);
});

test("morph: resampling spaces points evenly along the whole loop", () => {
  const sq = [[0, 0], [10, 0], [10, 10], [0, 10]] as Loop, r = resample(sq, 40);
  assert.equal(r.length, 40);
  assert.deepEqual(r[0], [0, 0]);
  assert.deepEqual(r[10], [10, 0]);
  assert.deepEqual(r[25], [5, 10]);
  for (let i = 0; i < 40; i++) { const a = r[i], b = r[(i + 1) % 40]; assert.ok(Math.abs(Math.hypot(b[0] - a[0], b[1] - a[1]) - 1) < 1e-9); }
  assert.ok(Math.abs(perimeter(r) - 40) < 1e-9);
  // A loop with no length gives n copies of its point, so it can still grow into a shape.
  assert.deepEqual(resample([[3, 4]], 3), [[3, 4], [3, 4], [3, 4]]);
});

test("morph: matching finds the turn and the direction that move the points least", () => {
  const a = square(40);
  const turned = [...a.slice(13), ...a.slice(0, 13)].map(([x, y]) => [x + 5, y * 2] as [number, number]);
  const m = align(a, turned);
  assert.deepEqual(m[0], [5, 0]);
  const back = align(a, [...turned].reverse());
  assert.deepEqual(back, m);
  assert.equal(Math.sign(area(back)), Math.sign(area(a)));
});

test("morph: pairs keep holes with holes, and a shape with no partner grows from its own middle", () => {
  const A = trace(field(80, ring(40, 40, 30, 14)), 80, 80);
  const B = trace(field(80, (x, y) => Math.max(disc(20, 40, 12)(x, y), disc(60, 40, 12)(x, y))), 80, 80);
  const pairs = pairUp(A, B);
  assert.equal(pairs.length, 3);
  for (const p of pairs) assert.equal(p.a.length, p.b.length);
  const hole = pairs.find((p) => p.hole)!;
  // B has no hole: A's hole shrinks into its own middle.
  assert.ok(hole.b.every(([x, y]) => Math.hypot(x - 40, y - 40) < 1));
  const grown = pairs.find((p) => !p.hole && p.a.every((q) => q[0] === p.a[0][0] && q[1] === p.a[0][1]))!;
  assert.ok(grown, "one of B's dots grows from a point");
  assert.deepEqual(grown.a[0].map(Math.round), centroid(grown.b).map(Math.round));
  // Half way, every point is half way.
  const mid = between(pairs, 0.5);
  pairs.forEach((p, k) => p.a.forEach((q, i) => assert.ok(Math.abs(mid[k][i][0] - (q[0] + p.b[i][0]) / 2) < 1e-9)));
  assert.deepEqual(between(pairs, 1), pairs.map((p) => p.b));
});

test("morph: normalising puts both logos in one box of side 1", () => {
  const n = normalise([[[10, 20], [50, 20], [50, 40], [10, 40]]]);
  assert.deepEqual(n.loops[0], [[-0.5, -0.25], [0.5, -0.25], [0.5, 0.25], [-0.5, 0.25]]);
  assert.deepEqual([n.cx, n.cy, n.side], [30, 30, 40]);
});

test("morph: A holds, morphs, B holds; the looping GIF comes back to A", () => {
  assert.equal(progress(0, 4), 0);
  assert.equal(progress(0.5, 4), 0);
  assert.equal(progress(2, 4), 0.5);
  assert.equal(progress(3.5, 4), 1);
  assert.equal(progress(4, 4), 1);
  for (let t = 0; t < 4; t += 0.1) assert.ok(progress(t + 0.1, 4) >= progress(t, 4));
  assert.equal(progress(0, 8, true), 0);
  assert.equal(progress(4, 8, true), 1);
  assert.equal(progress(8, 8, true), 0);
});

test("morph: the logo color reads on its ground, and colors blend", () => {
  assert.equal(inkFor(["#0B1020", "#3B82F6"]), "#3B82F6");
  const ink = inkFor(["#F5F5F5", "#FFFF66", "#F0F0F0"]);
  assert.ok(contrast(ink, "#F5F5F5") >= 3, ink);
  assert.equal(mix("#000000", "#FFFFFF", 0.5), "#808080");
  assert.equal(mix("#FF6A1A", "#3B82F6", 0), "#FF6A1A");
});

const dot = (): Pixels => {
  const w = 24, h = 24, rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) { const x = i % w, y = (i / w) | 0; if ((x - 12) ** 2 + (y - 12) ** 2 < 80) rgba.set([255, 90, 20, 255], i * 4); }
  return { w, h, rgba };
};
const own: Morph = { a: { name: "Orbit", colors: ["#0B1020", "#3B82F6", "#F5F7FF"], hub: null }, b: { name: "Lumeo", colors: ["#141211", "#FF6A1A"], hub: null }, style: "liquid", seconds: 4.5, names: true };

test("morph: a link round-trips both kits, both logos, the style and the length", () => {
  const logo = packLogo(dot(), 16), back = decodeMorph(`#${encodeMorph(own, { a: logo, b: logo })}`)!;
  assert.deepEqual(back.morph, own);
  assert.equal(back.logos.a.w, 24);
  assert.deepEqual([...back.logos.b.rgba.slice(12 * 24 * 4 + 48, 12 * 24 * 4 + 52)], [255, 90, 20, 255]);
});

test("morph: a cut, edited or empty link opens nothing", () => {
  const link = encodeMorph(own, { a: packLogo(dot(), 16), b: packLogo(dot(), 16) });
  assert.equal(decodeMorph(link.slice(0, link.lastIndexOf("."))), null);
  assert.equal(decodeMorph(link.slice(0, -6)), null);
  assert.equal(decodeMorph("#m1..."), null);
  assert.equal(decodeMorph("#c1.abc.def.ghi"), null);
  assert.equal(decodeMorph(""), null);
  const off = decodeMorph(encodeMorph({ ...own, seconds: 99 }, { a: packLogo(dot(), 16), b: packLogo(dot(), 16) }))!;
  assert.equal(off.morph.seconds, 4);
});
