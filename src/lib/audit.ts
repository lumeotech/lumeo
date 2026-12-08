import { contrast, hexToRgb, rgbToHex, type RGB } from "./color.ts";
import type { Box, OcrLine } from "./figure-read.ts";
import { formatById, type Format, type FormatId } from "./formats.ts";
import type { Kit } from "./kit.ts";
import { dominantColors } from "./palette-extract.ts";
import { MAX_TEXT } from "./parse.ts";

/**
 * Brand audit (update 17): existing post images scored against a kit with the studio's six checks, measured on the
 * pixels of the image instead of on a planned layout. Everything here is pure (it runs in tests); the page feeds it
 * the image's pixels, the text the OCR read (update 16) and where the kit logo was found. Nothing leaves the device.
 */

export type Px = { data: Uint8ClampedArray; width: number; height: number };
export type AuditStatus = "pass" | "fail" | "na";
export type AuditCheck = { name: string; status: AuditStatus; detail: string };
export type TextLine = { text: string; box: Box; height: number; confidence: number };
export type LogoHit = { box: Box; score: number };
export type AuditResult = {
  format: Format; formatOff: number; checks: AuditCheck[]; passed: number; applicable: number; score: number; onBrand: boolean;
  lines: TextLine[]; logo: LogoHit | null; palette: Palette; contrasts: { line: TextLine; ratio: number; min: number }[];
};

/** The formats an audit matches an image to: the five X formats. */
export const AUDIT_FORMATS: FormatId[] = ["post-16x9", "square", "story", "x-banner", "link-preview"];
/** How far an image's aspect may be from a format's (log ratio, about 3 %) and still count as that format. */
export const ASPECT_TOLERANCE = 0.03;
/** Share of the image that must be in kit colors (or blends of two of them) for Color accuracy. */
export const PALETTE_MIN = 0.75;
/** RGB distance within which a pixel counts as a kit color or a blend of two kit colors. */
export const PALETTE_TOLERANCE = 30;
/** Large type (headline-sized) needs 3:1; smaller type the kit's own minimum. */
export const LARGE_TEXT = 0.05;
/** Shape-match score from which the kit logo counts as found. */
export const LOGO_MIN = 0.6;
const CHECK = { logo: "Logo integrity", clear: "Clear space", color: "Color accuracy", contrast: "Text contrast", safe: "Safe area", limits: "Text limits" } as const;

// ---- format ---------------------------------------------------------------------------------------------------

/** The X format whose aspect is nearest to the image's, and how far off it is (absolute log ratio). */
export function matchFormat(width: number, height: number): { format: Format; off: number } {
  const ar = Math.log(width / height);
  let best = { format: formatById(AUDIT_FORMATS[0])!, off: Infinity };
  for (const id of AUDIT_FORMATS) {
    const f = formatById(id)!;
    const off = Math.abs(ar - Math.log(f.width / f.height));
    if (off < best.off) best = { format: f, off };
  }
  return best;
}

const ratioName = (w: number, h: number) => {
  const r = w / h;
  const known: [number, string][] = [[16 / 9, "16:9"], [1, "1:1"], [9 / 16, "9:16"], [3, "3:1"], [1200 / 630, "1.91:1"], [4 / 3, "4:3"], [3 / 4, "3:4"], [4 / 5, "4:5"], [3 / 2, "3:2"], [2 / 3, "2:3"], [21 / 9, "21:9"]];
  const k = known.find(([v]) => Math.abs(Math.log(r / v)) < 0.02);
  return k ? k[1] : `${r.toFixed(2)}:1`;
};

// ---- color ----------------------------------------------------------------------------------------------------

export type Palette = { on: number; off: { hex: string; share: number }[] };

const dist2 = (p: RGB, q: RGB) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
function segDist2(p: RGB, a: RGB, b: RGB) {
  const ab: RGB = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
  const t = len ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1] + (p[2] - a[2]) * ab[2]) / len)) : 0;
  return dist2(p, [a[0] + t * ab[0], a[1] + t * ab[1], a[2] + t * ab[2]]);
}

/**
 * The share of the image in kit colors: a pixel counts when it is near a kit color or near a blend of two kit colors
 * (gradients, glows, soft edges of text). The colors that are not, clustered, with their share of the whole image.
 */
