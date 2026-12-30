import assert from "node:assert/strict";
import { test } from "node:test";
import { DT, FLOOR, KINDS, bold, globeLink, globeOf, motionOf, poseOf, readGlobeLink, type Globe } from "../src/lib/globe.ts";
import type { Mark } from "../src/lib/logo-mark.ts";

const N = 512;
/** An H: two posts and a bar. */
const mark = (): Mark => {
  const field = new Float32Array(N * N), box = (u: number, v: number, x: number, w: number, h: number) => Math.max(Math.abs(u - x) - w, Math.abs(v) - h);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = ((x + 0.5) / N - 0.5) / 0.8, v = ((y + 0.5) / N - 0.5) / 0.8; field[y * N + x] = Math.min(box(u, v, -0.35, 0.15, 0.5), box(u, v, 0.35, 0.15, 0.5), box(u, v, 0, 0.3, 0.12)); }
  return { n: N, field, label: new Int8Array(N * N), colors: ["#ff0000"], w: 1, h: 1, stroke: 0.24 };
};
const far = (g: Globe) => { let r = 0; for (let i = 0; i < g.n * 3; i += 3) r = Math.max(r, Math.hypot(g.pos[i], g.pos[i + 1], g.pos[i + 2])); return r; };
const hand = (t: number) => { const s = t > 0 && t < 1 ? Math.sin(Math.PI * t) ** 2 * Math.sin(t * 35) : 0; return poseOf([0.2 * s, 0.1 * Math.abs(s), 0], -0.3 * s, 0, 0.6 * s); };
const shake = (g: Globe, seconds: number, see?: () => void) => { for (let i = 0; i < seconds / DT; i++) { const t = i * DT; g.step(motionOf(hand(t - DT), hand(t), hand(t + DT))); see?.(); } };

test("every kind settles, some of it on the logo, and nothing is lost", () => {
  for (const kind of KINDS) {
    const g = globeOf(mark(), { count: 2000, kind });
    for (let i = 0; i < 15 / DT; i++) g.step();
    assert.ok(g.resting() > g.n * 0.99, `${kind}: ${g.resting()} of ${g.n} came to rest`);
    let up = 0;
    for (let i = 0; i < g.n; i++) if (g.on[i] >= 0 && g.pos[i * 3 + 1] > FLOOR + 0.3) up++;
    assert.ok(up > 40, `${kind}: ${up} lie on the logo`);
    assert.equal(g.pos.length, 2000 * 3);
    assert.ok(g.pos.every(Number.isFinite) && g.rot.every(Number.isFinite));
  }
});

test("a shake lifts the flakes and none leaves the glass or sinks through the floor", () => {
  const g = globeOf(mark(), { count: 2000 });
  for (let i = 0; i < 12 / DT; i++) g.step();
  let least = g.n;
  shake(g, 2, () => { assert.ok(far(g) <= 1); least = Math.min(least, g.resting()); });
  assert.ok(least < g.n * 0.05, `${least} stayed down`);
  for (let i = 1; i < g.n * 3; i += 3) assert.ok(g.pos[i] >= FLOOR);
});

test("the same shake gives the same snowfall, another seed another one", () => {
  const [a, b, c] = [4, 4, 5].map((seed) => { const g = globeOf(mark(), { count: 1500, seed }); shake(g, 3); return g; });
  assert.deepEqual(a.pos, b.pos);
  assert.deepEqual(a.rot, b.rot);
  assert.notDeepEqual(a.pos, c.pos);
});

test("held upside down, everything falls to the top of the glass and comes back", () => {
  const g = globeOf(mark(), { count: 1500 }), over = poseOf([0, 0, 0], Math.PI), m = motionOf(over, over, over);
  assert.ok(m.g[1] > 0.999);
  for (let i = 0; i < 10 / DT; i++) g.step(m);
  let high = 0;
  for (let i = 1; i < g.n * 3; i += 3) if (g.pos[i] > 0) high++;
  assert.ok(high > g.n * 0.8 && far(g) <= 1, `${high} at the top`);
  for (let i = 0; i < 15 / DT; i++) g.step();
  assert.ok(g.resting() > g.n * 0.98);
});

test("a link carries the globe there and back, and a broken one falls back to the start", () => {
  const go = (l: string) => { const u = new URL(l); return readGlobeLink(u.search, u.hash); };
  assert.deepEqual(go(globeLink("https://x.test", { id: "nova" }, { kind: "logos", base: "#0A1B2C", plate: "Hello & bye" })), { kit: "nova", packed: null, kind: "logos", base: "#0a1b2c", plate: "Hello & bye" });
  assert.deepEqual(go(globeLink("https://x.test", { packed: "AbC_-9" }, { kind: "gold", base: null, plate: "" })), { kit: null, packed: "AbC_-9", kind: "gold", base: null, plate: "" });
  assert.deepEqual(readGlobeLink("?falls=rain&base=red&plate=" + "x".repeat(90), ""), { kit: null, packed: null, kind: "gold", base: null, plate: "x".repeat(24) });
});

test("a slow phone keeps fewer flakes, and those left stay on their piles", () => {
  const g = globeOf(mark(), { count: 2000 });
  for (let i = 0; i < 12 / DT; i++) g.step();
  g.thin(1200); g.step();
  assert.equal(g.n, 1200);
  assert.ok(g.resting() > 1200 * 0.98 && g.resting() <= 1200, `${g.resting()} of 1200 lie`);
  shake(g, 14);
  assert.ok(g.resting() > 1200 * 0.98 && far(g) < 1, `${g.resting()} of 1200 came to rest`);
});

test("a hairline logo is told apart from one that can stand", () => {
  const m = mark();
  assert.ok(bold(m));
  assert.ok(!bold({ ...m, field: m.field.map((d) => Math.max(d, -0.004)) }));
});
