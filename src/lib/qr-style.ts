import jsQRModule from "jsqr";
import { contrast, hexToRgb, luminance } from "./color.ts";
import { alignmentPositions, encodeQr, type QrMatrix } from "./qr.ts";

/**
 * /qr: a QR code in a brand's colors that still scans. Everything here is pure: the code is laid out once as a list of
 * draw ops, which the page paints on a canvas (the PNG, and the pixels the check reads) and which toSvg writes as an
 * SVG, so the file saved is the picture checked. The code always uses level H, so the logo in the middle costs little.
 */

// jsqr is CommonJS; under Node's ESM loader the function can sit on .default.
const jsQR = ((jsQRModule as unknown as { default?: typeof jsQRModule }).default ?? jsQRModule) as typeof jsQRModule;

export type Shape = "square" | "round" | "logo";
export type Layout = "code" | "sticker" | "poster";
/** The code's own three colors: its ground (the plate and quiet zone), its modules and its three finder eyes. */
export type Inks = { ground: string; ink: string; eye: string };

export const QUIET_MODULES = 4;
export const MIN_INK = 4.5;
export const MIN_EYE = 3;
export const TEXT_MAX = 300;
export const CTA_MAX = 28;

export const codeFor = (text: string): QrMatrix => encodeQr(text, "H");

const lum = (hex: string) => luminance(hexToRgb(hex));

/** Starting inks from a kit: its darkest color on its lightest (white when they are too close), eyes in the accent when it reads. */
export function qrInks(colors: string[], accent: string | null): Inks {
  const by = [...colors].sort((a, b) => lum(a) - lum(b));
  const ground = contrast(by[0], by[by.length - 1]) >= MIN_INK ? by[by.length - 1] : "#FFFFFF";
  const ink = contrast(by[0], ground) >= MIN_INK && lum(by[0]) < lum(ground) ? by[0] : "#000000";
  const eye = accent && lum(accent) < lum(ground) && contrast(accent, ground) >= MIN_EYE ? accent : ink;
  return { ground, ink, eye };
}

/** What about these inks stops a phone from reading the code; empty when nothing does. */
export function inkProblems({ ground, ink, eye }: Inks): string[] {
  const out: string[] = [];
  if (lum(ink) >= lum(ground)) out.push("The code is lighter than its ground. Many phone cameras only read a dark code on a light ground.");
  else if (contrast(ink, ground) < MIN_INK) out.push(`Code and ground are only ${contrast(ink, ground).toFixed(1)}:1 apart. Scanners want at least ${MIN_INK}:1.`);
  if (lum(eye) >= lum(ground)) out.push("The corner eyes are lighter than the ground, so a camera cannot find the code's corners.");
  else if (contrast(eye, ground) < MIN_EYE) out.push(`The corner eyes are only ${contrast(eye, ground).toFixed(1)}:1 against the ground. They need ${MIN_EYE}:1.`);
  return out;
}

// ---- geometry, in modules ---------------------------------------------------------------------------------------

export type Box = { x: number; y: number; side: number };

/** The square in the middle the logo sits on: about a fifth of the code's side, odd so it stays centred. */
export function logoHole(m: QrMatrix): Box {
  const side = 2 * Math.round(m.size * 0.1) + 1, x = (m.size - side) / 2;
  return { x, y: x, side };
}

const inFinder = (x: number, y: number, s: number) => (x < 7 && y < 7) || (x >= s - 7 && y < 7) || (x < 7 && y >= s - 7);
const inBox = (x: number, y: number, b: Box | null) => !!b && x >= b.x && x < b.x + b.side && y >= b.y && y < b.y + b.side;

/**
 * The 5 × 5 alignment patterns, as boxes. They are drawn whole like the eyes: as loose dots their ring falls apart at
 * large sizes and decoders that look for it (jsQR does) lose the code.
 */
export function alignments(m: QrMatrix): Box[] {
  const pos = alignmentPositions(m.version, m.size), last = pos.length - 1, out: Box[] = [];
  pos.forEach((ax, i) => pos.forEach((ay, j) => {
    if (!((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0))) out.push({ x: ax - 2, y: ay - 2, side: 5 });
  }));
  return out;
}

/** The dark modules drawn one by one: all but the eyes and alignment patterns (drawn whole) and those under the logo. */
export function dataModules(m: QrMatrix, hole: Box | null): [number, number][] {
  const out: [number, number][] = [], al = alignments(m);
  for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) {
    if (m.dark[y * m.size + x] && !inFinder(x, y, m.size) && !inBox(x, y, hole) && !al.some((b) => inBox(x, y, b))) out.push([x, y]);
  }
  return out;
}

