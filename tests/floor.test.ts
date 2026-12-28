import assert from "node:assert/strict";
import { test } from "node:test";
import { boxOf, clip, feet, flatten, floorLink, floorPdf, offSpot, PAPERS, pageCount, planOf, readFloorLink, SETUP, SIZES, solidOf, spotOf, toFloor, viewOf, type P3, type Setup } from "../src/lib/floor.ts";
import { markOf } from "../src/lib/logo-mark.ts";
import { OVERLAP, PAGE_MARGIN } from "../src/lib/stencil.ts";

function solid(at: (x: number, y: number) => boolean, w = 240, h = 240) {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y)) rgba.set([20, 120, 80, 255], (y * w + x) * 4);
  return solidOf(markOf({ w, h, rgba }, ["#147850"]));
}
const SQUARE = solid(() => true)!, RING = solid((x, y) => { const r = Math.hypot(x - 120, y - 120); return r < 120 && r > 60; })!, WIDE = solid((x, y) => x % 160 < 110 || y > 60, 720, 120)!, TALL = solid(() => true, 60, 240)!;
const every = (run: (s: Setup) => void) => { for (const size of ["small", "medium", "large"] as const) for (const height of ["phone", "eye"] as const) for (const paper of ["letter", "a4"] as const) run({ size, height, paper }); };
/** How far `p` is from the line through `a` and `b`. */
const offLine = (p: P3, a: P3, b: P3) => { const u = b.map((v, i) => v - a[i]), w = p.map((v, i) => v - a[i]), c = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; return Math.hypot(...c) / Math.hypot(...u); };
const pages = (pdf: Uint8Array) => { const t = new TextDecoder("latin1").decode(pdf); return { text: t, boxes: [...t.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)].map((m) => [+m[1], +m[2]]), count: Number(t.match(/\/Count (\d+)/)![1]) }; };

test("floor: a point on the object and its printed point lie on one line from the eye", () => {
  const eye: P3 = [0, -2438.4, 1397];
  for (const q of [[0, 16, 0], [-210, 16, 433], [180, 120, 300], [35, 60, 12]] as P3[]) {
    const [x, y] = toFloor(eye, q);
    assert.ok(offLine(q, eye, [x, y, 0]) < 1e-9);
    assert.ok(y >= q[1], "the print runs away from the viewer");
  }
  assert.deepEqual(toFloor(eye, [50, 80, 0]), [50, 80]);
});

test("floor: the printed face, seen from the eye, is the upright logo at its true size", () => {
  const eye: P3 = [0, -2438.4, 1397], long = 400, front = 18, face = flatten(SQUARE, long, front, eye).findLast((s) => !s.seam && s.loops[0].length > 20)!;
  // Back from each printed point toward the eye, to where that line crosses the face's own plane.
  const back = face.loops[0].map(([x, y]) => { const k = (front - eye[1]) / (y - eye[1]); return [x * k, eye[2] * (1 - k)]; });
  const xs = back.map((p) => p[0]), zs = back.map((p) => p[1]), rim = 0.016 * long;
  assert.ok(Math.abs(Math.min(...xs) + long / 2 - rim) < 1.5 && Math.abs(Math.max(...xs) - long / 2 + rim) < 1.5, `${Math.min(...xs)} to ${Math.max(...xs)}`);
  assert.ok(Math.abs(Math.min(...zs) - rim) < 1.5 && Math.abs(Math.max(...zs) - long + rim) < 1.5, `${Math.min(...zs)} to ${Math.max(...zs)}`);
});

test("floor: from the spot the camera is the eye, and off it the numbers say so", () => {
  every((s) => {
    const p = planOf(RING, s), v = viewOf(p, spotOf(p), 16 / 9);
    assert.ok(Math.hypot(...v.eye.map((c, i) => c - p.eye[i])) < 1e-6);
    assert.equal(offSpot(p, spotOf(p)), 0);
    assert.equal(p.eye[1], -SIZES[s.size].away);
  });
});

