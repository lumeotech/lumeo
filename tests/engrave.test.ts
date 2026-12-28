import assert from "node:assert/strict";
import { test } from "node:test";
import { along, cleanBig, cleanLine, cleanName, DEEP, diveAt, disclaimer, engraveLink, inksOf, NOTE, noteOf, notePdf, noteSvg, numbersOf, packNumbers, PAPER, RANGES, readEngraveLink, reliefOf, START, unpackNumbers, type Setup } from "../src/lib/engrave.ts";
import { contrast } from "../src/lib/color.ts";
import { markOf, type Mark } from "../src/lib/logo-mark.ts";

/** A logo drawn by a rule on a square picture, x and y from 0 to 1. */
function logo(at: (x: number, y: number) => boolean, side = 300): Mark {
  const rgba = new Uint8ClampedArray(side * side * 4);
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) if (at((x + 0.5) / side, (y + 0.5) / side)) rgba.set([14, 90, 94, 255], (y * side + x) * 4);
  return markOf({ w: side, h: side, rgba }, ["#0E5A5E"]);
}
const ring = (x: number, y: number) => { const r = Math.hypot(x - 0.5, y - 0.5); return r < 0.48 && r > 0.26; }, tee = (x: number, y: number) => y < 0.3 || Math.abs(x - 0.5) < 0.15, steps = (x: number, y: number) => x < Math.ceil(y * 4) / 4;
const setup: Setup = { name: "Oxlune", big: "2027", line: "One of one", colors: ["#0E5A5E", "#A9782A", "#7A1F2B"], ink: 0, side: "front" };

test("engrave: the same logo gives the same numbers, another logo others", () => {
  const all = [ring, tee, steps].map((f) => numbersOf(logo(f)));
  assert.deepEqual(numbersOf(logo(ring)), all[0]);
  assert.deepEqual(numbersOf(logo(ring, 620)), all[0], "read from a larger picture");
  assert.equal(new Set(all.map(packNumbers)).size, 3);
  for (const n of all) for (const [k, [lo, hi]] of Object.entries(RANGES)) assert.ok(n[k as keyof typeof n] >= lo && n[k as keyof typeof n] <= hi, k);
});

test("engrave: the logo's lines swell, stay inside it, and nothing leaves the sheet", () => {
  const mark = logo(ring), relief = reliefOf(mark), n = numbersOf(mark);
  for (const side of ["front", "back"] as const) {
    const note = noteOf(relief, n, { ...setup, side }), cx = side === "front" ? 42 : 112, size = side === "front" ? 40 : 44;
    const swelling = note.strokes.filter((s) => !s.even && s.ink === (side === "front" ? 0 : 1) && s.p.every((v, i) => i % 3 !== 0 || Math.abs(v - cx) < size / 2 + 0.3) && s.p.every((v, i) => i % 3 !== 1 || Math.abs(v - 36) < size / 2 + 0.3));
    assert.ok(swelling.length > 60, `${side}: ${swelling.length} lines`);
    const widths = swelling.flatMap((s) => s.p.filter((_, i) => i % 3 === 2));
    assert.ok(Math.max(...widths) > Math.min(...widths) * 4);
    for (const s of note.strokes) for (let i = 0; i < s.p.length; i += 3) assert.ok(s.p[i] >= 0 && s.p[i] <= NOTE.w && s.p[i + 1] >= 0 && s.p[i + 1] <= NOTE.h && Number.isFinite(s.p[i + 2]));
  }
  // The hole of the ring stays free of engraving.
  const front = noteOf(relief, n, setup);
  assert.ok(front.strokes.filter((s) => !s.even && s.ink === 0 && s.p[0] < 70).every((s) => s.p.every((_, i) => i % 3 || Math.hypot(s.p[i] - 42, s.p[i + 1] - 36) > 0.26 * 40 - 0.2)));
});