// ---- draw ops ---------------------------------------------------------------------------------------------------

export type Fill = string | { stops: [number, string][]; x0: number; y0: number; x1: number; y1: number };
export type Op =
  | { k: "rect"; x: number; y: number; w: number; h: number; r?: number; fill: Fill }
  /** `d` in its own units, drawn at each point of `at` scaled by `s`. */
  | { k: "path"; d: string; at: [number, number][]; s: number; fill: Fill; evenodd?: boolean }
  | { k: "logo"; x: number; y: number; w: number; h: number }
  | { k: "text"; x: number; y: number; size: number; weight: number; font: "display" | "body"; fill: string; text: string };
/** `code`: where the modules sit (top-left of module 0,0) and a module's side, in pixels. */
export type Scene = { w: number; h: number; ops: Op[]; code: { x: number; y: number; module: number; size: number } };

const f = (n: number) => +n.toFixed(3);
const rrect = (x: number, y: number, w: number, h: number, r: number) =>
  `M${f(x + r)} ${f(y)}h${f(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${f(h - 2 * r)}a${r} ${r} 0 0 1 -${r} ${r}h-${f(w - 2 * r)}a${r} ${r} 0 0 1 -${r} -${r}v-${f(h - 2 * r)}a${r} ${r} 0 0 1 ${r} -${r}z`;
// Clockwise, like the squares, so overlapping parts add up under the nonzero rule.
const dot = (cx: number, cy: number, r: number) => `M${f(cx - r)} ${f(cy)}a${r} ${r} 0 1 1 ${f(2 * r)} 0a${r} ${r} 0 1 1 -${f(2 * r)} 0z`;

/**
 * A logo's silhouette (mask n × n, 1 = ink) as a path in a 1 × 1 box, plus a small dot at the middle: a scanner reads each
 * module at its centre, so a ring- or letter-shaped logo still gives it ink there. Null when the mask is empty.
 */
export function stampPath(mask: ArrayLike<number>, n: number): string | null {
  let x0 = n, y0 = n, x1 = -1, y1 = -1;
  for (let i = 0; i < n * n; i++) if (mask[i]) { const x = i % n, y = (i / n) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) return null;
  const k = 0.92 / Math.max(x1 - x0 + 1, y1 - y0 + 1), ox = (1 - (x1 - x0 + 1) * k) / 2, oy = (1 - (y1 - y0 + 1) * k) / 2;
  let d = "";
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; ) {
    if (!mask[y * n + x]) { x++; continue; }
    let w = 1;
    while (x + w <= x1 && mask[y * n + x + w]) w++;
    d += `M${f(ox + (x - x0) * k)} ${f(oy + (y - y0) * k)}h${f(w * k)}v${f(k)}h-${f(w * k)}z`;
    x += w;
  }
  return d + dot(0.5, 0.5, 0.22);
}

const RUNS = (cells: [number, number][]) => {
  const set = new Set(cells.map(([x, y]) => y * 4096 + x));
  let d = "";
  for (const [x, y] of cells) {
    if (set.has(y * 4096 + x - 1)) continue; // not the start of a run
    let w = 1;
    while (set.has(y * 4096 + x + w)) w++;
    d += `M${x} ${y}h${w}v1h-${w}z`;
  }
  return d;
};

const EYE: Record<"square" | "soft", string> = {
  square: "M0 0h7v7h-7zM1 1h5v5h-5zM2 2h3v3h-3z",
  soft: rrect(0, 0, 7, 7, 2.2) + rrect(1, 1, 5, 5, 1.5) + rrect(2, 2, 3, 3, 1.1),
};
const ALIGN: Record<"square" | "soft", string> = {
  square: "M0 0h5v5h-5zM1 1h3v3h-3zM2 2h1v1h-1z",
  soft: rrect(0, 0, 5, 5, 1.6) + rrect(1, 1, 3, 3, 0.9) + dot(2.5, 2.5, 0.5),
};

export type CodeLook = { shape: Shape; inks: Inks; stamp: string | null; logo: { aspect: number } | null };

