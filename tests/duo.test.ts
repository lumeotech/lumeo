import assert from "node:assert/strict";
import { test } from "node:test";
import { inflateSync } from "node:zlib";
import { DARKS, LIGHTS, contrasts, duoLink, off, over, pagesWork, pngOf, readDuoLink, solveDuo, tonesFor, type Pages } from "../src/lib/duo.ts";

type Paint = (x: number, y: number) => [number, number, number];
const N = 96;
const pic = (f: Paint) => { const p = new Uint8ClampedArray(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) p.set([...f(x / N, y / N), 255], (y * N + x) * 4); return p; };
const g = (v: number): [number, number, number] => [v * 255, v * 255, v * 255];
const disc: Paint = (x, y) => g(Math.hypot(x - 0.5, y - 0.5) < 0.35 ? 0 : 1);
const bars: Paint = (x, y) => g(y > 0.3 && y < 0.7 && Math.floor(x * 8) % 2 ? 1 : 0);
const photoA: Paint = (x, y) => g(0.5 + 0.5 * Math.sin(x * 9) * Math.cos(y * 7)), photoB: Paint = (x, y) => g((x + y) / 2);
const BW: Pages = { light: "#FFFFFF", dark: "#000000" };
const both = (r: ReturnType<typeof solveDuo>, p: Pages) => [off(over(r.rgba, p.light), r.wantLight), off(over(r.rgba, p.dark), r.wantDark)];

test("on every page preset, two overlapping pictures each come out within half a percent", () => {
  for (const [light] of LIGHTS) for (const [dark] of DARKS) for (const [a, b] of [[disc, bars], [photoA, photoB]]) {
    const pages = { light, dark }, r = solveDuo(pic(a), pic(b), pages);
    for (const o of both(r, pages)) { assert.ok(o.mean < 0.5, `${light} ${dark} mean ${o.mean}`); assert.ok(o.worst < 5, `${light} ${dark} worst ${o.worst}`); }
  }
});

test("where a page's own color is wanted, the PNG is empty or adds nothing", () => {
  const r = solveDuo(pic(disc), pic(bars), { light: "#FFFFFF", dark: "#1E1E1E" });
  assert.deepEqual([...r.rgba.slice(0, 4)], [0, 0, 0, 0]); // the corner: white on light, black on dark
  assert.deepEqual([...over(r.rgba, "#1E1E1E").slice(0, 3)], [0x1e, 0x1e, 0x1e]);
});

test("pictures that never meet give up no contrast; ones that overlap share it evenly", () => {
  const left: Paint = (x) => g(x < 0.4 ? 0 : 1), right: Paint = (x) => g(x > 0.6 ? 1 : 0);
  const full = tonesFor(pic(left), pic(right), BW);
  assert.ok(full.lo === 0 && full.hi > 0.999, JSON.stringify(full));
  const t = tonesFor(pic(disc), pic(bars), BW), c = contrasts(t, BW);
  assert.ok(t.lo > 0.4 && t.hi < 0.55 && t.hi <= t.lo + 0.02, JSON.stringify(t));
  assert.ok(c.light > 4 && c.dark > 4, JSON.stringify(c));
});

test("bolder trades a trace of the other picture for contrast, and the numbers say so", () => {
  const soft = solveDuo(pic(disc), pic(bars), BW), bold = solveDuo(pic(disc), pic(bars), BW, { bold: 0.6 });
  assert.ok(contrasts(bold.tones, BW).light > contrasts(soft.tones, BW).light + 2);
  both(bold, BW).forEach((o, i) => assert.ok(o.mean > both(soft, BW)[i].mean + 1));
});