test("engrave: the micro text is the name, as text in the SVG and in the PDF, and both say it is not money", () => {
  const mark = logo(tee), note = noteOf(reliefOf(mark), numbersOf(mark), setup), svg = noteSvg(note, "a <note>"), pdf = new TextDecoder("latin1").decode(notePdf([note, note]));
  assert.ok(note.micro.length >= 2 && note.micro.every((m) => /^[A-Z ]*OXLUNE OXLUNE/.test(m.text) && Math.abs(m.w - 52) < 0.01));
  assert.match(svg, /<text [^>]*>OXLUNE OXLUNE/);
  assert.match(svg, /width="160mm" height="72mm"/);
  assert.ok(svg.includes("a &#60;note&#62;") && !/NaN|undefined|Infinity/.test(svg + pdf));
  assert.match(pdf, /\/MediaBox \[0 0 453\.54 204\.09\]/);
  assert.ok(pdf.includes("(OXLUNE OXLUNE"));
  assert.equal(disclaimer("Oxlune"), "Not money. A keepsake from Oxlune.");
});

test("engrave: money's own signs and words stay out, and any name prints", () => {
  assert.equal(cleanBig("$100"), "100");
  assert.equal(cleanBig("5€ USD"), "5 ");
  assert.equal(cleanBig("20270101"), "202701");
  assert.equal(cleanLine("This is Legal Tender for £5"), "This is  for 5");
  assert.equal(cleanName("Lumeo sample"), "Lumeo");
  assert.equal(cleanName("Café"), "Cafe");
  assert.equal(cleanName("月光"), "Our brand");
  const mark = logo(steps), r = reliefOf(mark), n = numbersOf(mark);
  for (const s of [{ big: "", line: "" }, { big: "No. 7", line: "x".repeat(34), name: "A" }]) assert.ok(noteOf(r, n, { ...setup, ...s }).strokes.length > 100);
});

test("engrave: every ink prints on the paper, whatever the kit's colors", () => {
  for (const kit of [["#FFFFFF", "#FFF700", "#FAFAFA"], ["#000000"], [], ["#0B0A0A", "#FF6B35", "#F4F1EA"]]) for (const c of inksOf(kit)) assert.ok(contrast(c, PAPER) >= 4.5, c);
});

test("engrave: the dive only goes closer, and ends on the micro text", () => {
  const mark = logo(ring), note = noteOf(reliefOf(mark), numbersOf(mark), setup);
  let was = 0;
  for (let i = 0; i <= 200; i++) { const v = diveAt(note, i / 200); assert.ok(v.zoom >= was - 1e-9); was = v.zoom; }
  const end = diveAt(note, 1), m = note.micro[1];
  assert.ok(Math.abs(end.zoom - DEEP) < 1e-6 && Math.abs(end.y - m.y) < 0.3 && end.x > m.x && end.x < m.x + 5);
  assert.deepEqual(along([[0, 1], [1, 2], [2, 2]], 1.5), [2]);
});

test("engrave: the link brings back the words, the ink, the side and the numbers", () => {
  const n = numbersOf(logo(ring)), read = (l: string) => { const u = new URL(l); return readEngraveLink(u.search, u.hash); }, s = { name: "Ox & Lune", big: "No. 7", line: "Seven years & counting", ink: 1, side: "back" as const };
  assert.deepEqual(read(engraveLink("https://x.y", s, n, { id: "one" })), { ...s, kit: "one", packed: null, numbers: n });
  assert.deepEqual(read(engraveLink("https://x.y", s, n, { packed: "1.ab-_.cd" })), { ...s, kit: null, packed: "1.ab-_.cd", numbers: n });
  assert.equal(unpackNumbers("1-2-3"), null);
  assert.equal(unpackNumbers(packNumbers({ ...n, petals: 999 })), null);
  assert.deepEqual({ ...readEngraveLink("", "") }, { ...START, kit: null, packed: null, numbers: null });
});
