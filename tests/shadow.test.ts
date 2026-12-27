import assert from "node:assert/strict";
import { test } from "node:test";
import { markOf, type Mark } from "../src/lib/logo-mark.ts";
import { closed, stl, type Mesh } from "../src/lib/print.ts";
import { addSpan, hold, match, POST, readShadowLink, sculpt, shadowLink, type Row } from "../src/lib/shadow.ts";

/** A logo drawn by a rule on a 240 px high picture. */
function logo(at: (x: number, y: number) => boolean, w = 240, h = 240): Mark {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y)) rgba.set([20, 20, 20, 255], (y * w + x) * 4);
  return markOf({ w, h, rgba }, ["#141414"]);
}
const disc = (x: number, y: number, cx: number, cy: number, r: number) => Math.hypot(x - cx, y - cy) < r;
const LOGOS: Record<string, Mark> = {
  disc: logo((x, y) => disc(x, y, 120, 120, 120)),
  ringAndDot: logo((x, y) => disc(x, y, 120, 120, 120) && !disc(x, y, 120, 120, 85) || disc(x, y, 120, 120, 35)),
  checkers: logo((x, y) => ((x / 60 | 0) + (y / 60 | 0)) % 2 === 0),
  stacked: logo((x, y) => (y < 60 || (y > 100 && y < 150) || y > 190) && x > (y < 60 ? 60 : 0)),
  rays: logo((x, y) => { const r = Math.hypot(x - 120, y - 120), a = Math.atan2(y - 120, x - 120); return r > 50 && r < 120 && Math.abs(((a / Math.PI) * 6 + 100.5) % 1 - 0.5) < 0.24; }),
  wide: logo((x, y) => (x % 120) < 80 && (y > 120 || x % 120 < 30), 600),
  triangle: logo((x, y) => Math.abs(x - 120) < y / 2),
};
/** The mesh flattened onto x (or y) and z, as a grid of filled cells, the way a light far away sees it. */
function cast(m: Mesh, axis: 0 | 1, reach: number, top: number, cell: number) {
  const W = Math.ceil((reach * 2) / cell), H = Math.ceil(top / cell), out = new Uint8Array(W * H), p = (i: number) => [(m.pos[i * 3 + axis] + reach) / cell, m.pos[i * 3 + 2] / cell];
  for (let t = 0; t < m.tri.length; t += 3) {
    const [a, b, c] = [p(m.tri[t]), p(m.tri[t + 1]), p(m.tri[t + 2])], s = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(s) < 1e-9) continue;
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))); y < Math.min(H, Math.max(a[1], b[1], c[1])); y++) for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))); x < Math.min(W, Math.max(a[0], b[0], c[0])); x++) {
      const q = [x + 0.5, y + 0.5], e = (u: number[], v: number[]) => ((v[0] - u[0]) * (q[1] - u[1]) - (v[1] - u[1]) * (q[0] - u[0])) / s;
      if (e(a, b) >= 0 && e(b, c) >= 0 && e(c, a) >= 0) out[y * W + x] = 1;
    }
  }
  return { W, H, out };
}

test("shadow: every pair of logos gives one closed solid that stands on its own", () => {
  const names = Object.keys(LOGOS);
  names.forEach((a, i) => {
    for (const b of [names[(i + 1) % names.length], names[(i + 3) % names.length], a]) {
      const s = sculpt(LOGOS[a], LOGOS[b], 80, 120), c = closed(s.mesh);
      assert.ok(c.closed, `${a} × ${b} is not closed`);
      assert.ok(c.volume > 0, `${a} × ${b} faces point in`);
      assert.equal(s.loose, 0, `${a} × ${b} has loose pieces`);
      assert.ok(s.match.a > 0.8 && s.match.b > 0.8, `${a} × ${b}: ${JSON.stringify(s.match)}`);
      assert.ok(Math.abs(s.size[2] - 84) < 1e-9);
    }
  });
});

