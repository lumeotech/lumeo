import assert from "node:assert/strict";
import { test } from "node:test";
import { contrast } from "../src/lib/color.ts";
import { colorsOf, CRITICAL, ferroLink, fieldAt, poolOf, readFerroLink, riseOf, thickness, type Drive, type Pool } from "../src/lib/ferro.ts";
import { markOf } from "../src/lib/logo-mark.ts";

/** A thick ring with a bar through its lower half. */
const W = 400, rgba = new Uint8ClampedArray(W * W * 4);
for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const r = Math.hypot(x - 200, y - 200); if ((r < 196 && r > 104) || (Math.abs(x - 200) < 34 && y > 200 && y < 380)) rgba.set([255, 80, 0, 255], (y * W + x) * 4); }
const mark = markOf({ w: W, h: W, rgba }, ["#FF5000"]), inside = (x: number, y: number, by: number) => { const a = Math.round((x * 0.8 + 0.5) * mark.n - 0.5), b = Math.round((y * 0.8 + 0.5) * mark.n - 0.5); return mark.field[b * mark.n + a] < by; };
const run = (p: Pool, seconds: number, d: Drive) => { for (let i = 0; i < seconds * 60; i++) p.step(d); return p.surface(); };
const poured = (p: Pool, level: Float32Array) => level.reduce((s, v) => s + thickness(v), 0) * ((2 * p.half) / p.n) ** 2;
const pool = poolOf(mark, "medium", 256);

test("the field is strongest in the middle of a stroke and too weak for spikes outside the logo", () => {
  assert.ok(fieldAt(-0.1, 0.07) > fieldAt(-0.01, 0.07) && fieldAt(0, 0.07) > fieldAt(0.02, 0.07));
  assert.ok(riseOf(fieldAt(-0.1, 0.07)) > 0.95 && fieldAt(0.02, 0.07) < CRITICAL && riseOf(fieldAt(0.02, 0.07)) === 0);
});
test("spikes fill the logo, all of them inside it, tallest in the middle", () => {
  assert.ok(pool.spikes.length > 80, `${pool.spikes.length} spikes`);
  assert.ok(pool.spikes.every((s) => inside(s.x, s.y, 0)));
  for (const [i, a] of pool.spikes.entries()) for (const b of pool.spikes.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 0.4 * pool.spacing);
  const rim = pool.spikes.filter((s) => !inside(s.x, s.y, -0.5 * pool.spacing)), core = pool.spikes.filter((s) => inside(s.x, s.y, -pool.spacing)), mean = (l: typeof rim) => l.reduce((n, s) => n + s.h * riseOf(s.field), 0) / l.length;
  assert.ok(rim.length && core.length && mean(core) > mean(rim) * 1.2);
});
test("switched on, the liquid stands in the logo and leaves the tray, and none of it is lost", () => {
  const flat = run(pool, 0.2, { on: 0 }), was = poured(pool, flat);
  assert.ok(Math.abs(was / pool.volume - 1) < 0.01);
  for (const t of [0.1, 0.2, 0.3, 0.5, 2.5]) { const l = run(pool, t, { on: 1 }); assert.ok(Math.abs(poured(pool, l) / pool.volume - 1) < 0.01, `after ${t} s`); }
  const l = pool.surface(); let wet = 0, dry = 0, bare = 0, high = 0;
  for (let j = 0; j < pool.n; j++) for (let i = 0; i < pool.n; i++) { const x = ((i + 0.5) / pool.n) * 2 * pool.half - pool.half, y = ((j + 0.5) / pool.n) * 2 * pool.half - pool.half, v = l[j * pool.n + i]; if (Math.max(Math.abs(x), Math.abs(y)) > 0.6) { assert.ok(v <= 0); continue; } if (inside(x, y, -0.015)) { if (v > 0) wet++; else dry++; high = Math.max(high, v); } else if (!inside(x, y, 0.03)) { bare++; assert.ok(v <= 0, `wet at ${x} ${y}`); } }
  assert.ok(wet > 50 * dry && bare > 1000 && high > 1.3 * pool.spacing && high < pool.top);
});
test("a hand magnet raises the spikes near it and leans them its way", () => {
  const far = pool.spikes.reduce((a, b) => (a.x < b.x ? a : b)), near = pool.spikes.reduce((a, b) => (a.x > b.x ? a : b)), a = near.a, b = far.a;
  run(pool, 2, { on: 1, hand: { x: 0.6, y: near.y, pull: 1 } });
  assert.ok(near.a > a * 1.3 && near.lx > 0.01 && far.a <= b * 1.02 && Math.abs(poured(pool, pool.surface()) / pool.volume - 1) < 0.01);
});
test("switched off it falls back into a flat mirror", () => {
  const l = run(pool, 8, { on: 0 }), c = pool.n / 2, mid: number[] = [];
  for (let j = -40; j < 40; j++) for (let i = -40; i < 40; i++) mid.push(l[(c + j) * pool.n + c + i]);
  assert.ok(Math.min(...mid) > 0 && Math.max(...mid) - Math.min(...mid) < 2e-4, `${Math.max(...mid) - Math.min(...mid)}`);
  assert.ok(pool.calm);
});
test("a link brings back the logo, the spikes, the liquid and the strength, and shrugs off nonsense", () => {
  const u = new URL(ferroLink("https://x.y", { packed: "abc" }, { size: "bold", liquid: "chrome", strength: 1.2 })), s = readFerroLink(u.search, u.hash);
  assert.deepEqual(s, { kit: null, packed: "abc", size: "bold", liquid: "chrome", strength: 1.2 });
  assert.equal(ferroLink("https://x.y", { id: "lumeo" }, { size: "medium", liquid: "black", strength: 1 }), "https://x.y/ferro?kit=lumeo");
  assert.deepEqual(readFerroLink("?spikes=toString&liquid=milk&pull=zzz", ""), { kit: null, packed: null, size: "medium", liquid: "black", strength: 1 });
});
test("the tray always stands off from the liquid", () => {
  for (const colors of [["#FF5A1F", "#8B5CFF"], ["#101010"], ["#FFFFFF", "#0A0A0A"], ["#101040", "#202020"], ["#FFE600"]]) {
    assert.ok(contrast(colorsOf(colors, "black").tray, "#0B0C0E") >= 2.6, colors.join());
    const b = colorsOf(colors, "brand"); assert.ok(contrast(b.tray, b.ink) >= 1.7, colors.join());
  }
});
test("the same liquid carries on when it moves to a coarser or finer grid", () => {
  const p = poolOf(mark, "medium", 256); run(p, 1, { on: 1 });
  for (const n of [192, 320, 256]) { p.mesh(n); const l = p.surface(); assert.ok(p.n === n && l.length === n * n && Math.abs(poured(p, l) / p.volume - 1) < 0.01, `grid ${n}`); }
});
