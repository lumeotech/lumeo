import assert from "node:assert/strict";
import test from "node:test";
import { contrast } from "../src/lib/color.ts";
import { cleanGame, encodeGame, packLogo } from "../src/lib/game/link.ts";
import { ASPECT, ENOUGH, cardLink, handAt, lookOf, newMask, newPlay, panel, readCard, rub, share, type Card, type Point } from "../src/lib/scratch.ts";

const px = { w: 24, h: 24, rgba: new Uint8ClampedArray(24 * 24 * 4).map((_, i) => (i % 4 === 3 ? 255 : i % 4 === 0 ? 200 : 30)) };
const packed = encodeGame(cleanGame({ name: "Fourfold", title: "Fourfold", message: "", url: "", colors: ["#1A0F1C", "#E0218A", "#F6C64B"], display: "display", body: "text", scene: null })!, packLogo(px, 4));
const card: Card = { headline: "Doors open Friday", line: "10 a.m. on the dot.", foil: "gold", shape: "square" };
const hashOf = (c: Card) => cardLink("https://lumeo.technology", packed, c)!.split("/scratch")[1];

test("a card comes back from its link as it went in", () => {
  const got = readCard(hashOf(card));
  assert.ok(got && got !== "broken");
  assert.deepEqual(got.card, card);
  assert.equal(got.brand.name, "Fourfold");
  assert.deepEqual(got.brand.colors, ["#1A0F1C", "#E0218A", "#F6C64B"]);
});

test("words are cut to size and stay plain text on one line", () => {
  const got = readCard(hashOf({ ...card, headline: `<b>${"a".repeat(80)}`, line: `one\ntwo\u202e ${"b".repeat(300)}` }));
  assert.ok(got && got !== "broken");
  assert.equal([...got.card.headline].length, 36);
  assert.ok(got.card.headline.startsWith("<b>a"));
  assert.equal([...got.card.line].length, 90);
  assert.ok(!/[\n\u202e]/.test(got.card.line));
  assert.equal(cardLink("", packed, { ...card, headline: "  \n " }), null, "no card without news");
});

test("a broken link is called broken and never half read", () => {
  const good = hashOf(card);
  assert.equal(readCard(""), null);
  for (const bad of ["#x", good.slice(0, 40), good.slice(0, -1), good.replace(/~../, "~99"), `${good}~11`, `${good}0`, good.replace("#1.", "#2."), `#${"A".repeat(9000)}~00`, "#1.<script>.x~00"]) assert.equal(readCard(bad), "broken", bad.slice(0, 50));
});

test("the count follows what is scratched, once per place", () => {
  const m = newMask(ASPECT.wide), p = panel(ASPECT.wide), first = rub(m, [-0.5, 0], [0.5, 0]);
  assert.ok(first > 0);
  assert.equal(first, m.data.reduce((n, v) => n + (v >= 128 ? 1 : 0), 0));
  assert.equal(rub(m, [-0.5, 0], [0.5, 0]), 0, "the same rub takes nothing more");
  assert.equal(rub(m, [9, 9], [10, 9]), 0, "off the card");
  assert.equal(rub(m, [NaN, 0], [0, 0]), 0);
  for (let y = -0.5; y <= 0.5; y += 0.02) rub(m, [-p.w, y], [p.w, y]);
  assert.ok(share(m) > 0.99 && share(m) <= 1, String(share(m)));
});

test("the hand in the video takes off enough, and the rest lets go by itself", () => {
  for (const shape of ["wide", "square"] as const) {
    const p = newPlay(shape);
    let last: Point | null = null, at = 0;
    for (let i = 0; i < 270 && !p.done; i++) { const h = handAt(i / 270, ASPECT[shape]); if (h.down && last) p.rub(last, h.at, h.at, 0.8, [1, 0]); last = h.down ? h.at : null; p.step(1 / 60); at = i; }
    assert.ok(p.done, `${shape}: ${share(p.mask)}`);
    assert.ok(at > 120, "not before the hand has done most of it");
    assert.ok(share(p.mask) >= ENOUGH && share(p.mask) < ENOUGH + 0.05);
    for (let i = 0; i < 900; i++) p.step(1 / 60);
    assert.ok(p.peel === 1 && p.flash === 1 && !p.busy());
    assert.ok(p.shavings.length > 20 && p.shavings.every((s) => Number.isFinite(s.x + s.y)));
  }
});

test("the news can be read in any brand's colors", () => {
  for (const colors of [["#0B0A0A", "#FF6B35", "#F4F1EA"], ["#111111", "#D4D4D4", "#FAFAFA", "#737373"], ["#FFFFFF", "#0057FF", "#0A0A0A", "#FFC700"], ["#120B2E", "#FF3D9A", "#F5F3FF"], ["#808080", "#808080", "#808080"]]) {
    const l = lookOf(colors);
    assert.ok(contrast(l.text, l.paper) >= 4.5, colors.join() + JSON.stringify(l));
  }
});
