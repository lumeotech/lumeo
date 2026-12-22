import assert from "node:assert/strict";
import { test } from "node:test";
import { attentionMap, cleanShot, compareLine, firstLook, hotSpots, orderLine, pickFix, placeShot, verdict, type Box, type Pixels, type Region, type Shot } from "../src/lib/look.ts";
import { parseVoice } from "../src/lib/design/voice.ts";

type RGB = [number, number, number];
/** A w x h picture on a plain ground with filled boxes (fractions) painted on top. */
function pic(w: number, h: number, ground: RGB, boxes: [Box, RGB][]): Pixels {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let c = ground;
    for (const [b, col] of boxes) if (x >= b.x * w && x < (b.x + b.w) * w && y >= b.y * h && y < (b.y + b.h) * h) c = col;
    rgba.set([...c, 255], (y * w + x) * 4);
  }
  return { w, h, rgba };
}
const box = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h });
const GREY: RGB = [120, 120, 120], DARK: RGB = [16, 16, 20], WHITE: RGB = [245, 245, 245];
const inside = (outer: Box, b: Box) => b.x >= outer.x - 0.05 && b.y >= outer.y - 0.05 && b.x + b.w <= outer.x + outer.w + 0.05 && b.y + b.h <= outer.y + outer.h + 0.05;

test("look: a plain picture has no attention anywhere and no regions", () => {
  const a = firstLook(pic(200, 200, GREY, []));
  assert.ok(a.map.s.every((v) => v === 0));
  assert.equal(a.regions.length, 0);
});

test("look: a big white block on dark is found first, ahead of a small dim one", () => {
  const big = box(0.3, 0.35, 0.4, 0.25), small = box(0.05, 0.05, 0.08, 0.06);
  const a = firstLook(pic(240, 240, DARK, [[big, WHITE], [small, [40, 40, 44]]]));
  assert.ok(a.regions.length >= 1);
  assert.ok(inside(big, a.regions[0].box), `first region ${JSON.stringify(a.regions[0].box)} should sit on the big block`);
});

test("look: a color that stands apart pulls the eye even at the same lightness", () => {
  // Orange and grey of about the same luminance: only the color differs.
  const orange = box(0.6, 0.6, 0.15, 0.15), grey = box(0.25, 0.6, 0.15, 0.15);
  const a = firstLook(pic(240, 240, [200, 200, 200], [[orange, [235, 120, 40]], [grey, [150, 150, 150]]]), [{ role: "button", box: orange }, { role: "logo", box: grey }]);
  assert.equal(a.regions.find((r) => r.role === "button")!.rank, 1);
  assert.ok(a.regions.find((r) => r.role === "button")!.pop > a.regions.find((r) => r.role === "logo")!.pop);
});

test("look: of two equal blocks the one in the middle is seen first", () => {
  const mid = box(0.42, 0.42, 0.16, 0.16), corner = box(0.04, 0.04, 0.16, 0.16);
  const a = firstLook(pic(240, 240, DARK, [[mid, WHITE], [corner, WHITE]]), [{ role: "logo", box: corner }, { role: "button", box: mid }]);
  assert.deepEqual(a.regions.map((r) => r.role), ["button", "logo"]);
});

test("look: bigger type ranks a headline over a supporting line of the same color", () => {
  const head = box(0.1, 0.3, 0.8, 0.1), sub = box(0.1, 0.5, 0.8, 0.1);
  const a = firstLook(pic(240, 240, DARK, [[head, WHITE], [sub, WHITE]]), [{ role: "support", box: sub, text: 0.02 }, { role: "headline", box: head, text: 0.09 }]);
  assert.equal(a.regions[0].role, "headline");
});

test("look: a face gets a lift over the same patch that is not a face", () => {
  const left = box(0.2, 0.4, 0.2, 0.2), right = box(0.6, 0.4, 0.2, 0.2);
  const p = pic(240, 240, DARK, [[left, [200, 160, 130]], [right, [200, 160, 130]]]);
  const a = firstLook(p, [{ role: "spot", box: left }, { role: "face", box: right }]);
  assert.equal(a.regions[0].role, "face");
});

test("look: hot spots are joined into whole parts and a known part is not counted twice", () => {
  const word = box(0.2, 0.2, 0.5, 0.08), stray = box(0.75, 0.75, 0.12, 0.12);
  // A word as five letters with small gaps between them.
  const letters: [Box, RGB][] = [0, 1, 2, 3, 4].map((i) => [box(0.2 + i * 0.1, 0.2, 0.08, 0.08), WHITE]);
  const p = pic(256, 256, DARK, [...letters, [stray, [255, 90, 30]]]);
  const spots = hotSpots(attentionMap(p));
  assert.ok(spots.some((b) => inside(word, b) && b.w > 0.4), "the letters should join into one word");
  const a = firstLook(p, [{ role: "headline", box: word, text: 0.08 }]);
  assert.equal(a.regions.filter((r) => r.role === "spot" && inside(word, r.box)).length, 0);
  assert.ok(a.regions.some((r) => r.role === "spot" && inside(stray, r.box)), "the stray badge should still be found");
});

