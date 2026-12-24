import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanTinyWords, closeness, CURVE, decodeTiny, encodeTiny, flatten, GRIDS, MAX_CORNERS, MAX_LAYERS, MAX_SHAPES, postOf, rasterTiny, readTinyHash, SMOOTH, tinyLength, tinyLink, tinySvg, WORDS_MAX, X_LIMIT, type TinyLogo } from "../src/lib/tiny.ts";
import { bestTiny, prepareAll, type Tiny } from "../src/lib/tiny-fit.ts";
import type { Pixels } from "../src/lib/game/link.ts";
import { xLength } from "../src/lib/x-text.ts";

/** Small numbers that look random and are the same every run. */
const dice = (seed: number) => () => { seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9) | 0; const t = Math.imul(seed ^ (seed >>> 13), 0x297a2d39); return ((t ^ (t >>> 16)) >>> 0) / 2 ** 32; };
const run = <T,>(g: Generator<number, T>): T => { for (;;) { const r = g.next(); if (r.done) return r.value; } };
const fit = (px: Pixels, room = X_LIMIT): Tiny => { const t = run(bestTiny(run(prepareAll(px)), room)); assert.ok(t); return t; };

/** A picture drawn by a function of the place in it, with soft edges as a browser draws them. */
function paint(w: number, h: number, at: (x: number, y: number) => string | null): Pixels {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const s = [0, 0, 0, 0];
    for (let k = 0; k < 9; k++) { const c = at((i % w) + ((k % 3) + 0.5) / 3, Math.floor(i / w) + (Math.floor(k / 3) + 0.5) / 3); if (c) { const v = parseInt(c.slice(1), 16); s[0] += v >> 16; s[1] += (v >> 8) & 255; s[2] += v & 255; s[3]++; } }
    if (s[3]) rgba.set([s[0] / s[3], s[1] / s[3], s[2] / s[3], (s[3] / 9) * 255], i * 4);
  }
  return { w, h, rgba };
}
/** A blue ring with a gap, a red bar and a red dot: curves, corners, a hole, two colors. */
const MARK = paint(300, 300, (x, y) => { const d = Math.hypot(x - 150, y - 150); return d < 40 ? "#E4572E" : d > 90 && d < 148 && !(x > 150 && Math.abs(y - 150) < 40) ? "#1B2A6B" : x > 200 && Math.abs(y - 150) < 20 ? "#E4572E" : null; });

const random = (r: () => number): TinyLogo => {
  const side = GRIDS[Math.floor(r() * GRIDS.length)], other = 1 + Math.floor(r() * side), [w, h] = r() < 0.5 ? [side, other] : [other, side], n = (m: number) => Math.floor(r() * m);
  return { w, h, layers: Array.from({ length: 1 + n(MAX_LAYERS) }, () => ({ color: `#${n(1 << 24).toString(16).padStart(6, "0").toUpperCase()}`, shapes: Array.from({ length: 1 + n(3) }, () => { const s: { x: number; y: number; r: number }[] = []; while (s.length < 3 + n(6)) { const p = { x: n(w + 1), y: n(h + 1), r: n(4) }; if (![s[0], s.at(-1)].some((a) => a?.x === p.x && a.y === p.y)) s.push(p); } return s; }) })) };
};
/** The same shapes, wherever each one starts. */
const same = (l: TinyLogo) => JSON.stringify(l.layers.map((y) => [y.color, y.shapes.map((s) => { const t = s.map((p) => `${p.x},${p.y},${p.r}`), all = t.map((_, i) => [...t.slice(i), ...t.slice(0, i)].join(" ")); return all.sort()[0]; })]));

test("tiny: what goes into the text comes back out of it", () => {
  const r = dice(7);
  for (let i = 0; i < 400; i++) {
    const logo = random(r), code = encodeTiny(logo), back = decodeTiny(code);
    // The search trusts the length it works out without writing the text.
    assert.ok(Math.abs(tinyLength(logo) - code.length) <= 1, `${tinyLength(logo)} is not ${code.length}`);
    if (code.length > X_LIMIT) continue;
    assert.ok("logo" in back, JSON.stringify(back));
    assert.equal(same(back.logo), same(logo));
    assert.deepEqual([back.logo.w, back.logo.h, back.code], [logo.w, logo.h, code]);
  }
});

test("tiny: a logo fits in a post and looks like itself", () => {
  const t = fit(MARK), back = decodeTiny(t.code);
  assert.ok("logo" in back);
  assert.ok(t.code.length < 120, `${t.code.length} characters`);
  assert.ok(t.close > 0.96, `${t.close}`);
  assert.deepEqual(t.colors, [2, 2]);
  assert.deepEqual(back.logo.layers.map((l) => l.color).sort(), ["#1B2A6B", "#E4572E"]);
  // The number shown is the number anyone gets who draws the text and compares.
  assert.ok(closeness(MARK.rgba, rasterTiny(back.logo, MARK.w, MARK.h)) > 0.95);
  // Letters and digits in one bracket: X counts each as one, and nothing in it is a link, a tag or a mention.
  assert.match(t.code, /^lumeo1\([0-9A-Za-z]+\)$/);
  assert.equal(xLength(t.code), t.code.length);
});

test("tiny: four points make a circle", () => {
  const dot: TinyLogo = { w: 40, h: 40, layers: [{ color: "#000000", shapes: [[[20, 0], [40, 20], [20, 40], [0, 20]].map(([x, y]) => ({ x, y, r: SMOOTH | CURVE }))] }] };
  for (const p of flatten(dot.layers[0].shapes[0])) assert.ok(Math.abs(Math.hypot(p.x - 20, p.y - 20) - 20) < 0.02);
});

