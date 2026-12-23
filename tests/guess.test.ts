import assert from "node:assert/strict";
import { test } from "node:test";
import { dailyOrder, dayNumber, guessPool, isRight, liveStreak, logoInks, logoMask, MAX_GUESSES, msToNextDay, nextStats, playable, NO_STATS, revealFor, shareText, suggest, TILES, tileOrder } from "../src/lib/guess.ts";
import type { MapHub } from "../src/lib/map.ts";

const page = (slug: string, name = slug, over: Partial<MapHub> = {}): MapHub => ({ kind: "chain", slug, name, domain: "", colors: ["#000", "#fff", "#f00"], aspect: 1, done: 1, claimed: false, logo: true, ...over });
const pool = Array.from({ length: 40 }, (_, i) => page(`0x${i.toString(16).padStart(40, "0")}`, `Project ${i}`));

test("guess: days turn at midnight UTC, day 1 is launch day", () => {
  assert.equal(dayNumber(new Date("2026-12-22T00:00:00Z")), 1);
  assert.equal(dayNumber(new Date("2026-12-22T23:59:59Z")), 1);
  assert.equal(dayNumber(new Date("2026-12-23T00:00:00Z")), 2);
  assert.equal(msToNextDay(new Date("2026-12-23T23:00:00Z")), 3_600_000);
});

test("guess: the daily pick is the same for everyone, whatever order the list comes in", () => {
  const a = dailyOrder(pool, 5)[0], b = dailyOrder([...pool].reverse(), 5)[0];
  assert.equal(a.slug, b.slug);
  assert.equal(dailyOrder(pool, 5).length, pool.length);
});

test("guess: a page joining or leaving moves the pick only when it is that page", () => {
  const today = dailyOrder(pool, 9)[0];
  const more = [...pool, page("0x" + "f".repeat(40), "Newcomer")];
  const picked = dailyOrder(more, 9)[0];
  assert.ok(picked.slug === today.slug || picked.name === "Newcomer");
  const fewer = pool.filter((p) => p.slug !== pool.find((x) => x.slug !== today.slug)!.slug);
  assert.equal(dailyOrder(fewer, 9)[0].slug, today.slug);
});

test("guess: days differ, and yesterday's logo never comes back the next day", () => {
  const picks = Array.from({ length: 60 }, (_, d) => dailyOrder(pool, d + 1)[0].slug);
  assert.ok(new Set(picks).size > 20);
  for (let d = 1; d < picks.length; d++) assert.notEqual(picks[d], picks[d - 1]);
  // A list of one still has a puzzle.
  assert.equal(dailyOrder([pool[0]], 3)[0].slug, pool[0].slug);
  assert.deepEqual(dailyOrder([], 3), []);
});

test("guess: only chain pages with a logo are puzzles", () => {
  const hubs = [page("a"), page("b", "b", { logo: false }), page("c", "c", { kind: "hub" })];
  assert.deepEqual(guessPool(hubs).map((h) => h.slug), ["a"]);
});

test("guess: each wrong guess shows more, in order", () => {
  const steps = Array.from({ length: MAX_GUESSES }, (_, w) => revealFor(w, false));
  assert.deepEqual(steps.map((s) => s.stage), ["silhouette", "silhouette", "colors", "parts", "parts", "parts"]);
  assert.deepEqual(steps.map((s) => s.inks), [false, true, true, true, true, true]);
  for (let i = 1; i < steps.length; i++) assert.ok(steps[i].tiles >= steps[i - 1].tiles);
  assert.ok(steps[MAX_GUESSES - 1].tiles < TILES * TILES);
  assert.deepEqual(revealFor(2, true), { stage: "full", inks: true, tiles: TILES * TILES });
  // Out of range stays in range.
  assert.deepEqual(revealFor(-1, false), steps[0]);
  assert.deepEqual(revealFor(99, false), steps[MAX_GUESSES - 1]);
});

