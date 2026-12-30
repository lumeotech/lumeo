import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanGame, encodeGame, fitLogo } from "../src/lib/game/link.ts";
import { markOf } from "../src/lib/logo-mark.ts";
import { lookOf, readable, stampOf, waxOf, cleanLetter, letterLink, readLetterLink, areaOf, fill, fly, heightAt, PLATE, pour, press, rimAt, seedOf, snap, solid, crackMap, volume, type Point, type Stamp } from "../src/lib/seal.ts";

const seed = seedOf("Lumeo"), N = 200;
/** Two bars across the stamp. */
const bars: Stamp = (x, y) => Math.max(Math.abs(Math.abs(y) - 0.2) - 0.07, Math.abs(x) - 0.5), wax = press(bars, seed, N);
const spots: Point[] = [[0, 0], [0.3, 0.2], [-0.5, 0.1], [0.1, -0.7], [0.9, 0.3], [2, 2]];

test("the stamp moves wax, it does not take any away", () => {
  const poured = volume(pour(seed, N));
  for (const down of [0, 0.3, 0.7, 1]) { const w = press(bars, seed, N, down); assert.ok(Math.abs(volume(w) / poured - 1) < 1e-3); assert.ok(w.h.every((z) => z >= 0)); }
  assert.ok(volume(pour(seed, N, 0.4)) < poured * 0.6);
});

test("the logo is pressed in, with wax pushed up around the stamp", () => {
  const groove = heightAt(wax, 0.1, 0.2), floor = heightAt(wax, 0.1, 0.42), edge = heightAt(wax, PLATE + 0.1, 0);
  assert.ok(groove < floor - 0.06 && floor < edge - 0.06, `${groove} ${floor} ${edge}`);
  assert.ok(groove > 0.03);
});

test("the pieces tile the disc", () => {
  const whole = areaOf(Array.from({ length: 2000 }, (_, i) => { const a = (Math.floor(i / 2) / 1000) * Math.PI * 2, r = rimAt(a, seed); return i % 2 ? r * Math.sin(a) : r * Math.cos(a); })).area;
  for (const at of spots) {
    const b = snap(wax, seed, at), n = 300, count = new Uint8Array(n * n);
    assert.ok(b.pieces.length >= 2 && b.pieces.length <= 5);
    assert.ok(Math.abs(b.pieces.reduce((s, p) => s + p.area, 0) / whole - 1) < 2e-3);
    for (const p of b.pieces) { assert.ok(p.area > 0.02); fill(p.outline, n).forEach((v, i) => { count[i] += v; }); }
    assert.ok(count.reduce((s, v) => s + (v > 1 ? 1 : 0), 0) < n * n * 2e-4, "pieces lie on each other");
  }
});

test("a crack starts where it was pressed, ends at the rim, and the same press breaks the same way", () => {
  for (const at of spots.slice(0, 5)) {
    const b = snap(wax, seed, at);
    for (const c of b.cracks) { assert.ok(Math.hypot(c[0] - b.at[0], c[1] - b.at[1]) < 1e-6); const x = c.at(-2)!, y = c.at(-1)!; assert.ok(Math.abs(Math.hypot(x, y) - rimAt(Math.atan2(y, x), seed)) < 1e-4); }
    assert.deepEqual(snap(wax, seed, at), b);
  }
  assert.notDeepEqual(snap(wax, seed, [0.3, 0.2]).cracks, snap(wax, seed, [-0.5, 0.1]).cracks);
});

test("cracks prefer the grooves", () => {
  let inside = 0, all = 0;
  for (const at of [[0, 0.2], [0.2, -0.2], [-0.3, 0.2]] as Point[]) for (const c of snap(wax, seed, at).cracks) for (let i = 0; i < c.length; i += 2) if (Math.hypot(c[i], c[i + 1]) < 0.5) { all++; if (bars(c[i], c[i + 1]) < 0.02) inside++; }
  // The bars are a third of that middle.
  assert.ok(inside / all > 0.5, `${inside / all}`);
});

test("pieces are closed solids with the wax's volume, and land flat", () => {
  const b = snap(wax, seed, [0.1, 0.1]), map = crackMap(b, N);
  let sum = 0;
  b.pieces.forEach((p, i) => {
    const { pos, tri } = solid(wax, seed, p, map);
    for (let t = 0; t < tri.length; t += 3) { const [a, c, d] = [tri[t] * 3, tri[t + 1] * 3, tri[t + 2] * 3]; sum += (pos[a] * (pos[c + 1] * pos[d + 2] - pos[c + 2] * pos[d + 1]) - pos[a + 1] * (pos[c] * pos[d + 2] - pos[c + 2] * pos[d]) + pos[a + 2] * (pos[c] * pos[d + 1] - pos[c + 1] * pos[d])) / 6; }
    const end = fly(b, i, 5);
    assert.equal(end.move[2], 0); assert.equal(end.turn, 0);
  });
  assert.ok(Math.abs(sum / volume(wax) - 1) < 0.02, `${sum / volume(wax)}`);
});

