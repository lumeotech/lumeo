import assert from "node:assert/strict";
import { test } from "node:test";
import { deflateSync } from "fflate";
import { cleanUrl, cleanWords, decodeGame, encodeGame, fitLogo, LIMITS, LOGO_BYTES, packLogo, unpackLogo, type Game, type Pixels } from "../src/lib/game/link.ts";
import { lookOf } from "../src/lib/game/look.ts";
import { bestStretch, BUMP, DASH, dice, judge, MOST, multiplier, newRun, PERFECT, replay, RUN, shiftAt, step, SWING, swingAt, TICK, wallAt, wouldTap, type Run } from "../src/lib/game/rules.ts";
import { ALIKE, face, N, outline, overlap, pieceOf, RIGHT, SQUEEZED, TURNED, wrongShapes } from "../src/lib/game/shape.ts";
import { STARTER_KITS } from "../src/lib/starter-kits.ts";

const WRONGS = 5;

/** Plays a run; `off` is how many ticks late (or early) each tap comes. */
function play(seed: number, off: () => number) {
  let r = newRun(seed, WRONGS);
  const taps: number[] = [], hits: NonNullable<Run["hit"]>[] = [];
  let due = -1;
  while (r.mode !== "over") {
    if (r.mode !== "aim") due = -1;
    else if (due < 0) {
      // Looks ahead for the next moment the right opening is there, as a player's eye does.
      let a = r;
      for (let i = 0; i < 6 * TICK && a.mode === "aim"; i++) { if (i > 48 && Math.abs(judge(a).dx) < 0.03 && judge(a).fit === "perfect") { due = Math.max(r.tick, a.tick + Math.round(off())); break; } a = step(a, false); }
      if (due < 0) due = Infinity;
    }
    const tap = r.tick === due;
    if (tap) taps.push(r.tick);
    const before = r.hit;
    r = step(r, tap);
    if (r.hit && r.hit !== before) hits.push(r.hit);
  }
  return { r, taps, hits };
}

test("game: a run lasts 40 seconds and stops, whatever the player does", () => {
  const idle = replay(7, WRONGS, []);
  assert.equal(idle.mode, "over");
  assert.equal(idle.tick, RUN);
  assert.equal(idle.score, 0);
  assert.deepEqual(step(idle, true), idle);
  const { r } = play(7, () => 0);
  assert.ok(r.tick >= RUN && r.tick < RUN + DASH + BUMP, `${r.tick}`);
});

test("game: the same link gives the same course, and a run played again ends the same", () => {
  for (const seed of [1, 99, 123456789]) {
    assert.deepEqual(wallAt(seed, 9, WRONGS), wallAt(seed, 9, WRONGS));
    const rnd = dice(seed), { r, taps } = play(seed, () => (rnd() - 0.5) * 36);
    assert.deepEqual(replay(seed, WRONGS, taps), r);
  }
  assert.notDeepEqual(wallAt(1, 9, WRONGS), wallAt(2, 9, WRONGS));
});

test("game: every wall has exactly one right opening, apart from the others and within reach", () => {
  for (let seed = 0; seed < 60; seed++) for (let k = 0; k < 45; k++) for (const wrong of [0, 3, 10]) {
    const w = wallAt(seed, k, wrong), xs = w.spots.map((s) => s.x).sort((a, b) => a - b), real = w.spots.filter((s) => s.shape === 0);
    assert.equal(real.length, 1);
    assert.ok(w.spots.every((s) => s.shape >= 0 && s.shape <= wrong));
    assert.equal(new Set(w.spots.map((s) => s.shape)).size, w.spots.length, "no shape twice");
    for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] >= 1.85, "openings do not touch");
    assert.ok(Math.abs(real[0].x) + w.tol <= SWING + 0.25);
    if (k < 3) assert.equal(w.spots.length, 1);
    if (k < 6) assert.equal(w.slide, 0);
  }
});

