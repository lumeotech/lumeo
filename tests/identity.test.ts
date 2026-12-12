import assert from "node:assert/strict";
import { test } from "node:test";
import { auditImage } from "../src/lib/audit.ts";
import { brandSheet, jpegPdf, sheetApplications, signalKit, SHEET_H, SHEET_W } from "../src/lib/brand-sheet.ts";
import { contrast } from "../src/lib/color.ts";
import { kitFromStored } from "../src/lib/design/kits.ts";
import { FORMATS, formatById } from "../src/lib/formats.ts";
import { kitHealth } from "../src/lib/kit-library.ts";
import { palette, SAMPLE_KIT, type ColorRole, type Kit } from "../src/lib/kit.ts";
import { BG_STYLES, mockBackground, planLayouts, type BgStyle, type Layer } from "../src/lib/layout.ts";
import { parseAnnouncement } from "../src/lib/parse.ts";
import { isMarkTile, markPattern, markTileProblems, PATTERN_PRESETS } from "../src/lib/pattern.ts";
import { signalColors, signalPairs } from "../src/lib/signal.ts";
import { STARTER_KITS } from "../src/lib/starter-kits.ts";
import { layoutToSvg } from "../src/lib/svg.ts";
import { rasterize } from "./helpers/raster.ts";

const ROLES: ColorRole[] = ["ground", "accent", "text", "extra"];
const asKit = (s: (typeof STARTER_KITS)[number]): Kit => ({
  ...SAMPLE_KIT, name: s.name, logo: { src: s.logo.src, aspect: s.logo.aspect },
  colors: s.colors.map((value, i) => ({ role: ROLES[i], value })), type: { display: s.display, text: s.body },
});
const KITS: Kit[] = [SAMPLE_KIT, ...STARTER_KITS.map(asKit)];
const MARK_STYLES = BG_STYLES.filter((s) => s.startsWith("mark-")) as BgStyle[];
const SIX = ["Logo integrity", "Clear space", "Color accuracy", "Text contrast", "Safe area", "Text limits"];

test("each pattern preset is the kit's mark whole: square cells, quarter turns, mirror only, kit colors around it", () => {
  assert.deepEqual(MARK_STYLES, ["mark-tile", "mark-closeup", "mark-posneg", "mark-giant"]);
  const pal = palette(KITS[2]);
  for (const p of PATTERN_PRESETS) for (const f of FORMATS) for (const seed of [1, 2, 7]) for (const quiet of [true, false]) {
    const ls = markPattern(pal, f.width, f.height, seed, p, quiet), where = `${p} ${f.id} ${seed} ${quiet}`;
    assert.deepEqual(ls, markPattern(pal, f.width, f.height, seed, p, quiet), `${where}: same seed, same pattern`);
    assert.ok(ls[0].type === "fill" && ls[0].color === pal[0] && ls[0].rect.w === f.width, `${where}: starts with the ground`);
    const tiles = ls.filter(isMarkTile);
    assert.ok(tiles.length >= 1 && ls.length < 100, `${where}: ${tiles.length} tiles, ${ls.length} layers`);
    assert.deepEqual(markTileProblems(ls), [], where);
    for (const x of ls) {
      assert.ok(x.type === "fill" || isMarkTile(x), `${where}: only fills and whole marks`);
      if (x.type === "fill") assert.ok(pal.includes(x.color), `${where}: ${x.color} is a kit color`);
      if (isMarkTile(x)) assert.ok(x.mark.opacity <= (quiet ? 0.14 : 1) && x.mark.opacity > 0, where);
    }
    // Some tile reaches into the frame: the pattern is visible, cropped by the edges at most.
    assert.ok(tiles.some((t) => t.rect.x < f.width && t.rect.y < f.height && t.rect.x + t.rect.w > 0 && t.rect.y + t.rect.h > 0), where);
  }
});

test("the logo-not-redrawn check catches a stretched, skewed or half-turned tile", () => {
  const ok: Layer = { type: "logo", rect: { x: 0, y: 0, w: 10, h: 10 }, mark: { turn: 1, flip: true, opacity: 0.5 } };
  assert.deepEqual(markTileProblems([ok]), []);
  assert.equal(markTileProblems([{ ...ok, rect: { x: 0, y: 0, w: 10, h: 14 } }]).length, 1, "stretched cell");
  assert.equal(markTileProblems([{ ...ok, mark: { turn: 0.5 as 0, flip: false, opacity: 1 } }]).length, 1, "45° turn");
  assert.equal(markTileProblems([{ ...ok, mark: { turn: 0, flip: false, opacity: 1.5 } }]).length, 1, "opacity past 1");
});

test("drawn as SVG, every tile is the kit's file contain-fit, turned in quarter turns about its centre, never a shape", () => {
  const l = planLayouts(SAMPLE_KIT, formatById("post-16x9")!, parseAnnouncement("Version 2.0 is live"), 1)[0];
  for (const style of MARK_STYLES) {
    const svg = layoutToSvg(l, { palette: palette(SAMPLE_KIT), style, seed: 4, logoHref: "/lumeo-icon.svg" });
    const tiles = mockBackground(palette(SAMPLE_KIT), l.width, l.height, 4, style).filter(isMarkTile);
    const images = [...svg.matchAll(/<image href="\/lumeo-icon\.svg"[^>]*\/>/g)].map((m) => m[0]);
    assert.equal(images.length, tiles.length + 1, `${style}: one image per tile plus the placed logo`);
    for (const img of images) {
      assert.match(img, /preserveAspectRatio="xMidYMid meet"/, style);
      const t = /transform="([^"]*)"/.exec(img)?.[1];
      if (!t) continue;
      assert.match(t, /^translate\(-?[\d.]+ -?[\d.]+\) rotate\((0|90|180|270)\) scale\((-1|1) 1\) translate\(-?[\d.]+ -?[\d.]+\)$/, `${style}: ${t}`);
    }
  }
});

