import assert from "node:assert/strict";
import { test } from "node:test";
import { APART, clock, COUNTS, cut, cutSvg, decode, drop, encode, growth, LONG, lookOf, move, neighbours, outline, printPdf, shuffle, solved, start, WAIST, type Puzzle } from "../src/lib/jigsaw.ts";
import { contrast } from "../src/lib/color.ts";
import { markOf } from "../src/lib/logo-mark.ts";
import { area } from "../src/lib/morph.ts";

/** Two arches side by side, with one thin stroke under them. */
const S = 300, rgba = new Uint8ClampedArray(S * S * 4);
for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
  const arch = (cx: number) => { const d = Math.hypot(x - cx, Math.min(0, y - 130)); return d < 74 && d > 30 && y < 240; }, i = (y * S + x) * 4;
  if (arch(75)) rgba.set([255, 60, 30, 255], i); else if (arch(225)) rgba.set([0, 85, 63, 255], i); else if (y > 262 && y < 272) rgba.set([255, 60, 30, 255], i);
}
const mark = markOf({ w: S, h: S, rgba }, ["#FF3C1E", "#00553F"]), all = COUNTS.map((n) => cut(mark, n, 5));
const inside = (l: [number, number][], x: number, y: number) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const [a, b] = l[i], [d, e] = l[j]; if (b > y !== e > y && x < ((d - a) * (y - b)) / (e - b) + a) c = !c; } return c; };
const loops = (p: Puzzle) => p.pieces.map((_, i) => outline(p, i).map((q) => q.at));

test("the pieces cover the picture, with no gap and nothing twice", () => {
  for (const p of all) {
    const l = loops(p), sum = l.reduce((s, q) => s + area(q), 0);
    assert.ok(Math.abs(sum - p.cols * p.rows) < 1e-6, `${p.count}: ${sum}`);
    for (let k = 0; k < 1500; k++) { const x = ((k * 0.754878) % 1) * p.cols, y = ((k * 0.56984) % 1) * p.rows; assert.equal(l.filter((q) => inside(q, x, y)).length, 1, `${p.count} at ${x} ${y}`); }
  }
});

test("an edge is one curve for its two pieces, and like no other edge", () => {
  for (const p of all) {
    const inner = p.edges.filter((e) => e.a >= 0 && e.b >= 0);
    assert.equal(inner.length, (p.cols - 1) * p.rows + p.cols * (p.rows - 1));
    p.edges.forEach((e, k) => assert.equal(p.pieces.filter((q) => q.sides.some((s) => s.edge === k)).length, (e.a >= 0 ? 1 : 0) + (e.b >= 0 ? 1 : 0)));
    const unit = inner.map(({ flat }) => { const [x0, y0] = flat[0], [x1, y1] = flat.at(-1)!, dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy; return flat.map(([x, y]) => [((x - x0) * dx + (y - y0) * dy) / l, ((y - y0) * dx - (x - x0) * dy) / l]); });
    for (let i = 0; i < unit.length; i++) for (let j = 0; j < i; j++) {
      const n = unit[i].length, most = (f: (k: number) => number[]) => Math.max(...unit[i].map(([x, y], k) => { const [u, v] = f(k); return Math.hypot(x - u, y - v); }));
      assert.ok(most((k) => unit[j][k]) >= APART && most((k) => { const [u, v] = unit[j][n - 1 - k]; return [1 - u, -v]; }) >= APART, `${p.count}: ${i} and ${j}`);
    }
  }
});

test("a knob locks: its neck is narrower than its head, and keeps clear of the next one", () => {
  for (const p of all) for (let i = 0; i < p.count; i++) {
    const sides = p.pieces[i].sides.map((s) => p.edges[s.edge]).filter((e) => e.curve.length > 2);
    for (const e of sides) {
      const [n1, h1, h2, n2] = [e.curve[3], e.flat[21], e.flat[21], e.curve[6]], neck = Math.hypot(n1[0] - n2[0], n1[1] - n2[1]), head = Math.max(...e.flat.slice(15, 28).flatMap((a) => e.flat.slice(15, 28).map((b) => { const dx = (n2[0] - n1[0]) / neck, dy = (n2[1] - n1[1]) / neck; return (b[0] - a[0]) * dx + (b[1] - a[1]) * dy; })));
      assert.ok(h1 && h2 && head > neck * 1.12, `${head} ${neck}`);
      for (const o of sides) if (o !== e) for (const a of e.flat) if ([e.flat[0], e.flat.at(-1)!].every((c) => Math.hypot(a[0] - c[0], a[1] - c[1]) >= 0.17)) for (const b of o.flat) assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) >= WAIST - 1e-9);
    }
  }
});

test("a shuffle never starts solved, repeats for its seed and keeps everything on the table", () => {
  for (const p of all) for (let seed = 0; seed < 30; seed++) {
    const table = { w: p.cols * 1.7, h: p.rows * 1.8 }, at = shuffle(p, seed, table);
    assert.deepEqual(at, shuffle(p, seed, table));
    for (let i = 0; i < p.count; i++) { const s = start(at); assert.deepEqual(drop(p, s, i), []); }
    for (let i = 0; i < p.count; i++) assert.ok(Math.abs(at[i * 2] + p.pieces[i].col + 0.5 - p.cols / 2) <= table.w / 2 && Math.abs(at[i * 2 + 1] + p.pieces[i].row + 0.5 - p.rows / 2) <= table.h / 2);
  }
});