test("game: the right opening comes by within a few seconds, and stays long enough to hit", () => {
  let shortest = 1;
  for (let seed = 0; seed < 40; seed++) for (let k = 0; k < 40; k++) {
    let r: Run = { ...newRun(seed, WRONGS), wall: k, phase: seed, tick: k * 160 }, wait = 0, open = 0;
    const fits = (x: Run) => ["perfect", "clean"].includes(judge(x).fit);
    while (!fits(r) && wait < 10 * TICK) { r = step(r, false); wait++; }
    while (fits(r) && open < TICK) { r = step(r, false); open++; }
    assert.ok(wait <= 4.7 * TICK, `wall ${k}: ${wait} ticks`);
    if (wait) shortest = Math.min(shortest, open / TICK);
  }
  assert.ok(shortest > 0.1, `${shortest}`);
});

test("game: it starts easy and gets harder, fairly", () => {
  // A hand is about 45 ms off when it taps on something it sees coming.
  const early = [0, 0], late = [0, 0], scores: number[] = [];
  for (let seed = 1; seed <= 60; seed++) {
    const rnd = dice(seed * 31), gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.2832 * rnd()) * 0.045 * TICK, { r, hits } = play(seed, gauss);
    for (const h of hits) { const b = h.wall < 6 ? early : h.wall >= 15 ? late : null; if (b) { b[0]++; if (h.fit === "perfect" || h.fit === "clean") b[1]++; } }
    scores.push(r.passed);
  }
  const a = early[1] / early[0], b = late[1] / late[0], walls = scores.reduce((x, y) => x + y, 0) / scores.length;
  assert.ok(a > 0.96, `early ${a}`);
  assert.ok(b > 0.75 && b < a, `late ${b}`);
  assert.ok(walls > 14 && walls < 40, `${walls} walls`);
});

test("game: taps during a dash or a crash do nothing, a crash ends the streak", () => {
  let r = newRun(3, WRONGS);
  while (!wouldTap(r)) r = step(r, false);
  r = step(r, true);
  assert.equal(r.mode, "dash");
  assert.equal(r.score, 200);
  const again = step(r, true);
  assert.equal(again.score, 200);
  while (r.mode === "dash") r = step(r, true);
  assert.equal(r.wall, 1);
  while (judge(r).fit !== "edge") r = step(r, false);
  r = step(r, true);
  assert.deepEqual([r.mode, r.streak, r.crashes, r.score, r.wall], ["bump", 0, 1, 200, 1]);
  assert.deepEqual([0, 4, 5, 10, 500].map(multiplier), [1, 1, 2, 3, MOST]);
  assert.ok(PERFECT < 0.3 && swingAt(Math.PI / 2) === SWING && shiftAt({ ...wallAt(1, 1, 0) }, 50) === 0);
});

test("game: the clip shows the stretch with the most points", () => {
  const hits = [{ tick: 300, points: 100 }, { tick: 3000, points: 600 }, { tick: 3300, points: 800 }];
  assert.equal(bestStretch(hits, 4800, 1200), 3000 - TICK);
  assert.equal(bestStretch([], 4800, 1200), 3600);
  assert.equal(bestStretch([{ tick: 10, points: 1 }], 4800, 1200), 0);
});

// ---- shapes ----

/** A picture n × n where `ink(x, y)` (0 to 1) gives a color or null. */
const paint = (n: number, ink: (x: number, y: number) => number[] | null) => {
  const px = new Uint8ClampedArray(n * n * 4);
  for (let i = 0; i < n * n; i++) { const c = ink(((i % n) + 0.5) / n, (((i / n) | 0) + 0.5) / n); if (c) px.set([...c, 255].slice(0, 4), i * 4); }
  return px;
};
const letterL = paint(N, (x, y) => (x > 0.25 && x < 0.4 && y > 0.2 && y < 0.8) || (x > 0.25 && x < 0.7 && y > 0.65 && y < 0.8) ? [255, 90, 20] : null);
const disc = paint(N, (x, y) => (Math.hypot(x - 0.5, y - 0.5) < 0.3 ? [20, 90, 255] : null));

