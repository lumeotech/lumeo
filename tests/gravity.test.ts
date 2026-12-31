import assert from "node:assert/strict";
import { test } from "node:test";
import { contrast } from "../src/lib/color.ts";
import { colorsOf, COLUMNS, CRITICAL, deflection, gravityLink, INNER, landing, lensOf, panelOf, PATHS, pathOf, pathsOf, readGravityLink, ringOf, START, SWEEP, trace } from "../src/lib/gravity.ts";
import { markOf } from "../src/lib/logo-mark.ts";

/** The bending angle a second way, with no path followed at all: 2 ∫ du / √(1/b² - u² + 2u³) up to the closest approach, less π. The end point's root is taken out by u = c(1 - s²), then Simpson's rule on 20,000 pieces. */
function quadrature(b: number): number {
  let lo = CRITICAL / Math.sqrt(3), hi = b + 3;
  for (let i = 0; i < 200; i++) { const r = (lo + hi) / 2; if (r / Math.sqrt(1 - 2 / r) > b) hi = r; else lo = r; }
  const c = 2 / (lo + hi), n = 20000;
  // 1/b² - u² + 2u³ = (c - u)(c + u - 2(c² + cu + u²)), and c - u = c s².
  const g = (s: number) => { const u = c * (1 - s * s); return (4 * c) / Math.sqrt(c * (c + u - 2 * (c * c + c * u + u * u))); };
  let sum = g(0) + g(1);
  for (let i = 1; i < n; i++) sum += g(i / n) * (i % 2 ? 4 : 2);
  return sum / (3 * n) - Math.PI;
}

