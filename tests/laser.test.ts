import assert from "node:assert/strict";
import { test } from "node:test";
import { markOf } from "../src/lib/logo-mark.ts";
import { beamAt, beamColor, FIRE, fireAt, ildaFile, joinRuns, laserLink, RATE, readIlda, readLaserLink, roundsAt, route, scanOf, scanSvg, strokesOf, STEADY } from "../src/lib/laser.ts";

/** A picture drawn by a rule: the color at a place, or nothing. */
function picture(at: (x: number, y: number) => [number, number, number] | null, n = 400) {
  const rgba = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const c = at((x + 0.5) / n, (y + 0.5) / n); if (c) rgba.set([...c, 255], (y * n + x) * 4); }
  return { w: n, h: n, rgba };
}
const RED: [number, number, number] = [230, 30, 40], BLUE: [number, number, number] = [30, 60, 220];
const four = picture((x, y) => (Math.hypot(x - 0.25, y - 0.25) < 0.25 ? RED : x > 0.6 && y < 0.4 ? BLUE : x < 0.4 && y > 0.6 ? BLUE : x > 0.6 && y > 0.6 ? RED : null));
const strokes = strokesOf(markOf(four, ["#E61E28", "#1E3CDC"])), scan = scanOf(strokes, ["#E61E28", "#1E3CDC"])!;

test("outlines: squares keep four sharp corners and straight sides, a disc has none", () => {
  assert.equal(strokes.length, 4);
  const squares = strokes.filter((s) => s.sharp), disc = strokes.filter((s) => !s.sharp);
  assert.equal(squares.length, 3); assert.equal(disc.length, 1);
  for (const s of squares) { assert.equal(s.runs.length, 4); for (const r of s.runs) assert.equal(r.length, 2); }
  for (const [x, y] of disc[0].runs[0]) assert.ok(Math.abs(Math.hypot(x + 0.5, y - 0.5) - 0.5) < 0.02);
});

test("the path: closed strokes, no long lit step, dark jumps, resting corners, steady picture", () => {
  assert.ok(scan.n <= RATE / STEADY, `${scan.n} points`);
  assert.ok(scan.hz >= STEADY);
  assert.equal(scan.jumps.length, 4);
  for (let i = 1; i < scan.n; i++) if (scan.ink[i] >= 0 && scan.ink[i - 1] >= 0) assert.ok(Math.hypot(scan.x[i] - scan.x[i - 1], scan.y[i] - scan.y[i - 1]) < 0.081);
  for (let s = 0; s < 4; s++) { const own = [...scan.stroke.keys()].filter((i) => scan.stroke[i] === s && scan.ink[i] >= 0), a = own[0], b = own[own.length - 1]; assert.ok(Math.hypot(scan.x[a] - scan.x[b], scan.y[a] - scan.y[b]) < 1e-3, "a stroke ends where it began"); }
  assert.ok(scan.corner.reduce((a, b) => a + b, 0) >= 3 * 5 * 3);
});

test("the order is no worse than drawing the strokes as they were found", () => {
  const { order, dark } = route(strokes), plain = strokes.reduce((s, a, i) => { const b = strokes[(i + 1) % strokes.length]; return s + Math.hypot(a.runs[0][0][0] - b.runs[0][0][0], a.runs[0][0][1] - b.runs[0][0][1]); }, 0);
  assert.deepEqual([...order].sort(), [0, 1, 2, 3]);
  assert.ok(dark <= plain + 1e-9 && dark < 2.2, `${dark} of ${plain}`);
});

test("ILDA round trip: places, beam off, last point, colors, end record", () => {
  const bytes = ildaFile(scan, "Boréal mark"), [frame, ...more] = readIlda(bytes);
  assert.equal(more.length, 0);
  assert.equal(bytes.length, 64 + scan.n * 8);
  assert.equal(String.fromCharCode(...bytes.subarray(0, 4)), "ILDA");
  assert.deepEqual([...bytes.subarray(24, 32)], [scan.n >> 8, scan.n & 255, 0, 0, 0, 1, 0, 0]);
  assert.equal(frame.name, "Boreal m"); assert.equal(frame.company, "Lumeo"); assert.equal(frame.points.length, scan.n);
  frame.points.forEach((p, i) => {
    assert.ok(Math.abs(p.x) <= 32767 && Math.abs(p.y) <= 32767);
    assert.ok(Math.abs(p.x / 32767 / 0.9 - scan.x[i]) < 1e-3 && Math.abs(p.y / 32767 / 0.9 - scan.y[i]) < 1e-3);
    assert.equal(p.dark, scan.ink[i] < 0); assert.equal(p.last, i === scan.n - 1);
    if (p.dark) assert.deepEqual(p.rgb, [0, 0, 0]); else assert.ok(Math.max(...p.rgb) === 255);
  });
  assert.throws(() => readIlda(bytes.subarray(0, bytes.length - 32)));
});

