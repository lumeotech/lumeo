import assert from "node:assert/strict";
import { test } from "node:test";
import { auditImage, boxContrast, decodeRemake, grey, matchFormat, matchTemplate, overall, paletteShare, remakeHref, sentenceOf, textLines, type Px } from "../src/lib/audit.ts";
import { hexToRgb } from "../src/lib/color.ts";
import type { OcrLine } from "../src/lib/figure-read.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";

/** A flat image with rectangles painted on it. */
function image(w: number, h: number, ground: string, rects: { x: number; y: number; w: number; h: number; color: string }[] = []): Px {
  const data = new Uint8ClampedArray(w * h * 4);
  const paint = (x0: number, y0: number, rw: number, rh: number, hex: string) => {
    const [r, g, b] = hexToRgb(hex);
    for (let y = Math.max(0, y0); y < Math.min(h, y0 + rh); y++) for (let x = Math.max(0, x0); x < Math.min(w, x0 + rw); x++) {
      const i = (y * w + x) * 4;
      data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
    }
  };
  paint(0, 0, w, h, ground);
  for (const r of rects) paint(r.x, r.y, r.w, r.h, r.color);
  return { data, width: w, height: h };
}
/** "Text": vertical strokes of ink in a box, like letters. */
const strokes = (x: number, y: number, w: number, h: number, color: string) =>
  Array.from({ length: Math.floor(w / 6) }, (_, i) => ({ x: x + i * 6, y, w: 3, h, color }));
const line = (text: string, x0: number, y0: number, x1: number, y1: number, confidence = 90): OcrLine => ({ words: [{ text, confidence, bbox: { x0, y0, x1, y1 } }] });

const GROUND = "#0B0A0A", ACCENT = "#FF6B35", TEXT = "#F4F1EA";

test("an image is matched to the nearest X format, and an odd shape is off", () => {
  assert.equal(matchFormat(1600, 900).format.id, "post-16x9");
  assert.ok(matchFormat(1600, 900).off < 0.001);
  assert.equal(matchFormat(1080, 1080).format.id, "square");
  assert.equal(matchFormat(1080, 1920).format.id, "story");
  assert.equal(matchFormat(1500, 500).format.id, "x-banner");
  assert.equal(matchFormat(1200, 630).format.id, "link-preview");
  assert.ok(matchFormat(1200, 900).off > 0.03, "4:3 is no X format");
});

test("kit colors and blends of two kit colors count; an off-kit blue is named with its share", () => {
  const w = 200, h = 100;
  const blend = Array.from({ length: 50 }, (_, i) => {
    const t = i / 49, a = hexToRgb(GROUND), b = hexToRgb(ACCENT);
    const c = a.map((v, k) => Math.round(v + t * (b[k] - v)));
    return { x: i, y: 0, w: 1, h, color: `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}` };
  });
  const onKit = paletteShare(image(w, h, GROUND, blend), [GROUND, ACCENT, TEXT]);
  assert.ok(onKit.on > 0.99, String(onKit.on));
  const blue = paletteShare(image(w, h, GROUND, [{ x: 0, y: 0, w: 80, h, color: "#2F6FDB" }]), [GROUND, ACCENT, TEXT]);
  assert.ok(Math.abs(blue.on - 0.6) < 0.02, String(blue.on));
  assert.ok(blue.off[0] && Math.abs(blue.off[0].share - 0.4) < 0.03);
  assert.ok(Math.hypot(...hexToRgb(blue.off[0].hex).map((v, k) => v - hexToRgb("#2F6FDB")[k])) < 10);
});

test("text contrast is measured from the ink and the ground inside the text box", () => {
  const good = boxContrast(image(120, 40, GROUND, strokes(10, 10, 100, 20, TEXT)), { x0: 8, y0: 8, x1: 112, y1: 32 })!;
  assert.ok(good.ratio > 15, String(good.ratio));
  const bad = boxContrast(image(120, 40, "#777777", strokes(10, 10, 100, 20, "#8A8A8A")), { x0: 8, y0: 8, x1: 112, y1: 32 })!;
  assert.ok(bad.ratio < 1.5, String(bad.ratio));
  assert.equal(boxContrast(image(120, 40, GROUND), { x0: 8, y0: 8, x1: 112, y1: 32 }), null, "an empty box has no ink");
});

test("OCR lines: unsure words, stray marks and proof lines are left out", () => {
  const ls = textLines([line("Weekend update", 10, 10, 200, 40), line("x", 10, 50, 20, 60), line("garble", 10, 70, 90, 80, 20), line("lumeo.technology/p/0xabc123", 10, 90, 200, 100)]);
  assert.deepEqual(ls.map((l) => l.text), ["Weekend update"]);
});

