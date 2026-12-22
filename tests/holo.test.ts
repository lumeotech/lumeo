import assert from "node:assert/strict";
import { test } from "node:test";
import { contrast } from "../src/lib/color.ts";
import { cleanGame, decodeGame, encodeGame, fitLogo, type Pixels } from "../src/lib/game/link.ts";
import { CARD, cardBox, fitHeadline, follow, FORMATS, FULL_TILT, holoColors, holoLink, idleTilt, LAYOUTS, LOOP_SECONDS, loopTilt, phoneTilt, PLANS, pointerTilt, readHoloLink } from "../src/lib/holo.ts";

const ORIGIN = "https://lumeo.technology";
const square = (side: number): Pixels => {
  const rgba = new Uint8ClampedArray(side * side * 4);
  for (let i = 0; i < side * side; i++) if ((i % side) > side / 4 && (i % side) < (3 * side) / 4) rgba.set([255, 122, 26, 255], i * 4);
  return { w: side, h: side, rgba };
};

test("holo: a ready-made kit goes by id with the headline in the address", () => {
  const link = holoLink(ORIGIN, "word", { id: "starter_midnight", headline: "Season two is here" }), u = new URL(link);
  assert.equal(u.pathname, "/holo");
  assert.deepEqual(readHoloLink(u.search, u.hash), { layout: "word", kit: "starter_midnight", headline: "Season two is here", packed: null });
  assert.equal(new URL(holoLink(ORIGIN, "stack", { id: "starter_x", headline: "" })).searchParams.has("t"), false);
});

test("holo: an own kit travels in /play's link format, so the same packed poster opens in both", () => {
  const game = cleanGame({ name: "Acme", title: "Mint opens Friday", message: "", url: "", colors: ["#101014", "#FF7A1A", "#F5F1EA"], display: "display", body: "text", scene: null })!;
  const packed = encodeGame(game, fitLogo(() => square(64)).bytes), u = new URL(holoLink(ORIGIN, "badge", { packed }));
  const read = readHoloLink(u.search, u.hash);
  assert.equal(read.layout, "badge");
  assert.equal(read.packed, packed);
  const back = decodeGame(read.packed!)!;
  assert.equal(back.game.title, "Mint opens Friday");
  assert.deepEqual(back.game.colors, ["#101014", "#FF7A1A", "#F5F1EA"]);
});

test("holo: a link from anyone is cleaned: unknown layout falls back, words lose control marks and are cut", () => {
  const r = readHoloLink(`?layout=evil&kit=starter_x&t=${encodeURIComponent("Hi\u202e there " + "x".repeat(80))}`, "");
  assert.equal(r.layout, "stack");
  assert.ok(!r.headline.includes("\u202e"));
  assert.ok([...r.headline].length <= 36);
  assert.deepEqual(readHoloLink("", "#"), { layout: "stack", kit: null, headline: "", packed: null });
});

test("holo: the phone's tilt follows the screen's turn and stops at full tilt", () => {
  const base = { beta: 40, gamma: 0 };
  assert.deepEqual(phoneTilt({ beta: 40 + FULL_TILT / 2, gamma: 0 }, base, 0), { x: 0, y: 0.5 });
  assert.deepEqual(phoneTilt({ beta: 40, gamma: FULL_TILT }, base, 0), { x: 1, y: 0 });
  assert.deepEqual(phoneTilt({ beta: 40, gamma: 90 }, base, 0), { x: 1, y: 0 });
  // Landscape: turning the phone away from you is a sideways move on its screen.
  assert.equal(phoneTilt({ beta: 40 + FULL_TILT, gamma: 0 }, base, 90).x, 1);
  assert.equal(phoneTilt({ beta: 40 + FULL_TILT, gamma: 0 }, base, -90).x, -1);
  const moved = follow(base, { beta: 60, gamma: 10 });
  assert.ok(moved.beta > 40 && moved.beta < 41 && moved.gamma > 0 && moved.gamma < 1);
});

test("holo: the pointer leans the card towards it", () => {
  const box = { left: 100, top: 50, width: 400, height: 300 };
  assert.deepEqual(pointerTilt(300, 200, box), { x: 0, y: 0 });
  assert.deepEqual(pointerTilt(500, 50, box), { x: 1, y: -1 });
  assert.deepEqual(pointerTilt(9000, -9000, box), { x: 1, y: -1 });
});

test("holo: the video loop ends where it starts and swings both ways", () => {
  const a = loopTilt(0), b = loopTilt(LOOP_SECONDS);
  assert.ok(Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9);
  const xs = Array.from({ length: 60 }, (_, i) => loopTilt((i / 60) * LOOP_SECONDS).x);
  assert.ok(Math.min(...xs) < -0.8 && Math.max(...xs) > 0.8);
  assert.deepEqual(idleTilt(3, true), idleTilt(99, true));
});

test("holo: the card fits every format with room to tilt, and every layout stays on the card", () => {
  for (const f of FORMATS) {
    const b = cardBox(f.w, f.h);
    assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= f.w && b.y + b.h <= f.h, f.id);
    assert.ok(Math.abs(b.w / b.h - CARD.w / CARD.h) < 1e-9);
    assert.ok(f.w % 2 === 0 && f.h % 2 === 0);
  }
  for (const l of LAYOUTS) {
    const p = PLANS[l], w = p.words;
    assert.ok(w.x >= 0 && w.y >= 0 && w.x + w.w <= CARD.w && w.y + w.h <= CARD.h, l);
    assert.ok(p.logo.cx - p.logo.side / 2 >= 0 && p.logo.cx + p.logo.side / 2 <= CARD.w && p.logo.cy + p.logo.side / 2 <= CARD.h, l);
  }
});

test("holo: the headline takes the largest size that fits its box", () => {
  const measure = (t: string, size: number) => t.length * size * 0.55, box = { w: 980, h: 300, lines: 2, max: 150 };
  const short = fitHeadline(measure, "Acme", box);
  assert.deepEqual(short, { lines: ["Acme"], size: 150 });
  const two = fitHeadline(measure, "Season two is here for everyone", box);
  assert.ok(two.lines.length <= 2 && two.lines.every((l) => measure(l, two.size) <= box.w) && two.lines.length * two.size * 0.95 <= box.h);
  assert.equal(two.lines.join(" "), "Season two is here for everyone");
  const long = fitHeadline(measure, "Supercalifragilisticexpialidocious".repeat(2), { ...box, lines: 1 });
  assert.ok(measure(long.lines[0], long.size) <= box.w);
  assert.deepEqual(fitHeadline(measure, "", box).lines, []);
});

test("holo: text color reads on the card", () => {
  assert.equal(holoColors(["#101014", "#FF7A1A", "#F5F1EA"]).text, "#F5F1EA");
  const low = holoColors(["#FFFFFF", "#FAFAFA", "#F0F0F0"]);
  assert.ok(contrast(low.text, low.ground) >= 4.5);
  const mid = holoColors(["#202020", "#FF7A1A", "#303030"]);
  assert.equal(mid.text, "#FF7A1A");
});
