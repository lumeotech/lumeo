import assert from "node:assert/strict";
import { test } from "node:test";
import type { Img } from "../src/lib/embroider.ts";
import { againstItself, DEPTHS, findRepeat, FORMATS, hiddenLink, mosaicColors, PATTERNS, readHiddenLink, reliefOf, REPEATS, repeatsOf, START, stereogram, type DepthId, type Look, type PatternId, type RepeatId } from "../src/lib/hidden.ts";
import { markOf } from "../src/lib/logo-mark.ts";

function img(on: (x: number, y: number) => boolean, n = 300): Img {
  const rgba = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (on(x, y)) rgba.set([20, 20, 20, 255], (y * n + x) * 4);
  return { w: n, h: n, rgba };
}
const mark = (on: (x: number, y: number) => boolean) => markOf(img(on), ["#141414"]);
const BOLD = mark((x, y) => x < 90 || x > 210 || Math.abs(y - x) < 60);
const THIN = mark((x, y) => Math.abs(Math.hypot(x - 150, y - 150) - 145) < 3 || (Math.abs(x - 150) < 3 && Math.abs(y - 150) < 146));
const KIT = ["#120B2E", "#FF3D9A", "#F5F3FF", "#00E5FF"];

/**
 * Reads the depth back from the finished picture, knowing nothing about it but its size: at each point of a coarse grid,
 * the shift between 60 and 200 pixels at which the two sides match best over a small block. Closer than the
 * background's repeat is in front.
 */
function readDepth(px: Uint32Array, W: number, H: number, step = 8, R = 12) {
  const w = Math.floor(W / step), h = Math.floor(H / step), best = new Int16Array(w * h), least = new Float64Array(w * h).fill(Infinity);
  const tone = Float64Array.from(px, (v) => (v & 255) + 2 * ((v >> 8) & 255) + 3 * ((v >> 16) & 255));
  for (let s = 60; s <= 200; s++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const cx = x * step - (s >> 1), cy = y * step;
    if (cx < R || cx + s + R >= W || cy < R || cy + R >= H) continue;
    let sum = 0;
    for (let b = -R; b <= R && sum < least[y * w + x]; b += 3) for (let a = -R; a <= R; a += 2) sum += Math.abs(tone[(cy + b) * W + cx + a] - tone[(cy + b) * W + cx + a + s]);
    if (sum < least[y * w + x]) { least[y * w + x] = sum; best[y * w + x] = s; }
  }
  return { w, h, step, best, seen: least.map((v) => (v < Infinity ? 1 : 0)) };
}

/** How much of the relief and of what was read back is the same: their overlap over their union, on the grid. */
function overlap(z: Uint8Array, d: ReturnType<typeof readDepth>, W: number, near: number, far: number) {
  let both = 0, either = 0;
  for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) {
    const i = y * d.w + x;
    if (!d.seen[i]) continue;
    const want = z[y * d.step * W + x * d.step] === 1, got = Math.abs(d.best[i] - near) < Math.abs(d.best[i] - far) && d.best[i] > near - 4;
    if (want && got) both++;
    if (want || got) either++;
  }
  return both / either;
}

for (const [name, m, least, pattern] of [["bold", BOLD, 0.9, "triangles"], ["thin", THIN, 0.75, "arcs"]] as const) test(`hidden: a ${name} logo reads back from the picture alone, at least ${least * 100}% the same shape`, () => {
  const look: Look = { ...START, format: "square", pattern }, { w: W, h: H } = FORMATS.square, { near, far } = repeatsOf(look), relief = reliefOf(m, null, look)!;
  assert.equal(relief.bolder, name === "thin");
  const px = stereogram(relief, look, KIT), same = overlap(relief.z, readDepth(px, W, H), W, near, far);
  assert.ok(same >= least, `${(same * 100).toFixed(1)}%`);
});

