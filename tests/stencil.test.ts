import assert from "node:assert/strict";
import { test } from "node:test";
import { cutSvg, islandCount, makeStencil, readStencilLink, sheetRegions, stencilFor, stencilLink, tiledPdf, tilePlan, type Stencil } from "../src/lib/stencil.ts";
import type { Loop } from "../src/lib/neon.ts";

const maskOf = (w: number, h: number, fill: (x: number, y: number) => boolean) => Uint8Array.from({ length: w * h }, (_, i) => (fill(i % w, Math.floor(i / w)) ? 1 : 0));
const ring = (cx: number, cy: number, r0: number, r1: number) => (x: number, y: number) => { const d = Math.hypot(x - cx, y - cy); return d >= r0 && d <= r1; };
const O = maskOf(120, 120, ring(60, 60, 30, 48));
const L = maskOf(120, 120, (x, y) => (x >= 20 && x < 40 && y >= 10 && y < 110) || (x >= 20 && x < 100 && y >= 90 && y < 110));
const area = (l: Loop) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + (p.x * q.y - q.x * p.y); }, 0) / 2;
/** Every bridge must sit where the art was cut: it turns cut back into sheet. */
const onCut = (st: Stencil, cut: Uint8Array) => st.mask.every((v, i) => v <= cut[i]);

test("stencil: an O has one island and an L has none", () => {
  assert.equal(islandCount(O, 120, 120), 1);
  assert.equal(islandCount(L, 120, 120), 0);
});

test("stencil: an O gets two bridges on opposite sides and its middle then holds", () => {
  const st = makeStencil(O, 120, 120, 4);
  assert.equal(st.islands, 1);
  assert.equal(st.bridges.length, 2);
  assert.equal(islandCount(st.mask, 120, 120), 0);
  assert.ok(onCut(st, O));
  const [a, b] = st.bridges.map((x) => ({ x: (x.a.x + x.b.x) / 2 - 60, y: (x.a.y + x.b.y) / 2 - 60 }));
  assert.ok(a.x * b.x + a.y * b.y < 0, "the two bridges face away from each other");
});

test("stencil: an L needs no bridges and comes back as it went in", () => {
  const st = makeStencil(L, 120, 120, 4);
  assert.equal(st.bridges.length, 0);
  assert.deepEqual(st.mask, L);
});

test("stencil: a B (two counters) and rings inside rings all end up held", () => {
  const B = maskOf(160, 200, (x, y) => {
    const box = x >= 20 && x < 140 && y >= 20 && y < 180;
    const top = x >= 45 && x < 115 && y >= 45 && y < 90, low = x >= 45 && x < 115 && y >= 110 && y < 155;
    return box && !top && !low;
  });
  const target = maskOf(200, 200, (x, y) => ring(100, 100, 20, 35)(x, y) || ring(100, 100, 50, 65)(x, y) || ring(100, 100, 80, 95)(x, y));
  for (const [m, w, h, n] of [[B, 160, 200, 2], [target, 200, 200, 3]] as const) {
    assert.equal(islandCount(m, w, h), n);
    for (const width of [1, 3, 8]) {
      const st = makeStencil(m, w, h, width);
      assert.equal(islandCount(st.mask, w, h), 0, `width ${width}`);
      assert.ok(st.bridges.length >= n && st.bridges.length <= n * 2);
      assert.ok(onCut(st, m));
      const r = sheetRegions(st.mask, w, h);
      assert.equal(r.area.length, 1, "one piece of sheet");
    }
  }
});

test("stencil: a speck of sheet inside the cut is cut away, not bridged", () => {
  const dot = maskOf(60, 60, (x, y) => x >= 10 && x < 50 && y >= 10 && y < 50 && !(x === 30 && y === 30));
  const st = makeStencil(dot, 60, 60, 3);
  assert.equal(st.filled, 1);
  assert.equal(st.bridges.length, 0);
  assert.equal(islandCount(st.mask, 60, 60), 0);
});

test("stencil: the cut paths are single closed outlines in mm, sized to the width asked for", () => {
  const s = stencilFor(O, 120, 120, 200, 3.5);
  assert.ok(s.loops.length >= 1);
  for (const l of s.loops) assert.ok(area(l) > 0, "outer outlines only, no holes");
  const xs = s.loops.flat().map((p) => p.x);
  // Within a pixel a side of the 97 px test ring, about 2 mm each at this width.
  assert.ok(Math.abs(Math.max(...xs) - Math.min(...xs) - 200) < 200 * 0.03);
  const svg = cutSvg(s.loops, s.sheet, "Test");
  assert.match(svg, /width="240mm"/);
  assert.equal((svg.match(/<path d=/g) ?? []).length, s.loops.length);
  assert.ok(!/NaN/.test(svg));
});

test("stencil: big sheets tile onto A4 with overlap, small ones fit one page", () => {
  assert.equal(tilePlan(140, 140).pages.length, 1);
  const big = tilePlan(640, 640);
  assert.ok(big.pages.length >= 9);
  // The pages cover the whole sheet.
  const last = big.pages[big.pages.length - 1];
  assert.ok(last.x + big.aw >= 640 && last.y + big.ah >= 640);
  const s = stencilFor(O, 120, 120, 600, 6), pdf = new TextDecoder().decode(tiledPdf(s.loops, s.sheet, "Test"));
  assert.ok(pdf.startsWith("%PDF-1.4"));
  assert.equal((pdf.match(/\/Type \/Page /g) ?? []).length, tilePlan(s.sheet.w, s.sheet.h).pages.length);
  const xref = Number(pdf.match(/startxref\n(\d+)/)![1]);
  assert.equal(pdf.slice(xref, xref + 4), "xref");
});

test("stencil: the share link round-trips and drops what it does not know", () => {
  const url = new URL(stencilLink("https://lumeo.technology", { size: 40, bridge: "sturdy", wall: "brick" }, { id: "lumeo", word: "HI" }));
  assert.deepEqual(readStencilLink(url.search, url.hash), { size: 40, bridge: "sturdy", wall: "brick", kit: "lumeo", word: "HI", packed: null });
  assert.deepEqual(readStencilLink("?cm=33&bridge=x&wall=y", ""), { size: 20, bridge: "normal", wall: "concrete", kit: null, word: null, packed: null });
  const packed = new URL(stencilLink("https://lumeo.technology", { size: 10, bridge: "thin", wall: "concrete" }, { packed: "1.abc.def" }));
  assert.equal(readStencilLink(packed.search, packed.hash).packed, "1.abc.def");
});