export function paletteShare(px: Px, kitColors: string[], tol = PALETTE_TOLERANCE): Palette {
  const kc = kitColors.map(hexToRgb);
  const t2 = tol * tol;
  const n = px.width * px.height;
  const step = Math.max(1, Math.floor(n / 60000));
  const off: number[] = [];
  let seen = 0, on = 0;
  for (let p = 0; p < n; p += step) {
    const i = p * 4;
    if (px.data[i + 3] < 128) continue;
    seen++;
    const c: RGB = [px.data[i], px.data[i + 1], px.data[i + 2]];
    let ok = kc.some((k) => dist2(c, k) <= t2);
    for (let a = 0; !ok && a < kc.length; a++) for (let b = a + 1; !ok && b < kc.length; b++) ok = segDist2(c, kc[a], kc[b]) <= t2;
    if (ok) on++;
    else off.push(c[0], c[1], c[2], 255);
  }
  if (!seen) return { on: 0, off: [] };
  const offShare = (seen - on) / seen;
  const clusters = off.length ? dominantColors(new Uint8ClampedArray(off), 4) : [];
  return { on: on / seen, off: clusters.map((c) => ({ hex: c.hex, share: c.share * offShare })).filter((c) => c.share >= 0.03) };
}

// ---- text -----------------------------------------------------------------------------------------------------

const lum = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/**
 * Text against what is behind it, inside one text box: the pixels split in two by brightness, the larger part is the
 * ground, the far end of the smaller part is the ink (soft edges left out). Null when the box holds no visible ink.
 */
export function boxContrast(px: Px, box: Box): { ratio: number; ink: string; ground: string } | null {
  const x0 = Math.max(0, Math.floor(box.x0)), y0 = Math.max(0, Math.floor(box.y0));
  const x1 = Math.min(px.width, Math.ceil(box.x1)), y1 = Math.min(px.height, Math.ceil(box.y1));
  if (x1 - x0 < 2 || y1 - y0 < 2) return null;
  const vals: { l: number; c: RGB }[] = [];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = (y * px.width + x) * 4;
    vals.push({ l: lum(px.data[i], px.data[i + 1], px.data[i + 2]), c: [px.data[i], px.data[i + 1], px.data[i + 2]] });
  }
  let lo = 255, hi = 0;
  for (const v of vals) { if (v.l < lo) lo = v.l; if (v.l > hi) hi = v.l; }
  if (hi - lo < 8) return null;
  for (let it = 0; it < 10; it++) {
    const mid = (lo + hi) / 2;
    const a = vals.filter((v) => v.l < mid), b = vals.filter((v) => v.l >= mid);
    if (!a.length || !b.length) break;
    lo = a.reduce((s, v) => s + v.l, 0) / a.length;
    hi = b.reduce((s, v) => s + v.l, 0) / b.length;
  }
  const mid = (lo + hi) / 2;
  const dark = vals.filter((v) => v.l < mid), light = vals.filter((v) => v.l >= mid);
  const [groundSet, inkSet] = dark.length >= light.length ? [dark, light] : [light, dark];
  if (inkSet.length < vals.length * 0.03) return null;
  const mean = (s: { c: RGB }[]): RGB => [0, 1, 2].map((k) => s.reduce((a, v) => a + v.c[k], 0) / s.length) as RGB;
  const g = mean(groundSet);
  const gl = lum(...g);
  const core = [...inkSet].sort((p, q) => Math.abs(q.l - gl) - Math.abs(p.l - gl)).slice(0, Math.max(1, Math.ceil(inkSet.length * 0.4)));
  const ink = mean(core);
  const hex = (c: RGB) => rgbToHex(c.map((v) => Math.round(v)) as RGB).toUpperCase();
  return { ratio: contrast(ink, g), ink: hex(ink), ground: hex(g) };
}

const PROOF_TEXT = /0x[0-9a-f]{6,}|lumeo\.technology\/p\//i;

/** The lines of text worth judging: words the OCR is sure of, joined per line; proof lines and stray marks left out. */
export function textLines(lines: OcrLine[], minConfidence = 55): TextLine[] {
  const out: TextLine[] = [];
  for (const l of lines) {
    const words = l.words.filter((w) => w.confidence >= minConfidence && /[A-Za-z0-9]/.test(w.text));
    if (!words.length) continue;
    const text = words.map((w) => w.text).join(" ").replace(/\s+/g, " ").trim();
    if ((text.match(/[A-Za-z0-9]/g) ?? []).length < 2 || PROOF_TEXT.test(text)) continue;
    const hs = words.map((w) => w.bbox.y1 - w.bbox.y0).sort((a, b) => a - b);
    out.push({
      text,
      box: words.reduce((a, w) => ({ x0: Math.min(a.x0, w.bbox.x0), y0: Math.min(a.y0, w.bbox.y0), x1: Math.max(a.x1, w.bbox.x1), y1: Math.max(a.y1, w.bbox.y1) }), words[0].bbox),
      height: hs[Math.floor(hs.length / 2)],
      confidence: words.reduce((a, w) => a + w.confidence, 0) / words.length,
    });
  }
  return out.sort((a, b) => a.box.y0 - b.box.y0 || a.box.x0 - b.box.x0);
}

