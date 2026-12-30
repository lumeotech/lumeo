import assert from "node:assert/strict";
import { test } from "node:test";
import { artOf, bend, bookOf, curlAt, DONE, flick, FREE, flipbookLink, heightOf, layout, LEAVES, MID, PAGE, PAGES, pageInks, PAPERS, printPdf, readFlipbookLink, SHEETS, STORIES, type Book, type StoryId } from "../src/lib/flipbook.ts";
import { markOf } from "../src/lib/logo-mark.ts";

/** A bar and a ring, in two colors. */
const w = 300, h = 240, rgba = new Uint8ClampedArray(w * h * 4);
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = Math.hypot(x - 200, y - 120), bar = x < 70, on = bar || (d < 95 && d > 45); if (on) rgba.set(bar ? [32, 70, 240, 255] : [250, 100, 20, 255], (y * w + x) * 4); }
const art = artOf(markOf({ w, h, rgba }, ["#2046F0", "#FA6414"]), { w, h, rgba }), book = (story: StoryId): Book => bookOf(art, "Test", story, ["#2046F0", "#FA6414"], false);

test("the logo comes out as one shape a color, with its hole", () => {
  assert.equal(art.layers.length, 2);
  assert.deepEqual(art.layers.map((l) => l.loops.length).sort(), [1, 2]);
  assert.equal(art.dots.length, 32);
  assert.ok(art.dots.every((d) => d.r > 0 && Math.abs(d.x) <= 0.5 && Math.abs(d.y) <= 0.5));
});

test("a part that only fades is one flat color, and its outline stays true", () => {
  const n = 400, px = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (Math.hypot(x - 199.5, y - 199.5) < 198) px.set([255 - x * 0.5, 80, 40 + x * 0.5, 255], (y * n + x) * 4);
  const a = artOf(markOf({ w: n, h: n, rgba: px }, ["#F05046", "#8C50AA", "#BE5078"]), { w: n, h: n, rgba: px });
  assert.equal(a.layers.length, 1);
  for (const [x, y] of a.layers[0].loops[0]) assert.ok(Math.abs(Math.hypot(x, y) - 0.495) < 0.0022);
});

test("every story is 48 pages, starts with little and ends on the exact logo", () => {
  const done = pageInks(book("line"), PAGES - 1), key = (i: number, s: StoryId) => JSON.stringify(pageInks(book(s), i));
  assert.equal(done.length, 2);
  // The finished drawing is the logo itself, only scaled and centred.
  const from = art.layers[0].loops[0], to = done[0].loops[0], k = Math.min(48 / art.w, 30 / art.h);
  from.forEach(([x, y], i) => { assert.ok(Math.abs(to[i][0] - (MID[0] + x * k)) < 1e-9); assert.ok(Math.abs(to[i][1] - (25 + y * k)) < 1e-9); });
  for (const { id } of STORIES) {
    const pages = Array.from({ length: PAGES }, (_, i) => key(i, id));
    assert.equal(pages[PAGES - 1], JSON.stringify(done));
    assert.ok(new Set(pages.slice(0, 30)).size === 30, `${id}: the first 30 pages all differ`);
    assert.equal(pages[7], key(7, id));
    for (let i = 0; i < PAGES; i++) for (const q of pageInks(book(id), i)) for (const l of q.loops) for (const p of l) assert.ok(Number.isFinite(p[0]) && Number.isFinite(p[1]), `${id} page ${i}`);
    assert.ok(DONE < PAGES);
  }
  // First pages: dots of one line, one dot, and only the shadow on the paper.
  assert.equal(pageInks(book("multiply"), 0).length, 1);
  assert.equal(pageInks(book("line"), 0).every((q) => q.open), true);
  const top = pageInks(book("bounce"), 0).filter((q) => !q.line).flatMap((q) => q.loops.flat()).map((p) => p[1]);
  assert.ok(Math.max(...top) < 0, "the logo starts above the page");
});

test("a page keeps its length while it bends, lies flat at first and never goes through the next one", () => {
  const n = 40, a = new Float32Array((n + 1) * 3), b = new Float32Array((n + 1) * 3);
  for (const t of [0, 0.2, 0.5, 0.8, 1]) { bend(5, t, 0.8, n, a); let l = 0; for (let k = 1; k <= n; k++) l += Math.hypot(a[k * 3] - a[k * 3 - 3], a[k * 3 + 1] - a[k * 3 - 2]); assert.ok(Math.abs(l - FREE) < 0.01); }
  bend(9, 0, 0, n, a);
  assert.ok(Math.abs(a[n * 3] - FREE) < 1e-3 && Math.abs(a[n * 3 + 1] - heightOf(9)) < 1e-4);
  bend(9, 0, curlAt(9, 9, 1), n, a); bend(10, 0, curlAt(10, 9, 1), n, b);
  for (let k = 0; k <= n; k++) assert.ok(a[k * 3 + 1] > b[k * 3 + 1]);
});

test("a flick lets the leaves go one after the other, and rests on page 48, the finished logo", () => {
  const { turn, pos } = flick(1, 24);
  assert.equal(pos, 24);
  assert.equal(turn[0], 1);
  for (let i = 1; i < LEAVES; i++) assert.ok(turn[i] <= turn[i - 1]);
  const end = flick(60, 24);
  assert.equal(end.pos, PAGES);
  assert.deepEqual([...end.turn], Array.from({ length: LEAVES }, (_, i) => (i < PAGES ? 1 : 0)));
});

test("the print has every leaf once, in order, on the sheet and apart from the others", () => {
  for (const id of ["letter", "a4"] as const) {
    const cells = layout(id), { w: W, h: H } = PAPERS[id];
    assert.deepEqual(cells.map((c) => c.leaf), Array.from({ length: LEAVES }, (_, i) => i));
    assert.equal(new Set(cells.map((c) => `${c.sheet}/${c.x}/${c.y}`)).size, LEAVES);
    cells.forEach((c, i) => {
      // Room for the title above and the two lines of steps below, 5 mm off the edge a printer leaves blank.
      assert.ok(c.x >= 10 && c.y >= 12 && c.x + PAGE.w <= W - 10 && c.y + PAGE.h <= H - 16);
      if (i) assert.ok(c.sheet > cells[i - 1].sheet || c.y > cells[i - 1].y + 1 || c.x >= cells[i - 1].x + PAGE.w);
    });
    const pdf = new TextDecoder("latin1").decode(printPdf(book("bounce"), id));
    assert.equal(pdf.match(/\/Type \/Page /g)?.length, SHEETS);
    for (let i = 1; i <= PAGES; i++) assert.ok(pdf.includes(`(${i}) Tj`), `page ${i} has its number`);
  }
});

test("a link brings back the story, the paper and the logo", () => {
  const u = new URL(flipbookLink("https://lumeo.technology", { story: "multiply", paper: "brand" }, { packed: "g1.abc" }));
  assert.deepEqual(readFlipbookLink(u.search, u.hash), { story: "multiply", paper: "brand", kit: null, packed: "g1.abc" });
  assert.equal(readFlipbookLink("?story=nope&paper=gold", "").story, "bounce");
  assert.equal(readFlipbookLink(new URL(flipbookLink("https://lumeo.technology", { story: "line", paper: "white" }, { id: "starter_neon" })).search, "").kit, "starter_neon");
});
