import assert from "node:assert/strict";
import test from "node:test";
import { sampleShape } from "../src/lib/drones.ts";
import { burnAt, LAND, markShells, MOST, newShow, readShow, SHOW, shellAt, showLink, starAt, STREAK, streaks, untilYear, yearFor, type Mark, type Words } from "../src/lib/fireworks.ts";
import { cleanGame, encodeGame, packLogo } from "../src/lib/game/link.ts";

// An L: red upright, green foot.
const W = 120, px = { w: W, h: W, rgba: new Uint8ClampedArray(W * W * 4) }, inside = (x: number, y: number) => x < 40 || y > 80;
for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (inside(x, y)) px.rgba.set(y > 80 ? [30, 200, 90, 255] : [230, 30, 40, 255], (y * W + x) * 4);
const logo: Mark = { spots: sampleShape(px, 900), colors: ["#E61E28", "#1EC85A", "#0B0A0A"] };
const view = { x: 0, y: 0.17, zoom: 1, far: 2.4, aspect: 16 / 9 };

test("every star of the logo burst lands on its spot, in the color that is there", () => {
  const size = 0.5, stars = markShells(0, logo, [0.1, 0.42], size, { shells: 1 }).flatMap((s) => s.stars);
  assert.equal(stars.length, logo.spots.length);
  const seen = new Set<string>();
  stars.forEach((s, i) => {
    const spot = logo.spots[i], x = 0.1 + spot.x * size, y = 0.42 + spot.y * size;
    // The moment it passes its spot is its own; by the end of the landing all have arrived and sunk by the same little.
    let best = Infinity;
    for (let t = LAND * 0.85; t < LAND * 1.3; t += 0.002) { const p = starAt(s, t); best = Math.min(best, Math.hypot(p[0] - x, p[1] - y)); }
    assert.ok(best < 0.0015, `${i}: ${best}`);
    // Then it coasts on for a hair and sinks slowly with all the others.
    const held = starAt(s, 2);
    assert.ok(Math.abs(held[0] - x) < 0.012 && Math.abs(y - 0.022 - held[1]) < 0.018);
    const red = spot.rgb[0] > spot.rgb[1];
    assert.equal(s.rgb[0] > s.rgb[1], red);
    seen.add(s.rgb.join());
  });
  assert.equal(seen.size, 2);
});

test("a star's way has no jumps, and it burns out", () => {
  for (const s of newShow(logo, [logo]).flatMap((q) => q.stars.slice(0, 20))) {
    if (s.hang < 9) { const a = starAt(s, s.hang - 1e-4), b = starAt(s, s.hang + 1e-4); assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-3); }
    assert.equal(burnAt(s, s.life + 0.01), 0);
    assert.ok(starAt(s, s.life).every(Number.isFinite));
  }
});

test("a shell leaves the water and bursts where it should", () => {
  for (const s of newShow(logo, [logo, logo])) {
    const end = shellAt(s, s.rise);
    assert.ok(Math.hypot(end[0] - s.burst[0], end[1] - s.burst[1]) < 1e-6);
    assert.ok(shellAt(s, 0)[1] === 0 && s.at >= -0.1, `${s.kind} ${s.at}`);
    assert.ok(Math.max(...s.stars.map((q) => q.life)) + s.at + s.rise < SHOW + 0.5);
  }
});

test("the show can be drawn at any moment, the same every time, within its room", () => {
  const show = newShow(logo, [logo, logo]), a: Float32Array = new Float32Array(MOST * STREAK), b: Float32Array = new Float32Array(MOST * STREAK);
  assert.equal(streaks(show, -1, view, a), 0);
  for (const t of [1, 4.35, 9.8, 11, 15]) {
    const n = streaks(show, t, view, a);
    assert.ok(n > 5 && n < MOST, `${t}: ${n}`);
    assert.ok(a.subarray(0, n * STREAK).every(Number.isFinite));
    assert.equal(streaks(show, t, view, b), n);
    assert.deepEqual(a.subarray(0, 500), b.subarray(0, 500));
  }
  assert.equal(streaks(show, SHOW + 8, view, a), 0);
});

test("never more than three bright bursts in a second", () => {
  // The logo and a line of words are one burst each, though several shells share the work.
  const at = [...new Set(newShow(logo, [logo, logo]).map((s) => (s.kind === "mark" ? Math.round((s.at + s.rise) * 2) / 2 : Math.round((s.at + s.rise) * 100) / 100)))].sort((a, b) => a - b);
  for (const t of at) assert.ok(at.filter((v) => v >= t && v < t + 1).length <= 3, String(t));
});

test("midnight is the viewer's own, across the end of a year", () => {
  const was = process.env.TZ;
  try {
    for (const [zone, hours] of [["Pacific/Kiritimati", 0], ["Asia/Jakarta", 7], ["Europe/London", 14], ["America/New_York", 19], ["America/Los_Angeles", 22]] as const) {
      process.env.TZ = zone;
      const now = new Date("2026-12-31T10:00:00Z"), left = untilYear(2027, now);
      if (!hours) { assert.equal(left, null, `${zone} is already in the new year`); assert.equal(yearFor(now), 2027); continue; }
      assert.deepEqual([left!.days, left!.hours, left!.minutes, left!.seconds], [0, hours, 0, 0], zone);
      assert.equal(yearFor(now), 2027);
      assert.equal(untilYear(2027, new Date(now.getTime() + hours * 3600e3)), null);
      assert.equal(untilYear(2027, new Date(now.getTime() + hours * 3600e3 - 1))!.seconds, 1);
    }
    assert.equal(yearFor(new Date(2029, 5, 1)), 2030);
    assert.equal(untilYear(2028, new Date(2027, 11, 29, 23, 59, 58))!.days, 2);
  } finally { if (was === undefined) delete process.env.TZ; else process.env.TZ = was; }
});

const packed = encodeGame(cleanGame({ name: "Solva", title: "Solva", message: "", url: "", colors: ["#E61E28", "#1EC85A", "#0B0A0A"], display: "display", body: "text", scene: null })!, packLogo(px, 4));
const hashOf = (w: Words) => showLink("https://lumeo.technology", packed, w)!.split("/fireworks")[1];

test("a show comes back from its link as it went in", () => {
  for (const w of [{ first: "Happy 2027", second: "from all of us", year: 2027 }, { first: "Solva", second: "", year: null }]) {
    const got = readShow(hashOf(w));
    assert.ok(got && got !== "broken");
    assert.deepEqual(got.words, w);
    assert.equal(got.brand.name, "Solva");
  }
  assert.equal(showLink("", packed, { first: " ", second: "x", year: null }), null);
});

test("a broken link is called broken", () => {
  const good = hashOf({ first: "Happy 2027", second: "", year: 2027 });
  assert.equal(readShow(""), null);
  for (const bad of ["#x", good.slice(0, 40), good.slice(0, -1), good.replace("~2027", ""), good.replace("~2027", "~9999"), `${good}~1`, good.replace("#1.", "#2."), `#${"A".repeat(9000)}~0`]) assert.equal(readShow(bad), "broken", bad.slice(0, 40));
});
