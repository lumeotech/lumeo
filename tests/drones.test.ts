import assert from "node:assert/strict";
import { test } from "node:test";
import { hexToRgb, luminance } from "../src/lib/color.ts";
import { clampCount, COUNT, dronesLink, inkOf, lift, lightsOf, pairUp, readDronesLink, sampleShape } from "../src/lib/drones.ts";
import { cleanGame, fitLogo, type Pixels } from "../src/lib/game/link.ts";

/** A picture of `w` x `h` with the pixels `on(x, y)` solid in `rgb`. */
function picture(w: number, h: number, on: (x: number, y: number) => boolean, rgb = [255, 107, 53]): Pixels {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on(x, y)) rgba.set([...rgb, 255], (y * w + x) * 4);
  return { w, h, rgba };
}
const ring = picture(120, 120, (x, y) => { const d = Math.hypot(x - 59.5, y - 59.5); return d < 56 && d > 36; });
const disc = picture(100, 100, (x, y) => Math.hypot(x - 49.5, y - 49.5) < 46);

test("drones: a shape gets exactly one spot per drone, inside the shape", () => {
  for (const n of [100, 350, 1000]) {
    const spots = sampleShape(ring, n);
    assert.equal(spots.length, n);
    for (const s of spots) {
      const d = Math.hypot(s.x * 120, s.y * 120);
      assert.ok(d < 56.5 && d > 35.5, `spot at ${d.toFixed(1)} px from the middle is off the ring`);
    }
  }
});

test("drones: spots are spread evenly, no two drones on top of each other", () => {
  const spots = sampleShape(disc, 400), close = (a: number) => spots.reduce((m, s, i) => (i === a ? m : Math.min(m, Math.hypot(s.x - spots[a].x, s.y - spots[a].y))), Infinity);
  const gaps = spots.map((_, i) => close(i) * 100), least = Math.min(...gaps), most = Math.max(...gaps);
  // 400 spots on a disc of r = 46 are about 4 px apart; greedy packing keeps every gap near that.
  assert.ok(least >= 2.5, `two drones ${least.toFixed(2)} px apart`);
  assert.ok(most <= 8, `a drone ${most.toFixed(2)} px from its nearest neighbour leaves a hole`);
});

test("drones: the outline is traced first and the inside filled", () => {
  const spots = sampleShape(disc, 300), edge = spots.filter((s) => s.edge), inside = spots.filter((s) => !s.edge);
  assert.ok(edge.length > 40 && inside.length > 100);
  assert.ok(spots.findIndex((s) => !s.edge) === edge.length, "outline spots come before the fill");
  for (const s of edge) assert.ok(Math.abs(Math.hypot(s.x, s.y) * 100 - 46) < 1.6);
  // The outline goes all the way round: every eighth of the circle has outline drones.
  const eighths = new Set(edge.map((s) => Math.floor(((Math.atan2(s.y, s.x) + Math.PI) / (2 * Math.PI)) * 8) % 8));
  assert.equal(eighths.size, 8);
});

test("drones: a shape keeps its aspect and sits in the middle, y up", () => {
  const bar = picture(200, 40, (x, y) => x >= 10 && x < 190 && y >= 10 && y < 30), spots = sampleShape(bar, 200);
  const xs = spots.map((s) => s.x), ys = spots.map((s) => s.y);
  assert.ok(Math.max(...xs) - Math.min(...xs) > 0.85 && Math.max(...ys) - Math.min(...ys) < 0.1);
  assert.ok(Math.abs(xs.reduce((a, b) => a + b) / xs.length) < 0.01 && Math.abs(ys.reduce((a, b) => a + b) / ys.length) < 0.01);
  const top = picture(50, 50, (x, y) => y < 10 && x > 5 && x < 45);
  assert.ok(sampleShape(top, 60).every((s) => s.y > 0.25), "a band at the top of the picture is at the top of the sky");
});

test("drones: a spot carries the logo's color there", () => {
  const two = picture(80, 40, (x) => x < 40), rgba = two.rgba;
  for (let i = 0; i < 80 * 40; i++) if (i % 80 >= 40) rgba.set([20, 90, 255, 255], i * 4);
  const spots = sampleShape(two, 200);
  assert.ok(spots.filter((s) => s.x < 0).every((s) => s.rgb[0] === 255) && spots.filter((s) => s.x > 0).every((s) => s.rgb[2] === 255));
});