test("beam colors: black and grey turn white, a dark hue turns bright", () => {
  assert.equal(beamColor("#0A0A0C"), "#FFFFFF"); assert.equal(beamColor("#FFFFFF"), "#FFFFFF");
  assert.match(beamColor("#0B2A6B"), /FF$/);
});
test("nothing to draw gives no path", () => assert.equal(scanOf([], []), null));
test("a color run is one outline, two flat colors that touch stay two", () => {
  const bar = (y: number) => y > 0.35 && y < 0.65, run = picture((x, y) => (bar(y) ? [255, Math.round(180 - 150 * x), Math.round(30 + 120 * x)] : null)), flat = picture((x, y) => (bar(y) ? (x < 0.5 ? RED : BLUE) : null));
  const a = markOf(run, ["#FFB41E", "#FF1E96"]), b = markOf(flat, ["#E61E28", "#1E3CDC"]);
  assert.equal(strokesOf(joinRuns(a, run)).length, 1);
  assert.equal(strokesOf(joinRuns(b, flat)).length, 2);
});
test("nothing on screen flashes three times a second at any speed", () => {
  const n = 600, spots = [0, 150, 599], count = (v: number[]) => { let turns = 0, way = 0, from = v[0]; for (const x of v) { if (Math.abs(x - from) >= 0.1 && Math.sign(x - from) !== way) { way = Math.sign(x - from); turns++; from = x; } else if (Math.sign(x - from) === way) from = x; } return turns / 2; };
  for (let v = 0; v <= 1.0001; v += 0.02) {
    const rate = roundsAt(v, 40), seen = (at: (b: ReturnType<typeof beamAt>, i: number) => number) => spots.map((i) => count(Array.from({ length: 240 }, (_, f) => at(beamAt({ n }, 3 + (rate * f) / 60, rate), i))) / 4);
    for (const s of [...seen((b, i) => b.line(i)), ...seen((b, i) => b.air(i))]) assert.ok(s < 3, `${rate.toFixed(2)} rounds a second flashes ${s} times`);
  }
  const all = Array.from({ length: 60 * 6 }, (_, f) => { const { round, rate } = fireAt(f / 60), b = beamAt({ n }, round, rate); return b.line(300); });
  assert.equal(all[0], 0); assert.equal(all[Math.ceil(FIRE * 60)], 1);
  for (let s = 0; s + 60 <= all.length; s += 10) assert.ok(count(all.slice(s, s + 60)) < 3);
});
test("a small dot stays round and keeps its size", () => {
  const w = 600, rgba = new Uint8ClampedArray(w * w * 4), spots: [number, number, number][] = [[300, 300, 220], [560, 60, 16], [40, 40, 24]];
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) if (spots.some(([a, b, r]) => Math.hypot(x - a, y - b) < r)) rgba.set([20, 60, 220, 255], (y * w + x) * 4);
  const s = strokesOf(markOf({ w, h: w, rgba }, ["#143CDC"])).sort((a, b) => b.runs[0].length - a.runs[0].length);
  assert.equal(s.length, 3); assert.ok(s.every((q) => !q.sharp));
  const wide = (q: (typeof s)[number]) => { const v = q.runs[0].map((p) => p[0]); return Math.max(...v) - Math.min(...v); };
  const c = scanOf(s, ["#143CDC"])!; for (const k of s.keys()) assert.ok(c.stroke.filter((v, i) => v === k && c.ink[i] >= 0).length >= 13);
  assert.ok(Math.abs(wide(s[2]) / wide(s[0]) - 16 / 220) < 0.012, `${wide(s[2]) / wide(s[0])}`);
});
test("the drawing and the link", () => {
  const svg = scanSvg(scan, "A & <b>");
  assert.equal(svg.match(/<path stroke=/g)!.length, 4); assert.ok(svg.includes("A &#38; &#60;b&#62;") && !/NaN|undefined/.test(svg));
  assert.deepEqual(readLaserLink("?kit=neon&wall=water", ""), { kit: "neon", packed: null, wall: "water" });
  const u = new URL(laserLink("https://x.y", { packed: "abc" }, "brick"));
  assert.deepEqual(readLaserLink(u.search, u.hash), { kit: null, packed: "abc", wall: "brick" });
  assert.equal(readLaserLink("?wall=moon", "").wall, "tower");
});
