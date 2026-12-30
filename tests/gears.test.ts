import assert from "node:assert/strict";
import { test } from "node:test";
import { angleOf, broken, CUT, cutFiles, cutSize, face, gearsLink, gearsOf, outline, outside, readGearsLink, shows, tip, TOOTH, type Train } from "../src/lib/gears.ts";
import { labelAt, markOf, type Mark } from "../src/lib/logo-mark.ts";

function logo(at: (x: number, y: number) => boolean, w = 240, h = 240): Mark {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y)) rgba.set([20, 20, 20, 255], (y * w + x) * 4);
  return markOf({ w, h, rgba }, ["#141414"]);
}
const LOGOS: Record<string, Mark> = {
  cup: logo((x, y) => x < 65 || x > 175 || y > 175 || Math.hypot(x - 120, y - 60) < 40),
  ring: logo((x, y) => Math.abs(Math.hypot(x - 120, y - 120) - 90) < 30),
  wide: logo((x, y) => (x % 120) < 80 && (y > 120 || x % 120 < 30), 600),
};
const sets: [string, Mark, Train][] = Object.entries(LOGOS).flatMap(([name, m]) => [5, 8, 12].map((count) => { const t = gearsOf(m, { count }); assert.ok(t, `${name} ${count}`); assert.equal(t.gears.length, count + 1); return [`${name} ${count}`, m, t] as [string, Mark, Train]; }));

test("gears: driven gears mesh, all others stay clear, and the train is a tree, so nothing locks", () => {
  for (const [name, , { gears, module: m }] of sets) {
    gears.forEach((g, i) => {
      assert.equal(g.by < i, true, name);
      assert.ok(Math.abs(g.r - (m * g.teeth) / 2) < 1e-12, "one module everywhere");
      gears.slice(0, i).forEach((p, k) => {
        const d = Math.hypot(g.x - p.x, g.y - p.y);
        if (g.by === k) { assert.ok(Math.abs(d - g.r - p.r) < 1e-9, `${name}: center distance`); assert.equal(Math.sign(g.turn[0]), -Math.sign(p.turn[0])); assert.ok(Math.abs(p.turn[0] / p.turn[1] * p.teeth + g.turn[0] / g.turn[1] * g.teeth) < 1e-9, "same speed at the teeth"); }
        else assert.ok(d >= tip(g, m) + tip(p, m) + TOOTH.gap * m - 1e-6, `${name}: ${i} and ${k} would touch`);
      });
    });
    assert.equal(gears.filter((g) => g.by < 0).length, 1);
  }
});

test("gears: teeth never cut into each other, and the play stays small", () => {
  for (const [name, , { gears, module: m }] of sets) for (const g of gears) {
    if (g.by < 0) continue;
    const p = gears[g.by], shape = outline(g.teeth, m);
    let near = Infinity;
    for (let t = 0; t < 1.5 / p.teeth; t += 0.07 / p.teeth) {
      const a = g.phase + angleOf(g, t / Math.abs(p.turn[0] / p.turn[1])), b = p.phase + angleOf(p, t / Math.abs(p.turn[0] / p.turn[1])), c = Math.cos(a), s = Math.sin(a);
      for (const [x, y] of shape) { const u = g.x - p.x + c * x - s * y, v = g.y - p.y + s * x + c * y; if (Math.hypot(u, v) < tip(p, m)) near = Math.min(near, outside(p, m, u, v, b)); }
    }
    assert.ok(near > -0.01 * m, `${name}: teeth overlap by ${(-near / m).toFixed(3)} modules`);
    assert.ok(near < 0.1 * m, `${name}: teeth do not touch`);
  }
});

test("gears: the logo is whole at the last turn and at no whole turn before it", () => {
  for (const [name, mark, t] of sets) {
    assert.ok(t.turns >= 3 && t.turns <= 12, name);
    assert.ok(broken(t, mark, t.turns, 0.013) < 0.002 && broken(t, mark, 0) === 0, `${name}: whole at ${t.turns}`);
    for (let k = 1; k < t.turns; k++) { assert.ok(broken(t, mark, k) > 0.08, `${name}: broken at ${k}`); assert.ok(t.gears.some((g) => (k * g.turn[0]) % g.turn[1])); }
    assert.ok(t.cover > 0.6, `${name}: ${t.cover}`);
  }
});

test("gears: a number of turns can be asked for, and the same wish gives the same gears", () => {
  for (const turns of [3, 5, 7, 11]) assert.equal(gearsOf(LOGOS.cup, { count: 7, turns })?.turns, turns);
  assert.deepEqual(gearsOf(LOGOS.ring, { count: 6, seed: 4 }), gearsOf(LOGOS.ring, { count: 6, seed: 4 }));
  const [, m, t] = sets[0], g = t.gears[1];
  assert.equal(shows(t, m, 0, g.x, g.y), labelAt(m, g.x, -g.y)); assert.ok(face(g, t.module) > 0);
});

