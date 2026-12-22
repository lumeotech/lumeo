import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanGame, decodeGame, encodeGame, fitLogo, type Pixels } from "../src/lib/game/link.ts";
import { arrange, boundsOf, bracketsOn, fitSign, LOGO_SIDE, loopLength, loopPower, LOOP_SECONDS, neonColors, neonLink, readNeonLink, simplify, smooth, strike, strokePaths, thin, traceMask, tubePaths, WHITE_NEON, type Loop } from "../src/lib/neon.ts";

const ORIGIN = "https://lumeo.technology";

/** A w × h mask with `fill(x, y)` inside. */
const maskOf = (w: number, h: number, fill: (x: number, y: number) => boolean) => Uint8Array.from({ length: w * h }, (_, i) => (fill(i % w, Math.floor(i / w)) ? 1 : 0));
/** Signed area: positive for a loop that runs clockwise on screen (y down). */
const area = (l: Loop) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + (p.x * q.y - q.x * p.y); }, 0) / 2;

test("neon trace: a filled square is one clockwise loop through its four corners", () => {
  const loops = traceMask(maskOf(10, 10, (x, y) => x >= 2 && x < 7 && y >= 3 && y < 8), 10, 10);
  assert.equal(loops.length, 1);
  assert.equal(loops[0].length, 4);
  assert.deepEqual(boundsOf(loops), { x: 2, y: 3, w: 5, h: 5 });
  assert.equal(area(loops[0]), 25);
});

test("neon trace: a ring gives its outside and its hole, the hole running the other way", () => {
  const loops = traceMask(maskOf(20, 20, (x, y) => { const d = Math.hypot(x - 9.5, y - 9.5); return d < 8 && d > 4; }), 20, 20);
  assert.equal(loops.length, 2);
  const [outer, hole] = loops.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
  assert.ok(area(outer) > 0 && area(hole) < 0);
  const ring = boundsOf([hole]), all = boundsOf([outer]);
  assert.ok(ring.w < all.w && ring.x > all.x);
});

test("neon trace: pixels that touch only at a corner stay two loops, and nothing is walked twice", () => {
  const loops = traceMask(maskOf(4, 4, (x, y) => (x === 1 && y === 1) || (x === 2 && y === 2)), 4, 4);
  assert.equal(loops.length, 2);
  for (const l of loops) assert.equal(Math.abs(area(l)), 1);
});

test("neon trace: an empty mask and a mask that fills its edges", () => {
  assert.deepEqual(traceMask(new Uint8Array(25), 5, 5), []);
  const full = traceMask(new Uint8Array(12).fill(1), 4, 3);
  assert.equal(full.length, 1);
  assert.deepEqual(boundsOf(full), { x: 0, y: 0, w: 4, h: 3 });
});

test("neon paths: specks go, a stair-stepped circle comes out round, longest first", () => {
  const disc = (x: number, y: number) => Math.hypot(x - 30, y - 30) < 20, speck = (x: number, y: number) => x === 58 && y === 2;
  const paths = tubePaths(maskOf(64, 64, (x, y) => disc(x, y) || speck(x, y)), 64, 64).map((t) => t.pts);
  assert.equal(paths.length, 1, "the one-pixel speck is too short for a tube");
  const r = paths[0].map((p) => Math.hypot(p.x - 30.5, p.y - 30.5));
  assert.ok(Math.max(...r) - Math.min(...r) < 2.2, `round within two pixels, got ${Math.min(...r)}..${Math.max(...r)}`);
  assert.ok(Math.abs(loopLength(paths[0]) - 2 * Math.PI * 20) < 8);
  const two = tubePaths(maskOf(64, 64, (x, y) => disc(x, y) || (x > 52 && x < 60 && y > 50 && y < 60)), 64, 64).map((t) => t.pts);
  assert.equal(two.length, 2);
  assert.ok(loopLength(two[0]) > loopLength(two[1]));
});