/**
 * Lines read in several passes as one set: where lines of two passes are the same line (they overlap by more than half
 * of the larger), the one the reader was surer of stays; a small line inside a large one's box is kept.
 */
export function mergeLines(passes: OcrLine[][]): OcrLine[] {
  const boxOf = (l: OcrLine): Box => l.words.reduce((a, w) => ({ x0: Math.min(a.x0, w.bbox.x0), y0: Math.min(a.y0, w.bbox.y0), x1: Math.max(a.x1, w.bbox.x1), y1: Math.max(a.y1, w.bbox.y1) }), l.words[0].bbox);
  const conf = (l: OcrLine) => l.words.reduce((a, w) => a + w.confidence, 0) / l.words.length;
  const kept: { line: OcrLine; box: Box; conf: number }[] = [];
  for (const line of passes.flat()) {
    if (!line.words.length) continue;
    const c = { line, box: boxOf(line), conf: conf(line) };
    const same = kept.findIndex((k) => overlap(k.box, c.box) > 0.5 * Math.max(area(k.box), area(c.box)));
    if (same < 0) kept.push(c);
    else if (c.conf > kept[same].conf) kept[same] = c;
  }
  return kept.map((k) => k.line);
}

// ---- logo -----------------------------------------------------------------------------------------------------

/** Brightness of each pixel, 0-255. */
export function grey(px: Px): Float32Array {
  const out = new Float32Array(px.width * px.height);
  for (let p = 0, i = 0; p < out.length; p++, i += 4) out[p] = lum(px.data[i], px.data[i + 1], px.data[i + 2]);
  return out;
}

/**
 * Where a template best matches an image (normalised cross-correlation, sign ignored so a light logo on dark and a
 * dark one on light both match). Window sums come from integral images; the correlation itself is direct.
 */
export function matchTemplate(img: Float32Array, iw: number, ih: number, tpl: Float32Array, tw: number, th: number, stride = 1): { x: number; y: number; score: number } {
  const best = { x: 0, y: 0, score: 0 };
  if (tw > iw || th > ih || tw < 2 || th < 2) return best;
  const n = tw * th;
  let tm = 0;
  for (let i = 0; i < n; i++) tm += tpl[i];
  tm /= n;
  const tc = new Float32Array(n);
  let tv = 0;
  for (let i = 0; i < n; i++) { tc[i] = tpl[i] - tm; tv += tc[i] * tc[i]; }
  if (tv < 1e-6) return best;
  const W = iw + 1;
  const s1 = new Float64Array(W * (ih + 1)), s2 = new Float64Array(W * (ih + 1));
  for (let y = 0; y < ih; y++) {
    let r1 = 0, r2 = 0;
    for (let x = 0; x < iw; x++) {
      const v = img[y * iw + x];
      r1 += v; r2 += v * v;
      s1[(y + 1) * W + x + 1] = s1[y * W + x + 1] + r1;
      s2[(y + 1) * W + x + 1] = s2[y * W + x + 1] + r2;
    }
  }
  const box = (s: Float64Array, x: number, y: number) => s[(y + th) * W + x + tw] - s[y * W + x + tw] - s[(y + th) * W + x] + s[y * W + x];
  for (let y = 0; y + th <= ih; y += stride) {
    for (let x = 0; x + tw <= iw; x += stride) {
      const sum = box(s1, x, y), sq = box(s2, x, y);
      const iv = sq - (sum * sum) / n;
      if (iv < n * 4) continue; // a flat patch: nothing to match
      let cross = 0;
      for (let ty = 0; ty < th; ty++) {
        const row = (y + ty) * iw + x, trow = ty * tw;
        for (let tx = 0; tx < tw; tx++) cross += img[row + tx] * tc[trow + tx];
      }
      const score = Math.abs(cross) / Math.sqrt(iv * tv);
      if (score > best.score) { best.x = x; best.y = y; best.score = score; }
    }
  }
  return best;
}

// ---- the audit ------------------------------------------------------------------------------------------------