test("tiny: too much detail is simplified until it fits, with the words in front", () => {
  const r = dice(3), dots = Array.from({ length: 60 }, () => [r() * 300, r() * 300, 4 + r() * 14, ["#111111", "#C1121F", "#2A9D8F", "#F4A261", "#6A4C93", "#8AC926"][Math.floor(r() * 6)]] as const);
  const busy = paint(300, 300, (x, y) => dots.find((d) => Math.abs(x - d[0]) + Math.abs(y - d[1]) < d[2])?.[3] ?? null), words = "w".repeat(WORDS_MAX), room = X_LIMIT - xLength(words) - 1, t = fit(busy, room);
  assert.ok(t.code.length <= room);
  assert.ok(xLength(postOf(words, t.code)) <= X_LIMIT);
  assert.ok(t.shapes[0] < t.shapes[1] && t.colors[0] < t.colors[1] && t.close < 0.95, "it says that something was lost");
  assert.ok("logo" in decodeTiny(postOf(words, t.code)));
});

test("tiny: an empty picture has no logo in it", () => {
  assert.equal(run(bestTiny(run(prepareAll(paint(64, 64, () => null))), X_LIMIT)), null);
});

test("tiny: a paste survives spaces and lines, and a damaged one says so", () => {
  const code = encodeTiny(random(dice(21))), body = code.slice(7, -1), error = (s: string) => { const d = decodeTiny(s); assert.ok("error" in d, s); return d.error; };
  for (const s of [`Our logo:\n${code} nice, no?`, `${code.slice(0, 30)}\n  ${code.slice(30)}`, code.split("").join("\u200b"), `lumeo1(broken) ${code}`]) assert.ok("logo" in decodeTiny(s.replace(/l\u200bu\u200bm\u200be\u200bo\u200b1\u200b\(/, "lumeo1(")), s);
  assert.match(error("hello"), /no logo/);
  assert.match(error(code.slice(0, -1)), /end of this logo is missing/);
  assert.match(error(code.slice(0, 20)), /end of this logo is missing/);
  assert.match(error(`lumeo2(${body})`), /another version/);
  // One character different, one missing, two swapped: the checksum sees it at every place.
  for (let i = 0; i < body.length; i++) {
    assert.match(error(`lumeo1(${body.slice(0, i)}${body[i] === "a" ? "b" : "a"}${body.slice(i + 1)})`), /changed on the way/);
    assert.match(error(`lumeo1(${body.slice(0, i)}${body.slice(i + 1)})`), /changed on the way/);
    if (i && body[i] !== body[i - 1]) assert.match(error(`lumeo1(${body.slice(0, i - 1)}${body[i]}${body[i - 1]}${body.slice(i + 1)})`), /changed on the way/);
  }
});

/** The checksum again, so the test can sign garbage and get past it. */
const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const sign = (s: string) => { let h = 0x811c9dc5; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0; h ^= h >>> 15; const v = (h >>> 0) % 62 ** 3; return DIGITS[Math.floor(v / 3844) % 62] + DIGITS[Math.floor(v / 62) % 62] + DIGITS[v % 62]; };

test("tiny: garbage with a right checksum gives an error or a drawing within bounds, never markup", () => {
  const r = dice(99);
  let drawn = 0;
  for (let i = 0; i < 6000; i++) {
    const body = Array.from({ length: 2 + Math.floor(r() * 260) }, () => DIGITS[Math.floor(r() * 62)]).join(""), d = decodeTiny(`lumeo1(${sign(body)}${body})`);
    if ("error" in d) { assert.match(d.error, /does not hold|changed on the way/); continue; }
    drawn++;
    check(d.logo);
  }
  // Real codes with a character changed and signed again are far likelier to get through.
  for (let i = 0; i < 3000; i++) {
    const code = encodeTiny(random(r)).slice(10, -1), k = Math.floor(r() * Math.min(12, code.length)), body = code.slice(0, k) + DIGITS[Math.floor(r() * 62)] + code.slice(k + 1), d = decodeTiny(`lumeo1(${sign(body)}${body})`);
    if ("logo" in d) { drawn++; check(d.logo); }
  }
  assert.ok(drawn > 20, `only ${drawn} got through`);
  function check(l: TinyLogo) {
    assert.ok(l.w >= 1 && l.h >= 1 && Math.max(l.w, l.h) <= 248 && l.layers.length <= MAX_LAYERS);
    for (const y of l.layers) { assert.match(y.color, /^#[0-9A-F]{6}$/); assert.ok(y.shapes.length <= MAX_SHAPES); for (const s of y.shapes) { assert.ok(s.length <= MAX_CORNERS); for (const p of s) assert.ok(p.x >= 0 && p.y >= 0 && p.x <= l.w && p.y <= l.h); } }
    assert.match(tinySvg(l), /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 \d+ \d+" width="[\d.]+" height="[\d.]+">(<path fill="#[0-9A-F]{6}" fill-rule="evenodd" d="[MLCZ\d. -]+"\/>)+<\/svg>\n$/);
    assert.equal(rasterTiny(l, 16, 16).length, 1024);
  }
});

test("tiny: the words stay one line and the link brings the logo back", () => {
  assert.equal(cleanTinyWords("a\nb\u202ec\tlumeo1(x"), "a b c lumeo x");
  assert.equal([...cleanTinyWords("x".repeat(90))].length, WORDS_MAX);
  assert.equal(postOf("  ", "c"), "c");
  const code = encodeTiny(random(dice(5))), url = new URL(tinyLink("https://example.com", code));
  assert.equal(url.search, "");
  assert.equal(readTinyHash(url.hash), code);
  assert.equal(readTinyHash("#1.<svg>"), null);
  assert.equal(readTinyHash(""), null);
});
