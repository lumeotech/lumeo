import assert from "node:assert/strict";
import { test } from "node:test";
import { textLines, type Px } from "../src/lib/audit.ts";
import { hexToRgb } from "../src/lib/color.ts";
import { checkFrame } from "../src/lib/design/checks.ts";
import { emptyDoc, type TextNode } from "../src/lib/design/model.ts";
import type { OcrLine } from "../src/lib/figure-read.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";
import {
  cleanTemplate, frameToTemplate, groupLines, mergeTemplates, readPost, readTemplates, slotWords, templateFromPost, templateLayout, templatesJson, templateToFrame,
  upsertTemplate, type MyTemplate,
} from "../src/lib/my-templates.ts";

const GROUND = "#0B0A0A", ACCENT = "#FF6B35", TEXT = "#F4F1EA";

function image(w: number, h: number, ground: string, rects: { x: number; y: number; w: number; h: number; color: string }[] = [], noise?: { x: number; y: number; w: number; h: number }): Px {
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
  if (noise) for (let y = noise.y; y < noise.y + noise.h; y++) for (let x = noise.x; x < noise.x + noise.w; x++) {
    const i = (y * w + x) * 4, v = ((x * 7919 + y * 104729) % 251);
    data[i] = v; data[i + 1] = (v * 3) % 256; data[i + 2] = 255 - v;
  }
  return { data, width: w, height: h };
}
const strokes = (x: number, y: number, w: number, h: number, color: string) =>
  Array.from({ length: Math.floor(w / 6) }, (_, i) => ({ x: x + i * 6, y, w: 3, h, color }));
const line = (text: string, x0: number, y0: number, x1: number, y1: number): OcrLine => ({ words: [{ text, confidence: 92, bbox: { x0, y0, x1, y1 } }] });

/** A 16:9 post: a big headline on two lines, a supporting line and the logo top right, on the kit ground. */
function post(opts: { photo?: boolean; centered?: boolean } = {}) {
  const W = 1600, H = 900;
  const x = (w: number) => (opts.centered ? (W - w) / 2 : 140);
  const rects = [
    ...strokes(x(760), 260, 760, 90, TEXT), ...strokes(x(640), 370, 640, 90, TEXT), ...strokes(x(560), 520, 560, 36, TEXT),
    { x: 1380, y: 90, w: 100, h: 100, color: ACCENT },
  ];
  const px = image(W, H, GROUND, rects, opts.photo ? { x: 960, y: 0, w: 640, h: 900 } : undefined);
  const ocr = [
    line("Weekend update", x(760), 260, x(760) + 760, 350), line("v2 is live", x(640), 370, x(640) + 640, 460),
    line("Faster exports for every format", x(560), 520, x(560) + 560, 556),
  ];
  return { px, lines: textLines(ocr), logo: { x0: 1380, y0: 90, x1: 1480, y1: 190 } };
}

test("a read post becomes a template: headline, supporting line, logo, ground, format", () => {
  const p = post();
  const t = templateFromPost(readPost(p.px, p.lines, p.logo), SAMPLE_KIT, "Weekly update", 1);
  assert.equal(t.format, "post-16x9");
  assert.equal(t.fill, "ground");
  assert.equal(t.scene, null);
  assert.deepEqual(t.shapes, []);
  assert.deepEqual(t.texts.map((x) => x.role), ["headline", "body"]);
  const [head, body] = t.texts;
  assert.equal(head.align, "start");
  assert.equal(head.color, "text");
  assert.equal(head.font, "display");
  assert.equal(body.font, "body");
  assert.ok(head.size > body.size * 2, "headline keeps its size against the supporting line");
  assert.ok(Math.abs(head.x - 140) < 2, "positions are in the format's pixels");
  assert.ok(head.w > 760 * 1.2, "the headline slot leaves room for longer words");
  assert.ok(t.logo && Math.abs(t.logo.x - 1380) < 2);
});

test("lines of one size stacked together are one block; a smaller line starts another", () => {
  const p = post();
  const blocks = groupLines(p.lines);
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].text, "Weekend update v2 is live");
});

test("centered text is read as centered; a busy area becomes a photo slot", () => {
  const c = post({ centered: true });
  assert.equal(templateFromPost(readPost(c.px, c.lines, c.logo), SAMPLE_KIT, "c").texts[0].align, "middle");
  const p = post({ photo: true });
  const t = templateFromPost(readPost(p.px, p.lines, p.logo), SAMPLE_KIT, "p");
  assert.equal(t.shapes.length, 1);
  assert.ok(t.shapes[0].photo);
  assert.ok(t.shapes[0].x >= 900 && t.shapes[0].x <= 960, "the photo slot is on the right, where the photo was");
  assert.ok(t.texts[0].x + t.texts[0].w <= t.shapes[0].x, "the headline slot stops before the photo");
});

test("a number on its own is the figure slot; the sentence's figure goes there and leaves the headline", () => {
  assert.deepEqual(slotWords("1,000 members: thank you for building with us", true), { headline: "members", body: "thank you for building with us", figure: "1,000" });
  assert.deepEqual(slotWords("1,000 members", false), { headline: "1,000 members", body: null, figure: null });
  const W = 1080;
  const px = image(W, W, GROUND, [...strokes(140, 200, 400, 220, ACCENT), ...strokes(140, 480, 600, 60, TEXT)]);
  const lines = textLines([line("1,000", 140, 200, 540, 420), line("members joined", 140, 480, 740, 540)]);
  const t = templateFromPost(readPost(px, lines, null), SAMPLE_KIT, "Stat");
  assert.equal(t.format, "square");
  assert.deepEqual(t.texts.map((x) => x.role), ["figure", "headline"]);
  assert.equal(t.texts[0].color, "accent");
});

