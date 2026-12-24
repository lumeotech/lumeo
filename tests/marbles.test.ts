import assert from "node:assert/strict";
import { test } from "node:test";
import type { Img } from "../src/lib/embroider.ts";
import { labelAt, markOf } from "../src/lib/logo-mark.ts";
import { colorMarbles, courseBars, diameter, logoBox, marbleCount, marblesLink, neutralFor, readMarblesLink, SHAPES, simulate, START, trackAt, type Look } from "../src/lib/marbles.ts";

const RED = "#D02020", BLUE = "#2040D0";
/** A logo drawn by a rule: which color, if any, is at (x, y) of a 300 × 300 picture. */
function img(at: (x: number, y: number) => string | null, w = 300, h = 300): Img {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = at(x, y); if (c) rgba.set([1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)).concat(255), (y * w + x) * 4); }
  return { w, h, rgba };
}
const twoBars = markOf(img((x) => (x < 100 ? RED : x >= 200 ? BLUE : null)), [RED, BLUE]);
const ring = (width: number) => markOf(img((x, y) => (Math.abs(Math.hypot(x - 150, y - 150) - 140) < width / 2 ? RED : null)), [RED]);
const look: Look = { ...START, shape: "square", size: "large" }, drop = simulate(look), A = SHAPES.square.a, last = drop.frames - 1;

test("marbles: the same seed gives the same drop, another seed another one", () => {
  const again = simulate(look), other = simulate({ ...look, seed: 2 });
  assert.equal(again.frames, drop.frames);
  assert.deepEqual(again.track, drop.track);
  assert.notDeepEqual(other.track.slice(0, 5000), drop.track.slice(0, 5000));
});

for (const course of ["pegs", "roofs"] as const) test(`marbles: at rest inside the cabinet, not in each other, off the ${course}`, () => {
  const d = course === "pegs" ? drop : simulate({ ...look, course }), end = d.frames - 1, r = d.d / 2, at = Array.from({ length: d.n }, (_, i) => [trackAt(d, end, i, 0), trackAt(d, end, i, 1)]);
  assert.equal(d.n, marbleCount(look));
  assert.ok(d.frames < 14 * 60, "came to rest by itself");
  for (const [x, y] of at) assert.ok(x > r * 0.9 && x < A - r * 0.9 && y < 1 - r * 0.9 && y > -0.2, `${x}, ${y}`);
  for (let i = 0; i < d.n; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1]) > d.d * 0.95, "overlap");
  for (const b of courseBars(course, A)) for (const [x, y] of at) assert.ok(Math.hypot(x - b.x1, y - b.y1) > (r + b.r) * 0.95);
  // Nothing moves in the last tenth of a second.
  for (let i = 0; i < d.n; i++) assert.ok(Math.abs(trackAt(d, end, i, 1) - trackAt(d, end - 6, i, 1)) < d.d * 0.1);
  // The pile covers the logo: no marble-sized hole anywhere in its box.
  const box = logoBox("square", 1);
  for (let v = box.y - box.long / 2; v < box.y + box.long / 2; v += d.d) for (let u = box.x - box.long / 2; u < box.x + box.long / 2; u += d.d) assert.ok(at.some(([x, y]) => Math.hypot(x - u, y - v) < d.d * 1.05), `hole at ${u}, ${v}`);
});

test("marbles: colored by where they land", () => {
  const { color, bolder } = colorMarbles(drop, twoBars, "square"), box = logoBox("square", 1);
  assert.equal(bolder, false);
  let wrong = 0;
  for (let i = 0; i < drop.n; i++) {
    const u = (trackAt(drop, last, i, 0) - box.x) / box.long + 0.5, v = (trackAt(drop, last, i, 1) - box.y) / box.long + 0.5;
    const want = u < 0 || u > 1 || v < 0 || v > 1 || (u > 1 / 3 && u < 2 / 3) ? null : u < 0.5 ? RED : BLUE;
    if ((color[i] < 0 ? null : twoBars.colors[color[i]]) !== want) wrong++;
  }
  // Only marbles right on an edge may differ.
  assert.ok(wrong < drop.n * 0.01, `${wrong} of ${drop.n}`);
});

test("marbles: a line thinner than a marble still reads as one unbroken ring", () => {
  const thin = ring(4), { color, bolder } = colorMarbles(drop, thin, "square"), box = logoBox("square", 1), long = box.long, seen = new Set<number>();
  assert.ok(Math.abs(thin.stroke - 4 / 284) < 0.006, `stroke ${thin.stroke}`);
  assert.equal(bolder, true);
  for (let i = 0; i < drop.n; i++) if (color[i] >= 0) seen.add(Math.floor(((Math.atan2(trackAt(drop, last, i, 1) - box.y, trackAt(drop, last, i, 0) - box.x) / Math.PI + 1) / 2) * 40) % 40);
  // Marbles sit about every 1/66 of the way round; no 1/40 of it may be empty.
  assert.ok(diameter(look) / (Math.PI * long) < 1 / 40);
  assert.equal(seen.size, 40);
  assert.equal(colorMarbles(drop, ring(40), "square").bolder, false);
});

test("logo mark: a soft edge does not become a color of its own", () => {
  const soft = markOf(img((x, y) => { const d = Math.hypot(x - 150, y - 150); return d < 119 ? RED : d < 120 ? "#E89090" : null; }), [RED, "#E89090"]);
  for (let k = 0; k < 90; k++) for (const r of [0.2, 0.4, 0.49, 0.495]) { const l = labelAt(soft, Math.cos(k) * r, Math.sin(k) * r); if (l >= 0) assert.equal(soft.colors[l], RED); }
});

test("marbles: the background is plain and stands clear of the logo", () => {
  assert.equal(neutralFor(["#1E3FD8"]), "#EDEAE2");
  assert.equal(neutralFor(["#FFFFFF"]), "#343941");
  assert.equal(neutralFor(["#111111", "#FFFFFF"]), "#9AA0A6");
});

test("marbles link: round trip, and nonsense falls back", () => {
  const l: Look = { shape: "tall", size: "small", course: "roofs", seed: 77 }, u = new URL(marblesLink("https://x.test", l, { id: "starter_neon" })), p = new URL(marblesLink("https://x.test", l, { packed: "1.a.b" }));
  assert.deepEqual(readMarblesLink(u.search, u.hash), { look: l, shape: "tall", kit: "starter_neon", packed: null });
  assert.deepEqual(readMarblesLink(p.search, p.hash), { look: l, shape: "tall", kit: null, packed: "1.a.b" });
  assert.deepEqual(readMarblesLink("?shape=toString&size=9&course=&seed=1e9", "").look, START);
});
