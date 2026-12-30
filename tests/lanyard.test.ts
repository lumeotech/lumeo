import assert from "node:assert/strict";
import test from "node:test";
import { lanyardLink, lanyardPdf, CARD, crisp, flick, fit, hang, inksOf, LAYOUTS, loop, plan, poseOf, readLanyardLink, spin, step, still, stretch, toss, type Hand, type Measure } from "../src/lib/lanyard.ts";
import { contrast } from "../src/lib/color.ts";

/** A grab at the card's lower edge, dragged far out of reach and let go. */
function thrown(steps: number) {
  const s = hang(9); let worst = 0;
  for (let i = 0; i < steps; i++) { const h: Hand | null = i < 40 ? { at: [1.2, -2, 0], to: [i * 0.9, -14 + i * 0.6, i * 0.3] } : null; step([s], [h]); worst = Math.max(worst, stretch(s)); }
  return { s, worst };
}
test("the strap never stretches past its limit, not even in a hand that pulls", () => {
  assert.ok(thrown(300).worst < 1.02, `${thrown(300).worst}`);
  const s = hang(9); flick(s, [300, 500, 200], 60);
  for (let i = 0; i < 400; i++) { step([s]); assert.ok(stretch(s) < 1.02, `${i} ${stretch(s)}`); assert.ok(s.c.every(Number.isFinite)); }
});
test("the same throw gives the same swing", () => assert.deepEqual(poseOf(thrown(200).s), poseOf(thrown(200).s)));
test("it comes to rest with its front to the viewer", () => {
  for (const turn of [0, 25, -60]) {
    const s = hang(9); flick(s, [120, 60, 80], turn); let n = 0;
    while (!still(s) && n < 60 * 40) { step([s]); n++; }
    assert.ok(n < 60 * 40, `turn ${turn} never rests`);
    assert.ok(spin(s.q, [0, 0, 1])[2] > 0.99 && Math.abs(s.c[0]) < 0.3, `turn ${turn}`);
  }
});
test("a throw shows the back on its way", () => { const s = hang(9); flick(s, [60, 0, 40], 20); let least = 1; for (let i = 0; i < 90; i++) { step([s]); least = Math.min(least, spin(s.q, [0, 0, 1])[2]); } assert.ok(least < -0.9, `${least}`); });
test("a throw by hand turns it all the way round, setting it down does not", () => {
  const pulled = (speed: number) => { const s = hang(8), y = s.c[1] - 1; for (let i = 0; i < 24; i++) step([s], [{ at: [0.4, -1, 0], to: [0.4 + (i * speed) / 60, y, 0.8] }]); toss(s, [speed, 0]); let least = 1; for (let i = 0; i < 120; i++) { step([s]); least = Math.min(least, spin(s.q, [0, 0, 1])[2]); assert.ok(stretch(s) < 1.02); } return least; };
  for (const v of [16, -16, 40]) assert.ok(pulled(v) < -0.9, `${v}: ${pulled(v)}`);
  assert.ok(pulled(2) > 0.8, `${pulled(2)}`);
});
test("badges that hang side by side push each other apart", () => {
  const two = [hang(9), hang(9, [CARD.w + 0.2, 0, 0])]; flick(two[0], [70, 0, 0]); let far = 0;
  for (let i = 0; i < 60; i++) { step(two); far = Math.max(far, two[1].c[0] - CARD.w - 0.2); }
  assert.ok(far > 0.8, `the second moved ${far}`);
});
test("the loop closes", () => { const l = loop([[0, 0, 0], [4, 0, 0]], 9, 180); for (const n of [0, 1]) assert.ok(Math.hypot(...l.at(-1)![n].c.map((v, i) => v - l[0][n].c[i])) < 0.05); });