test("neon strokes: a thick bar thins to one open stroke down its middle", () => {
  const tubes = strokePaths(maskOf(80, 20, (x, y) => x >= 5 && x < 75 && y >= 7 && y < 14), 80, 20);
  assert.equal(tubes.length, 1);
  assert.equal(tubes[0].closed, false);
  for (const p of tubes[0].pts) assert.ok(Math.abs(p.y - 10.5) <= 1.5, `on the middle line, got y ${p.y}`);
  const b = boundsOf([tubes[0].pts]);
  assert.ok(b.w > 55 && b.w <= 70, `nearly as long as the bar, got ${b.w}`);
  const one = thin(maskOf(80, 20, (x, y) => x >= 5 && x < 75 && y >= 7 && y < 14), 80, 20);
  for (let x = 12; x < 68; x++) assert.equal([...Array(20).keys()].filter((y) => one[y * 80 + x]).length, 1, "one pixel wide");
});

test("neon strokes: a ring is one closed stroke, a cross four arms from the middle, a dot stays", () => {
  const ring = strokePaths(maskOf(40, 40, (x, y) => { const d = Math.hypot(x - 19.5, y - 19.5); return d < 16 && d > 10; }), 40, 40);
  assert.equal(ring.length, 1);
  assert.equal(ring[0].closed, true);
  const r = ring[0].pts.map((p) => Math.hypot(p.x - 20, p.y - 20));
  assert.ok(Math.min(...r) > 11 && Math.max(...r) < 15.5, "it runs round the middle of the ring");
  const cross = strokePaths(maskOf(60, 60, (x, y) => (Math.abs(x - 30) < 4 && y > 4 && y < 56) || (Math.abs(y - 30) < 4 && x > 4 && x < 56)), 60, 60);
  const arms = cross.filter((t) => loopLength(t.pts, false) > 15);
  assert.equal(arms.length, 4);
  assert.ok(arms.every((t) => !t.closed));
  const dotted = strokePaths(maskOf(40, 60, (x, y) => (Math.abs(x - 20) < 4 && y > 20 && y < 56) || Math.hypot(x - 20, y - 9) < 4), 40, 60);
  assert.equal(dotted.length, 2, "the stem and the dot of an i");
});

test("neon paths: simplify keeps a square's corners and drops points on its sides; smooth rounds them inside the square", () => {
  const sq: Loop = [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }, { x: 10, y: 10 }, { x: 5, y: 10 }, { x: 0, y: 10 }, { x: 0, y: 5 }];
  const s = simplify(sq, 0.5);
  assert.equal(s.length, 4);
  assert.deepEqual(new Set(s.map((p) => `${p.x},${p.y}`)), new Set(["0,0", "10,0", "10,10", "0,10"]));
  const round = smooth(s, 2), corner = (p: { x: number; y: number }) => (p.x === 0 || p.x === 10) && (p.y === 0 || p.y === 10);
  assert.equal(round.length, 16);
  assert.ok(!round.some(corner), "the corners are cut");
  assert.ok(round.every((p) => p.x >= 0 && p.x <= 10 && p.y >= 0 && p.y <= 10));
});

test("neon brackets: evenly along a loop, at least two, lying on it", () => {
  const sq: Loop = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
  const at = bracketsOn(sq, 100);
  assert.equal(at.length, 4);
  for (const p of at) assert.ok(p.x === 0 || p.x === 100 || p.y === 0 || p.y === 100);
  assert.deepEqual([at[0].x, at[0].y], [50, 0]);
  assert.equal(bracketsOn(sq, 10_000).length, 2);
});