test("floor: every bit of ink is on a sheet, and the sheets are no more than the size asks for", () => {
  for (const logo of [SQUARE, RING, WIDE, TALL]) every((s) => {
    const p = planOf(logo, s), ink = boxOf(p.shapes);
    assert.ok(p.cols <= SIZES[s.size].across, `${p.cols} columns for ${s.size}`);
    assert.deepEqual(p.sheets.map((q) => q.n), p.sheets.map((_, i) => i + 1));
    assert.ok(ink[1] >= PAGE_MARGIN && Math.abs(p.floor[1]) < 1e-9, "the paper's front edge is zero");
    // Corners of the shapes, thinned out: each one inside what some sheet shows.
    for (const q of p.shapes.flatMap((t) => t.loops.flat()).filter((_, i) => i % 7 === 0)) assert.ok(p.sheets.some(({ laid: [a, b, c, d] }) => q[0] >= a - 0.5 && q[0] <= c + 0.5 && q[1] >= b - 0.5 && q[1] <= d + 0.5), `${q} is on no sheet`);
  });
});

test("floor: neighbors share the glue strip, and what shows of the sheets does not overlap", () => {
  const p = planOf(SQUARE, SETUP), by = (n: number) => p.sheets[n - 1];
  for (const s of p.sheets) {
    if (s.right) assert.ok(Math.abs(s.area[2] - by(s.right).area[0] - OVERLAP) < 1e-9 && Math.abs(s.laid[2] - by(s.right).laid[0]) < 1e-9);
    if (s.below) assert.ok(Math.abs(by(s.below).area[3] - s.area[1] - OVERLAP) < 1e-9 && Math.abs(s.laid[1] - by(s.below).laid[3]) < 1e-9);
  }
});

test("floor: the PDF has a map, every sheet and the mark, each at the paper's true size", () => {
  every((s) => {
    const p = planOf(RING, s), { boxes, count, text } = pages(floorPdf(p, "Ring (one)")), paper = PAPERS[s.paper];
    assert.equal(count, p.sheets.length + 2);
    assert.equal(count, pageCount(p));
    assert.equal(boxes.length, count);
    for (const [w, h] of boxes) assert.ok(Math.abs(w - (paper.w / 25.4) * 72) < 0.02 && Math.abs(h - (paper.h / 25.4) * 72) < 0.02, `${w} × ${h}`);
    // One floor mm is one paper mm: every sheet draws with a scale of 1, moved to its own place.
    const moves = [...text.matchAll(/re W n 1 0 0 -1 ([-\d.]+) ([-\d.]+) cm/g)];
    assert.equal(moves.length, p.sheets.length);
    p.sheets.forEach((q, i) => { assert.ok(Math.abs(+moves[i][1] - (PAGE_MARGIN - q.area[0])) < 0.01); assert.ok(Math.abs(+moves[i][2] - (PAGE_MARGIN + q.area[3])) < 0.01); });
    assert.ok(text.includes("101.6 mm") && !/NaN|Infinity|undefined/.test(text));
  });
  const letter = pages(floorPdf(planOf(RING, SETUP), "x")).boxes[0];
  assert.deepEqual(letter.map(Math.round), [612, 792]);
});

test("floor: feet, clipping, a logo with nothing in it, and the link", () => {
  assert.equal(feet(1397), "4 ft 7 in");
  assert.equal(feet(2438.4), "8 ft");
  assert.equal(feet(203.2), "8 in");
  assert.deepEqual(clip([[0, 0], [2, 0], [2, 2], [0, 2]], 1, 0, 1).map((p) => p[0]).sort(), [1, 1, 2, 2]);
  assert.equal(solid(() => false), null);
  const back = (l: string) => { const u = new URL(l); return readFloorLink(u.search, u.hash); }, s: Setup = { size: "large", height: "eye", paper: "a4" };
  assert.deepEqual(back(floorLink("https://x.y", s, { id: "one" })), { ...s, kit: "one", packed: null });
  assert.deepEqual(back(floorLink("https://x.y", s, { packed: "1.ab" })), { ...s, kit: null, packed: "1.ab" });
  assert.deepEqual(readFloorLink("?size=huge&view=toString&paper=", ""), { ...SETUP, kit: null, packed: null });
});