test("a letter survives its link, and a broken link says so", () => {
  const logo = { w: 80, h: 80, rgba: new Uint8ClampedArray(80 * 80 * 4).fill(255) }, packed = encodeGame(cleanGame({ name: "Selvane", colors: ["#C80A20", "#FF9DC4", "#111111"] })!, fitLogo(() => logo).bytes);
  const letter = cleanLetter({ text: "It is finished.\nYou see it first. <b>x</b>\u202e", from: "Ana", to: "José", wax: "#c80a20" }), link = letterLink("https://lumeo.technology", packed, letter), hash = link.slice(link.indexOf("#")), back = readLetterLink(hash);
  assert.ok(back && back !== "broken");
  assert.deepEqual(back.letter, letter);
  assert.equal(letter.text, "It is finished.\nYou see it first. <b>x</b>");
  assert.equal(back.shared.game.name, "Selvane");
  assert.equal(cleanLetter({ text: "a".repeat(900) }).text.length, 280);
  // Even noise fits: the unpacker's room is larger than the longest letter.
  const long = cleanLetter({ text: Array.from({ length: 280 }, (_, i) => String.fromCodePoint(0x1f300 + ((i * 37) % 250))).join(""), from: "", to: "", wax: "#000000" }), full = readLetterLink(new URL(letterLink("https://lumeo.technology", packed, long)).hash);
  assert.ok(full && full !== "broken" && full.letter.text === long.text);
  assert.equal(readLetterLink(""), null);
  for (const bad of ["#x", hash.slice(0, -9), hash.replace("~", ""), `${hash}~AA`, `#${packed}~!!`]) assert.equal(readLetterLink(bad), "broken", bad.slice(-20));
});

/** A picture, 300 wide, in which `at` names each pixel's color. */
const image = (at: (x: number, y: number) => string | null) => { const w = 300, rgba = new Uint8ClampedArray(w * w * 4); for (let i = 0; i < w * w; i++) { const c = at(i % w, Math.floor(i / w)); if (c) rgba.set([1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16)).concat(255), i * 4); } return { w, h: w, rgba }; };

test("two colors that touch are parted by a wall of wax", () => {
  const colors = ["#F25022", "#00A4EF"], two = press(stampOf(markOf(image((x) => colors[x < 150 ? 0 : 1]), colors)), seed, 400), one = press(stampOf(markOf(image(() => colors[0]), colors)), seed, 400);
  assert.ok(two.h.every(Number.isFinite));
  assert.ok(heightAt(two, 0, 0.1) > heightAt(two, 0.2, 0.1) + 0.03 && heightAt(two, 0, 0.1) > heightAt(two, -0.2, 0.1) + 0.03);
  assert.ok(Math.abs(heightAt(one, 0, 0.1) - heightAt(one, 0.2, 0.1)) < 0.01);
});

test("a logo whose lines run together is told from one that only has thin lines", () => {
  const reads = (at: (x: number, y: number) => boolean) => { const m = markOf(image((x, y) => (at(x, y) ? "#111111" : null)), ["#111111"]); return readable(m, stampOf(m)); };
  assert.ok(reads((x, y) => Math.abs(Math.hypot(x - 150, y - 150) - 140) < 2) > 0.8);
  assert.ok(reads((x, y) => x % 100 < 40 && y > 20) > 0.8);
  assert.ok(reads((x, y) => x % 5 < 3 && y % 60 < 40) < 0.6);
});

test("wax, paper and ribbon stay apart for any palette", () => {
  const far = (a: string, b: string) => Math.hypot(...[1, 3, 5].map((k) => parseInt(a.slice(k, k + 2), 16) - parseInt(b.slice(k, k + 2), 16)));
  assert.equal(waxOf(["#0B0A0A", "#FF6B35", "#F4F1EA"]), "#FF6B35");
  for (const colors of [["#0B0A0A", "#FF6B35", "#F4F1EA"], ["#111111"], ["#FFFFFF"], ["#FFD21F"], ["#C8102E", "#C9122F"], ["#0B3BE8", "#FFC400", "#FF3D6E", "#FFFFFF"], ["#808080"]]) for (const wax of [...colors, "#00FF88"]) {
    const l = lookOf(colors, wax);
    assert.equal(l.wax, wax); assert.ok(far(l.wax, l.paper) > 60, `${colors} ${wax} ${JSON.stringify(l)}`); assert.ok(far(l.paper, l.ribbon) > 60, `${colors} ${wax} ${JSON.stringify(l)}`); assert.ok(far(l.paper, l.inside) > 60, `${colors} ${wax} ${JSON.stringify(l)}`);
  }
});