test("hidden: every setting repeats at the distance it says, and the logo shows when the picture is held against itself", () => {
  const { w: W, h: H } = FORMATS.square;
  for (const [depth, repeat, pattern] of [["low", "narrow", "blocks"], ["high", "broad", "triangles"], ["medium", "medium", "arcs"]] as [DepthId, RepeatId, PatternId][]) {
    const look: Look = { ...START, format: "square", depth, repeat, pattern }, relief = reliefOf(BOLD, null, look)!, px = stereogram(relief, look, KIT);
    assert.equal(findRepeat(px, W, H), REPEATS[repeat].e);
    const a = againstItself(px, W, H, REPEATS[repeat].e);
    let logo = 0, lit = 0, rest = 0, stray = 0;
    for (let y = 0; y < a.h; y += 3) for (let x = REPEATS[repeat].e; x < a.w - REPEATS[repeat].e; x += 3) { const v = a.off[y * a.w + x] > 60; if (relief.z[y * 2 * W + x * 2]) { logo++; if (v) lit++; } else { rest++; if (v) stray++; } }
    assert.ok(lit / logo > 0.95, `${pattern}: ${lit / logo} of the logo`);
    assert.ok(stray / rest < 0.1, `${pattern}: ${stray / rest} outside it`);
  }
});

test("hidden: nothing in the plain picture tells the logo apart: its tiles are as bright as the rest", () => {
  const look: Look = { ...START, format: "square" }, { w: W, h: H } = FORMATS.square, relief = reliefOf(BOLD, null, look)!, px = stereogram(relief, look, KIT), sum = [0, 0], n = [0, 0];
  for (let i = 0; i < W * H; i++) { sum[relief.z[i]] += (px[i] >> 8) & 255; n[relief.z[i]]++; }
  assert.ok(Math.abs(sum[0] / n[0] - sum[1] / n[1]) < 8);
});

test("hidden: same settings, same picture; another seed, another one", () => {
  const look: Look = { ...START, format: "square" }, relief = reliefOf(BOLD, null, look)!, one = stereogram(relief, look, KIT);
  assert.deepEqual(stereogram(relief, look, KIT), one);
  assert.notDeepEqual(stereogram(relief, { ...look, seed: 2 }, KIT), one);
});

test("hidden: a logo of many fine lines close together is refused", () => {
  assert.equal(reliefOf(mark((x) => x % 15 < 4), null, START), null);
});

test("hidden: the word sits under the logo without touching it", () => {
  const r = reliefOf(BOLD, mark((x, y) => y > 100 && y < 200 && x % 100 < 60), START)!, { w: W, h: H } = FORMATS.wide, rows = Array.from({ length: H }, (_, y) => r.z.subarray(y * W, (y + 1) * W).includes(1)), parts = rows.filter((on, y) => on && !rows[y - 1]).length;
  assert.equal(parts, 2);
});

test("hidden colors: at least three that can be told apart", () => {
  assert.deepEqual(mosaicColors(KIT), KIT);
  for (const c of [["#FFFFFF"], ["#FFFFFF", "#FDFDFD", "#FFFFFF"], ["#111111", "#111111", "#111111"], ["#808080", "#8A8A8A", "#767676"]]) assert.ok(mosaicColors(c).length >= 3, c.join());
});

test("hidden link: round trip, nonsense falls back, and no kit is named in the address", () => {
  const look: Look = { format: "square", depth: "high", repeat: "broad", pattern: "blocks", seed: 12 }, u = new URL(hiddenLink("https://x.test", look, "1.a.b"));
  assert.deepEqual(readHiddenLink(u.search, u.hash), { look, packed: "1.a.b" });
  assert.deepEqual([...u.searchParams.keys()].sort(), ["d", "f", "p", "r", "s"]);
  assert.deepEqual(readHiddenLink("?f=toString&d=9&s=-1", ""), { look: START, packed: null });
  assert.equal(Object.keys(PATTERNS).length * Object.keys(DEPTHS).length, 9);
});
