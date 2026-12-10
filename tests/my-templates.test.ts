import assert from "node:assert/strict";
import { test } from "node:test";
import { textLines, type Px } from "../src/lib/audit.ts";
import { hexToRgb } from "../src/lib/color.ts";
import { checkFrame } from "../src/lib/design/checks.ts";
import { emptyDoc, type Node, type ShapeNode, type TextNode } from "../src/lib/design/model.ts";
import type { OcrLine } from "../src/lib/figure-read.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";
import {
  cleanTemplate, fillPhotoSlot, frameToTemplate, groupLines, mergeTemplates, PHOTO_SLOT, readPost, readTemplates, slotOf, slotWords, templateFromPost, templateLayout, templatesJson,
  templateToFrame, upsertTemplate, type MyTemplate,
} from "../src/lib/my-templates.ts";

/** A template's layers in paint order (depth first). */
const flat = (t: MyTemplate): Node[] => { const out: Node[] = []; const go = (ids: string[]) => ids.forEach((id) => { const n = t.nodes[id]; out.push(n); if (n.type === "frame") go(n.children); }); go(t.children); return out; };
const texts = (t: MyTemplate) => flat(t).filter((n): n is TextNode => n.type === "text");
const shapes = (t: MyTemplate) => flat(t).filter((n): n is ShapeNode => n.type === "rect" || n.type === "ellipse");
const logoOf = (t: MyTemplate) => flat(t).find((n) => n.type === "logo") ?? null;
const roleOf = (n: TextNode) => slotOf(n);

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
  assert.deepEqual(shapes(t), []);
  assert.deepEqual(texts(t).map(roleOf), ["headline", "body"]);
  const [head, body] = texts(t);
  assert.equal(head.align, "start");
  assert.equal(head.color, "text");
  assert.equal(head.font, "display");
  assert.equal(body.font, "body");
  assert.ok(head.size > body.size * 2, "headline keeps its size against the supporting line");
  assert.ok(Math.abs(head.x - 140) < 2, "positions are in the format's pixels");
  assert.ok(t.room[head.id].w > 760 * 1.2, "the headline slot leaves room for longer words");
  assert.ok(Math.abs(logoOf(t)!.x - 1380) < 2);
});

test("lines of one size stacked together are one block; a smaller line starts another", () => {
  const p = post();
  const blocks = groupLines(p.lines);
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].text, "Weekend update v2 is live");
});

test("centered text is read as centered; a busy area becomes a photo slot", () => {
  const c = post({ centered: true });
  assert.equal(texts(templateFromPost(readPost(c.px, c.lines, c.logo), SAMPLE_KIT, "c"))[0].align, "middle");
  const p = post({ photo: true });
  const t = templateFromPost(readPost(p.px, p.lines, p.logo), SAMPLE_KIT, "p");
  const ph = shapes(t);
  assert.equal(ph.length, 1);
  assert.equal(ph[0].name, PHOTO_SLOT);
  assert.ok(ph[0].x >= 900 && ph[0].x <= 960, "the photo slot is on the right, where the photo was");
  const head = texts(t)[0];
  assert.ok(head.x + t.room[head.id].w <= ph[0].x, "the headline slot stops before the photo");
});

test("a number on its own is the figure slot; the sentence's figure goes there and leaves the headline", () => {
  assert.deepEqual(slotWords("1,000 members: thank you for building with us", { figure: true }), { headline: "members", headlineEnd: null, body: "thank you for building with us", figure: "1,000", link: null });
  assert.deepEqual(slotWords("1,000 members"), { headline: "1,000 members", headlineEnd: null, body: null, figure: null, link: null });
  const W = 1080;
  const px = image(W, W, GROUND, [...strokes(140, 200, 400, 220, ACCENT), ...strokes(140, 480, 600, 60, TEXT)]);
  const lines = textLines([line("1,000", 140, 200, 540, 420), line("members joined", 140, 480, 740, 540)]);
  const t = templateFromPost(readPost(px, lines, null), SAMPLE_KIT, "Stat");
  assert.equal(t.format, "square");
  assert.deepEqual(texts(t).map(roleOf), ["figure", "headline"]);
  assert.equal(texts(t)[0].color, "accent");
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
  assert.deepEqual(texts(back).map(roleOf), ["headline", "body"]);
  assert.ok(shapes(back).some((s) => s.name === PHOTO_SLOT));
  assert.ok(Math.abs(texts(back)[0].x - made.doc.nodes[Object.keys(made.doc.nodes).find((k) => made.doc.nodes[k].name === "Headline slot")!].x) < 1, "positions relative to the frame");
  assert.ok(logoOf(back));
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
  assert.equal(cleanTemplate({ ...t, v: 1 }), null);
  const head = texts(t)[0];
  const odd = cleanTemplate({ ...t, nodes: { ...t.nodes, [head.id]: { ...head, color: "#FF0000", w: 1e9 }, x9: { type: "image", src: "https://evil.example/x.png" } }, children: [...t.children, "x9", "missing"] })!;
  assert.equal((odd.nodes[head.id] as TextNode).color, "text", "colors are kit roles, never hex");
  assert.ok(odd.nodes[head.id].w <= 20000, "sizes are clamped");
  assert.equal(odd.nodes.x9, undefined, "templates hold no pictures");
  assert.deepEqual(odd.children, t.children);
  assert.equal(cleanTemplate({ ...t, fill: "#FF0000" })!.fill, "ground");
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
  assert.equal(texts(t).some((x) => x.text.includes("screenshot")), false);
  const kicker = texts(t).find((x) => x.text === "New release")!;
  assert.equal(roleOf(kicker), "body", "the only other sentence is the supporting line");
  assert.ok(kicker.x >= 170 + 20 || kicker.y >= 145 + 20, "a slot moves out of the logo's clear space");
  assert.ok(texts(t).find((x) => roleOf(x) === "headline")!.y > 145, "the headline stays clear of the logo");
});

