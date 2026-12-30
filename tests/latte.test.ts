import assert from "node:assert/strict";
import { test } from "node:test";
import { outlineField } from "../src/lib/cast.ts";
import { CUPS_MM, Latte, latteLink, latteStencil, milkShape, pourPath, readLatteLink, stencilPdf, stencilSvg } from "../src/lib/latte.ts";
import type { Mark } from "../src/lib/logo-mark.ts";

const N = 512;
/** A mark drawn in a 100 × 100 box. */
const markOf = (ink: (x: number, y: number) => boolean, stroke = 0.2): Mark => {
  const mask = Uint8Array.from({ length: N * N }, (_, i) => { const x = (((i % N) + 0.5) / N - 0.5) * 125 + 50, y = ((Math.floor(i / N) + 0.5) / N - 0.5) * 125 + 50; return x > 0 && y > 0 && x < 100 && y < 100 && ink(x, y) ? 1 : 0; });
  return { n: N, field: outlineField(mask, N).map((d) => d * 1.25), label: new Int8Array(N * N), colors: ["#111111"], w: 1, h: 1, stroke };
};
const ring = markOf((x, y) => { const r = Math.hypot(x - 50, y - 50); return r < 48 && r > 26; }), bars = markOf((x) => x < 24 || (x > 38 && x < 62) || x > 76), slab = markOf((x, y) => x < 30 || y > 70);
/** How much of two shapes is shared, 0 to 1. */
const overlap = (l: Latte) => { let both = 0, any = 0; const n = 200; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = ((x + 0.5) * 2) / n - 1, Y = ((y + 0.5) * 2) / n - 1, i = Math.floor(((Y + 1) / 2) * l.shape.n) * l.shape.n + Math.floor(((X + 1) / 2) * l.shape.n), a = l.depth(X, Y) > 0, b = l.shape.field[i] < 0; if (a && b) both++; if (a || b) any++; } return both / any; };
const settle = (l: Latte) => { let k = 0; while (l.pouring && k++ < 900) l.step(); return k; };
const swirl = (l: Latte) => { for (let i = 0; i < 24; i++) { const a = i * 0.2, b = a + 0.2; l.stir(0.5 * Math.cos(a), 0.5 * Math.sin(a), 0.5 * Math.cos(b), 0.5 * Math.sin(b)); l.step(); } for (let i = 0; i < 20; i++) l.step(); };

test("the milk settles into the logo, whether it is one piece or three", () => {
  for (const m of [ring, bars, slab]) {
    const l = new Latte(milkShape(m), 128); l.pour(60); settle(l);
    assert.ok(!l.pouring && l.settled); assert.ok(overlap(l) > 0.95, `overlap ${overlap(l)}`);
  }
});

test("no milk is lost: what left the jug lies in the cup, and a stir keeps it", () => {
  const l = new Latte(milkShape(slab), 128); l.pour(60);
  for (let i = 0; i < 30; i++) l.step();
  const share = l.poured / (Math.PI * 64 * 64); assert.ok(Math.abs(l.area() / share - 1) < 0.08, `half way ${l.area() / share}`);
  settle(l); const full = l.area(); assert.ok(Math.abs(full / l.shape.cover - 1) < 0.03);
  swirl(l); assert.ok(Math.abs(l.area() / full - 1) < 0.08, `stirred ${l.area() / full}`); assert.ok(overlap(l) < 0.7, "the stir changed the picture");
});

test("the same hand makes the same cup, and pouring again brings the logo back", () => {
  const [a, b] = [0, 1].map(() => { const l = new Latte(milkShape(ring), 96); l.fill(); swirl(l); return l; });
  assert.deepEqual(a.map, b.map);
  a.pour(50); settle(a); assert.ok(overlap(a) > 0.95);
});

test("the jug visits every part and pours all of it", () => {
  const p = pourPath(milkShape(bars)); assert.ok(Math.abs(p.reduce((s, q) => s + q.share, 0) - 1) < 1e-9);
  for (const side of [-1, 0, 1]) assert.ok(p.some((q) => Math.abs(q.x - side * 0.4) < 0.12));
});

