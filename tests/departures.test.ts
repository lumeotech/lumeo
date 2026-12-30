import assert from "node:assert/strict";
import { test } from "node:test";
import { BLACK, boardAt, CHARS, clicksOf, colorFlap, departuresLink, drumSize, ENOUGH, flapText, groundsOf, landings, logoOf, newsOf, RATE, readDepartures, runOf, showAt, showOf, SIZES, WHITE, wordsOf } from "../src/lib/departures.ts";
import { encodeGame, packLogo } from "../src/lib/game/link.ts";
import type { Mark } from "../src/lib/logo-mark.ts";

const B = { cols: 24, rows: 8, cell: 0.68 }, text = (f: Uint8Array, row: number) => [...f.slice(row * B.cols, (row + 1) * B.cols)].map((v) => CHARS[v]).join("");

test("the drum only turns one way: Z to A goes past the digits, the signs, the colors and the space", () => {
  const b = { cols: 1, rows: 1, cell: 0.68 }, size = drumSize(3), r = runOf(b, wordsOf(b, ["Z"]), wordsOf(b, ["A"]), size, { sweep: 0 });
  assert.equal(r.steps[0], size - 25);
  const seen = new Set<number>();
  for (let t = 0; t < r.end + 0.1; t += 0.004) seen.add(boardAt(r, t)[0]);
  assert.equal(seen.size, size - 24, "every flap in between came up");
  assert.ok(Math.abs(r.end - r.start[0] - r.steps[0] / RATE) < 0.12, "it takes as long as that many leaves take");
});
test("the board starts as it was, ends as asked, and every leaf lands once", () => {
  const a = newsOf(B, [{ time: "09:00", news: "New logo", status: "On time" }]), z = wordsOf(B, ["HELLO"]), r = runOf(B, a, z, drumSize(2)), up = (t: number) => Uint8Array.from({ length: a.length }, (_, i) => boardAt(r, t)[i * 4]);
  assert.deepEqual(up(0), a);
  assert.deepEqual(up(r.end + 0.01), z);
  const all = landings(r, 0, r.end + 1).length;
  assert.equal(all, r.steps.reduce((n, v) => n + v, 0));
  assert.equal(landings(r, 0, 0.8).length + landings(r, 0.8, 9).length, all, "none is lost or counted twice where two stretches meet");
});
test("news goes in columns and only shows what the drum has", () => {
  assert.equal(flapText("Café – it\u2019s €5"), "CAFE - IT'S  5");
  const f = newsOf(B, [{ time: "18:00", news: "a line that is far too long to fit", status: "boarding now" }]), row = [...Array(B.rows).keys()].find((i) => text(f, i).trim())!;
  assert.match(text(f, row), /^18:00 A LINE TH BOARDING$/);
});
/** A square logo, 408 cells wide, whose color at each cell `at` gives. */
function mark(at: (x: number, y: number) => number): Mark {
  const n = 512, label = new Int8Array(n * n).fill(-1), field = new Float32Array(n * n).fill(1);
  for (let y = 52; y < 460; y++) for (let x = 52; x < 460; x++) { label[y * n + x] = at(x, y); field[y * n + x] = at(x, y) < 0 ? 0.1 : -0.1; }
  return { n, field, label, colors: ["#FF0000", "#0000FF"], w: 1, h: 1, stroke: 0.2 };
}
test("a logo stands in the middle, two pixels to a flap", () => {
  const m = mark((x) => (x < 256 ? 0 : 1)), f = logoOf(B, m).flaps, at = (r: number, c: number) => f[r * B.cols + c];
  assert.equal(at(0, 0), colorFlap(0, 0, 3));
  assert.equal(at(4, 10), colorFlap(1, 1, 3));
  assert.equal(at(4, 13), colorFlap(2, 2, 3));
});
test("a logo of hairlines is called too fine, a bigger board shows more of it, and a bold one is fine", () => {
  const bold = mark((x) => (x < 256 ? 0 : 1)), hair = mark((x) => (x % 20 < 6 ? 0 : -1)), rings = mark((x, y) => (Math.floor(Math.hypot(x - 256, y - 256) / 22) % 2 ? 0 : -1));
  const likeness = (b: typeof B, m: Mark) => logoOf(b, m).likeness;
  assert.ok(likeness(SIZES.small, bold) > 0.85);
  assert.ok(likeness(SIZES.large, hair) < ENOUGH);
  assert.ok(likeness(SIZES.large, rings) > likeness(SIZES.small, rings));
});
test("the color behind the logo is the brand's own only where the logo stands out on it", () => {
  assert.equal(groundsOf(["#1E2BFF", "#FFFFFF"], ["#FFFFFF"])[0], "#1E2BFF");
  assert.deepEqual(groundsOf(["#111111"], ["#111111"]), [WHITE, BLACK]);
});
test("a show goes on from what the board shows, and its ticks fall where the leaves land", () => {
  const news = wordsOf(B, ["HELLO"]), logo = logoOf(B, mark(() => 0)).flaps, size = drumSize(3), show = showOf(B, new Uint8Array(news.length), [{ to: news, sweep: 0.3 }, { to: logo, sweep: 0.7 }], size, 2), up = (t: number) => Uint8Array.from({ length: news.length }, (_, i) => showAt(show, t)[i * 4]);
  assert.deepEqual(up(show.runs[1].at - 0.01), news);
  assert.deepEqual(up(show.end + 0.01), logo);
  const rate = 8000, [l] = clicksOf(show, B.cols, show.end + 1, rate), loud = (a: number, b: number) => l.slice(Math.round(a * rate), Math.round(b * rate)).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  assert.ok(loud(0, show.runs[0].run.end) > 0.05);
  assert.equal(loud(show.runs[0].run.end + 0.05, show.runs[1].at), 0, "a board that stands still is silent");
});
test("the link brings the board back, and refuses what was cut off or tampered with", () => {
  const rgba = new Uint8ClampedArray(64 * 64 * 4).fill(255), packed = encodeGame({ name: "Sollo", title: "Sollo", message: "", url: "", colors: ["#1E2BFF", "#FFFFFF", "#FF8AC2"], display: "display", body: "text", scene: null }, packLogo({ w: 64, h: 64, rgba }, 4));
  const link = departuresLink("https://x.test", packed, { size: "large", ground: "#1E2BFF", lines: [{ time: "18:00", news: "New logo", status: "On time" }, { time: "", news: " ", status: "" }] }), hash = link.slice(link.indexOf("#")), got = readDepartures(hash);
  assert.ok(got && got !== "broken");
  assert.deepEqual([got.size, got.ground, got.lines, got.brand.name], ["large", "#1E2BFF", [{ time: "18:00", news: "New logo", status: "On time" }], "Sollo"]);
  assert.equal(readDepartures(""), null);
  for (const bad of [hash.slice(0, -6), hash.replace("~", ""), hash + "~x", hash.replace(/~.*/, "~"), hash.replace(/~.*/, "~AAAA")]) assert.equal(readDepartures(bad), "broken");
});
