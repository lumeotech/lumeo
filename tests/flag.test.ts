import assert from "node:assert/strict";
import { test } from "node:test";
import { contrast } from "../src/lib/color.ts";
import { artOf, colorsOf, flagPdf, flagSvg, layersOf, PRINT } from "../src/lib/flag-print.ts";
import { FPS, LAYOUTS, LEAST, LOOP, RATE, clothOf, designFlag, flagLink, loopOf, readFlagLink, settleOf, SIZE, STILL, stretchOf, wallFor } from "../src/lib/flag.ts";

const run = (c: ReturnType<typeof clothOf>, force: number, seconds: number, look?: () => void) => { for (let i = 0; i < RATE * seconds; i++) { c.step({ force }); if (look && i % 12 === 0) look(); } };
/** Middle of the free end. */
const fly = ({ pos, nx, ny }: ReturnType<typeof clothOf>) => { const s = [0, 0, 0]; for (let j = 0; j <= ny; j++) for (let k = 0; k < 3; k++) s[k] += pos[(j * (nx + 1) + nx) * 3 + k] / (ny + 1); return s; };

test("a storm neither tears the cloth off the pole nor stretches it", () => {
  const c = clothOf(1.5, 1, { cells: 28 }); let most = 0;
  run(c, 1, 3, () => { most = Math.max(most, stretchOf(c)); for (let j = 0; j <= c.ny; j++) { const k = j * (c.nx + 1) * 3; assert.ok(Math.hypot(c.pos[k], c.pos[k + 1] - (1 - j / c.ny), c.pos[k + 2]) < 1e-6); } });
  assert.ok(most < 0.08, `stretched ${(most * 100).toFixed(1)}%`);
  assert.ok(c.pos.every(Number.isFinite));
});
test("wind flies it out, calm lets it hang", () => {
  const c = clothOf(1.5, 1, { cells: 28 });
  run(c, 0.7, 2.5); const out = fly(c);
  run(c, 0, 4); const down = fly(c);
  assert.ok(out[0] > 1.1, `flies ${out}`); assert.ok(down[1] < -0.3 && Math.abs(down[0]) < 0.5, `hangs ${down}`);
});
test("in calm air the flag stays on its own side of the pole", () => {
  const c = clothOf(1.5, 1, { cells: 24, solves: 3 }); for (const _ of settleOf(c, STILL)); run(c, STILL, 4, () => { for (let k = 0; k < c.pos.length; k += 3) assert.ok(c.pos[k] > -0.15, `at ${c.pos[k]}`); });
  assert.ok(fly(c)[1] < 0.2);
});
test("the same wind gives the same flag", () => {
  const [a, b] = [0, 1].map(() => { const c = clothOf(0.8, 2, { cells: 20 }); run(c, 0.8, 1); return c.pos; });
  assert.deepEqual(a, b);
});
test("whatever the colors, the logo stands out from the cloth and stays on it", () => {
  for (const layout of LAYOUTS) for (const colors of [["#FFB627", "#FF6B35", "#E0348C", "#7B3FE4"], ["#000000"], ["#FFFFFF"], ["#777777", "#808080"], ["#4A17D8", "#FF5C9E"], []]) for (const size of [{ w: 1, h: 1 }, { w: 6, h: 1 }, { w: 1, h: 4 }]) {
    const d = designFlag(layout, size, colors.slice(0, 2), colors);
    for (const c of d.ink ? [d.ink] : d.edge ? [d.edge] : colors.slice(0, 2)) assert.ok(contrast(c, d.field) >= LEAST, `${layout} ${colors}: ${c} on ${d.field}`);
    assert.ok(d.logo.x > 0.05 && d.logo.y > 0 && d.logo.x + d.logo.w < d.w && d.logo.y + d.logo.h < d.h);
    for (const b of d.bands) assert.ok(b.y + b.h <= d.logo.y + 1e-9 || b.y >= d.logo.y + d.logo.h - 1e-9, "a band runs through the logo");
  }
});
test("a logo of several colors keeps them: a cloth they all show on, or a line round it", () => {
  const four = ["#4285F4", "#EA4335", "#FBBC05", "#34A853"], free = designFlag("bands", { w: 1, h: 1 }, four, four), red = designFlag("bands", { w: 1, h: 1 }, four, four, "#EA4335");
  assert.ok(!free.ink && !free.edge && four.every((c) => contrast(c, free.field) >= LEAST));
  assert.ok(!red.ink && red.edge && contrast(red.edge, "#EA4335") >= LEAST);
  assert.ok(contrast(wallFor(free, four), free.field) >= 1.4);
});
test("the live cloth holds at every step it can go down to, and takes over where the last one lay", () => {
  let c = clothOf(5 / 3, 1, { cells: 32, solves: 4 }); run(c, 1, 1);
  for (const [cells, solves] of [[28, 4], [24, 3], [20, 2], [16, 1]]) {
    const was = fly(c); c = clothOf(5 / 3, 1, { cells, solves, from: c });
    assert.ok(fly(c).every((v, i) => Math.abs(v - was[i]) < 0.03), `jumps at ${cells}`);
    let most = 0; run(c, 1, 1.5, () => { most = Math.max(most, stretchOf(c)); }); assert.ok(most < 0.1, `${cells} stretched ${(most * 100).toFixed(1)}%`);
    assert.ok(fly(c)[0] > 1, `${cells} no longer flies`);
  }
});
/** A red disc with a white square in it, on nothing. */
const badge = () => { const n = 200, rgba = new Uint8ClampedArray(n * n * 4); for (let i = 0; i < n * n; i++) { const x = (i % n) - 99.5, y = ((i / n) | 0) - 99.5; if (Math.hypot(x, y) < 99) rgba.set(Math.max(Math.abs(x), Math.abs(y)) < 40 ? [255, 255, 255, 255] : [214, 31, 38, 255], i * 4); } return { w: n, h: n, rgba }; };
test("print files are full size, in the logo's exact colors, with bleed and marks", () => {
  const art = artOf(badge())!;
  assert.deepEqual(art.shapes.map((s) => [s.color, s.loops.length]), [["#D61F26", 2], ["#FFFFFF", 1]]); assert.equal(art.whole.length, 1);
  for (const layout of LAYOUTS) {
    const d = designFlag(layout, art, ["#D61F26", "#FFFFFF"], ["#D61F26", "#1B1230", "#FFFFFF"]), { w, h } = PRINT[layout];
    assert.ok(Math.abs(w / h - SIZE[layout].w / SIZE[layout].h) < 1e-9);
    const svg = flagSvg(d, art, "A <b> & co"); assert.match(svg, new RegExp(`width="${w}in" height="${h}in"`)); assert.ok(!svg.includes("<b>") && !svg.includes("NaN"));
    for (const c of colorsOf(d, art)) assert.ok(svg.includes(c));
    const pdf = new TextDecoder().decode(flagPdf(d, art, "A (b) & co")), box = pdf.match(/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/)!, size = (inches: number) => inches * 72 + ((45 / 25.4) * 2 + 1) * 72;
    assert.ok(Math.abs(+box[1] - size(w)) < 0.1 && Math.abs(+box[2] - size(h)) < 0.1); assert.ok(!pdf.includes("NaN") && pdf.includes("2 grommets"));
    assert.equal((pdf.match(/ c S/g) ?? []).length, 4, "two rings, each drawn twice");
    // The start of every object is where the table says.
    const at = [...pdf.slice(pdf.indexOf("xref")).matchAll(/(\d{10}) 00000 n/g)]; at.forEach((m, i) => assert.ok(pdf.startsWith(`${i + 1} 0 obj`, +m[1])));
  }
  assert.equal(layersOf(designFlag("plain", art, ["#D61F26", "#FFFFFF"], [], "#D61F26"), art).length, 3);
});
test("a loop ends where it began", () => {
  const c = clothOf(1.5, 1, { cells: 16 }), it = loopOf(c, { force: 0.6 }); let r = it.next(); while (!r.done) r = it.next();
  const f = r.value, far = (a: Float32Array, b: Float32Array) => { let m = 0; for (let k = 0; k < a.length; k += 3) m = Math.max(m, Math.hypot(a[k] - b[k], a[k + 1] - b[k + 1], a[k + 2] - b[k + 2])); return m; };
  assert.equal(f.length, LOOP * FPS);
  const usual = Math.max(...f.slice(1).map((x, i) => far(x, f[i])));
  assert.ok(far(f.at(-1)!, f[0]) <= usual, `jumps ${far(f.at(-1)!, f[0])}, a usual step is ${usual}`);
});
test("a link brings the flag back", () => {
  const look = { layout: "banner" as const, force: 0.35, field: "#4A17D8" };
  for (const kit of [{ id: "lumeo" }, { packed: "abc-_123" }]) { const u = new URL(flagLink("https://lumeo.technology", kit, look)), back = readFlagLink(u.search, u.hash); assert.deepEqual(back, { ...look, kit: "id" in kit ? kit.id : null, packed: "packed" in kit ? kit.packed : null }); }
  assert.deepEqual(readFlagLink("?as=x&wind=zz&cloth=red", ""), { kit: null, packed: null, layout: "bands", force: 0.6, field: null });
});