/** The code's ops with module 0,0 at (x, y), `mod` pixels a module. The plate and quiet zone are the layout's. */
export function codeOps(m: QrMatrix, look: CodeLook, x: number, y: number, mod: number): Op[] {
  const hole = look.logo ? logoHole(m) : null, cells = dataModules(m, hole), s = m.size;
  const shape = look.shape === "logo" && !look.stamp ? "round" : look.shape;
  const d = shape === "square" ? RUNS(cells) : shape === "round" ? cells.map(([a, b]) => dot(a + 0.5, b + 0.5, 0.46)).join("") : "";
  const ops: Op[] = shape === "logo"
    ? [{ k: "path", d: look.stamp!, at: cells.map(([a, b]) => [x + a * mod, y + b * mod]), s: mod, fill: look.inks.ink }]
    : [{ k: "path", d, at: [[x, y]], s: mod, fill: look.inks.ink }];
  const kind = shape === "square" ? "square" : "soft";
  ops.push({ k: "path", d: EYE[kind], at: [[x, y], [x + (s - 7) * mod, y], [x, y + (s - 7) * mod]], s: mod, fill: look.inks.eye, evenodd: true });
  // One under the logo stays hidden; level H carries it like the modules there.
  const al = alignments(m).filter((b) => !inBox(b.x, b.y, hole) && !inBox(b.x + 4, b.y + 4, hole) && !inBox(b.x + 4, b.y, hole) && !inBox(b.x, b.y + 4, hole));
  if (al.length) ops.push({ k: "path", d: ALIGN[kind], at: al.map((b) => [x + b.x * mod, y + b.y * mod]), s: mod, fill: look.inks.ink, evenodd: true });
  if (hole && look.logo) {
    const hx = x + hole.x * mod, hy = y + hole.y * mod, side = hole.side * mod, pad = side * 0.12, a = look.logo.aspect;
    const w = a >= 1 ? side - 2 * pad : (side - 2 * pad) * a, h = a >= 1 ? (side - 2 * pad) / a : side - 2 * pad;
    ops.push({ k: "rect", x: hx, y: hy, w: side, h: side, r: mod * 1.2, fill: look.inks.ground }, { k: "logo", x: hx + (side - w) / 2, y: hy + (side - h) / 2, w, h });
  }
  return ops;
}

/** Polished metal, tinted toward the accent at one end. */
const chrome = (x0: number, y0: number, x1: number, y1: number, accent: string): Fill => ({
  x0, y0, x1, y1, stops: [[0, "#F6F6F4"], [0.28, "#8D8D8F"], [0.46, "#FFFFFF"], [0.62, "#55565A"], [0.84, accent], [1, "#E9E9E6"]],
});

/** The kit's colors the layouts stand on (the code keeps its own inks on its plate). */
export type Brand = { ground: string; text: string; accent: string; name: string };
export type Measure = (text: string, size: number, font: "display" | "body", weight: number) => number;

/** Text at `size`, smaller if it would be wider than `most`. */
function fit(measure: Measure, text: string, size: number, font: "display" | "body", weight: number, most: number) {
  const w = measure(text, size, font, weight);
  return w > most ? Math.max(10, Math.floor((size * most) / w)) : size;
}

/** The best reading color for words on `ground`, from the kit's and the code's colors, black and white. */
export function wordsOn(ground: string, from: string[]) {
  return [...from, "#FFFFFF", "#0B0B0B"].reduce((a, b) => (contrast(b, ground) > contrast(a, ground) ? b : a));
}

/** The plate (ground + quiet zone) with the code on it, `mod` px a module, its top-left at (x, y). */
function plate(m: QrMatrix, look: CodeLook, x: number, y: number, mod: number, r: number): { ops: Op[]; code: Scene["code"] } {
  const side = (m.size + 2 * QUIET_MODULES) * mod, cx = x + QUIET_MODULES * mod, cy = y + QUIET_MODULES * mod;
  return { ops: [{ k: "rect", x, y, w: side, h: side, r, fill: look.inks.ground }, ...codeOps(m, look, cx, cy, mod)], code: { x: cx, y: cy, module: mod, size: m.size } };
}