const R = (role: Region["role"], rank: number, pop = 0.5, score = 1 - rank * 0.1): Region => ({ role, rank, pop, score, box: box(0, 0, 0.1, 0.1) });

test("look: says plainly when the button or the logo is past third, and when they are not marked", () => {
  const late = verdict([R("headline", 1), R("spot", 2), R("logo", 3), R("button", 4)]);
  assert.deepEqual(late.late.map((r) => r.role), ["button"]);
  assert.match(late.line, /button comes 4th/);
  assert.match(verdict([R("headline", 1), R("button", 2), R("logo", 3)]).line, /both in the first three/);
  assert.deepEqual(verdict([R("spot", 1)]).unmarked, ["logo", "button"]);
  assert.match(verdict([R("button", 1)]).line, /Mark your logo/);
  assert.match(verdict([R("headline", 1), R("logo", 2)], true).line, /This frame has no button/);
});

test("look: the fix raises a dull button's contrast with the kit color that reads best on the ground", () => {
  const regions = [R("headline", 1), R("logo", 2), R("spot", 3), R("button", 4, 0.1)];
  const paints = { ground: "#101014", button: "extra", roles: { ground: "#101014", accent: "#FF7A1A", text: "#F5F1EA", extra: "#2A2A33" } };
  const fix = pickFix(regions, paints)!;
  assert.equal(fix.target, "button");
  assert.equal(fix.say, "use our text color on the button");
  assert.deepEqual(parseVoice(fix.say), { kind: "color", target: "button", paint: "text" });
  // A button that already stands apart is made bigger instead.
  const big = pickFix([R("headline", 1), R("logo", 2), R("spot", 3), R("button", 4, 0.7)], paints)!;
  assert.deepEqual(parseVoice(big.say), { kind: "scale", target: "button", k: 1.25 });
  // An upload has no kit: the advice still stands in plain words.
  assert.match(pickFix([R("headline", 1), R("spot", 2), R("spot", 3), R("button", 4, 0.1)], null)!.advice, /contrast/);
});

test("look: the logo is fixed only when the button is fine, and nothing is offered when both are in the top three", () => {
  const fix = pickFix([R("headline", 1), R("button", 2), R("spot", 3), R("logo", 5)])!;
  assert.deepEqual(parseVoice(fix.say), { kind: "scale", target: "logo", k: 1.25 });
  assert.equal(pickFix([R("button", 1), R("logo", 2), R("headline", 3)]), null);
});

test("look: the order and the before/after lines read as words", () => {
  const a = [R("headline", 1), R("spot", 2), R("logo", 3), R("button", 5)], b = [R("headline", 1), R("button", 2), R("logo", 3)];
  assert.equal(orderLine(a), "1 Headline, 2 Area 1, 3 Logo");
  assert.equal(compareLine(a, b), "Button: 5th to 2nd");
  assert.equal(compareLine(b, b), "");
});

test("look: a newer copy of the same /design frame lands as the after; a stored shot is cleaned", () => {
  const shot = (frame: string | null, name = "Post"): Shot => ({ src: "data:image/png;base64,AA==", w: 10, h: 10, name, known: [], paints: null, design: "d_1", frame });
  const a = shot("f1", "before");
  assert.equal(placeShot({ a, b: null }, shot("f1", "after")).b?.name, "after");
  assert.equal(placeShot({ a, b: null }, shot("f2", "other")).a?.name, "other");
  assert.equal(placeShot({ a, b: null }, shot(null, "upload")).b?.name, "upload");
  assert.equal(placeShot({ a: null, b: null }, shot(null, "upload")).a?.name, "upload");
  assert.equal(cleanShot({ ...a, src: "javascript:alert(1)" }), null);
  const back = cleanShot({ ...a, known: [{ role: "logo", box: box(0, 0, 0.1, 0.1) }, { role: "evil", box: box(0, 0, 1, 1) }, { role: "button", box: { x: "a" } }] })!;
  assert.deepEqual(back.known.map((k) => k.role), ["logo"]);
});

test("look: in the first three is not enough when the part pulls less than half as hard as the first", () => {
  const regions = [R("spot", 1, 0.9, 0.9), R("headline", 2, 0.5, 0.6), R("button", 3, 0.05, 0.3)];
  const v = verdict(regions);
  assert.deepEqual(v.late.map((r) => r.role), ["button"]);
  assert.match(v.line, /button comes 3rd but pulls less than half as hard as area 1, so it is easy to miss/);
  assert.equal(pickFix(regions, null)!.target, "button");
});

test("look: a hot spot round a solid shape on a plain ground hugs the shape, not the blur's rim", () => {
  const sq = box(0.55, 0.55, 0.3, 0.3);
  const a = firstLook(pic(256, 256, [233, 228, 218], [[sq, [255, 90, 30]]]));
  const b = a.regions[0].box;
  for (const [got, want] of [[b.x, sq.x], [b.y, sq.y], [b.x + b.w, sq.x + sq.w], [b.y + b.h, sq.y + sq.h]]) assert.ok(Math.abs(got - want) <= 0.02, `${JSON.stringify(b)} should hug ${JSON.stringify(sq)}`);
});
