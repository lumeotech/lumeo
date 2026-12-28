import assert from "node:assert/strict";
import { test } from "node:test";
import { contrast } from "../src/lib/color.ts";
import { markOf } from "../src/lib/logo-mark.ts";
import { bySeat, cleanWord, csvOf, planOf, readStandsLink, rowName, seatLine, seatPdf, SIZES, seen, standOf, standsLink, waveOf, type SizeId } from "../src/lib/stands.ts";

function logo(at: (x: number, y: number) => string | null, palette: string[], w = 240, h = 240) {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = at(x, y); if (c) rgba.set([...[1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), 255], (y * w + x) * 4); }
  return markOf({ w, h, rgba }, palette);
}
const RED = "#E21B2D", BLUE = "#1539C4";
const TWO = logo((x) => (x < 100 ? RED : x > 140 ? BLUE : null), [RED, BLUE]), BAR = logo(() => "#000000", ["#000000"], 400, 100), SQUARE = logo(() => RED, [RED]);
const ALL = Object.keys(SIZES) as SizeId[], word = (size: SizeId) => (bySeat(size) ? "GO" : BAR);

test("stands: every seat has its own place and is in the seat sheet once", () => {
  for (const size of ALL) {
    const s = standOf(size), p = planOf(s, TWO, word(size))!, lines = csvOf(s, p).trim().split("\r\n").slice(1), ids = new Set(lines.map((l) => l.split(",").slice(0, 3).join("/")));
    assert.equal(lines.length, s.n);
    assert.equal(ids.size, s.n);
    // Neighbours in a row sit a seat apart, and never closer than that across an aisle.
    for (let i = 1; i < s.n; i++) if (s.row[i] === s.row[i - 1]) { const d = Math.hypot(s.x[i] - s.x[i - 1], s.y[i] - s.y[i - 1]); assert.ok(d > 0.47 && (s.block[i] !== s.block[i - 1] || d < 0.49), `${size} ${i}: ${d}`); }
  }
  assert.ok(standOf("gym").n >= 600 && standOf("arena").n >= 4000 && standOf("stadium").n >= 15000);
  assert.deepEqual([0, 25, 26, 51, 52, 91].map(rowName), ["A", "Z", "AA", "AZ", "BA", "CN"]);
});

test("stands: the cards add up, and the PDF has a letter for both sides of every seat", () => {
  for (const size of ALL) {
    const s = standOf(size), p = planOf(s, TWO, word(size))!;
    assert.equal(p.cards.reduce((n, c) => n + c.n, 0), s.n);
    assert.equal(new Set(p.colors.map((c) => c.letter)).size, p.colors.length);
    const pdf = new TextDecoder("latin1").decode(seatPdf(s, p, "Test", "GO")), pages = [...pdf.matchAll(/stream\n([\s\S]*?)\nendstream/g)].map((m) => m[1]);
    assert.equal(pages.length, 1 + SIZES[size].blocks);
    assert.equal(pages.slice(1).reduce((n, b) => n + (b.match(/^1 0 0 -1 .* Tj$/gm) ?? []).length, 0), s.n * 2);
    for (const c of p.cards) assert.ok(pages[0].includes(`(${c.n.toLocaleString("en-US")} cards)`));
  }
});

test("stands: a seat's line says the colors its card is drawn in", () => {
  const s = standOf("arena"), p = planOf(s, TWO, BAR)!, rows = csvOf(s, p).trim().split("\r\n").slice(1);
  for (let i = 0; i < s.n; i += 37) {
    const [block, row, seat, , a, , b] = rows[i].split(","), l = seatLine(s, p, i);
    assert.deepEqual([block, row, seat], [String(s.block[i] + 1), rowName(s.row[i]), String(s.seat[i])]);
    assert.deepEqual([a, b], [p.colors[p.a[i]].hex, p.colors[p.b[i]].hex]);
    assert.deepEqual([l.first.hex, l.second.hex], [a, b]);
  }
});