test("a piece snaps when it is close, not when it is far, and joined pieces move as one", () => {
  const p = all[1], s = start(shuffle(p, 3, { w: 11, h: 8 })), [, right] = neighbours(p, 0), to = (i: number, j: number, off: number) => move(s, i, s.at[j * 2] - s.at[i * 2] + off, s.at[j * 2 + 1] - s.at[i * 2 + 1]);
  to(0, right, 0.3); assert.deepEqual(drop(p, s, 0), []);
  to(0, right, 0.12); assert.deepEqual(drop(p, s, 0), [right]);
  assert.equal(s.at[0], s.at[right * 2]);
  move(s, right, 2, 1); assert.equal(s.at[0], s.at[right * 2]); assert.equal(solved(s), false);
  for (const i of growth(p, 9)) { if (s.group[i] !== s.group[0]) { to(i, 0, 0.1); drop(p, s, i); } }
  for (let i = 0; i < p.count; i++) if (s.group[i] !== s.group[0]) { to(i, 0, 0.1); drop(p, s, i); }
  assert.ok(solved(s));
});

test("a link brings the puzzle back, and a broken one is refused", () => {
  const one = { message: "Out Friday. 100% & more", count: 48 as const, seed: 4242, kit: "aurora", packed: null };
  assert.deepEqual(decode("#" + encode(one)), one);
  for (const message of ["Mint opens Friday", "Terça às 9, 大家好 🎉", "x"]) assert.equal(decode(encode({ ...one, message }))!.message, message);
  assert.equal(decode(encode({ ...one, message: "a\u202eb\n" + "x".repeat(400) }))!.message.length, 140);
  const good = encode(one), m = new URLSearchParams(good).get("m")!;
  for (const bad of ["", "#", good.replace("n=48", "n=13"), good.replace(m, ""), good.replace(m, "hi"), good.replace("s=4242", "s=-1"), good.replace("s=4242", "s=4243"), good.replace("&k=aurora", ""), good.replace("aurora", "<b>"), good.replace("k=aurora", "g=" + "x".repeat(7000))]) assert.equal(decode(bad), null, bad);
  // Cut short anywhere, it is noticed.
  for (let n = 1; n < good.length; n++) assert.equal(decode(good.slice(0, n)), null, good.slice(0, n));
});

test("the message cannot be read in the link", () => {
  for (const seed of [0, 1, 4242, 0xffffffff]) {
    const message = "Mint opens Friday at noon", link = encode({ message, count: 24, seed, kit: "aurora", packed: null }), raw = Buffer.from(new URLSearchParams(link).get("m")!, "base64url").toString("latin1");
    for (const word of message.split(" ")) for (const s of [link, decodeURIComponent(link), raw]) assert.ok(!s.toLowerCase().includes(word.toLowerCase()) || word.length < 3, `${word} in ${s}`);
  }
});

test("the cutting file has every cut once in millimetres, and the print file is a sound PDF of two sheets", () => {
  for (const p of all) {
    const svg = cutSvg(p, "A <b> name");
    assert.equal(svg.match(/<path /g)!.length, 1 + p.edges.filter((e) => e.a >= 0 && e.b >= 0).length);
    assert.ok(svg.includes(`width="${LONG}mm"`) && !svg.includes("<b>"));
    const jpeg = new Uint8Array([255, 216, 255, 217]), pdf = Buffer.from(printPdf(p, [{ jpeg, w: 1, h: 1 }, { jpeg, w: 1, h: 1 }], { w: 215.9, h: 279.4 })).toString("latin1");
    const xref = Number(pdf.match(/startxref\n(\d+)/)![1]); assert.ok(pdf.slice(xref).startsWith("xref"));
    [...pdf.slice(xref).matchAll(/(\d{10}) 00000 n/g)].forEach((m, i) => assert.ok(pdf.slice(Number(m[1])).startsWith(`${i + 1} 0 obj`)));
    for (const m of pdf.matchAll(/\/Length (\d+) >>\nstream\n/g)) assert.ok(pdf.slice(m.index + m[0].length + Number(m[1])).startsWith("\nendstream"));
  }
});

test("the message can be read and the logo stands out, whatever the colors", () => {
  for (const colors of [["#FF3C1E", "#00553F"], ["#FFFFFF"], ["#000000"], ["#FFC700", "#FFFFFF"], ["#7B3FE4", "#FF6B35", "#FFB627"], ["#808080"]]) {
    const l = lookOf(colors, 4);
    assert.ok(contrast(l.back, l.ink) >= 4.5, `${colors}: ${l.back} ${l.ink}`);
    for (const c of colors) assert.ok(contrast(c, l.rings[0]) >= 1.15, `${colors}: ${c} on ${l.rings[0]}`);
  }
  assert.equal(clock(161000), "2:41"); assert.equal(clock(3723000), "1:02:03");
});
