import assert from "node:assert/strict";
import test from "node:test";
import { outlineField } from "../src/lib/cast.ts";
import { checkCard, cutLines, dashOf, dressOf, frontOf, MARGIN, onSheet, PAGE, place, popUp, popupLink, readPopupLink, shapeOf, type PopUp } from "../src/lib/popup.ts";
import { cardPdf, cardSvg, PAPERS } from "../src/lib/popup-files.ts";

/** A logo drawn by a rule on a 300 x 300 picture, trimmed to what it covers the way the page hands it over. */
function draw(inside: (x: number, y: number) => boolean) {
  const n = 300;
  let x0 = n, y0 = n, x1 = 0, y1 = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (inside(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inside(x + x0, y + y0)) rgba[(y * w + x) * 4 + 3] = 255;
  return shapeOf({ w, h, rgba });
}
const LOGOS = {
  ring: draw((x, y) => { const d = Math.hypot(x - 150, y - 150); return d < 130 && d > 60; }),
  letter: draw((x, y) => (x > 60 && x < 110 && y > 20) || (x >= 110 && x < 230 && y > 20 && y < 70) || (x >= 110 && x < 190 && y > 130 && y < 175)),
  dotted: draw((x, y) => Math.hypot(x - 150, y - 50) < 38 || (Math.abs(x - 150) < 34 && y > 110)),
  rays: draw((x, y) => { const d = Math.hypot(x - 150, y - 150), a = (((Math.atan2(y - 150, x - 150) / Math.PI) * 6) % 1 + 1) % 1; return d > 50 && d < 140 && Math.abs(a - 0.5) < 0.2; }),
};
const cards = Object.entries(LOGOS).flatMap(([name, s]) => (name === "ring" ? [3, 4, 5] : [4]).map((n): [string, PopUp] => [`${name} in ${n} layers`, popUp(frontOf(s, 3), n)!]));

test("every piece hangs on both folds, and nothing sticks out of the shut card", () => {
  for (const [name, c] of cards) {
    const { hanging, past } = checkCard(c);
    assert.equal(hanging, 0, name);
    assert.ok(past <= -MARGIN, `${name}: ${past}`);
  }
});

test("paper is used once: no spot of the sheet belongs to two pages", () => {
  for (const [name, c] of cards) {
    const used = new Uint8Array(c.w * c.h * 2);
    const take = (d: Float32Array, row: (j: number) => number) => { for (let j = 0; j < c.h; j++) for (let i = 0; i < c.w; i++) if (d[j * c.w + i] < 0) used[row(j) * c.w + i]++; };
    c.layers.forEach((l) => take(l.paper, (j) => j + c.h - Math.round(l.depth * c.p)));
    take(c.back, (j) => j + c.h); take(c.floor, (j) => c.h - 1 - j);
    assert.ok(used.every((n) => n < 2), name);
  }
});

test("it lies flat shut and as a sheet, and no length changes while it folds", () => {
  for (const [, c] of cards) for (const { depth } of c.layers) for (const s of [0, 20, 63]) {
    assert.ok(Math.abs(place(depth, s, 0)[0]) < 1e-9 && Math.abs(place(depth, s, 180)[0]) < 1e-9);
    assert.ok(Math.abs(place(depth, s, 180)[1] + onSheet(depth, s)) < 1e-9);
  }
  const far = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  for (const [, c] of cards) for (const st of c.straps) for (let deg = 0; deg <= 180; deg += 7.5) {
    assert.ok(Math.abs(far(place(st.from, st.at, deg), place(st.to, st.at, deg)) - (st.from - st.to)) < 1e-9);
    assert.ok(Math.abs(far(place(st.from, 0, deg), place(st.from, st.at, deg)) - st.at) < 1e-9);
  }
});

test("a loose dot gets a bridge, a logo of many parts a plate", () => {
  assert.ok(popUp(frontOf(LOGOS.dotted, 3), 4)!.bridges > 0);
  const rays = popUp(frontOf(LOGOS.rays, 3), 4)!;
  assert.ok(rays.logo.plate && rays.bridges === 0);
  assert.equal(popUp(frontOf(shapeOf({ w: 40, h: 40, rgba: new Uint8ClampedArray(6400) }), 3), 4), null);
});

test("a craft knife can follow it: no strip or gap is narrower than 2 mm, no strap than 7", () => {
  // Thin lines round a square, with a slit of a hair in its middle block: 0.35 mm is one pixel here.
  const hair = draw((x, y) => (Math.max(Math.abs(x - 150), Math.abs(y - 150)) < 130 && Math.max(Math.abs(x - 150), Math.abs(y - 150)) > 127) || (Math.abs(x - 150) < 50 && Math.abs(y - 150) < 50 && Math.abs(x - 150) > 1) || (Math.abs(x - 150) < 2 && y > 190 && y < 280)), front = frontOf(hair, 4)!;
  assert.ok(front.bolder);
  for (const [name, c] of [["hair", popUp(front, 5)!] as [string, PopUp], ...cards]) {
    const n = 1080, q = 4, line = new Uint8Array(n * n), dot = ([x, v]: [number, number]) => { line[Math.round((PAGE.h - v) * q + 30) * n + Math.round((x + PAGE.w / 2) * q + 180)] = 1; };
    for (const l of cutLines(c)) for (let i = 1; i < l.length; i++) for (let k = 0; k <= 400; k++) dot([l[i - 1][0] + ((l[i][0] - l[i - 1][0]) * k) / 400, l[i - 1][1] + ((l[i][1] - l[i - 1][1]) * k) / 400]);
    // Where a round of 2 mm does not fit and none that fits is near, the paper (or the hole) is too thin. A corner is always near one.
    const r = 0.88, room = outlineField(line, n), core = outlineField(Uint8Array.from(room, (d) => (d * n) / q >= r ? 1 : 0), n);
    let thin = 0; for (let i = 0; i < n * n; i++) if ((room[i] * n) / q > 0.2 && (core[i] * n) / q > r * 2.6) thin++;
    assert.ok(thin / q / q < 1, `${name}: ${thin / q / q} square mm`);
    assert.ok(Math.min(...c.straps.map((s) => s.x1 - s.x0)) >= 7, name);
  }
});

test("every strap folds away in front and toward you behind; all other folds go toward you", () => {
  for (const [name, c] of cards) {
    const out = c.folds.filter((f) => f.kind === "mountain");
    assert.equal(out.length, c.straps.length, name);
    for (const s of c.straps) { assert.ok(out.some((f) => f.v === s.at - s.from && f.x0 === s.x0)); assert.ok(c.folds.some((f) => f.kind === "valley" && f.v === s.at - s.to && f.x0 === s.x0)); }
  }
  for (const len of [7, 10, 22, 30]) for (const kind of ["valley", "mountain"] as const) { const d = dashOf(kind, len), turn = d.reduce((a, b) => a + b, 0), over = (len - d[0]) / turn; assert.ok(Math.abs(over - Math.round(over)) < 1e-9 && d[0] < 4.5, `${kind} ${len}`); }
});

test("the lines to cut stay on the sheet and off the folds", () => {
  for (const [name, c] of cards) for (const run of cutLines(c)) {
    assert.ok(run.length > 1);
    for (const [x, v] of run) assert.ok(Math.abs(x) < PAGE.w / 2 && Math.abs(v) < PAGE.h, name);
    const [a, b] = run;
    if (run.length === 2 && Math.abs(a[1] - b[1]) < 0.01) assert.ok(!c.folds.some((f) => Math.abs(f.v - a[1]) < 0.05 && a[0] > f.x0 && b[0] < f.x1), name);
  }
});

test("the files are true size and tell the folds apart", () => {
  const c = popUp(frontOf(LOGOS.letter, 3), 4)!, svg = cardSvg(c, 'A <b> & "c"');
  assert.match(svg, /width="178mm" height="254mm"/);
  assert.match(svg, /<title>A b  c pop-up card/);
  assert.equal(svg.match(/id="(cut|valley-fold|mountain-fold)"/g)!.length, 3);
  for (const id of ["letter", "a4"] as const) {
    assert.ok(PAPERS[id].w > PAGE.w && PAPERS[id].h > PAGE.h * 2 + 15);
    const pdf = new TextDecoder().decode(cardPdf(c, { title: "Letter", paper: id, dress: dressOf(["#FF0000", "#0000FF"], ["#FF0000"], false, 4, "cream"), img: null }));
    assert.equal(pdf.match(/MediaBox \[0 0 ([\d. ]+)\]/)![1], { letter: "612 792", a4: "595.28 841.89" }[id]);
    // A mm on the sheet is a mm on paper: both scales together, to a thousandth.
    const [page, sheet] = [pdf.match(/q ([\d.]+) 0 0 -/)!, pdf.match(/\n([\d.]+) 0 0 [\d.]+ 0 0 cm/)!];
    assert.ok(Math.abs(Number(page[1]) * Number(sheet[1]) - 72 / 25.4) < 1e-3);
    assert.ok(pdf.startsWith("%PDF") && pdf.includes("/Count 3") && !/NaN|undefined|Infinity/.test(pdf));
  }
});

test("a share link comes back as it went out", () => {
  const s = { layers: 5, paper: "tint" } as const, a = new URL(popupLink("https://x.y", s, { id: "lumeo" })), b = new URL(popupLink("https://x.y", s, { packed: "abc123" }));
  assert.deepEqual(readPopupLink(a.search, a.hash), { ...s, kit: "lumeo", packed: null });
  assert.deepEqual(readPopupLink(b.search, b.hash), { ...s, kit: null, packed: "abc123" });
  assert.deepEqual(readPopupLink("?layers=99&paper=gold", ""), { layers: 4, paper: "cream", kit: null, packed: null });
});