const inflate = (b: Box, d: number): Box => ({ x0: b.x0 - d, y0: b.y0 - d, x1: b.x1 + d, y1: b.y1 + d });
const area = (b: Box) => Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0);
const overlap = (a: Box, b: Box) => area({ x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) });
const quote = (s: string) => `“${s.length > 28 ? `${s.slice(0, 27)}…` : s}”`;
const pct = (v: number) => `${Math.round(v * 100)} %`;

/** The safe area of a format, in the image's pixels. */
export function safeBox(f: Format, width: number, height: number): Box {
  return { x0: f.safe.left * width, y0: f.safe.top * height, x1: width - f.safe.right * width, y1: height - f.safe.bottom * height };
}

/** Scores one image against a kit. `logo` is where the kit logo was found (or null). */
export function auditImage(px: Px, ocr: OcrLine[], logo: LogoHit | null, kit: Kit): AuditResult {
  const { width, height } = px;
  const short = Math.min(width, height);
  const { format, off } = matchFormat(width, height);
  // A "line" that lies mostly inside the found logo is the logo's mark read as letters, not text on the post.
  const lines = textLines(ocr).filter((l) => !logo || overlap(l.box, logo.box) <= area(l.box) * 0.5);
  const palette = paletteShare(px, kit.colors.map((c) => c.value));
  const checks: AuditCheck[] = [];

  // Logo integrity
  checks.push(logo
    ? { name: CHECK.logo, status: "pass", detail: `The kit logo is on the image (shape match ${logo.score.toFixed(2)}).` }
    : { name: CHECK.logo, status: "fail", detail: "The kit logo was not found. It may be missing, recolored, cropped or too small to detect." });

  // Clear space
  if (!logo) checks.push({ name: CHECK.clear, status: "na", detail: "Needs the logo to be found." });
  else {
    const clear = inflate(logo.box, kit.rules.logoClearSpace * (logo.box.y1 - logo.box.y0));
    const inside = lines.filter((l) => overlap(l.box, clear) > area(l.box) * 0.1);
    checks.push(inside.length
      ? { name: CHECK.clear, status: "fail", detail: `${quote(inside[0].text)} is inside the logo's clear space (${kit.rules.logoClearSpace}× the logo height around it).` }
      : { name: CHECK.clear, status: "pass", detail: "No text inside the logo's clear space." });
  }

  // Color accuracy
  const worstOff = palette.off[0];
  checks.push(palette.on >= PALETTE_MIN
    ? { name: CHECK.color, status: "pass", detail: `${pct(palette.on)} of the image is in kit colors or blends of them.` }
    : { name: CHECK.color, status: "fail", detail: `Only ${pct(palette.on)} of the image is in kit colors (at least ${pct(PALETTE_MIN)} needed)${worstOff ? `; ${worstOff.hex} covers ${pct(worstOff.share)} and is not in the kit` : ""}.` });

  // Text contrast
  const contrasts = lines.flatMap((l) => {
    const c = boxContrast(px, l.box);
    return c ? [{ line: l, ratio: c.ratio, min: l.height >= short * LARGE_TEXT ? 3 : kit.rules.minTextContrast }] : [];
  });
  if (!contrasts.length) checks.push({ name: CHECK.contrast, status: "na", detail: "No text found on the image." });
  else {
    const bad = contrasts.filter((c) => c.ratio < c.min).sort((a, b) => a.ratio / a.min - b.ratio / b.min);
    const worst = [...contrasts].sort((a, b) => a.ratio - b.ratio)[0];
    checks.push(bad.length
      ? { name: CHECK.contrast, status: "fail", detail: `${quote(bad[0].line.text)} is ${bad[0].ratio.toFixed(1)}:1 on what is behind it (${bad[0].min === 3 ? "large type needs 3:1" : `kit minimum ${bad[0].min}:1`}).` }
      : { name: CHECK.contrast, status: "pass", detail: `Every line of text is readable (lowest ${worst.ratio.toFixed(1)}:1).` });
  }

  // Safe area
  const safe = safeBox(format, width, height);
  const slack = 0.005 * Math.max(width, height);
  const outside = (b: Box) => b.x0 < safe.x0 - slack || b.y0 < safe.y0 - slack || b.x1 > safe.x1 + slack || b.y1 > safe.y1 + slack;
  const outLine = lines.find((l) => outside(l.box));
  if (off > ASPECT_TOLERANCE) {
    checks.push({ name: CHECK.safe, status: "fail", detail: `The image is ${ratioName(width, height)}; no X format has that shape (nearest: ${format.name}, ${format.size}), so X crops it or adds bars.` });
  } else if (outLine || (logo && outside(logo.box))) {
    checks.push({ name: CHECK.safe, status: "fail", detail: `${outLine ? quote(outLine.text) : "The logo"} runs into the edge margin of the ${format.name} safe area, where X can cover or crop it.` });
  } else {
    checks.push({ name: CHECK.safe, status: "pass", detail: `Matches ${format.name} (${format.size}); text and logo sit in its safe area.` });
  }

  // Text limits
  if (!lines.length) checks.push({ name: CHECK.limits, status: "na", detail: "No text found on the image." });
  else {
    const chars = lines.reduce((a, l) => a + l.text.length, 0) + lines.length - 1;
    const minPx = short * 0.018;
    const small = [...lines].sort((a, b) => a.height - b.height)[0];
    if (chars > MAX_TEXT) checks.push({ name: CHECK.limits, status: "fail", detail: `${chars} characters of text; a post carries at most ${MAX_TEXT}.` });
    else if (small.height * 1.1 < minPx) checks.push({ name: CHECK.limits, status: "fail", detail: `${quote(small.text)} is about ${Math.round(small.height * 1.1)} px tall on a ${short} px side: too small to read in the feed (at least ${Math.round(minPx)} px).` });
    else checks.push({ name: CHECK.limits, status: "pass", detail: `${chars} characters, all large enough to read in the feed.` });
  }

  const applicable = checks.filter((c) => c.status !== "na").length;
  const passed = checks.filter((c) => c.status === "pass").length;
  return { format, formatOff: off, checks, passed, applicable, score: applicable ? passed / applicable : 0, onBrand: passed === applicable, lines, logo, palette, contrasts };
}