test("game: every logo gets wrong shapes that differ, and a round one is never asked which way is up", () => {
  const l = pieceOf(letterL, N)!, d = pieceOf(disc, N)!;
  assert.ok(overlap(l.field, RIGHT) > 0.99);
  assert.ok(wrongShapes(l.field).length >= 6);
  assert.ok(wrongShapes(d.field).length >= 3);
  assert.ok(wrongShapes(l.field).includes(TURNED[0]));
  const sun = pieceOf(paint(N, (x, y) => { const a = Math.atan2(y - 0.5, x - 0.5), d = Math.hypot(x - 0.5, y - 0.5); return d > 0.1 && d < 0.4 && Math.abs(Math.sin(a * 6)) * d < 0.05 ? [255, 180, 0] : null; }), N)!;
  for (const p of [d, sun]) assert.deepEqual(wrongShapes(p.field), SQUEEZED);
  for (const p of [l, d]) for (const m of wrongShapes(p.field)) assert.ok(overlap(p.field, m) <= ALIKE);
  assert.equal(pieceOf(new Uint8ClampedArray(N * N * 4), N), null);
});

test("game: the logo's solid covers its outline and nothing else", () => {
  const { field } = pieceOf(disc, N)!, tri = face(field), line = outline(field);
  let area = 0;
  for (let i = 0; i < tri.length; i += 6) { const a = ((tri[i + 2] - tri[i]) * (tri[i + 5] - tri[i + 1]) - (tri[i + 4] - tri[i]) * (tri[i + 3] - tri[i + 1])) / 2; assert.ok(a >= -1e-9, "every triangle faces the same way"); area += a; }
  assert.ok(Math.abs(area - Math.PI * 0.16) < 0.01, `${area}`);
  for (let i = 0; i < line.length; i += 2) assert.ok(Math.abs(Math.hypot(line[i], line[i + 1]) - 0.4) < 0.01);
});

// ---- the link ----

const game: Game = { name: "Paper", title: "Paper run", message: "Doors open Friday. Bring a friend.", url: "https://example.com/launch?x=1", colors: ["#F6F1E7", "#D9480F", "#1C1917", "#2B59C3"], display: "display", body: "mono", scene: "shader:silk:27" };
const small = (side: number): Pixels => ({ w: side, h: side, rgba: paint(side, (x, y) => (Math.hypot(x - 0.5, y - 0.5) < 0.45 ? (x < 0.5 ? [255, 90, 20] : [20, 90, 255]) : null)) });

test("game link: a round trip keeps the words, the colors and the logo", () => {
  const fit = fitLogo(small), link = encodeGame(game, fit.bytes), back = decodeGame(`#${link}`)!;
  assert.deepEqual(back.game, game);
  assert.equal(fit.side, 160);
  const seen = (p: Pixels) => Buffer.from(p.rgba.map((v, i) => (p.rgba[i | 3] ? v : 0)));
  assert.ok(seen(back.logo).equals(seen(small(160))));
  assert.ok(link.length < 2300, `${link.length}`);
  const words = { ...game, name: "カフェ ☕ Ünï", title: "👩‍🚀 go", message: "", url: "", scene: null };
  assert.deepEqual(decodeGame(encodeGame(words, fit.bytes))!.game, words);
});

test("game link: any logo is made to fit, a noisy photo too", () => {
  const rnd = dice(5), noisy = (side: number): Pixels => ({ w: side, h: side, rgba: paint(side, (x, y) => (Math.hypot(x - 0.5, y - 0.5) < 0.45 ? [x * 200 + rnd() * 55, y * 200 + rnd() * 55, 128] : null)) });
  const fit = fitLogo(noisy);
  assert.ok(fit && fit.bytes.length <= LOGO_BYTES[1] && fit.side < 160, `${fit?.bytes.length}`);
  assert.ok(encodeGame(game, fit.bytes).length < 4000);
  const shared = unpackLogo(packLogo(small(65), 16, 2))!;
  assert.deepEqual([shared.w, shared.h, [...shared.rgba.slice(32 * 65 * 4 + 40, 32 * 65 * 4 + 43)]], [65, 65, [255, 90, 20]]);
  const worst = fitLogo((side) => ({ w: side, h: side, rgba: new Uint8ClampedArray(side * side * 4).map((_, i) => (i % 4 === 3 ? 255 : rnd() * 256)) }));
  assert.ok(worst.bytes.length <= LOGO_BYTES[1], `${worst.bytes.length}`);
  assert.ok(decodeGame(encodeGame(game, worst.bytes)));
});