test("neon layout: words under the logo in a tall frame, beside it in a wide one, and the sign fits the frame", () => {
  const logo = { w: 200, h: 100 }, words = { w: 300, h: 50 };
  const tall = arrange(logo, words, false), wide = arrange(logo, words, true);
  assert.equal(tall.logo!.k * 200, LOGO_SIDE);
  assert.ok(tall.words!.dy >= LOGO_SIDE / 2, "the words sit under the logo");
  assert.ok(wide.words!.dx >= LOGO_SIDE && wide.w > tall.w);
  assert.equal(arrange(null, words, true).logo, null);
  assert.equal(arrange(logo, null, true).words, null);
  for (const [W, H] of [[1920, 1080], [1080, 1080], [1080, 1920]]) {
    const f = fitSign(wide, W, H);
    assert.ok(f.x >= 0 && f.y >= 0 && f.x + wide.w * f.k <= W && f.y + wide.h * f.k <= H);
  }
  const long = arrange(logo, { w: 5000, h: 50 }, false);
  assert.ok(long.w <= Math.max(LOGO_SIDE * 2, 240) + 1e-6, "a long line of words is set smaller, not wider");
});

test("neon colors: the most colorful kit color for the logo, another hue for the words, warm white for a grey kit", () => {
  const c = neonColors(["#101014", "#FF7A1A", "#F5F1EA", "#2E6BFF"]);
  assert.notEqual(c.logo, c.words);
  assert.equal(neonColors(["#000000", "#777777", "#FFFFFF"]).logo, WHITE_NEON);
  assert.deepEqual(neonColors(["#101014", "#FF7A1A", "#F5F1EA"]).words, WHITE_NEON, "a cream is a white, so the words burn warm white");
  const dark = neonColors(["#0A0A0A", "#3B0A57"]).logo;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(dark.slice(i, i + 2), 16));
  assert.ok(Math.max(r, g, b) > 180, `a dark purple is lifted to glow, got ${dark}`);
  assert.ok(b > g, "and keeps its hue");
});

test("neon flicker: dark, strikes with a flicker, holds, and ends dark so the loop has no jump", () => {
  assert.equal(loopPower(0, 0), 0);
  assert.equal(loopPower(LOOP_SECONDS - 0.01, 0), 0);
  assert.equal(loopPower(LOOP_SECONDS - 0.01, 1), 0);
  assert.equal(loopPower(3, 0), 1);
  assert.equal(loopPower(3, 1), 1);
  assert.equal(loopPower(0.8, 1), 0, "the words wait for the logo");
  const steps = Array.from({ length: 60 }, (_, i) => strike(i / 100));
  assert.ok(steps.some((v) => v === 0) && steps.some((v) => v === 1), "it blinks off and on while it strikes");
  assert.equal(strike(-1), 0);
  assert.equal(strike(10), 1);
  for (let t = 0; t < LOOP_SECONDS; t += 0.01) for (const p of [0, 1] as const) { const v = loopPower(t, p); assert.ok(v >= 0 && v <= 1); }
});

test("neon link: a ready-made kit by id with the words in the address; an own kit packed in /play's format", () => {
  const u = new URL(neonLink(ORIGIN, { wall: "tile", parts: "logo" }, { id: "starter_x", words: "Open late" }));
  assert.equal(u.pathname, "/neon");
  assert.deepEqual(readNeonLink(u.search, u.hash), { wall: "tile", parts: "logo", kit: "starter_x", words: "Open late", packed: null });
  assert.equal(new URL(neonLink(ORIGIN, { wall: "brick", parts: "both" }, { id: "k", words: "" })).searchParams.has("show"), false);
  const square: Pixels = { w: 32, h: 32, rgba: new Uint8ClampedArray(32 * 32 * 4).fill(255) };
  const game = cleanGame({ name: "Acme", title: "Open late", message: "", url: "", colors: ["#101014", "#FF7A1A", "#F5F1EA"], display: "display", body: "text", scene: null })!;
  const packed = encodeGame(game, fitLogo(() => square).bytes), v = new URL(neonLink(ORIGIN, { wall: "glass", parts: "both" }, { packed }));
  const read = readNeonLink(v.search, v.hash);
  assert.equal(read.wall, "glass");
  assert.equal(decodeGame(read.packed!)!.game.title, "Open late");
  assert.deepEqual(readNeonLink("?wall=moss&show=all", ""), { wall: "brick", parts: "both", kit: null, words: "", packed: null });
});