test("guess: parts that hold the logo open first, in the same order for everyone", () => {
  const cover = Array.from({ length: 16 }, (_, i) => (i % 3 === 0 ? 0.5 : 0));
  const order = tileOrder(cover, "0xabc");
  assert.deepEqual([...order].sort((a, b) => a - b), cover.map((_, i) => i));
  const filled = cover.filter((c) => c > 0.02).length;
  assert.ok(order.slice(0, filled).every((i) => cover[i] > 0.02));
  assert.deepEqual(tileOrder(cover, "0xabc"), order);
  assert.notDeepEqual(tileOrder(cover, "0xdef"), order);
});

test("guess: wordmarks and bare plates are passed over", () => {
  assert.ok(playable(300, 300, 0.5));
  assert.ok(playable(300, 140, 0.6));
  assert.ok(!playable(320, 80, 0.5)); // a wordmark spells its name
  assert.ok(!playable(60, 300, 0.5));
  assert.ok(!playable(300, 300, 0.95)); // a bare square says nothing
});

test("guess: the shape comes from alpha, or from the corners' color on a flat logo", () => {
  // 2 x 2: transparent corner -> alpha decides.
  const clear = new Uint8ClampedArray([0, 0, 0, 0, 255, 0, 0, 255, 0, 0, 0, 0, 0, 0, 255, 255]);
  assert.deepEqual([...logoMask(clear, 2, 2)], [0, 1, 0, 1]);
  // 3 x 3 white ground with a red middle.
  const flat = new Uint8ClampedArray(9 * 4).fill(255);
  flat.set([220, 20, 30, 255], 4 * 4);
  assert.deepEqual([...logoMask(flat, 3, 3)], [0, 0, 0, 0, 1, 0, 0, 0, 0]);
  assert.deepEqual(logoInks(flat, logoMask(flat, 3, 3)), ["#dc141e"]);
});

test("guess: inks are the logo's own, most used first", () => {
  const px = new Uint8ClampedArray([255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 0, 0, 255, 255, 9, 9, 9, 255]);
  assert.deepEqual(logoInks(px, new Uint8Array([1, 1, 1, 1, 0])), ["#ff0000", "#0000ff"]);
});

test("guess: right is the name however it is written", () => {
  assert.ok(isRight("robin swap", { name: "RobinSwap" }));
  assert.ok(!isRight("", { name: "RobinSwap" }));
  assert.ok(!isRight("Robin", { name: "RobinSwap" }));
});

test("guess: search lists each name once, by name, chain pages only", () => {
  const hubs = [page("0x1", "Orbit"), page("0x2", "orbit"), page("0x3", "Moon Orbit"), page("x", "Orbital", { kind: "hub" })];
  assert.deepEqual(suggest(hubs, "orb").map((n) => n.toLowerCase()), ["orbit", "moon orbit"]);
  assert.deepEqual(suggest(hubs, "0x"), []);
  assert.deepEqual(suggest(hubs, " "), []);
});

test("guess: the share grid is plain and never names the answer", () => {
  const t = shareText(4, ["Moon", "", "Orbit"], { name: "Orbit" });
  assert.equal(t, "Lumeo logo guess #4  3/6\n□ □ ■ · · ·\nlumeo.technology/guess");
  assert.ok(!t.includes("Orbit"));
  assert.match(shareText(4, ["a", "b", "c", "d", "e", "f"], { name: "Orbit" }), /X\/6\n□ □ □ □ □ □/);
});

test("guess: a streak grows day by day, ends on a loss or a missed day", () => {
  let s = nextStats(NO_STATS, 1, true);
  s = nextStats(s, 2, true);
  assert.deepEqual(s, { played: 2, wins: 2, streak: 2, best: 2, last: 2 });
  assert.equal(nextStats(s, 2, true), s); // the same day counts once
  assert.equal(liveStreak(s, 3), 2);
  assert.equal(liveStreak(s, 4), 0);
  assert.equal(nextStats(s, 4, true).streak, 1);
  const lost = nextStats(s, 3, false);
  assert.deepEqual(lost, { played: 3, wins: 2, streak: 0, best: 2, last: 3 });
});
