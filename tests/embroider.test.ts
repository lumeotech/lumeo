import assert from "node:assert/strict";
import { test } from "node:test";
import { dst, embroider, embroiderLink, fitSize, logoColors, pickThreads, readEmbroiderLink, SIZE, type Img } from "../src/lib/embroider.ts";

const PALETTE = ["#16161B", "#FF6B35", "#F4F1EA", "#3B82F6"];

/** A test logo: an orange disc, and a dark bar with a light bar inside it (a hole in the dark), on nothing. */
function logo(w = 240, h = 132): Img {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, d = Math.hypot(x - 60, y - 66);
    let c: number[] | null = null;
    if (d < 50) c = [255, 107, 53];
    else if (d < 51) c = [200, 120, 90]; // an anti-aliased rim
    if (x >= 130 && x < 230 && y >= 30 && y < 100) c = x >= 150 && x < 210 && y >= 55 && y < 75 ? [244, 241, 234] : [22, 22, 27];
    if (c) { rgba.set(c, i); rgba[i + 3] = 255; }
  }
  return { w, h, rgba };
}

/** A small DST reader, written from the format and not from the writer: header fields, and every record decoded. */
function readDst(file: Uint8Array) {
  const head = new TextDecoder("latin1").decode(file.slice(0, 512)), field = (k: string) => new RegExp(`${k.replace("+", "\\+")}:\\s*([+-]?)\\s*(\\d+)`).exec(head)!;
  const num = (k: string) => { const m = field(k); return (m[1] === "-" ? -1 : 1) * Number(m[2]); };
  const recs: { dx: number; dy: number; kind: "stitch" | "jump" | "color" | "end" }[] = [];
  for (let i = 512; i + 2 < file.length; i += 3) {
    const [b0, b1, b2] = file.slice(i, i + 3);
    if (b2 === 0xf3) { recs.push({ dx: 0, dy: 0, kind: "end" }); break; }
    const v = (b: number, m: number) => (b & m ? 1 : 0);
    const dx = v(b0, 1) - v(b0, 2) + 9 * (v(b0, 4) - v(b0, 8)) + 3 * (v(b1, 1) - v(b1, 2)) + 27 * (v(b1, 4) - v(b1, 8)) + 81 * (v(b2, 4) - v(b2, 8));
    const dy = v(b0, 0x80) - v(b0, 0x40) + 9 * (v(b0, 0x20) - v(b0, 0x10)) + 3 * (v(b1, 0x80) - v(b1, 0x40)) + 27 * (v(b1, 0x20) - v(b1, 0x10)) + 81 * (v(b2, 0x20) - v(b2, 0x10));
    recs.push({ dx, dy, kind: (b2 & 0xc0) === 0xc0 ? "color" : b2 & 0x80 ? "jump" : "stitch" });
  }
  let x = 0, y = 0, x0 = 0, x1 = 0, y0 = 0, y1 = 0;
  const stitches: [number, number][] = [];
  for (const r of recs) {
    x += r.dx; y += r.dy;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    if (r.kind === "stitch") stitches.push([x, -y]); // DST y runs up
  }
  return { head, num, recs, stitches, box: { x0, x1, y0, y1 }, end: [x, y] };
}