/** A whole picture: the code alone (with an optional call-to-action tab), a die-cut sticker or a poster. */
export function scene(layout: Layout, m: QrMatrix, look: CodeLook, brand: Brand, cta: string, link: string, measure: Measure): Scene {
  const words = cta.trim().slice(0, CTA_MAX), gloss = (x: number, y: number, w: number, h: number, r: number): Op =>
    ({ k: "rect", x, y, w, h, r, fill: chrome(x, y, x + w, y + h, brand.accent) });
  if (layout === "code") {
    const mod = Math.max(8, Math.ceil(1000 / (m.size + 2 * QUIET_MODULES))), side = (m.size + 2 * QUIET_MODULES) * mod;
    if (!words) { const p = plate(m, look, 0, 0, mod, mod * 1.5); return { w: side, h: side, ops: p.ops, code: p.code }; }
    const b = Math.round(mod * 1.5), band = Math.round(side * 0.2), W = side + 2 * b, H = side + 2 * b + band, frame = look.inks.eye;
    const p = plate(m, look, b, b, mod, mod * 1.5), color = wordsOn(frame, [look.inks.ground, brand.text, look.inks.ink]);
    const size = fit(measure, words, band * 0.46, "display", 800, W - 4 * b);
    return { w: W, h: H, ops: [{ k: "rect", x: 0, y: 0, w: W, h: H, r: mod * 3, fill: frame }, ...p.ops, { k: "text", x: W / 2, y: side + 2 * b + band * 0.47, size, weight: 800, font: "display", fill: color, text: words }], code: p.code };
  }
  if (layout === "sticker") {
    const S = 1200, most = words ? 760 : 860, mod = Math.floor(most / (m.size + 2 * QUIET_MODULES)), side = (m.size + 2 * QUIET_MODULES) * mod;
    const x = Math.round((S - side) / 2), y = words ? 132 : x, p = plate(m, look, x, y, mod, mod * 2);
    const ops: Op[] = [
      { k: "rect", x: 20, y: 20, w: S - 40, h: S - 40, r: 200, fill: "#FFFFFF" }, // the die-cut edge
      gloss(46, 46, S - 92, S - 92, 176),
      { k: "rect", x: 60, y: 60, w: S - 120, h: S - 120, r: 162, fill: brand.ground },
      gloss(x - 12, y - 12, side + 24, side + 24, mod * 2 + 10),
      ...p.ops,
    ];
    if (words) ops.push({ k: "text", x: S / 2, y: y + side + (S - 60 - y - side) / 2 + 22, size: fit(measure, words, 92, "display", 800, S - 260), weight: 800, font: "display", fill: brand.text, text: words });
    return { w: S, h: S, ops, code: p.code };
  }
  const W = 1200, H = 1600, mod = Math.floor(820 / (m.size + 2 * QUIET_MODULES)), side = (m.size + 2 * QUIET_MODULES) * mod, x = Math.round((W - side) / 2), y = 400;
  const head = words || brand.name, p = plate(m, look, x, y, mod, mod * 2), shown = link.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const ops: Op[] = [
    { k: "rect", x: 0, y: 0, w: W, h: H, fill: brand.ground },
    { k: "text", x: W / 2, y: 250, size: fit(measure, head, 128, "display", 800, W - 160), weight: 800, font: "display", fill: brand.text, text: head },
    gloss(W / 2 - 110, 306, 220, 10, 5),
    gloss(x - 14, y - 14, side + 28, side + 28, mod * 2 + 12),
    ...p.ops,
    { k: "text", x: W / 2, y: y + side + 96, size: fit(measure, shown, 40, "body", 600, W - 200), weight: 600, font: "body", fill: brand.text, text: shown },
  ];
  if (look.logo) {
    const a = look.logo.aspect, w = a >= 1 ? 96 : 96 * a, h = a >= 1 ? 96 / a : 96;
    ops.push({ k: "logo", x: (W - w) / 2, y: 1430 - h / 2, w, h });
  }
  ops.push({ k: "text", x: W / 2, y: 1536, size: fit(measure, brand.name, 34, "body", 600, W - 200), weight: 600, font: "body", fill: brand.text, text: brand.name });
  return { w: W, h: H, ops, code: p.code };
}