test("weak field: far out the light turns by 4GM/(c²b)", () => {
  for (const b of [1e3, 1e4, 1e5]) { const a = deflection(b, 0.002)!; assert.ok(Math.abs(a / (4 / b) - 1) < 3.2 / b, `b ${b}: ${a * b / 4}`); }
  // The next term of the known series, 15π/4 (GM/c²b)², holds too.
  const b = 400, a = deflection(b, 0.002)!; assert.ok(Math.abs((a - 4 / b) / ((15 * Math.PI) / 4 / b ** 2) - 1) < 0.02);
});
test("the edge of the shadow is at 3√3 GM/c²: light just inside falls in, light just outside gets away", () => {
  let lo = 4, hi = 7;
  const falls = (b: number) => { let u = 0, v = 1 / b; const h = 1e-3, f = (w: number) => w * (3 * w - 1); for (let i = 0; i < 6e4; i++) { const k1 = f(u), k2 = f(u + (h / 2) * v), k3 = f(u + (h / 2) * (v + (h / 2) * k1)), k4 = f(u + h * (v + (h / 2) * k2)); u += h * v + ((h * h) / 6) * (k1 + k2 + k3); v += (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4); if (u > 0.5) return true; if (u < 0) return false; } return true; };
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (falls(m)) lo = m; else hi = m; }
  assert.ok(Math.abs(lo - 3 * Math.sqrt(3)) < 1e-6, `${lo}`);
  assert.equal(trace(CRITICAL * 0.9999), null); assert.ok(trace(CRITICAL * 1.0001));
});
test("strong field: the angles agree with the exact integral, from a hair outside the shadow to far away", (t) => {
  let worst = 0, where = 0, table = 0;
  const far = 1e9, lens = lensOf(far);
  for (let i = 0; i <= 240; i++) {
    const b = CRITICAL * (1 + Math.exp(-7 + (12 * i) / 240)), known = quadrature(b), off = Math.abs(deflection(b)! - known);
    if (off > worst) { worst = off; where = b; }
    // What the shader reads: the table, between its rows.
    const at = landing(lens, b, far); if (at !== null) table = Math.max(table, Math.abs(Math.atan2(Math.sin(known), Math.cos(known)) + Math.atan(at / far)));
  }
  t.diagnostic(`largest error of the traced angle: ${worst.toExponential(2)} rad at b = ${where.toFixed(4)}; of the picture's table: ${table.toExponential(2)} rad`);
  assert.ok(worst < 2e-6 && table < 2e-4, `${worst} ${table}`);
});
test("the table puts the light on the panel where the traced ray does", (t) => {
  for (const far of [8, 34, 120]) {
    const lens = lensOf(far); let off = 0;
    for (let i = 0; i < 3000; i++) {
      const b = CRITICAL * (1 + Math.exp(-7 + (11 * i) / 3000)), r = trace(b, far, 0.004)!, at = landing(lens, b, far);
      if (r.hit && at !== null) { const x = -far * Math.tan(r.swept - Math.PI); if (Math.abs(x) < 2 * far) off = Math.max(off, Math.abs(x - at)); }
    }
    t.diagnostic(`panel ${far} GM/c² behind: off by at most ${off.toFixed(5)} GM/c²`); assert.ok(off < 0.006, `${far}: ${off}`);
  }
});
test("past the table's end the picture keeps following the traced ray, however small the hole", (t) => {
  let worst = 0;
  for (const far of [8, 34, 120]) {
    const lens = lensOf(far);
    for (const b of [801, 900, 2000, 8000, 4e5]) worst = Math.max(worst, Math.abs(landing(lens, b, far)! + far * Math.tan(trace(b, far, 0.0005)!.swept - Math.PI)));
  }
  t.diagnostic(`off by at most ${worst.toFixed(4)} GM/c²`); assert.ok(worst < 0.001);
});
test("dead center, a point closes into a ring where the lens equation says", () => {
  for (const far of [8, 34, 120]) assert.ok(Math.abs(landing(lensOf(far), ringOf(far), far)!) < 0.004);
  // Far away the ring's radius goes to the square root of 4 far.
  assert.ok(Math.abs(ringOf(1e6) / 2000 - 1) < 0.002);
});
test("the paths the disc is drawn from keep the ray's first integral", () => {
  const p = pathsOf(), h = SWEEP / (COLUMNS - 1);
  for (const row of [INNER + 60, INNER + 150, PATHS - 20]) { const b = CRITICAL * (1 + Math.exp(-10 + (16 * (row - INNER)) / (PATHS - INNER - 1))); for (let i = 20; i < 60; i++) { const u = p[row * COLUMNS + i], v = (p[row * COLUMNS + i + 1] - p[row * COLUMNS + i - 1]) / (2 * h); if (u > 0) assert.ok(Math.abs((v * v + u * u - 2 * u ** 3) * b * b - 1) < 3e-3, `row ${row} ${i}`); } }
  const side = pathOf(6, 40); assert.deepEqual(side[0], [-40, 6]); assert.ok(side.at(-1)![1] < 0);
});
const W = 300, rgba = new Uint8ClampedArray(W * W * 4);
for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (Math.abs(x - 150) < 40 || Math.abs(y - 150) < 40) rgba.set(x < 150 ? [255, 80, 0, 255] : [30, 60, 255, 255], (y * W + x) * 4);
test("the panel is the logo, right way up, in its own colors", () => {
  const p = panelOf(markOf({ w: W, h: W, rgba }, ["#FF5000", "#1E3CFF"])), at = (u: number, v: number) => [...p.rgba.slice(...[0, 4].map((k) => (Math.floor((v / 1.12 + 0.5) * p.h) * p.w + Math.floor((u / 1.12 + 0.5) * p.w)) * 4 + k))];
  assert.deepEqual(at(-0.3, 0), [255, 80, 0, 255]); assert.deepEqual(at(0.3, 0), [30, 60, 255, 255]); assert.deepEqual(at(0.4, 0.4), [0, 0, 0, 0]);
});
test("the ground always stands off from the logo, and is never black", () => {
  for (const [logo, brand] of [[["#FF5A1F", "#8B5CFF"], ["#FF5A1F", "#8B5CFF", "#0B0B0D"]], [["#101010"], []], [["#FFFFFF"], ["#FFFFFF", "#101010"]], [["#FFFFFF", "#0A0A0A"], ["#2A17FF"]], [["#FFE600"], ["#FFE600", "#111111"]]]) { const c = colorsOf(logo, brand); assert.ok(Math.min(...logo.map((l) => contrast(l, c.ground))) >= 1.9, JSON.stringify([logo, c])); assert.ok(contrast(c.ground, "#000000") >= 1.3, c.ground); }
});
test("a link brings back the logo, the hole and the rest, and shrugs off nonsense", () => {
  const set = { x: 0.25, y: -0.1, size: 0.3, far: 50, grid: false, disc: true }, u = new URL(gravityLink("https://x.y", { packed: "abc" }, set));
  assert.deepEqual(readGravityLink(u.search, u.hash), { kit: null, packed: "abc", ...set });
  assert.deepEqual(readGravityLink("?at=a,b&size=9e9&far=zz", ""), { kit: null, packed: null, ...START, size: 0.5 });
});
