import { Font, Glyph, Path } from "opentype.js/dist/opentype.mjs"; // its ES module, which Node and the bundler both take
import { DESC, Drawer, UPM } from "./glyphs.ts";
import type { Cmd } from "./geometry.ts";
import { CHARACTERS, fontName } from "./name.ts";
import { space } from "./spacing.ts";
import type { TypeSpec } from "./spec.ts";

/**
 * A spec drawn, spaced and written as an OpenType (CFF) font. opentype.js writes the outlines and the naming tables;
 * it cannot write pair kerning and stamps the clock into the file, so both are done here on its output.
 */

const ASCENT = 900, DESCENT = DESC - 35;
/** 1 January 2026 in the font format's seconds since 1904: the same settings give the same file on any day. */
const DATE = 3850070400;

const pathOf = (cmds: Cmd[], dx: number) => {
  const p = new Path();
  cmds.forEach((c, i) => {
    if (c[0] === "M") { if (i) p.close(); p.moveTo(c[1] + dx, c[2]); }
    else if (c[0] === "L") p.lineTo(c[1] + dx, c[2]);
    else p.curveTo(c[1] + dx, c[2], c[3] + dx, c[4], c[5] + dx, c[6]);
  });
  if (cmds.length) p.close();
  return p;
};
const glyphName = (ch: string) => (/[A-Za-z]/.test(ch) ? ch : `uni${ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}`);

export function buildFont(spec: TypeSpec, name: string): Uint8Array<ArrayBuffer> {
  const d = new Drawer(spec), drawn = new Map(CHARACTERS.map((c) => [c, d.glyph(c)])), m = d.m, family = fontName(name);
  const { widths, kerns } = space(drawn, m.room(238), spec.xheight);
  const box: Cmd[] = [["M", 60, 0], ["L", 440, 0], ["L", 440, 700], ["L", 60, 700], ["M", 120, 60], ["L", 120, 640], ["L", 380, 640], ["L", 380, 60]];
  const glyphs = [
    new Glyph({ name: ".notdef", advanceWidth: 500, path: pathOf(box, 0) }),
    new Glyph({ name: "space", unicodes: [32, 160], unicode: 32, advanceWidth: Math.round(Math.max(170, m.room(238) * 0.8 + 45)), path: new Path() }),
    ...CHARACTERS.map((c) => new Glyph({ name: glyphName(c), unicode: c.charCodeAt(0), advanceWidth: widths.get(c)!.advance, path: pathOf(drawn.get(c)!, widths.get(c)!.shift) })),
  ];
  const index = new Map(CHARACTERS.map((c, i) => [c, i + 2]));
  const font = new Font({
    familyName: family, styleName: "Regular", postScriptName: `${family.replace(/ /g, "")}-Regular`, fullName: family,
    version: "Version 1.000", description: "Display font drawn for one brand with Lumeo.", manufacturer: "Lumeo", manufacturerURL: "https://lumeo.technology",
    unitsPerEm: UPM, ascender: ASCENT, descender: DESCENT, weightClass: 400, createdTimestamp: DATE, glyphs,
    // Windows, macOS and browsers each read another set of line heights; all three say the same.
    tables: { os2: { achVendID: "LUME", sTypoLineGap: 0, usWinAscent: ASCENT, usWinDescent: -DESCENT, fsSelection: 0xc0, sxHeight: m.X, sCapHeight: m.H, version: 4 } },
  });
  // opentype.js fills the names it was not given with a blank.
  for (const names of Object.values(font.names)) for (const k of Object.keys(names)) if (!names[k].en?.trim()) delete names[k];
  const pairs = [...kerns].map(([a, list]): [number, [number, number][]] => [index.get(a)!, list.map(([b, k]): [number, number] => [index.get(b)!, k]).sort((x, y) => x[0] - y[0])]);
  return seal(font.toArrayBuffer(), gpos(pairs.sort((x, y) => x[0] - y[0])));
}

/** The GPOS table: one `kern` feature with a list of pairs. */
function gpos(pairs: [number, [number, number][]][]): Uint8Array {
  const w: number[] = [], u16 = (...v: number[]) => v.forEach((n) => w.push((n >> 8) & 255, n & 255)), tag = (s: string) => w.push(...[...s].map((c) => c.charCodeAt(0)));
  u16(1, 0, 10, 36, 50);
  // Scripts: DFLT and latn share one language system, which switches on feature 0.
  u16(2); tag("DFLT"); u16(14); tag("latn"); u16(14); u16(4, 0, 0, 0xffff, 1, 0);
  u16(1); tag("kern"); u16(8, 0, 1, 0);
  u16(1, 4, 2, 0, 1, 8);
  const sets = 10 + pairs.length * 2, coverage = sets + pairs.reduce((n, [, l]) => n + 2 + l.length * 4, 0);
  u16(1, coverage, 4, 0, pairs.length);
  let at = sets;
  for (const [, l] of pairs) { u16(at); at += 2 + l.length * 4; }
  for (const [, l] of pairs) { u16(l.length); for (const [b, k] of l) u16(b, k); }
  u16(1, pairs.length, ...pairs.map(([a]) => a));
  return new Uint8Array(w);
}

/** Puts one more table in a font file, fixes its dates and writes its checksums again. */
function seal(file: ArrayBuffer, extra: Uint8Array): Uint8Array<ArrayBuffer> {
  const v = new DataView(file), tables: [string, Uint8Array][] = [["GPOS", extra]];
  for (let i = 0; i < v.getUint16(4); i++) {
    const e = 12 + i * 16;
    tables.push([String.fromCharCode(...new Uint8Array(file, e, 4)), new Uint8Array(file.slice(v.getUint32(e + 8), v.getUint32(e + 8) + v.getUint32(e + 12)))]);
  }
  tables.sort(([a], [b]) => (a < b ? -1 : 1));
  const n = tables.length, power = 2 ** Math.floor(Math.log2(n)), size = tables.reduce((s, [, t]) => s + ((t.length + 3) & ~3), 12 + n * 16), out = new Uint8Array(size), o = new DataView(out.buffer);
  const sum = (from: number, to: number) => { let s = 0; for (let i = from; i < to; i += 4) s = (s + o.getUint32(i)) >>> 0; return s; };
  o.setUint32(0, 0x4f54544f); // OTTO
  [n, power * 16, Math.log2(power), (n - power) * 16].forEach((x, i) => o.setUint16(4 + i * 2, x));
  let at = 12 + n * 16, head = 0;
  tables.forEach(([tag, t], i) => {
    const e = 12 + i * 16, end = at + ((t.length + 3) & ~3);
    out.set(t, at);
    if (tag === "head") { head = at; o.setUint32(at + 8, 0); for (const d of [20, 28]) { o.setUint32(at + d, 0); o.setUint32(at + d + 4, DATE); } }
    out.set([...tag].map((c) => c.charCodeAt(0)), e);
    o.setUint32(e + 4, sum(at, end)); o.setUint32(e + 8, at); o.setUint32(e + 12, t.length);
    at = end;
  });
  o.setUint32(head + 8, (0xb1b0afba - sum(0, size)) >>> 0);
  return out;
}