/** The whole set: mean score (0-100) and how many images pass every check that applies. */
export function overall(results: Pick<AuditResult, "score" | "onBrand">[]) {
  if (!results.length) return { score: 0, onBrand: 0, total: 0 };
  return { score: Math.round((results.reduce((a, r) => a + r.score, 0) / results.length) * 100), onBrand: results.filter((r) => r.onBrand).length, total: results.length };
}

// ---- fix it in /design ----------------------------------------------------------------------------------------

/** The post's own words as one sentence for the engine: the largest lines are the headline, the next size the support. */
export function sentenceOf(lines: TextLine[]): string | null {
  if (!lines.length) return null;
  const max = Math.max(...lines.map((l) => l.height));
  const head = lines.filter((l) => l.height >= max * 0.8).map((l) => l.text).join(" ");
  const rest = lines.filter((l) => l.height < max * 0.8).sort((a, b) => b.height - a.height);
  const second = rest.length ? Math.max(...rest.map((l) => l.height)) : 0;
  const support = rest.filter((l) => l.height >= second * 0.8).sort((a, b) => a.box.y0 - b.box.y0).map((l) => l.text).join(" ");
  let s = (support ? `${head.replace(/[:.]$/, "")}: ${support}` : head).replace(/\s+/g, " ").trim();
  if (s.length > MAX_TEXT) s = s.slice(0, MAX_TEXT).replace(/\s+\S*$/, "");
  return s || null;
}

const b64url = (s: string) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = (s: string) => decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))));

/** The /design link that remakes a post on-brand: its words and its X format, in the URL fragment (never sent). */
export const remakeHref = (sentence: string, format: FormatId, kitId?: string | null) =>
  `/design#remake=${b64url(JSON.stringify({ v: 1, t: sentence.slice(0, MAX_TEXT), f: format, ...(kitId ? { k: kitId } : {}) }))}`;

/** The remake request in a /design URL fragment; `kitId` is the kit the post was audited against (when given). */
export function decodeRemake(hash: string): { sentence: string; format: FormatId; kitId: string | null } | null {
  const m = /^#remake=([\w-]+)$/.exec(hash);
  if (!m) return null;
  try {
    const o = JSON.parse(unb64url(m[1])) as { v?: number; t?: unknown; f?: unknown; k?: unknown };
    if (o.v !== 1 || typeof o.t !== "string" || !o.t.trim() || typeof o.f !== "string" || !AUDIT_FORMATS.includes(o.f as FormatId)) return null;
    return { sentence: o.t.replace(/\s+/g, " ").trim().slice(0, MAX_TEXT), format: o.f as FormatId, kitId: typeof o.k === "string" && /^[\w-]{1,60}$/.test(o.k) ? o.k : null };
  } catch {
    return null;
  }
}