// Letters a little wider than Archivo's, accents and descenders in some.
const measure: Measure = (t, w) => ({ w: [...t].reduce((a, c) => a + (/[MW@\u3000-\u9fff]/.test(c) ? 1 : 0.62), 0) * (w / 100), up: /[^\x20-\x7e]/.test(t) ? 0.92 : 0.72, down: /[gjpqy]/.test(t) ? 0.21 : 0.01 });
test("every text stays in its box", () => {
  for (const layout of LAYOUTS) for (const name of ["Al", "Rio", "Zoë", "Maximiliana Konstantinopoulou", "山田太郎の長い長い長い長い名前です", "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW", "Åsa g"]) {
    const p = plan({ layout, role: "Runs the community chat", mark: "No. 27", foil: true }, name, measure);
    for (const k of ["name", "role", "mark"] as const) {
      const f = p[k]!, b = p.boxes[k];
      for (const l of f.lines) { const m = measure(l.text, f.width); assert.ok(l.x >= b.x - 1e-6 && l.x + m.w * f.size <= b.x + b.w + 1e-6 && l.y - m.up * f.size >= b.y - 1e-6 && l.y + m.down * f.size <= b.y + b.h + 1e-6, `${layout} ${k} ${name}`); }
      if (!p.turn) assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= CARD.w && b.y + b.h <= CARD.h);
    }
    assert.equal(p.name!.lines.map((l) => l.text).join("").replaceAll(" ", ""), name.replaceAll(" ", ""));
  }
  assert.equal(fit("", { x: 0, y: 0, w: 1, h: 1 }, measure), null);
});
test("words read on their colors, for any brand", () => {
  for (const c of [["#FF3B1F", "#FFF1DC", "#1A1230"], ["#777777"], ["#0B0A0A", "#FF6B35", "#F4F1EA"], ["#FFFF00", "#FFFFFF"]]) for (const logo of [[], ["#FF3B1F"], ["#FFFFFF", "#000000"]]) { const i = inksOf(c, logo); assert.ok(contrast(i.onGround, i.ground) >= 4.5 && contrast(i.onPanel, i.panel) >= 4.5, JSON.stringify([c, logo, i])); assert.notEqual(i.ground, i.panel); }
});
test("the link brings the design back and never a name", () => {
  const d = { layout: "sideways" as const, role: "Mods & more", mark: "#27", foil: false }, u = new URL(lanyardLink("https://x.y", d, { id: "lumeo" }));
  assert.deepEqual(readLanyardLink(u.search, u.hash), { kit: "lumeo", packed: null, made: true, design: d });
  const p = new URL(lanyardLink("https://x.y", d, { packed: "abc_-1" })); assert.equal(readLanyardLink(p.search, p.hash).packed, "abc_-1");
  assert.equal(readLanyardLink("?l=junk&r=" + "x".repeat(99), "").design.role.length, 28); assert.equal(readLanyardLink("", "").made, false);
});
test("the PDF has a page for each picture and every object where its table says", () => {
  const b = lanyardPdf([1, 2].map(() => ({ jpeg: new Uint8Array([255, 216, 255, 217]), w: 10, h: 16 }))), t = Buffer.from(b).toString("latin1"), at = +t.split("startxref\n")[1].split("\n")[0];
  assert.equal(t.slice(at, at + 4), "xref"); assert.match(t, /\/Count 2/);
  t.slice(at).split("\n").slice(3, 11).forEach((l, i) => assert.ok(t.slice(+l.slice(0, 10)).startsWith(`${i + 1} 0 obj`), l));
});
test("a small logo is drawn again with clean edges and its own colors", () => {
  // A disc of 40 pixels with a soft rim, red on the left and blue on the right.
  const w = 48, rgba = new Uint8ClampedArray(w * w * 4); for (let i = 0; i < w * w; i++) { const x = i % w, y = (i / w) | 0; rgba.set([...(x < 24 ? [220, 30, 30] : [30, 60, 220]), Math.max(0, Math.min(1, 20.5 - Math.hypot(x - 23.5, y - 23.5))) * 255], i * 4); }
  const big = crisp({ w, h: w, rgba }, 480), at = (x: number, y: number) => [...big.rgba.slice((y * 480 + x) * 4, (y * 480 + x) * 4 + 4)]; let off = 0, soft = 0, ink = 0;
  for (let i = 0; i < 480 * 480; i++) { const a = big.rgba[i * 4 + 3], d = Math.hypot((i % 480) - 239.5, ((i / 480) | 0) - 239.5); if (a >= 128) ink++; if (a > 8 && a < 247) soft++; if ((a >= 128) !== d < 200) off = Math.max(off, Math.abs(d - 200)); }
  assert.ok(off < 3, `edge off by ${off}`); assert.ok(soft < ink * 0.05); assert.deepEqual(at(200, 240), [220, 30, 30, 255]); assert.deepEqual(at(280, 240), [30, 60, 220, 255]);
});