test("shadow: the light from the front draws logo A, the light from the side logo B", () => {
  const a = LOGOS.ringAndDot, b = LOGOS.triangle, s = sculpt(a, b, 80), cell = 0.5, reach = 50;
  for (const [mark, axis, said] of [[a, 0, s.match.a], [b, 1, s.match.b]] as const) {
    const { W, H, out } = cast(s.mesh, axis, reach, 84, cell), k = (mark.h * mark.n * 0.8) / 80;
    let off = 0, all = 0;
    for (let y = Math.ceil(4 / cell); y < H; y++) for (let x = 0; x < W; x++) {
      const u = mark.n / 2 + ((x + 0.5) * cell - reach) * k, v = mark.n / 2 + (40 - ((y + 0.5) * cell - 4)) * k;
      const want = u >= 0 && v >= 0 && u < mark.n && v < mark.n && mark.label[(v | 0) * mark.n + (u | 0)] >= 0 ? 1 : 0;
      all += want; off += Number(want !== out[y * W + x]);
    }
    assert.ok(Math.abs(1 - off / all - said) < 0.03, `axis ${axis}: measured ${(1 - off / all).toFixed(3)}, said ${said.toFixed(3)}`);
  }
});

test("shadow: a floating piece gets a post, and only what the post adds counts against the match", () => {
  const solid: Row[] = Array.from({ length: 40 }, () => [[-10, 10]]), gap: Row[] = solid.map((r, i) => (i > 15 && i < 20 ? [] : r));
  const h = hold(gap, solid);
  assert.equal(h.posts, 1);
  assert.equal(h.loose, 0);
  assert.equal(h.b.every((r, i) => r === solid[i]), true, "the other logo is left alone");
  assert.ok(Math.abs(match(gap, h.a, h.b) - (1 - (4 * POST) / (36 * 20))) < 1e-9);
  assert.equal(match(solid, solid, solid), 1);
  assert.equal(hold(solid, solid).posts, 0);
  assert.deepEqual(addSpan([[0, 1], [4, 5]], [0.5, 4]), [[0, 5]]);
  assert.deepEqual(addSpan([[4, 5]], [0, 1]), [[0, 1], [4, 5]]);
});

test("shadow: thin lines are drawn bolder and it says so", () => {
  const hair = logo((x, y) => Math.abs(x - 120) < 1.5 || y > 236 || y < 3);
  assert.equal(sculpt(hair, LOGOS.disc, 80, 120).bolder, true);
  assert.equal(sculpt(LOGOS.disc, LOGOS.disc, 80, 120).bolder, false);
});

test("shadow: random logos stay closed, and the STL holds every triangle", () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 12; n++) {
    const make = () => { const c = Array.from({ length: 7 }, () => [rnd() * 240, rnd() * 240, 14 + rnd() * 45, rnd() > 0.5 ? 1 : 0]); return logo((x, y) => c.some(([a, b, r, sq]) => (sq ? Math.abs(x - a) < r && Math.abs(y - b) < r : disc(x, y, a, b, r)))); };
    const s = sculpt(make(), make(), 60 + n * 5, 90);
    assert.ok(closed(s.mesh).closed, `random pair ${n}`);
    assert.equal(s.loose, 0);
    assert.equal(stl(s.model).length, 84 + s.model.triangles * 50);
  }
});

test("shadow: the link brings back both logos and the size, whichever way each one travels", () => {
  const back = (l: string) => { const u = new URL(l); return readShadowLink(u.search, u.hash); };
  assert.deepEqual(back(shadowLink("https://x.y", { id: "one" }, { id: "two" }, 90)), { a: { kit: "one", packed: null }, b: { kit: "two", packed: null }, height: 90 });
  assert.deepEqual(back(shadowLink("https://x.y", { packed: "1.ab-_.cd" }, { id: "two" }, 60)), { a: { kit: null, packed: "1.ab-_.cd" }, b: { kit: "two", packed: null }, height: 60 });
  assert.deepEqual(back(shadowLink("https://x.y", { packed: "1.a.b" }, { packed: "1.c.d" }, 60)).b, { kit: null, packed: "1.c.d" });
  assert.equal(readShadowLink("?h=9999", "").height, 80);
});