test("lines too thin for milk are drawn wider or left out", () => {
  const hair = milkShape(markOf((x, y) => Math.abs(x - 20) < 12 || Math.abs(y - 50) < 0.6, 0.012)); assert.ok(hair.wider);
  const dust = milkShape(markOf((x, y) => x < 40 || Math.hypot(x - 80, y - 50) < 0.8)); assert.ok(dust.lost > 0); assert.ok(dust.cover > 0.05);
});

test("the stencil holds together at every cup size, and its cuts stay on the sheet", () => {
  for (const mm of CUPS_MM) { const s = latteStencil(milkShape(ring), mm); assert.equal(s.loose, 0); assert.ok(s.bridges >= 2); assert.ok(s.loops.flat().every((p) => Math.hypot(p.x, p.y) < mm / 2)); }
});

test("the files are true size", () => {
  const s = latteStencil(milkShape(slab), 80), svg = stencilSvg(s, 80, "A <b>"), pdf = Buffer.from(stencilPdf(s, 80, "Slab", "letter")).toString("latin1");
  assert.match(svg, /width="94mm" height="94mm" viewBox="0 0 94 94"/); assert.ok(!svg.includes("<b>")); assert.equal(svg.match(/<path /g)?.length, s.loops.length);
  assert.ok(pdf.startsWith("%PDF")); assert.match(pdf, /80 mm \\\(3.1 in\\\) across/); assert.match(pdf, /MediaBox \[0 0 612 792\]/); assert.match(Buffer.from(stencilPdf(s, 80, "Slab", "a4")).toString("latin1"), /MediaBox \[0 0 595.28 841.89\]/);
});

test("the link gives back what was set, and ignores what it does not know", () => {
  const look = { drink: "matcha", cup: "#FF8FB1", mm: 90 } as const, read = (l: string) => { const u = new URL(l); return readLatteLink(u.search, u.hash); };
  assert.deepEqual(read(latteLink("https://x.y", { id: "lumeo" }, look)), { ...look, kit: "lumeo", packed: null });
  assert.deepEqual(read(latteLink("https://x.y", { packed: "ab_C-1" }, look)), { ...look, kit: null, packed: "ab_C-1" });
  assert.deepEqual(readLatteLink("?drink=tea&cup=red&mm=81", ""), { kit: null, packed: null, drink: null, cup: null, mm: null });
});

test("a grid changed in the middle of a pour or a stir leaves the picture where it was", () => {
  const same = (a: Latte, b: Latte) => { let both = 0, any = 0; for (let y = -0.95; y < 1; y += 0.02) for (let x = -0.95; x < 1; x += 0.02) { const p = a.depth(x, y) > 0, q = b.depth(x, y) > 0; if (p && q) both++; if (p || q) any++; } return both / any; };
  const l = new Latte(milkShape(slab), 112); l.pour(60); for (let i = 0; i < 30; i++) l.step();
  const half = l.on(80); assert.ok(same(l, half) > 0.9, `pouring ${same(l, half)}`); settle(half); assert.ok(half.settled && overlap(half) > 0.95);
  swirl(half); const less = half.on(64); assert.ok(same(half, less) > 0.9, `stirred ${same(half, less)}`); less.pour(40); less.step(); assert.ok(less.under); const again = less.on(56); settle(again); assert.ok(overlap(again) > 0.95);
});

test("a part that hangs on a sliver of paper gets a strip wide enough to hold it", () => {
  // A ring whose middle is joined by a strip 1 unit wide, about half a millimeter in the cup.
  const s = latteStencil(milkShape(markOf((x, y) => { const r = Math.hypot(x - 50, y - 50); return r < 48 && r > 22 && !(y < 50 && Math.abs(x - 50) < 1.5); })), 80);
  assert.ok(s.bridges >= 1); assert.equal(s.loose, 0);
});
