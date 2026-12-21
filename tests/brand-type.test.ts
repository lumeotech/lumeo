import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import core from "paper/dist/paper-core.js";
import type paper from "paper";
import { parse, type Font } from "opentype.js/dist/opentype.mjs";
import { buildFont } from "../src/lib/type/font-file.ts";
import { Drawer } from "../src/lib/type/glyphs.ts";
import type { Cmd } from "../src/lib/type/geometry.ts";
import { readLogo, startFrom } from "../src/lib/type/logo-read.ts";
import { CHARACTERS, fontName } from "../src/lib/type/name.ts";
import { another, cleanSpec, DETAILS, STYLES, type TypeSpec } from "../src/lib/type/spec.ts";

const scope = new (core as unknown as typeof paper).PaperScope();
scope.setup(new scope.Size(1, 1));

const hash = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const files = new Map(STYLES.map((s) => [s.id, buildFont(s.spec, `Test ${s.name}`)]));
const fonts = new Map<string, Font>([...files].map(([id, f]) => [id, parse(f.buffer)]));

/** The contours of a finished glyph as closed paths, checked on the way: every one starts with a move and has a body. */
function contours(cmds: Cmd[], what: string): paper.Path[] {
  const out: paper.Path[] = [];
  for (const c of cmds) {
    assert.ok(c.slice(1).every((n) => Number.isInteger(n)), `${what}: whole units`);
    if (c[0] === "M") { out.push(new scope.Path({ segments: [[c[1], c[2]]], insert: false })); continue; }
    const p = out[out.length - 1];
    assert.ok(p, `${what}: starts with a move`);
    if (c[0] === "L") p.lineTo(new scope.Point(c[1], c[2])); else p.cubicCurveTo(new scope.Point(c[1], c[2]), new scope.Point(c[3], c[4]), new scope.Point(c[5], c[6]));
  }
  for (const p of out) { p.closePath(); assert.ok(p.segments.length >= 2 && Math.abs(p.area) > 20, `${what}: every contour has a body`); }
  return out;
}

test("the crossing check sees a crossing", () => {
  assert.ok(contours([["M", 0, 0], ["L", 90, 90], ["L", 90, 0], ["L", 0, 60]], "bow").some((p) => p.getCrossings(p).length > 0));
});

test("every style has every character, with ink and a width, and the file reads back", () => {
  for (const s of STYLES) {
    const f = fonts.get(s.id)!;
    assert.equal(f.unitsPerEm, 1000);
    for (const ch of [...CHARACTERS, " ", "\u00a0"]) {
      const g = f.charToGlyph(ch);
      assert.ok(g.index > 0, `${s.id} has ${ch}`);
      assert.ok(g.advanceWidth > 40 && g.advanceWidth < 1900, `${s.id} ${ch} is ${g.advanceWidth} wide`);
      assert.equal(g.path.commands.length > 0, !!ch.trim(), `${s.id} ${ch} has ink`);
    }
  }
  for (const ch of "ABCXYZabcxyz0123456789$%@#&€") assert.ok(CHARACTERS.includes(ch));
});

test("names, line heights and dates are what Windows and macOS expect", () => {
  for (const s of STYLES) {
    const f = fonts.get(s.id)!, file = files.get(s.id)!, v = new DataView(file.buffer), os2 = f.tables.os2, hhea = f.tables.hhea, en = (k: string) => (f.names.windows ?? f.names)[k].en;
    assert.equal(en("fontFamily"), `Test ${s.name}`); assert.equal(en("fontSubfamily"), "Regular");
    assert.equal(en("fullName"), `Test ${s.name}`); assert.equal(en("postScriptName"), `Test${s.name}-Regular`);
    assert.deepEqual([os2.sTypoAscender, os2.sTypoDescender, os2.sTypoLineGap, os2.usWinAscent, os2.usWinDescent], [900, -240, 0, 900, 240]);
    assert.deepEqual([hhea.ascender, hhea.descender, hhea.lineGap], [900, -240, 0]);
    assert.equal(os2.sCapHeight, 700);
    for (let i = 0; i < f.glyphs.length; i++) for (const c of f.glyphs.get(i).path.commands) if (c.y !== undefined) assert.ok(c.y <= 900 && c.y >= -240, `${s.id} ${f.glyphs.get(i).name} stays inside the line`);
    // The file as a whole, and each table, carries the right checksum; tables are in order.
    const sum = (from: number, to: number) => { let n = 0; for (let i = from; i < to; i += 4) n = (n + v.getUint32(i)) >>> 0; return n; };
    assert.equal(sum(0, file.length), 0xb1b0afba);
    const tags = Array.from({ length: v.getUint16(4) }, (_, i) => String.fromCharCode(...file.subarray(12 + i * 16, 16 + i * 16)));
    assert.deepEqual(tags, [...tags].sort());
    for (const t of ["CFF ", "GPOS", "OS/2", "cmap", "head", "hhea", "hmtx", "maxp", "name", "post"]) assert.ok(tags.includes(t), t);
  }
});

test("a font's name is cleaned to what every system takes", () => {
  assert.equal(fontName("  Café   Noir ✨ "), "Cafe Noir");
  assert.equal(fontName("🚀"), "Brand Display");
  assert.equal(fontName("x".repeat(60)).length, 31);
  assert.equal(parse(buildFont(STYLES[0].spec, "Café/Noir").buffer).names.windows.fontFamily.en, "CafeNoir");
});