test("the solution is the closest there is: no other pixel does better", () => {
  const a = pic((x, y) => [x * 255, y * 255, 90]), b = pic((x, y) => [y * 200, 40, x * 255]), r = solveDuo(a, b, BW, { color: true });
  const cost = (px: number[], i: number) => [0, 1, 2].reduce((s, c) => { const k = px[3] / 255; return s + (px[c] * k + 255 * (1 - k) - r.wantLight[i + c]) ** 2 + (px[c] * k - r.wantDark[i + c]) ** 2; }, 0);
  for (let i = 0; i < a.length; i += 4 * 397) {
    const mine = cost([...r.rgba.slice(i, i + 4)], i);
    for (let al = 5; al <= 255; al += 25) for (let q = 0; q < 125; q++) {
      const other = cost([(q % 5) * 63, (Math.floor(q / 5) % 5) * 63, Math.floor(q / 25) * 63, al], i);
      assert.ok(mine <= other + 60, `${i}: ${mine} > ${other}`); // 60: a level or two of rounding
    }
  }
});

/** A plain PNG reader for what pngOf writes: checks the parts, undoes the row steps. */
function readPng(b: Uint8Array) {
  const v = new DataView(b.buffer, b.byteOffset), parts: Record<string, Uint8Array> = {};
  let at = 8;
  while (at < b.length) { const n = v.getUint32(at); parts[String.fromCharCode(...b.subarray(at + 4, at + 8))] = b.subarray(at + 8, at + 8 + n); at += n + 12; }
  const hd = new DataView(parts.IHDR.buffer, parts.IHDR.byteOffset), w = hd.getUint32(0), h = hd.getUint32(4), raw = inflateSync(parts.IDAT), row = w * 4, px = new Uint8ClampedArray(row * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < row; x++) { const k = raw[y * (row + 1)], i = y * row + x; px[i] = (raw[y * (row + 1) + 1 + x] + (k === 1 && x > 3 ? px[i - 4] : k === 2 && y ? px[i - row] : 0)) & 255; }
  return { w, h, px, parts };
}

test("the saved PNG holds exactly the solved pixels, and shows each picture within half a percent", () => {
  const pages = { light: "#FFFFFF", dark: "#15202B" }, r = solveDuo(pic(photoA), pic(photoB), pages), png = readPng(pngOf(r.rgba, N, N));
  assert.deepEqual([png.w, png.h, Object.keys(png.parts)], [N, N, ["IHDR", "sRGB", "IDAT", "IEND"]]);
  assert.deepEqual(png.px, r.rgba);
  assert.ok(off(over(png.px, pages.light), r.wantLight).mean < 0.5 && off(over(png.px, pages.dark), r.wantDark).mean < 0.5);
});

test("pages too close to each other are refused", () => {
  assert.ok(pagesWork(BW));
  assert.ok(!pagesWork({ light: "#000000", dark: "#FFFFFF" }));
  assert.ok(!pagesWork({ light: "#888888", dark: "#555555" }));
  for (const [light] of LIGHTS) for (const [dark] of DARKS) assert.ok(pagesWork({ light, dark }), light + dark);
});

test("a link carries the kit, the words and the pages, and a broken one falls back", () => {
  const look = { light: "#F6F6F6", dark: "#313338", shape: "wide", color: true, bold: 3 } as const, u = new URL(duoLink("https://x.y", look, { id: "starter_1", words: "Good night & 100%" }));
  assert.deepEqual(readDuoLink(u.search, u.hash), { ...look, kit: "starter_1", say: "Good night & 100%", packed: null });
  const p = new URL(duoLink("https://x.y", { light: "#FFFFFF", dark: "#000000", shape: "square", color: false, bold: 0 }, { packed: "1.ab.cd" }));
  assert.equal(p.href, "https://x.y/duo#1.ab.cd");
  assert.equal(readDuoLink(p.search, p.hash).packed, "1.ab.cd");
  const bad = readDuoLink("?l=zzz&d=FFFFFF&s=round&t=x&b=99", "#");
  assert.deepEqual([bad.light, bad.dark, bad.shape, bad.packed, bad.color, bad.bold], ["#FFFFFF", "#000000", "square", null, false, 6]);
});