test("a template takes a new sentence: slots get the words, long words shrink, and the six checks pass", () => {
  const p = post();
  const t = templateFromPost(readPost(p.px, p.lines, p.logo), SAMPLE_KIT, "Weekly update");
  const made = templateToFrame(emptyDoc(), SAMPLE_KIT, t, "Community call this Friday at 17:00 UTC with the whole team: bring your questions", { x: 0, y: 0 });
  assert.ok(made);
  const texts = Object.values(made.doc.nodes).filter((n): n is TextNode => n.type === "text");
  assert.deepEqual(texts.map((n) => n.name).sort(), ["Headline slot", "Supporting line slot"]);
  assert.ok(checkFrame(made.doc, SAMPLE_KIT, made.id).pass);
  const short = templateToFrame(emptyDoc(), SAMPLE_KIT, t, "v3 is out", { x: 0, y: 0 })!;
  assert.equal(Object.values(short.doc.nodes).filter((n) => n.type === "text").length, 1, "no supporting line, no supporting slot");
  assert.equal(templateToFrame(emptyDoc(), SAMPLE_KIT, t, "   ", { x: 0, y: 0 }), null);
});

test("a frame saved as a template comes back the same", () => {
  const p = post({ photo: true });
  const t = templateFromPost(readPost(p.px, p.lines, p.logo), SAMPLE_KIT, "Photo post");
  const made = templateToFrame(emptyDoc(), SAMPLE_KIT, t, "Weekend update v2 is live: faster exports for every format", { x: 300, y: 200 })!;
  const back = frameToTemplate(made.doc, SAMPLE_KIT, made.id, "Photo post (fixed)")!;
  assert.equal(back.source, "design");
  assert.equal(back.format, t.format);
  assert.deepEqual(back.texts.map((x) => x.role), ["headline", "body"]);
  assert.ok(back.shapes.some((s) => s.photo));
  assert.ok(Math.abs(back.texts[0].x - made.doc.nodes[Object.keys(made.doc.nodes).find((k) => made.doc.nodes[k].name === "Headline slot")!].x) < 1, "positions relative to the frame");
  assert.ok(back.logo);
});

test("in the studio a template is a checked layout, in its own format or another X format", () => {
  const p = post();
  const t = templateFromPost(readPost(p.px, p.lines, p.logo), SAMPLE_KIT, "Weekly update");
  const l = templateLayout(t, SAMPLE_KIT, "Weekend update: v2 is live")!;
  assert.equal(l.variant, "mine");
  assert.equal(l.format, "post-16x9");
  assert.equal(l.checks.length, 6);
  assert.ok(l.pass);
  const sq = templateLayout(t, SAMPLE_KIT, "Weekend update: v2 is live", "square")!;
  assert.equal(sq.format, "square");
  assert.equal(templateLayout(t, SAMPLE_KIT, "x", "logo-mark" as never), null);
});

test("stored templates are checked; junk is dropped; merging keeps the newer copy", () => {
  const p = post();
  const t = templateFromPost(readPost(p.px, p.lines, p.logo), SAMPLE_KIT, "A", 10);
  assert.deepEqual(cleanTemplate(JSON.parse(JSON.stringify(t))), t);
  assert.equal(cleanTemplate({ ...t, format: "nope" }), null);
  assert.equal(cleanTemplate({ ...t, v: 2 }), null);
  assert.equal(cleanTemplate({ ...t, texts: [{ role: "headline", x: 0, y: 0, w: 1e9, h: 1, size: 40, lineHeight: 1, text: "x" }] })!.texts.length, 0);
  assert.equal(cleanTemplate({ ...t, fill: "#FF0000" })!.fill, "ground", "colors are kit roles, never hex");
  assert.deepEqual(readTemplates("{oops"), []);
  assert.deepEqual(readTemplates(templatesJson([t])), [t]);
  const newer: MyTemplate = { ...t, name: "A2", created: 20 };
  assert.equal(mergeTemplates([t], [newer])[0].name, "A2");
  assert.equal(upsertTemplate([t], newer).length, 1);
  const many = Array.from({ length: 30 }, (_, i) => ({ ...t, id: `tpl_${i}`, created: i }));
  assert.equal(mergeTemplates(many, []).length, 24);
});

test("words inside the photo are part of the picture; a slot inside the logo's clear space moves out of it", () => {
  const W = 1600, H = 900;
  const px = image(W, H, GROUND, [...strokes(140, 300, 700, 90, TEXT), ...strokes(176, 110, 300, 30, TEXT), { x: 130, y: 105, w: 40, h: 40, color: ACCENT }], { x: 960, y: 0, w: 640, h: 900 });
  const lines = textLines([line("Weekend update", 140, 300, 840, 390), line("New release", 176, 110, 476, 140), line("Inside the screenshot", 1100, 400, 1500, 440)]);
  const t = templateFromPost(readPost(px, lines, { x0: 130, y0: 105, x1: 170, y1: 145 }), SAMPLE_KIT, "k");
  assert.equal(t.texts.some((x) => x.text.includes("screenshot")), false);
  const kicker = t.texts.find((x) => x.text === "New release")!;
  assert.equal(kicker.role, "body", "the only other sentence is the supporting line");
  assert.ok(kicker.x >= 170 + 20 || kicker.y >= 145 + 20, "a slot moves out of the logo's clear space");
  assert.ok(t.texts.find((x) => x.role === "headline")!.y > 145, "the headline stays clear of the logo");
});
