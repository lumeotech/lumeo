import assert from "node:assert/strict";
import { test } from "node:test";
import { floatAt, LOOP_SECONDS, PAGE, pyramidLink, pyramidNet, readPyramidLink, SIZES, templateSvg, turnAt, viewLayout, type Pt, type SizeId } from "../src/lib/pyramid.ts";

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);

test("pyramid views: bottom, left, top, right, a quarter turn apart, the same distance out", () => {
  const [b, l, t, r] = viewLayout(1000, 1000);
  near(b.x, 500); assert.ok(b.y > 500);
  near(l.y, 500); assert.ok(l.x < 500);
  near(t.x, 500); assert.ok(t.y < 500);
  near(r.y, 500); assert.ok(r.x > 500);
  [b, l, t, r].forEach((v, k) => { near(v.angle, (k * Math.PI) / 2); near(dist(v, { x: 500, y: 500 }), dist(b, { x: 500, y: 500 })); near(v.side, b.side); });
});

test("pyramid views: each logo stays inside its own quarter and on a phone screen", () => {
  for (const [W, H] of [[1080, 1080], [1920, 1080], [390, 844]]) {
    const views = viewLayout(W, H), cx = W / 2, cy = H / 2;
    for (const v of views) {
      const r = v.side / 2, d = dist(v, { x: cx, y: cy });
      // Every corner of the logo's square lies between the two diagonals through the screen center.
      for (const along of [d - r, d + r]) assert.ok(r <= along + 1e-9);
      assert.ok(v.x - r >= 0 && v.x + r <= W && v.y - r >= 0 && v.y + r <= H);
    }
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) assert.ok(dist(views[i], views[j]) >= views[i].side - 1e-9, "copies overlap");
  }
});

test("pyramid loop: one whole turn, each face a quarter on, still with reduced motion", () => {
  near(turnAt(0, 0), 0);
  near(turnAt(LOOP_SECONDS / 2, 0), Math.PI);
  near(turnAt(LOOP_SECONDS, 0), turnAt(0, 0));
  near(turnAt(1, 1) - turnAt(1, 0), Math.PI / 2);
  near(turnAt(-1, 0), turnAt(LOOP_SECONDS - 1, 0));
  assert.equal(turnAt(3, 2, true), 0);
  near(floatAt(0), floatAt(LOOP_SECONDS));
  assert.equal(floatAt(2, true), 0);
});

test("pyramid template: four trapezoids with the standard sides, sharing fold lines", () => {
  for (const id of Object.keys(SIZES) as SizeId[]) {
    const s = SIZES[id], net = pyramidNet(id);
    assert.equal(net.faces.length, 4);
    assert.equal(net.folds.length, 3);
    assert.equal(net.cut.length, 10);
    for (const [a, b, c, d] of net.faces) {
      near(dist(a, b), s.top, 1e-6);
      near(dist(c, d), s.bottom, 1e-6);
      // The trapezoid is symmetric: both slanted sides the same, and its height between the parallel ends.
      near(dist(a, d), dist(b, c), 1e-6);
      near(Math.sqrt(dist(a, d) ** 2 - ((s.bottom - s.top) / 2) ** 2), s.height, 1e-6);
    }
    // Each fold is the side the two neighbouring faces share.
    net.folds.forEach(([p, q], k) => { assert.deepEqual(p, net.faces[k][1]); assert.deepEqual(q, net.faces[k][2]); assert.deepEqual(p, net.faces[k + 1][0]); });
    // It prints on A4 and on Letter (216 × 279 mm) with room for the steps.
    assert.ok(net.w <= Math.min(PAGE.w, 216) - 20 && net.h <= 279 - 110 && net.h <= net.w, `${id}: ${net.w} × ${net.h}`);
    for (const p of net.cut) assert.ok(p.x >= -1e-9 && p.y >= -1e-9 && p.x <= net.w + 1e-9 && p.y <= net.h + 1e-9);
  }
  // The tablet one is the phone one scaled up.
  near(SIZES.tablet.top / SIZES.phone.top, SIZES.tablet.bottom / SIZES.phone.bottom);
  near(SIZES.tablet.height / SIZES.phone.height, SIZES.tablet.bottom / SIZES.phone.bottom);
});

test("pyramid template: an A4 page in mm with cut and fold lines, and the brand escaped", () => {
  const svg = templateSvg("phone", "A&B <Co>");
  assert.match(svg, /width="210mm" height="297mm" viewBox="0 0 210 297"/);
  assert.equal((svg.match(/stroke-dasharray/g) ?? []).length, 3);
  assert.equal((svg.match(/<polygon /g) ?? []).length, 1);
  assert.ok(svg.includes("A&amp;B &lt;Co>") && !svg.includes("<Co>"));
  assert.ok(svg.includes("1 cm small end, 6 cm open end, 3.5 cm tall"));
});

test("pyramid link: a kit by its id or packed after the #, and read back", () => {
  const o = "https://lumeo.technology";
  assert.equal(pyramidLink(o, { id: "aurora" }), `${o}/pyramid?kit=aurora`);
  assert.equal(pyramidLink(o, { packed: "1.abc.def" }), `${o}/pyramid#1.abc.def`);
  assert.deepEqual(readPyramidLink("?kit=aurora", ""), { kit: "aurora", packed: null });
  assert.deepEqual(readPyramidLink("", "#1.abc.def"), { kit: null, packed: "1.abc.def" });
  assert.deepEqual(readPyramidLink("", "#"), { kit: null, packed: null });
});