test("posts on every logo pattern pass the brand audit's six checks, contrast included, for every kit", () => {
  for (const kit of KITS) for (const id of ["post-16x9", "square", "story"] as const) for (const style of MARK_STYLES) {
    const l = planLayouts(kit, formatById(id)!, parseAnnouncement("Version 2.0 is live: exports are 40% faster"), 3).find((x) => x.pass)!;
    const r = rasterize(l, palette(kit), style, 3, 0.2);
    const a = auditImage(r.px, r.ocr, r.logo ? { box: r.logo, score: 1 } : null, kit);
    assert.deepEqual(a.checks.map((c) => c.name), SIX);
    const bad = a.checks.filter((c) => c.status === "fail");
    assert.equal(bad.length, 0, `${kit.name} ${id} on ${style}: ${bad.map((c) => `${c.name}: ${c.detail}`).join("; ")}`);
  }
});

test("Signal palette: black, white and grey plus the kit's accent, and every pairing passes contrast", () => {
  const accents = ["#FF6B35", "#7B3FE4", "#2F5BEA", "#0B3D2E", "#FFE600", "#E0348C", "#14B8A6", "#3A1D5C", "#000000", "#FFFFFF", "#808080"];
  for (const k of [...KITS.map((x) => x.colors[1].value), ...accents]) for (const min of [4.5, 7]) {
    const c = signalColors(k, min);
    assert.equal(c[0], "#0A0A0A"); assert.equal(c[2], "#FFFFFF");
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(c[3].slice(i, i + 2), 16));
    assert.ok(r === g && g === b, `${c[3]} is a grey`);
    for (const p of signalPairs(c)) assert.ok(p.ratio >= min, `${k} at ${min}: ${p.fg} on ${p.bg} is ${p.ratio.toFixed(2)}:1`);
  }
  // A color that already reads on black is kept exactly.
  assert.equal(signalColors("#FF6B35")[1], "#FF6B35");
  // The brand checks: a typical post passes all six in every X format.
  for (const k of KITS) {
    const sig = signalKit(k);
    const health = kitHealth(kitFromStored({ name: sig.name, colors: sig.colors.map((x) => x.value), useExtra: true, logo: { src: k.logo.src, aspect: k.logo.aspect, name: "" }, display: k.type.display, body: k.type.text }));
    assert.equal(health.passed, health.total, `${k.name} Signal: ${JSON.stringify(health.failures)}`);
  }
});

test("the brand sheet: construction from the clear-space rule, logos whole, real passing applications, all on the page", () => {
  for (const kit of KITS) {
    const p = brandSheet(kit);
    const { logo, clear, x } = p.construction;
    assert.equal(x, logo.h * kit.rules.logoClearSpace);
    assert.deepEqual([clear.x, clear.y, clear.w, clear.h].map(Math.round), [logo.x - x, logo.y - x, logo.w + 2 * x, logo.h + 2 * x].map(Math.round), kit.name);
    for (const r of p.logos) assert.ok(Math.abs(r.w / r.h - kit.logo.aspect) < 1e-9, `${kit.name}: logo at its own proportions`);
    assert.equal(p.minimum.rect.h, 24);
    const apps = sheetApplications(kit);
    assert.ok(apps.length >= 3, `${kit.name}: ${apps.length} applications`);
    for (const a of apps) assert.ok(a.layout.pass, `${kit.name} ${a.name}`);
    for (const s of p.scenes) {
      assert.ok(Math.abs(s.rect.w / s.rect.h - s.layout.width / s.layout.height) < 0.01, `${kit.name} ${s.name}: not stretched`);
      assert.deepEqual(markTileProblems(s.layout.layers), [], s.name);
    }
    for (const r of [...p.boxes.map((b) => b.rect), ...p.scenes.map((s) => s.rect)]) assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= SHEET_W && r.y + r.h <= SHEET_H, kit.name);
    for (const t of p.texts) assert.ok(t.x >= 0 && t.x <= SHEET_W && t.y > 0 && t.y <= SHEET_H, `${kit.name}: ${t.text}`);
    // Words on the sheet's own ground read at the kit's minimum.
    assert.ok(contrast(p.ink, p.ground) >= kit.rules.minTextContrast, kit.name);
    for (const s of p.signal.pairs) assert.ok(s.ratio >= kit.rules.minTextContrast, `${kit.name}: ${s.fg} on ${s.bg}`);
  }
});

test("the sheet's PDF is one page around the JPEG, with a correct cross-reference table", () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]);
  const pdf = jpegPdf(jpeg, 2400, 1700), text = new TextDecoder("latin1").decode(pdf);
  assert.ok(text.startsWith("%PDF-1.4") && text.trimEnd().endsWith("%%EOF"));
  assert.match(text, /\/MediaBox \[0 0 1152 816\]/);
  const start = Number(/startxref\n(\d+)/.exec(text)![1]);
  assert.ok(text.slice(start).startsWith("xref"));
  const offsets = [...text.slice(start).matchAll(/(\d{10}) 00000 n/g)].map((m) => Number(m[1]));
  offsets.forEach((o, i) => assert.ok(text.slice(o).startsWith(`${i + 1} 0 obj`), `object ${i + 1}`));
  assert.ok(text.includes(`/Length ${jpeg.length}`));
});