test("stands: seen from the pitch the logo keeps its shape and its sides", () => {
  for (const size of ALL) {
    const s = standOf(size), p = planOf(s, SQUARE, word(size))!, { u, v } = seen(s), red = p.colors.findIndex((c) => c.hex === RED);
    let w = 0, top = 9, low = -9;
    for (let i = 0; i < s.n; i++) if (p.a[i] === red) { w = Math.max(w, u[i] * 2); top = Math.min(top, v[i]); low = Math.max(low, v[i]); }
    assert.ok(Math.abs(w / (low - top) - 1) < (size === "gym" ? 0.2 : 0.06), `${size}: ${w / (low - top)}`);
    // Rows higher up look narrower, so the picture has to be stretched over more meters of stand there.
    const q = planOf(s, TWO, word(size))!, left = q.colors.findIndex((c) => c.hex === RED);
    for (let i = 0; i < s.n; i++) if (q.a[i] === left) assert.ok(s.x[i] < 0);
  }
});

test("stands: the two pictures can be told from their background", () => {
  const s = standOf("arena"), of = (hex: string) => { const p = planOf(s, logo(() => hex, [hex]), BAR)!; const c = p.cards.find((k) => p.colors[k.a].hex === hex)!, field = p.cards.find((k) => p.colors[k.a].hex !== hex)!; return [contrast(p.colors[c.a].hex, p.colors[field.a].hex), Math.max(...p.cards.map((k) => contrast(p.colors[k.b].hex, hex)))]; };
  for (const hex of ["#FFFFFF", "#000000", "#FFE94A", "#FF6B35", RED, "#808080"]) for (const c of of(hex)) assert.ok(c >= 1.5, `${hex}: ${c}`);
});

test("stands: everyone turns once, the front row first or the seat that was clicked", () => {
  const s = standOf("stadium"), rows = waveOf(s, null), mean = (r: number) => { let n = 0, t = 0; for (let i = 0; i < s.n; i++) if (s.row[i] === r) { n++; t += rows.at[i]; } return t / n; };
  for (let r = 10; r < SIZES.stadium.rows; r += 10) assert.ok(mean(r) > mean(r - 10));
  const from = waveOf(s, 9000);
  assert.ok(from.at[9000] < 0.4);
  for (const w of [rows, from]) for (const t of w.at) assert.ok(t >= 0 && t < w.total);
});

test("stands: words, and a gym too narrow for a long one", () => {
  assert.equal(cleanWord("  café  olé! \u{1F525}#1 and more"), "CAFE OLE! 1 ");
  const gym = standOf("gym");
  assert.ok(planOf(gym, TWO, "ILLINOIS 2"));
  assert.equal(planOf(gym, TWO, "MMMMMMMMMMMM"), null);
  const p = planOf(gym, TWO, "HI")!, on = p.colors.findIndex((c) => c.hex === "#FFFFFF");
  // H and I two seats to a dot: 11 dots and 5.
  assert.equal(p.b.reduce((n, c) => n + Number(c === on), 0), 16 * 4);
});

test("stands: the link brings back the stand, the word and the logo", () => {
  const back = (l: string) => { const u = new URL(l); return readStandsLink(u.search, u.hash); };
  assert.deepEqual(back(standsLink("https://x.y", { size: "gym", word: "GO & WIN!" }, { id: "one" })), { size: "gym", word: "GO & WIN!", kit: "one", packed: null });
  assert.deepEqual(back(standsLink("https://x.y", { size: "arena", word: "HI" }, { packed: "1.ab-_.cd" })), { size: "arena", word: "HI", kit: null, packed: "1.ab-_.cd" });
  assert.deepEqual(readStandsLink("?size=moon&word=%F0%9F%94%A5", ""), { size: "stadium", word: null, kit: null, packed: null });
});