test("embroider: threads come from the palette, at most four, and an anti-aliased rim is no thread of its own", () => {
  const d = embroider(logo(), [...PALETTE, "#C8785A"], "cap")!;
  assert.deepEqual([...d.threads].sort(), ["#16161B", "#F4F1EA", "#FF6B35"]);
  assert.ok(pickThreads(logo(), ["#000000", "#111111", "#222222", "#333333", "#FF0000", "#00FF00"]).threads.length <= 4);
  const own = logoColors(logo(), 3);
  assert.equal(own.length, 3);
  assert.match(own[0], /^#F[C-F]6[8-F]3[0-F]$/); // the disc, the commonest color
});

for (const size of ["cap", "chest", "patch"] as const) {
  test(`embroider ${size}: the DST reads back to the same stitches, and its header tells the truth`, () => {
    const d = embroider(logo(), PALETTE, size, "#16161B")!;
    assert.ok(d);
    const file = dst(d, "Test brand"), r = readDst(file);
    assert.equal(file.length, 512 + r.recs.length * 3);
    assert.equal(file[r.head.indexOf("\x1a")], 0x1a);
    assert.equal(r.recs[r.recs.length - 1].kind, "end");
    assert.deepEqual([...file.slice(-3)], [0, 0, 0xf3]);
    // Every needle point within 0.1 mm of where it was planned.
    const planned = d.ops.filter((o) => o.cmd === "stitch").map((o) => [o.x, o.y]);
    assert.equal(r.stitches.length, planned.length);
    r.stitches.forEach(([x, y], i) => assert.ok(Math.abs(x - planned[i][0]) <= 1 && Math.abs(y - planned[i][1]) <= 1, `stitch ${i}`));
    // Header counts and extents.
    assert.match(r.head, /^LA:Test brand {6}\r/);
    assert.equal(r.num("ST"), r.recs.length - 1);
    assert.equal(r.num("CO"), d.threads.length - 1);
    assert.equal(r.recs.filter((x) => x.kind === "color").length, d.threads.length - 1);
    assert.deepEqual([r.num("+X"), r.num("-X"), r.num("+Y"), r.num("-Y")], [r.box.x1, -r.box.x0, r.box.y1, -r.box.y0]);
    assert.deepEqual([r.num("AX"), r.num("AY")], r.end);
    // No record moves more than 12.1 mm, and stitches stay short.
    assert.ok(r.recs.every((x) => Math.abs(x.dx) <= 121 && Math.abs(x.dy) <= 121));
    let prev: { x: number; y: number; cmd: string } | null = null;
    for (const o of d.ops) { if (o.cmd === "stitch" && prev?.cmd === "stitch") assert.ok(Math.hypot(o.x - prev.x, o.y - prev.y) <= 50, "a stitch over 5 mm"); if (o.cmd !== "trim") prev = o; }
    // Inside the size, a sane count, and trims between parts.
    const s = SIZE[size];
    assert.ok(r.box.x1 - r.box.x0 <= s.w * 10 + 10 && r.box.y1 - r.box.y0 <= s.h * 10 + 10, "inside the size");
    assert.ok(d.stitches > 1500 && d.stitches < 15000, `${d.stitches} stitches`);
    assert.ok(d.ops.filter((o) => o.cmd === "trim").length >= d.threads.length);
    // A new thread starts with a jump to its own part, never with stitches where the last thread stopped.
    d.ops.forEach((o, i) => { if (o.cmd === "color") assert.equal(d.ops[i + 1]?.cmd, "jump"); });
  });
}

test("embroider: the cap fits 100 × 55 mm, the patch's logo sits inside its border", () => {
  const cap = fitSize(240, 132, "cap");
  assert.ok(Math.abs(cap.w - 100) < 1e-9 && cap.h <= 55);
  const patch = fitSize(240, 132, "patch");
  assert.ok(Math.hypot(patch.w, patch.h) <= 75 - 6 + 1e-9);
  assert.equal(embroider({ w: 4, h: 4, rgba: new Uint8ClampedArray(64) }, PALETTE, "cap"), null);
});

test("embroider: share link carries a kit by id or packed, and reads back", () => {
  assert.equal(embroiderLink("https://x", { size: "patch" }, { id: "lumeo" }), "https://x/embroider?size=patch&kit=lumeo");
  assert.equal(embroiderLink("https://x", { size: "cap" }, { packed: "1.ab.cd" }), "https://x/embroider?size=cap#1.ab.cd");
  assert.deepEqual(readEmbroiderLink("?size=chest&kit=k", ""), { size: "chest", kit: "k", packed: null });
  assert.deepEqual(readEmbroiderLink("?size=huge", "#1.ab.cd"), { size: "cap", kit: null, packed: "1.ab.cd" });
});