test("a headline whose last line is in another color gets an end slot; the sentence's last words go there, a link to the pill", () => {
  const W = 1600, H = 900;
  const px = image(W, H, GROUND, [...strokes(140, 260, 760, 90, TEXT), ...strokes(140, 370, 400, 90, ACCENT), ...strokes(140, 520, 560, 36, TEXT)]);
  const lines = textLines([line("Lumeo is now an app", 140, 260, 900, 350), line("desktop.", 140, 370, 540, 460), line("Install it from the browser", 140, 520, 700, 556)]);
  const t = templateFromPost(readPost(px, lines, null), SAMPLE_KIT, "App");
  assert.deepEqual(texts(t).map(roleOf), ["headline", "headlineEnd", "body"]);
  assert.equal(texts(t)[1].color, "accent");
  assert.deepEqual(slotWords("Orbit 2.0 is live: faster sync for every team orbit.xyz/v2", { end: true, link: true }),
    { headline: "Orbit 2.0 is", headlineEnd: "live", body: "faster sync for every team", figure: null, link: "orbit.xyz/v2" });
  assert.equal(slotWords("v2 is out now for you", { end: true }).headlineEnd, "for you", "a short last word takes the word before it");
  const made = templateToFrame(emptyDoc(), SAMPLE_KIT, t, "Orbit 2.0 is live: faster sync for every team", { x: 0, y: 0 })!;
  const words = Object.values(made.doc.nodes).filter((n): n is TextNode => n.type === "text").map((n) => [n.name, n.text]);
  assert.deepEqual(words, [["Headline slot", "Orbit 2.0 is"], ["Headline end slot", "live"], ["Supporting line slot", "faster sync for every team"]]);
});

test("the post's own picture goes into the photo slot, in the slot's place and with its effects", () => {
  const p = post({ photo: true });
  const t = templateFromPost(readPost(p.px, p.lines, p.logo), SAMPLE_KIT, "Photo post");
  const made = templateToFrame(emptyDoc(), SAMPLE_KIT, t, "Weekend update v2 is live", { x: 0, y: 0 })!;
  const slot = Object.values(made.doc.nodes).find((n) => n.name === PHOTO_SLOT)!;
  const doc = fillPhotoSlot(made.doc, made.id, "data:image/jpeg;base64,AAAA");
  const img = doc.nodes[slot.id];
  assert.equal(img.type, "image");
  assert.deepEqual([img.x, img.y, img.w, img.h, img.shadow, img.parent], [slot.x, slot.y, slot.w, slot.h, slot.shadow, slot.parent]);
  // This post has its logo on the picture: with the real picture in, the clear-space check says so (and only that).
  assert.deepEqual(checkFrame(doc, SAMPLE_KIT, made.id).checks.filter((c) => !c.pass).map((c) => c.name), ["Clear space"]);
  const plain = templateToFrame(emptyDoc(), SAMPLE_KIT, templateFromPost(readPost(post().px, post().lines, post().logo), SAMPLE_KIT, "x"), "v2 is live", { x: 0, y: 0 })!;
  assert.equal(fillPhotoSlot(plain.doc, plain.id, "data:image/png;base64,AA"), plain.doc, "no slot, nothing changes");
});
