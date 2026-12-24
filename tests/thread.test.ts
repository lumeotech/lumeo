import assert from "node:assert/strict";
import { test } from "node:test";
import { markOf } from "../src/lib/logo-mark.ts";
import { BLACK, boardFor, gapOf, leastGap, likeness, linesOf, metersOf, nailAt, readThreadLink, targetOf, threadLink, threadPdf, WHITE, wind, type Target, type Winding } from "../src/lib/thread.ts";

const draw = (paint: (x: number, y: number) => number[] | null, n = 240) => {
  const rgba = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const c = paint((x + 0.5) / n, (y + 0.5) / n); if (c) rgba.set([...c, 255], (y * n + x) * 4); }
  return { w: n, h: n, rgba };
};
const BLUE = [31, 79, 224], RED = [224, 57, 47];
const LOGOS = {
  ring: markOf(draw((x, y) => { const r = Math.hypot(x - 0.5, y - 0.5); return r < 0.5 && r > 0.25 ? BLUE : null; }), ["#1F4FE0"]),
  L: markOf(draw((x, y) => (x < 0.32 || y > 0.68 ? BLUE : null)), ["#1F4FE0"]),
  pair: markOf(draw((x, y) => (Math.hypot(x - 0.28, y - 0.5) < 0.26 ? BLUE : Math.hypot(x - 0.74, y - 0.5) < 0.24 ? RED : null)), ["#1F4FE0", "#E0392F"]),
};
const run = (t: Target, nails = 200, lines = 1600): Winding => { const g = wind(t, nails, lines); for (;;) { const r = g.next(); if (r.done) return r.value; } };
const made = Object.fromEntries(Object.entries(LOGOS).map(([k, m]) => { const t = targetOf(m, boardFor(m), 2); return [k, { t, w: run(t) }]; }));

test("thread: every step is a legal line, one unbroken run per color", () => {
  for (const { w } of Object.values(made)) {
    assert.ok(linesOf(w) <= 1600);
    assert.equal(new Set(w.runs.map((r) => r.color)).size, w.runs.length, "one run per color");
    for (const r of w.runs) {
      const seen = new Set<string>();
      r.path.forEach((b, i) => {
        assert.ok(Number.isInteger(b) && b >= 0 && b < w.nails);
        if (!i) return;
        const a = r.path[i - 1], key = [a, b].sort((x, y) => x - y).join();
        assert.ok(gapOf(a, b, w.nails) >= leastGap(w.nails), "not along the ring");
        assert.ok(i < 2 || r.path[i - 2] !== b, "not straight back");
        assert.ok(!seen.has(key), "no line twice in a run");
        seen.add(key);
      });
    }
    assert.equal(w.runs.at(-1)!.color, w.board, "the board's own color goes on last");
  }
  assert.equal(made.pair.w.runs.length, 3);
});

test("thread: the step list alone gives the logo back", () => {
  for (const [name, { t, w }] of Object.entries(made)) {
    // Only what the printed list holds: nails, colors, order.
    const again = JSON.parse(JSON.stringify(w)) as Winding, like = likeness(t, again);
    // 1,600 lines is under the least the page offers; 0.8 is where the page starts to call a logo readable.
    assert.ok(like > 0.8, `${name}: ${like.toFixed(3)}`);
    assert.ok(like > likeness(t, { ...w, runs: w.runs.map((r) => ({ ...r, path: r.path.map((k) => (k + 50) % w.nails) })) }) || name === "ring", "turned a quarter it is worse");
  }
});

test("thread: the same logo and settings give the same steps", () => assert.deepEqual(run(made.L.t), made.L.w));

test("thread: the length is the lines added up", () => {
  const across = { color: "#000000", path: [0, 100, 50] };
  assert.ok(Math.abs(metersOf(across, 200, 36) - 0.36 * (1 + Math.SQRT1_2)) < 1e-9);
  const r = made.L.w.runs[0], p = r.path.slice(1).reduce((s, b, i) => { const g = gapOf(r.path[i], b, 200); return s + Math.sin((g / 200) * Math.PI); }, 0) * 0.36;
  assert.ok(Math.abs(metersOf(r, 200, 36) - p) < 1e-6);
  assert.deepEqual(nailAt(0, 200), { x: 0.5, y: 0 });
});

test("thread: colors that would vanish are swapped, extra ones join the nearest", () => {
  const white = markOf(draw((x) => (x < 0.6 ? [250, 250, 250] : null)), ["#FAFAFA"]);
  assert.equal(boardFor(white), BLACK);
  assert.equal(targetOf(white, WHITE, 1).threads[0], BLACK);
  assert.equal(targetOf(LOGOS.pair, WHITE, 1).threads.length, 1);
});

test("thread: a logo with hair-thin lines is called out", () => {
  const bars = markOf(draw((x) => ((x * 60) % 3 < 1 ? BLUE : null)), ["#1F4FE0"]);
  assert.equal(targetOf(bars, WHITE, 2).thin, true);
  for (const { t } of Object.values(made)) assert.equal(t.thin, false);
});

test("thread: an empty logo winds nothing", () => assert.equal(linesOf(run({ label: new Int8Array(400 * 400).fill(-1), threads: ["#1F4FE0"], board: WHITE })), 0));

test("thread: the PDF holds every nail once at real size and every step in order", () => {
  const { w } = made.pair, pdf = Buffer.from(threadPdf(w, 30, "Pair (test)")).toString("latin1");
  assert.ok(pdf.startsWith("%PDF-"));
  const streams = [...pdf.matchAll(/stream\r?\n([\s\S]*?)endstream/g)].map((m) => m[1]), lists = streams.filter((s) => s.includes(": the steps"));
  assert.ok(lists.length && streams.length > lists.length);
  const nums = lists.flatMap((s) => [...s.matchAll(/0\.05 0\.05 0\.05 rg[\s\S]*?\((\d+)\) Tj/g)].map((m) => Number(m[1]) - 1));
  assert.deepEqual(nums, w.runs.flatMap((r) => r.path.slice(1)));
});

test("thread: the link round-trips and drops what it does not know", () => {
  const look = { nails: 288, lines: 4000, colors: 1, board: "black" } as const;
  const u = new URL(threadLink("https://x.test", look, { id: "ocean" }));
  assert.deepEqual(readThreadLink(u.search, u.hash), { ...look, kit: "ocean", packed: null });
  assert.deepEqual(readThreadLink("?nails=9&lines=x&board=pink", ""), { nails: 240, lines: 3000, colors: 2, board: null, kit: null, packed: null });
});
