import assert from "node:assert/strict";
import { test } from "node:test";
import { contrast, hexToRgb, hsl } from "../src/lib/color.ts";
import { addToLibrary, discShape, fitContrast, onAccent, pairing, photoMood, photoShapes, snapColors, snapPalette, TEXT_MIN, UI_MIN } from "../src/lib/snap.ts";

const W = 64, H = 64;
/** A test photo: every pixel colored by `at(x, y)`. */
function photo(at: (x: number, y: number) => [number, number, number], w = W, h = H) {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, c = at(x, y); px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255; }
  return px;
}
const sneaker = photo((x, y) => (x >= 20 && x < 44 && y >= 22 && y < 42 ? [220, 30, 40] : y >= 56 ? [20, 20, 24] : [238, 236, 230]));
const hue = (hex: string) => hsl(hexToRgb(hex))[0];

test("snap: a red shoe on a white floor gives a pale ground, a red accent and dark text", () => {
  const p = snapPalette(sneaker);
  assert.equal(p.dark, false);
  assert.ok(hsl(hexToRgb(p.ground))[2] >= 0.95, p.ground);
  assert.ok(hue(p.accent) < 15 || hue(p.accent) > 345, `accent ${p.accent} should stay red`);
  assert.ok(hsl(hexToRgb(p.text))[2] < 0.3, `text ${p.text} should be dark`);
  assert.ok(p.from.some((c) => (hue(c.hex) < 15 || hue(c.hex) > 345) && hsl(hexToRgb(c.hex))[1] > 0.6), "the red is one of the photo's colors");
  assert.deepEqual(snapColors(p), [p.ground, p.accent, p.text, p.extra]);
});

test("snap: a dark photo gives a dark ground", () => {
  const night = photo((x) => (x < 48 ? [14, 18, 40] : [255, 190, 40]));
  const p = snapPalette(night);
  assert.equal(p.dark, true);
  assert.ok(hsl(hexToRgb(p.ground))[2] <= 0.1, p.ground);
  assert.ok(hue(p.accent) > 30 && hue(p.accent) < 55, `accent ${p.accent} keeps the amber`);
});

test("snap: every palette passes contrast, whatever the photo", () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let n = 0; n < 150; n++) {
    const blocks = Array.from({ length: 4 }, () => [rnd() * 255, rnd() * 255, rnd() * 255] as [number, number, number]);
    const cut = [rnd() * W, rnd() * H];
    const p = snapPalette(photo((x, y) => blocks[(x < cut[0] ? 0 : 1) + (y < cut[1] ? 0 : 2)]));
    assert.ok(contrast(p.text, p.ground) >= TEXT_MIN, `text ${p.text} on ${p.ground}`);
    assert.ok(contrast(p.accent, p.ground) >= UI_MIN, `accent ${p.accent} on ${p.ground}`);
    assert.ok(contrast(p.extra, p.ground) >= UI_MIN, `extra ${p.extra} on ${p.ground}`);
    assert.ok(contrast(onAccent(p), p.accent) >= UI_MIN || contrast(p.text, p.accent) < UI_MIN, "the button label takes the better of the two");
    for (const c of snapColors(p)) assert.match(c, /^#[0-9A-F]{6}$/);
  }
});

test("snap: fitContrast keeps the hue and stops at the first step that passes", () => {
  assert.equal(fitContrast("#FFFFFF", "#000000", 4.5), "#FFFFFF");
  const out = fitContrast("#3050A0", "#0A0A12", 4.5);
  assert.ok(contrast(out, "#0A0A12") >= 4.5 && contrast(out, "#0A0A12") < 5.2, `${out} just passes`);
  assert.ok(Math.abs(hue(out) - hue("#3050A0")) < 3);
  assert.ok(contrast(fitContrast("#F0E0D0", "#FFFFFF", 4.5), "#FFFFFF") >= 4.5);
});

test("snap: an empty or see-through picture still gives a kit", () => {
  const p = snapPalette(new Uint8ClampedArray(16));
  assert.ok(contrast(p.text, p.ground) >= TEXT_MIN);
});