test("the kit logo is found by its shape, light on dark or dark on light", () => {
  // the template: a ring
  const tw = 12, th = 12, tpl = new Float32Array(tw * th);
  for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) { const r = Math.hypot(x - 5.5, y - 5.5); tpl[y * tw + x] = r > 3 && r < 5.5 ? 255 : 20; }
  const w = 80, h = 50, data = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let p = 0; p < w * h; p++) { const x = p % w, y = Math.floor(p / w); const r = Math.hypot(x - 60.5, y - 20.5); const v = r > 3 && r < 5.5 ? 230 : 15; data.set([v, v, v, 255], p * 4); }
  const hit = matchTemplate(grey({ data, width: w, height: h }), w, h, tpl, tw, th);
  assert.equal(hit.x, 55); assert.equal(hit.y, 15);
  assert.ok(hit.score > 0.95);
  const inv = new Uint8ClampedArray(data.map((v, i) => (i % 4 === 3 ? 255 : 255 - v)));
  assert.ok(matchTemplate(grey({ data: inv, width: w, height: h }), w, h, tpl, tw, th).score > 0.95, "inverted logo");
  const flat = image(w, h, "#808080");
  assert.ok(matchTemplate(grey(flat), w, h, tpl, tw, th).score < 0.6);
});

test("an on-brand post passes all six checks; an off-brand one fails with reasons", () => {
  const W = 320, H = 180;
  const px = image(W, H, GROUND, [...strokes(40, 60, 180, 24, TEXT), { x: 280, y: 140, w: 16, h: 16, color: ACCENT }]);
  const ok = auditImage(px, [line("Weekend update", 38, 58, 222, 86)], { box: { x0: 280, y0: 140, x1: 296, y1: 156 }, score: 0.8 }, SAMPLE_KIT);
  assert.deepEqual(ok.checks.map((c) => c.status), ["pass", "pass", "pass", "pass", "pass", "pass"], JSON.stringify(ok.checks));
  assert.equal(ok.score, 1);
  assert.ok(ok.onBrand);
  // OCR reading the logo's mark as letters ("WM") is the logo, not text in its clear space.
  const mark = auditImage(px, [line("WM", 282, 142, 294, 154), line("Weekend update", 38, 58, 222, 86)], { box: { x0: 280, y0: 140, x1: 296, y1: 156 }, score: 0.8 }, SAMPLE_KIT);
  assert.deepEqual(mark.checks.map((c) => c.status), ["pass", "pass", "pass", "pass", "pass", "pass"], JSON.stringify(mark.checks));
  assert.deepEqual(mark.lines.map((l) => l.text), ["Weekend update"]);

  const off = auditImage(image(400, 300, "#2F6FDB", strokes(4, 3, 150, 4, "#4A7FE0")), [line("Big sale today only", 2, 3, 156, 7)], null, SAMPLE_KIT);
  const by = Object.fromEntries(off.checks.map((c) => [c.name, c]));
  assert.equal(by["Logo integrity"].status, "fail");
  assert.equal(by["Clear space"].status, "na");
  assert.equal(by["Color accuracy"].status, "fail");
  assert.match(by["Color accuracy"].detail, /not in the kit/);
  assert.equal(by["Text contrast"].status, "fail");
  assert.match(by["Text contrast"].detail, /Big sale/);
  assert.equal(by["Safe area"].status, "fail");
  assert.match(by["Safe area"].detail, /4:3/);
  assert.equal(by["Text limits"].status, "fail");
  assert.equal(off.applicable, 5);
  assert.equal(off.passed, 0);
  assert.deepEqual(overall([ok, off]), { score: 50, onBrand: 1, total: 2 });
});

test("text in the logo's clear space and text outside the safe area fail", () => {
  const W = 320, H = 180;
  const px = image(W, H, GROUND, strokes(40, 60, 180, 24, TEXT));
  const r = auditImage(px, [line("Weekend update", 38, 58, 222, 86), line("Edge note", 2, 150, 60, 175)], { box: { x0: 200, y0: 60, x1: 224, y1: 84 }, score: 0.9 }, SAMPLE_KIT);
  const by = Object.fromEntries(r.checks.map((c) => [c.name, c]));
  assert.equal(by["Clear space"].status, "fail");
  assert.equal(by["Safe area"].status, "fail");
  assert.match(by["Safe area"].detail, /Edge note/);
});

test("Fix it in /design: the post's words become one sentence, carried in the URL fragment", () => {
  const ls = textLines([line("Weekend update", 10, 10, 200, 60), line("v2 is live", 10, 70, 120, 90), line("small print", 10, 100, 60, 106)]);
  assert.equal(sentenceOf(ls), "Weekend update: v2 is live");
  const href = remakeHref("Weekend update: v2 is live", "square");
  assert.match(href, /^\/design#remake=[\w-]+$/);
  assert.deepEqual(decodeRemake(href.slice("/design".length)), { sentence: "Weekend update: v2 is live", format: "square", kitId: null });
  assert.equal(decodeRemake(remakeHref("Hi there", "story", "starter_paper").slice(7))!.kitId, "starter_paper");
  assert.equal(decodeRemake("#remake=bad"), null);
  assert.equal(decodeRemake(remakeHref("x", "token-logo" as never).slice(7)), null, "only X formats");
});