test("drones: a tiny or empty picture does not break the show", () => {
  assert.deepEqual(sampleShape(picture(10, 10, () => false), 300), []);
  assert.equal(sampleShape(picture(6, 6, (x, y) => x > 1 && y > 1), 300).length, 16, "fewer solid pixels than drones: one drone per pixel");
  assert.deepEqual(sampleShape(disc, 0), []);
});

test("drones: every spot gets one drone and the drones left over sit out", () => {
  const ground = Array.from({ length: 500 }, (_, i) => ({ x: (i % 25) - 12, y: Math.floor(i / 25) }));
  const spots = sampleShape(ring, 320), pair = pairUp(ground, spots), used = [...pair].filter((v) => v >= 0);
  assert.equal(used.length, 320);
  assert.equal(new Set(used).size, 320, "no spot gets two drones");
  // Paired by place: the leftmost drones fly to the left of the ring, the rightmost to the right.
  const meanX = (pick: (x: number) => boolean) => { const s = [...pair].map((v, i) => [v, i]).filter(([v, i]) => v >= 0 && pick(ground[i].x)).map(([v]) => spots[v].x); return s.reduce((a, b) => a + b) / s.length; };
  assert.ok(meanX((x) => x < -6) < -0.2 && meanX((x) => x > 6) > 0.2);
  // Drones that sit out are spread over the whole pad, not one corner.
  const out = ground.filter((_, i) => pair[i] < 0);
  assert.ok(Math.min(...out.map((g) => g.x)) < -9 && Math.max(...out.map((g) => g.x)) > 9);
});

test("drones: a formation to a formation of the same size keeps paths short", () => {
  const a = sampleShape(disc, 300), b = sampleShape(disc, 300), pair = pairUp(a, b);
  assert.equal(new Set(pair).size, 300);
  const mean = [...pair].reduce((t, v, i) => t + Math.hypot(a[i].x - b[v].x, a[i].y - b[v].y), 0) / 300;
  assert.ok(mean < 0.08, `the same shape again moves drones ${mean.toFixed(3)} on average`);
});

test("drones: kit colors become lights you can see at night, the dark ground is the sky", () => {
  const lights = lightsOf(["#0B0A0A", "#FF6B35", "#F4F1EA"]);
  assert.equal(lights.length, 2);
  for (const l of lights) assert.ok(luminance(hexToRgb(l)) >= 0.2);
  assert.equal(lift("#F4F1EA"), "#F4F1EA");
  const navy = lift("#1A2B6B"), [r, g, b] = hexToRgb(navy);
  assert.ok(b > r && b > g, `a lifted navy ${navy} is still blue`);
  assert.deepEqual(lightsOf(["#000000", "#050505", "#0A0A0A"]), ["#FFFFFF"]);
  assert.equal(inkOf([250, 110, 50], lights), lights.find((l) => hexToRgb(l)[2] < 150));
});

test("drones: the link carries the kit, the words and the count", () => {
  const game = cleanGame({ name: "Acme", title: "GM ACME", colors: ["#101014", "#FF7A1A", "#F5F1EA"], display: "display", body: "text" })!;
  const logo = fitLogo((side) => picture(side, side, (x, y) => Math.hypot(x - side / 2, y - side / 2) < side * 0.4));
  const u = new URL(dronesLink("https://lumeo.technology", game, logo.bytes, 650));
  assert.equal(u.pathname, "/drones");
  const back = readDronesLink(u.search, u.hash);
  assert.equal(back.count, 650);
  assert.equal(back.shared?.game.title, "GM ACME");
  assert.deepEqual(back.shared?.game.colors, game.colors);
  assert.ok(sampleShape(back.shared!.logo, 300).length === 300);
  assert.equal(readDronesLink("?n=99999", u.hash).count, COUNT.max);
  assert.equal(readDronesLink("", u.hash).count, COUNT.start);
  assert.equal(readDronesLink("?n=abc", "#nope").shared, null);
  assert.equal(clampCount("abc"), COUNT.start);
});