test("snap: mood picks the type pairing", () => {
  const flat = photoMood(photo(() => [200, 196, 190]), W, H);
  assert.equal(flat.detail, 0);
  assert.equal(pairing(flat).name, "Quiet");
  assert.equal(pairing(flat).display, "text");

  const grid = photoMood(photo((x, y) => ((x >> 1) + (y >> 3)) % 2 ? [30, 30, 30] : [210, 210, 210]), W, H);
  assert.ok(grid.detail > 0.3 && grid.color < 0.1);
  assert.equal(pairing(grid).name, "Engineered");
  assert.equal(pairing(grid).display, "mono");

  const confetti = photoMood(photo((x, y) => (((x >> 1) + (y >> 1)) % 2 ? [255, 40, 120] : [30, 200, 255])), W, H);
  assert.equal(pairing(confetti).name, "Loud");

  const blocks = photoMood(photo((x) => (x < 32 ? [255, 200, 0] : [0, 90, 255])), W, H);
  assert.equal(pairing(blocks).name, "Bold");
  assert.match(pairing(blocks).why, /Bricolage Grotesque/);
});

test("snap: the shoe is the shape the pattern is made from", () => {
  const p = snapPalette(sneaker), shapes = photoShapes(sneaker, W, H, p.from.map((c) => c.hex));
  assert.ok(shapes.length >= 1);
  const s = shapes[0];
  assert.ok(hue(s.hex) < 15 || hue(s.hex) > 345, `first shape ${s.hex} is the red one`);
  assert.equal(s.w, 24); assert.equal(s.h, 20);
  assert.deepEqual(s.box, { x: 20 / W, y: 22 / H, w: 24 / W, h: 20 / H });
  assert.equal(s.mask.reduce((a, b) => a + b, 0), 24 * 20);
});

test("snap: a round shape keeps its outline; a photo with none falls back to a disc", () => {
  const ring = photo((x, y) => (Math.hypot(x - 30, y - 30) < 12 ? [20, 140, 90] : [245, 245, 240]));
  const [s] = photoShapes(ring, W, H, ["#148C5A", "#F5F5F0"]);
  const fill = s.mask.reduce((a, b) => a + b, 0) / (s.w * s.h);
  assert.ok(fill > 0.7 && fill < 0.85, `a disc fills about 79% of its box, got ${fill}`);
  assert.equal(photoShapes(photo(() => [0, 0, 0]), W, H, ["#000000"]).length, 0);
  const d = discShape(10);
  assert.equal(d.mask[0], 0); assert.equal(d.mask[55], 1);
});

test("snap: the kit joins the studio's library as the active kit, and a full library is left alone", async () => {
  const { readStore } = await import("../src/lib/studio-store.ts");
  const kit = { id: "kit_snap1234", name: "Red shoe", colors: ["#FFF5F5", "#D81E28", "#1A1214", "#2850C8"], logo: { src: "data:image/png;base64,AAAA", aspect: 1, name: "snap-logo.png" }, display: "display" as const, body: "mono" as const };
  const defaults = { kit: { id: "x", name: "x", colors: ["#000000", "#000000", "#000000", "#000000"], useExtra: false, logo: { src: "/lumeo-icon.svg", aspect: 1, name: "l" }, display: "display" as const, body: "text" as const }, doc: { text: "", formatId: "post-16x9" as const, style: "glow" as const } };
  const fresh = readStore(addToLibrary(null, kit), null, defaults);
  assert.equal(fresh.activeId, "kit_snap1234");
  assert.deepEqual(fresh.kits.map((k) => k.id), ["kit_sample", "kit_snap1234"]);
  const mine = fresh.kits[1];
  assert.equal(mine.useExtra, true); assert.equal(mine.body, "mono"); assert.deepEqual(mine.colors, kit.colors);

  const had = JSON.stringify({ kits: [{ ...kit, id: "kit_old", name: "Old" }], activeId: "kit_old", doc: { text: "hi", formatId: "post-16x9", style: "glow" }, extra: 1 });
  const after = JSON.parse(addToLibrary(had, kit)!);
  assert.equal(after.extra, 1); assert.equal(after.doc.text, "hi"); assert.equal(after.kits.length, 2); assert.equal(after.activeId, "kit_snap1234");

  assert.equal(addToLibrary(JSON.stringify({ kits: Array.from({ length: 40 }, (_, i) => ({ id: `k${i}` })) }), kit), null);
  assert.equal(JSON.parse(addToLibrary("not json", kit)!).kits.length, 2);
});