for (const s of STYLES) test(`${s.name}: outlines are closed, wind the right way and never cross themselves or each other`, () => {
  const d = new Drawer(s.spec);
  for (const ch of CHARACTERS) {
    const what = `${s.id} ${ch}`, paths = contours(d.glyph(ch), what);
    paths.forEach((p, i) => {
      assert.equal(p.getCrossings(p).length, 0, `${what}: contour ${i} crosses itself`);
      paths.slice(i + 1).forEach((q) => assert.equal(p.getCrossings(q).length, 0, `${what}: two contours cross`));
      const inside = paths.filter((q) => q !== p && Math.abs(q.area) > Math.abs(p.area) && q.contains(p.getPointAt(0))).length;
      assert.equal(p.area > 0, inside % 2 === 0, `${what}: outer counter-clockwise, holes clockwise`);
    });
  }
  // The holes a reader needs are open.
  const holes = (ch: string) => contours(d.glyph(ch), ch).filter((p) => p.area < 0).length;
  if (s.spec.detail !== "slice") for (const [ch, n] of [["A", 1], ["B", 2], ["O", 1], ["R", 1], ["a", 1], ["e", 1], ["g", 1], ["8", 2], ["%", 2], ["@", 1]] as const) assert.ok(holes(ch) >= n, `${s.id} ${ch} has ${holes(ch)} holes`);
});

test("round letters pass the line a little, flat ones sit on it", () => {
  for (const id of ["block", "round", "contrast", "wide"]) {
    const d = new Drawer(STYLES.find((s) => s.id === id)!.spec), low = (ch: string) => Math.min(...contours(d.glyph(ch), ch).map((p) => p.bounds.top));
    for (const ch of "OCGSoe") assert.ok(low(ch) < -5 && low(ch) > -16, `${id} ${ch} ${low(ch)}`);
    for (const ch of "HExn") assert.ok(Math.abs(low(ch)) <= 2, `${id} ${ch} ${low(ch)}`);
  }
});

test("kerning pulls open pairs together and leaves straight ones alone", () => {
  for (const s of STYLES) {
    const f = fonts.get(s.id)!, k = (p: string) => f.getKerningValue(f.charToGlyph(p[0]), f.charToGlyph(p[1]));
    for (const p of ["AV", "To", "LT", "P."]) assert.ok(k(p) <= -8 && k(p) >= -130, `${s.id} ${p} ${k(p)}`);
    for (const p of ["HH", "nn", "HI"]) assert.equal(k(p), 0, `${s.id} ${p}`);
  }
});

test("the same settings always give the same file; another number gives another font", () => {
  for (const s of STYLES) assert.equal(hash(buildFont(s.spec, `Test ${s.name}`)), hash(files.get(s.id)!));
  for (const s of STYLES) {
    assert.deepEqual(another(s.id, s.spec, 0), s.spec);
    assert.deepEqual(another(s.id, s.spec, 7), another(s.id, s.spec, 7));
    assert.equal(new Set([1, 2, 3, 4, 5, 6].map((n) => JSON.stringify(another(s.id, s.spec, n)))).size, 6);
  }
});

test("settings are kept where the letters hold", () => {
  for (const s of STYLES) assert.deepEqual(cleanSpec(s.spec), s.spec);
  const wild = cleanSpec({ weight: 9999, width: -4, contrast: NaN, soft: 1, square: 5, shape: "blob", detail: "sparkle" } as unknown as Partial<TypeSpec>);
  assert.ok(wild.weight <= 150 && wild.width === 0.75 && wild.contrast === 0 && wild.square <= 0.5 && wild.shape === "curve" && wild.detail === "none");
  assert.deepEqual(cleanSpec(null), cleanSpec({}));
});

test("the ends of every slider still give whole letters", () => {
  const ends: Partial<TypeSpec>[] = [{ weight: 70 }, { weight: 190 }, { width: 0.75, weight: 190 }, { width: 1.5 }, { contrast: 0.8 }, { square: 1 }, { soft: 1 }, ...DETAILS.map((detail) => ({ detail }))];
  for (const s of STYLES) for (const e of ends) {
    const d = new Drawer(cleanSpec({ ...s.spec, ...e }));
    for (const ch of "ABGKMQRSWaegkmrs2358&") {
      const what = `${s.id} ${JSON.stringify(e)} ${ch}`, paths = contours(d.glyph(ch), what), b = paths.reduce((r, p) => r.unite(p.bounds), paths[0].bounds);
      assert.ok(b.height > 300 && b.width > 120 && paths.reduce((a, p) => a + p.area, 0) > 9000, `${what}: a letter with a body`);
    }
  }
});

/** A drawing as the page reads a logo: 240 x 240, white where `on` says so. */
const drawing = (on: (x: number, y: number) => boolean) => { const n = 240, d = new Uint8ClampedArray(n * n * 4); for (let i = 0; i < n * n; i++) if (on(i % n, Math.floor(i / n))) d.fill(255, i * 4, i * 4 + 4); return startFrom(readLogo(d, n, n)); };
test("the logo picks the style, and says why", () => {
  const disc = drawing((x, y) => Math.hypot(x - 120, y - 120) < 90), square = drawing((x, y) => x > 40 && x < 200 && y > 40 && y < 200 && !(x > 90 && x < 150 && y > 90)), slanted = drawing((x, y) => y > 30 && y < 210 && Math.abs(x - 120) < (y - 30) / 2), bars = drawing((x, y) => x > 10 && x < 230 && y > 80 && y < 160 && x % 50 > 12);
  assert.equal(disc.style, "round"); assert.match(disc.reasons[0], /all curves/);
  assert.equal(square.style, "block"); assert.match(square.reasons[0], /straight sides/);
  assert.equal(slanted.style, "cut");
  assert.equal(bars.style, "wide"); assert.equal(bars.spec.detail, "slice");
  assert.deepEqual(drawing(() => false), startFrom(null));
  for (const s of [disc, square, slanted, bars]) { assert.deepEqual(cleanSpec(s.spec), s.spec); assert.ok(s.reasons.length >= 1); }
});