// ---- SVG --------------------------------------------------------------------------------------------------------

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The scene as an SVG file. Words are live text in the kit's font names, so a design app can still edit them. */
export function toSvg(sc: Scene, logoHref: string | null, fonts: { display: string; body: string }): string {
  const defs: string[] = [], body: string[] = [];
  const paint = (fill: Fill) => {
    if (typeof fill === "string") return fill;
    const id = `g${defs.length}`;
    defs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f(fill.x0)}" y1="${f(fill.y0)}" x2="${f(fill.x1)}" y2="${f(fill.y1)}">${fill.stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("")}</linearGradient>`);
    return `url(#${id})`;
  };
  for (const op of sc.ops) {
    if (op.k === "rect") body.push(`<rect x="${f(op.x)}" y="${f(op.y)}" width="${f(op.w)}" height="${f(op.h)}"${op.r ? ` rx="${f(op.r)}"` : ""} fill="${paint(op.fill)}"/>`);
    else if (op.k === "logo") { if (logoHref) body.push(`<image href="${esc(logoHref)}" x="${f(op.x)}" y="${f(op.y)}" width="${f(op.w)}" height="${f(op.h)}" preserveAspectRatio="xMidYMid meet"/>`); }
    else if (op.k === "text") body.push(`<text x="${f(op.x)}" y="${f(op.y)}" text-anchor="middle" dominant-baseline="middle" font-family="${esc(fonts[op.font])}, sans-serif" font-weight="${op.weight}" font-size="${f(op.size)}" fill="${op.fill}">${esc(op.text)}</text>`);
    else {
      const rule = op.evenodd ? ` fill-rule="evenodd"` : "", fill = paint(op.fill);
      if (op.at.length === 1) body.push(`<path transform="translate(${f(op.at[0][0])} ${f(op.at[0][1])}) scale(${f(op.s)})" d="${op.d}" fill="${fill}"${rule}/>`);
      else {
        const id = `p${defs.length}`;
        defs.push(`<path id="${id}" d="${op.d}"${rule}/>`);
        body.push(`<g fill="${fill}">${op.at.map(([x, y]) => `<use href="#${id}" transform="translate(${f(x)} ${f(y)}) scale(${f(op.s)})"/>`).join("")}</g>`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sc.w}" height="${sc.h}" viewBox="0 0 ${sc.w} ${sc.h}">${defs.length ? `<defs>${defs.join("")}</defs>` : ""}${body.join("")}</svg>`;
}

// ---- the check --------------------------------------------------------------------------------------------------

/** jsQR's reading of an RGBA image (dark-on-light only, as many phone cameras), or null. */
export function readCode(rgba: Uint8ClampedArray, w: number, h: number): string | null {
  return jsQR(rgba, w, h, { inversionAttempts: "dontInvert" })?.data ?? null;
}

/**
 * Pixels in the quiet zone (the band round the code) that look more like the code's ink than its ground. A
 * frame, a gloss or words that crept into the band show up here even where a forgiving decoder still reads the code.
 */
export function quietInk(rgba: Uint8ClampedArray, w: number, code: Scene["code"], inks: Inks): number {
  // The plate's outermost module is left out: its rounded corners let the backing show there.
  const g = hexToRgb(inks.ground), k = hexToRgb(inks.ink), q = (QUIET_MODULES - 1) * code.module, side = code.size * code.module;
  const x0 = Math.round(code.x - q), y0 = Math.round(code.y - q), x1 = Math.round(code.x + side + q), y1 = Math.round(code.y + side + q);
  const inner = (x: number, y: number) => x >= code.x - 1 && x < code.x + side + 1 && y >= code.y - 1 && y < code.y + side + 1;
  let bad = 0;
  for (let y = y0 + 2; y < y1 - 2; y += 2) for (let x = x0 + 2; x < x1 - 2; x += 2) {
    if (inner(x, y)) continue;
    const i = (y * w + x) * 4, near = (c: number[]) => (rgba[i] - c[0]) ** 2 + (rgba[i + 1] - c[1]) ** 2 + (rgba[i + 2] - c[2]) ** 2;
    if (near(k) < near(g)) bad++;
  }
  return bad;
}

export type Read = { by: string; got: string | null };
export type Verdict = { ok: boolean; lines: { ok: boolean; text: string }[] };

/** Pass only when every reader got exactly the text, the inks read and the quiet zone is clear. */
export function verdict(text: string, inks: Inks, quiet: number, reads: Read[]): Verdict {
  const lines: Verdict["lines"] = [];
  const problems = inkProblems(inks);
  lines.push(...(problems.length ? problems.map((t) => ({ ok: false, text: t })) : [{ ok: true, text: `Contrast ${contrast(inks.ink, inks.ground).toFixed(1)}:1, dark on light` }]));
  lines.push(quiet ? { ok: false, text: "Something is drawn in the quiet zone round the code." } : { ok: true, text: `Quiet zone of ${QUIET_MODULES} modules is clear` });
  for (const r of reads) {
    lines.push(r.got === text ? { ok: true, text: `${r.by}: reads it` }
      : r.got === null ? { ok: false, text: `${r.by}: could not read it` }
      : { ok: false, text: `${r.by}: read something else` });
  }
  return { ok: reads.length > 0 && lines.every((l) => l.ok), lines };
}