test("gears: a link brings back the logo, the number of gears and the set", () => {
  const open = (l: string) => { const u = new URL(l); return readGearsLink(u.search, u.hash); };
  assert.deepEqual(open(gearsLink("https://x.test", { id: "lumeo" }, 11, 3)), { kit: "lumeo", packed: null, count: 11, seed: 3 });
  assert.deepEqual(open(gearsLink("https://x.test", { packed: "abc_-9" }, 5, 1)), { kit: null, packed: "abc_-9", count: 5, seed: 1 });
  assert.deepEqual(readGearsLink("?gears=99&set=x", ""), { kit: null, packed: null, count: 12, seed: 1 });
});

type P = [number, number];
const paths = (svg: string) => [...svg.matchAll(/<path d="M([^"]+)Z"/g)].map((m) => m[1].split("L").map((p) => p.split(" ").map(Number) as P));
const spots = (svg: string) => [...svg.matchAll(/<g transform="translate\(([\d.-]+) ([\d.-]+)\)">/g)].map((m) => [+m[1], +m[2]] as P);
/** Distance from a point to a closed outline, below zero inside. */
function reach(poly: P[], x: number, y: number): number {
  let near = Infinity, inside = false;
  poly.forEach(([ax, ay], i) => {
    const [bx, by] = poly[(i + 1) % poly.length], dx = bx - ax, dy = by - ay, t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    near = Math.min(near, Math.hypot(x - ax - t * dx, y - ay - t * dy));
    if (ay > y !== by > y && x < ax + ((y - ay) * dx) / dy) inside = !inside;
  });
  return inside ? -near : near;
}

test("gears: the cutting files are true to size, have a hole for each pin and keep everything on the sheet", () => {
  for (const [name, mark, t] of sets) {
    const { parts, plan } = cutFiles(t, mark, "A & B"), { logo, w, h } = cutSize(t), n = t.gears.length, holes = (svg: string, d: number) => svg.split(`<circle r="${d / 2}"/>`).length - 1;
    assert.equal(holes(parts, CUT.hole), n, name); assert.equal(holes(parts, CUT.grip), n, name); assert.equal(holes(plan, CUT.hole), n, name);
    assert.ok(parts.includes("A &#38; B") && parts.includes('fill="#141414"') && !/NaN|undefined/.test(parts + plan));
    assert.ok(logo >= CUT.logo && logo * t.module >= CUT.module - 1e-9, "teeth big enough to cut");
    const [, sw, sh] = parts.match(/width="([\d.]+)mm" height="([\d.]+)mm" viewBox="0 0 \1 \2"/)!.map(Number), at = spots(parts), [bx, by] = at[n], shapes = paths(parts);
    assert.equal(shapes.length, n);
    assert.ok(bx >= CUT.room - 0.01 && bx + w <= sw - CUT.room + 0.01 && by + h <= sh - CUT.room + 0.01, "the board is inside the sheet");
    const size = shapes.map((s) => Math.max(...s.map(([x, y]) => Math.hypot(x, y))));
    for (let i = 0; i < n; i++) {
      assert.ok(at[i][0] - size[i] > 0 && at[i][0] + size[i] < sw && at[i][1] + size[i] < by, `${name}: gear on the sheet, over the board`);
      for (let k = 0; k < i; k++) assert.ok(Math.hypot(at[i][0] - at[k][0], at[i][1] - at[k][1]) > size[i] + size[k] + 1, `${name}: gears apart on the sheet`);
    }
  }
});

test("gears: put together as the plan shows, the cut teeth turn past each other with a little play", () => {
  const [, mark, t] = sets[1], { plan } = cutFiles(t, mark, "x"), shapes = paths(plan), at = spots(plan).slice(1);
  for (const [i, g] of t.gears.entries()) if (g.by >= 0) for (const turns of [0, 0.013, 0.41]) {
    const [a, b] = [i, g.by], placed = (k: number): P[] => { const r = -angleOf(t.gears[k], turns), c = Math.cos(r), s = Math.sin(r); return shapes[k].map(([x, y]) => [at[k][0] + c * x - s * y, at[k][1] + s * x + c * y]); }, A = placed(a), B = placed(b);
    const gap = Math.min(...[[A, B, b], [B, A, a]].flatMap(([p, q, k]) => (p as P[]).filter(([x, y]) => Math.hypot(x - at[k as number][0], y - at[k as number][1]) < tip(t.gears[k as number], t.module) * cutSize(t).logo + 1).map(([x, y]) => reach(q as P[], x, y))));
    assert.ok(gap > 0.01 && gap < 0.25, `gear ${i} at ${turns}: ${gap.toFixed(3)} mm`);
  }
});