test("game link: hostile input gives nothing, never an error", () => {
  const good = encodeGame(game, fitLogo(small).bytes), [, words, logo] = good.split(".");
  const b64 = (b: Uint8Array) => Buffer.from(b).toString("base64url"), text = (v: unknown) => b64(deflateSync(Buffer.from(JSON.stringify(v))));
  for (const bad of ["", "#", "1", "1..", `2.${words}.${logo}`, `1.${words}`, `1.${words}.${logo}.x`, `1.${words}.`, `1.${words}.${logo.slice(0, 40)}`, `1.${words.slice(0, 20)}.${logo}`, `1.<img>.${logo}`, "1." + "A".repeat(7000) + ".AAAA", `1.${b64(deflateSync(new Uint8Array(3_000_000)))}.${logo}`, `1.${words}.${b64(deflateSync(new Uint8Array(3_000_000).fill(255)))}`, `1.${text("x")}.${logo}`, `1.${text({ length: 9 })}.${logo}`, `1.${text(null)}.${logo}`]) assert.equal(decodeGame(bad), null, bad.slice(0, 60));
  const as = (over: Record<number, unknown>) => decodeGame(`1.${text(Object.assign(["N", "T", "M", "https://a.co/", "F6F1E7D9480F1C1917", 0, 1, ""], over))}.${logo}`);
  assert.ok(as({}));
  for (const colors of ["red", "F6F1E7", "F6F1E7D9480F1C1917zz", 5, null, "F6F1E7D9480F1C1917url(//x)"]) assert.equal(as({ 4: colors }), null);
  for (const url of ["javascript:alert(1)", "http://a.co", "data:text/html,x", "https://user:pw@a.co", "https://a.co@evil.co", "https://localhost/", "https://127.0.0.1/", "https://a.co\\@b.co", "https://a.co/ b", 7, null]) assert.equal(as({ 3: url })!.game.url, "", String(url));
  assert.equal(as({ 7: "https://evil.co/x.png" })!.game.scene, null);
  assert.deepEqual([as({ 5: 9 })!.game.display, as({ 6: "constructor" })!.game.body], ["display", "text"]);
  const long = as({ 0: "a".repeat(500), 1: { toString: 1 }, 2: "\u202Eevil\u0000\n<script>alert(1)</script>" })!.game;
  assert.equal(long.name.length, LIMITS.name);
  assert.equal(long.title, long.name);
  assert.equal(long.message, "evil <script>alert(1)</script>"); // words stay words: they are only ever drawn as text
});

test("game link: a logo with numbers that make no sense is refused", () => {
  const ok = [2, 1, 1, 1, 9, 9, 9, 7, 7, 0, 0], pack = (v: number[]) => unpackLogo(deflateSync(Uint8Array.from(v)));
  assert.ok(pack(ok));
  for (const [i, v] of [[0, 0], [0, 200], [1, 9], [2, 0], [2, 17], [3, 0], [3, 2], [3, 9], [7, 8], [9, 1]]) assert.equal(pack(ok.map((x, k) => (k === i ? v : x))), null, `${i}=${v}`);
  assert.equal(pack([...ok, 0]), null);
  assert.equal(pack([]), null);
  assert.equal(unpackLogo(new Uint8Array([1, 2, 3])), null);
  assert.ok(packLogo(small(64), 16).length < 400);
});

test("game: what a person types as the link", () => {
  assert.equal(cleanUrl("example.com"), "https://example.com/");
  assert.equal(cleanUrl(" https://x.com/lumeotech "), "https://x.com/lumeotech");
  assert.equal(cleanUrl("example.com:8443/a"), "https://example.com:8443/a");
  assert.equal(cleanUrl("http://example.com"), "");
  assert.equal(cleanUrl("mailto:a@b.co"), "");
  assert.equal(cleanUrl(""), "");
  assert.equal(cleanWords("  a\n\n b  ", 10), "a b");
});

test("game: a kit's world is its own, and no wall hides the logo", () => {
  const looks = STARTER_KITS.map((k) => lookOf(k.name, k.colors, null, k.colors[1]));
  assert.ok(new Set(looks.map((l) => `${l.scene}${l.cut}`)).size > 8);
  for (const [i, l] of looks.entries()) { assert.deepEqual(l, lookOf(STARTER_KITS[i].name, STARTER_KITS[i].colors, null, STARTER_KITS[i].colors[1])); assert.notEqual(l.walls[0], STARTER_KITS[i].colors[1]); }
});
