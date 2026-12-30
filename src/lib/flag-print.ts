import { hexToRgb, rgbToHex, type RGB } from "./color.ts";
import { logoColors, type Img } from "./embroider.ts";
import type { FlagDesign, Layout } from "./flag.ts";
import { joinRuns, strokesOf } from "./laser.ts";
import { markOf, type Mark } from "./logo-mark.ts";
import type { Pt } from "./morph.ts";
import { ascii, pdfFile, pdfText } from "./pdf.ts";

/**
 * The flag as a print shop wants it: the logo as outlines in flat colors, full size, with room to cut and sew. Pure, no
 * browser. The flag on screen is drawn from the same outlines.
 */
export type Shape = { color: string; loops: Pt[][] };
/** Outlines in lengths of the logo's longer side, x right and y down from its corner. `whole`: every color as one shape. */
export type Art = { w: number; h: number; shapes: Shape[]; whole: Pt[][]; /** How wide its thin lines are. */ thin: number };

/** The strip of white canvas along the pole that the rings go through, in flag lengths. */
export const HEADER = 0.05;
/** Middle of a brass ring, from the pole and from the corner. */
export const RING = { x: 0.025, y: 0.045, r: 0.011 } as const;
/** Colors that touch run this far under each other, so no cloth shows between them. In lengths of the logo. */
export const TRAP = 0.004;
/** The line round a logo that would not stand out by itself: half of it shows. */
const EDGE = 0.07;

/** The color most of the logo really has where it is close to `near`: the palette is rounded. */
function exact(img: Img, near: string): string {
  const c = hexToRgb(near), n = new Map<number, number>();
  for (let i = 0; i < img.rgba.length; i += 4) {
    if (img.rgba[i + 3] < 128) continue;
    const [r, g, b] = [img.rgba[i], img.rgba[i + 1], img.rgba[i + 2]];
    if (Math.abs(r - c[0]) + Math.abs(g - c[1]) + Math.abs(b - c[2]) < 40) { const k = (r << 16) | (g << 8) | b; n.set(k, (n.get(k) ?? 0) + 1); }
  }
  const [k] = [...n].sort((a, b) => b[1] - a[1])[0] ?? [];
  return k === undefined ? near : rgbToHex([k >> 16, (k >> 8) & 255, k & 255] as RGB).toUpperCase();
}
/** How many times finer the picture is that a print is traced from. */
export const FINER = 2;
/** The colors and parts as found in the small picture, their edges taken from the fine one. */
function sharper(m: Mark, fine: Img): Mark {
  const n = m.n * FINER, k = Math.max(fine.w, fine.h) / (n * 0.8), label = new Int8Array(n * n).fill(-1), rgb = m.colors.map(hexToRgb);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = Math.floor((x + 0.5 - n / 2) * k + fine.w / 2), v = Math.floor((y + 0.5 - n / 2) * k + fine.h / 2), at = (v * fine.w + u) * 4;
    if (u < 0 || v < 0 || u >= fine.w || v >= fine.h || fine.rgba[at + 3] < 128) continue;
    const c = Math.floor(y / FINER) * m.n + Math.floor(x / FINER);
    let best = -1, least = Infinity;
    // Only a color that is right here in the small picture: a blend of two others is not a third one.
    for (const d of [0, 1, -1, m.n, -m.n, m.n + 1, m.n - 1, 1 - m.n, -m.n - 1]) {
      const l = m.label[c + d];
      if (l < 0 || l === best) continue;
      const far = (rgb[l][0] - fine.rgba[at]) ** 2 + (rgb[l][1] - fine.rgba[at + 1]) ** 2 + (rgb[l][2] - fine.rgba[at + 2]) ** 2;
      if (far < least) { least = far; best = l; }
    }
    label[y * n + x] = best;
  }
  return { ...m, n, label };
}
/** `fine`: the same picture `FINER` times as large, for a print. */
export function artOf(img: Img, fine?: Img | null): Art | null {
  const small = joinRuns(markOf(img, logoColors(img, 4)), img), m = fine ? sharper(small, fine) : small;
  const loops = (ok: (l: number) => boolean): Pt[][] => strokesOf({ ...m, colors: [""], label: m.label.map((l) => (ok(l) ? 0 : -1)) } as Mark).map((s) => s.runs.flatMap((r) => r.slice(0, -1)).map(([x, y]): Pt => [(x + m.w) / 2, (m.h - y) / 2]));
  const size = m.colors.map((_, c) => m.label.reduce((n, l) => n + (l === c ? 1 : 0), 0));
  const shapes = m.colors.map((c, i) => ({ color: exact(img, c), loops: loops((l) => l === i), size: size[i] })).filter((s) => s.loops.length).sort((a, b) => b.size - a.size).map(({ color, loops: l }) => ({ color, loops: l }));
  return shapes.length ? { w: m.w, h: m.h, shapes, whole: loops((l) => l >= 0), thin: m.stroke } : null;
}
export const pathOf = (loops: Pt[][], digits = 4) => loops.map((l) => `M${l.map(([x, y]) => `${+x.toFixed(digits)} ${+y.toFixed(digits)}`).join("L")}Z`).join("");
/** What is printed on top of each other, the lowest first; `line`: a line of the same color along the outline. */
export function layersOf(d: FlagDesign, art: Art): { d: string; color: string; line: number }[] {
  if (d.ink) return [{ d: pathOf(art.whole), color: d.ink, line: 0 }];
  return [...(d.edge ? [{ d: pathOf(art.whole), color: d.edge, line: EDGE }] : []), ...art.shapes.map((s) => ({ d: pathOf(s.loops), color: s.color, line: art.shapes.length > 1 ? TRAP : 0 }))];
}

/** What the flag is sewn to in the US, in inches: 2 × 3 ft, 3 × 5 ft, and 2 × 5 ft long side on the pole. */
export const PRINT: Record<Layout, { w: number; h: number; says: string }> = { plain: { w: 36, h: 24, says: "3 x 2 ft" }, bands: { w: 60, h: 36, says: "5 x 3 ft" }, banner: { w: 24, h: 60, says: "2 x 5 ft" } };
/** Cloth past the cut on every side, in inches. */
export const BLEED = 0.5;
export const colorsOf = (d: FlagDesign, art: Art) => [...new Set([d.field, ...d.bands.map((b) => b.color), ...layersOf(d, art).map((l) => l.color)])];

export function flagSvg(d: FlagDesign, art: Art, title: string): string {
  const { w, h } = PRINT[d.layout], k = w / d.w, n = (v: number) => +(v * k).toFixed(3), safe = title.replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`), { x, y } = d.logo;
  const bands = d.bands.map((b) => `<rect x="${n(b.x)}" y="${n(b.y)}" width="${n(b.w)}" height="${n(b.h)}" fill="${b.color}"/>`).join("");
  const logo = layersOf(d, art).map((l) => `<path d="${l.d}" fill="${l.color}"${l.line ? ` stroke="${l.color}" stroke-width="${l.line}"` : ""}/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}in" height="${h}in" viewBox="0 0 ${w} ${h}"><title>${safe} flag</title><rect id="cloth" width="${w}" height="${h}" fill="${d.field}"/><g id="bands">${bands}</g><g id="logo" fill-rule="evenodd" stroke-linejoin="round" transform="translate(${n(x)} ${n(y)}) scale(${+((d.logo.w * k) / art.w).toFixed(5)})">${logo}</g></svg>`;
}

const MARGIN = 45;
/** One page at full size, in mm: the art with its bleed, cut marks, and where the header and its two rings go. */
export function flagPdf(d: FlagDesign, art: Art, title: string): Uint8Array {
  const IN = 25.4, size = PRINT[d.layout], W = size.w * IN, H = size.h * IN, k = W / d.w, b = BLEED * IN, o = MARGIN + b, n = (v: number) => String(+v.toFixed(3));
  const rgb = (c: string) => hexToRgb(c).map((v) => +(v / 255).toFixed(4)).join(" ");
  const box = (x: number, y: number, w: number, h: number, c: string) => `${rgb(c)} rg ${n(x)} ${n(y)} ${n(w)} ${n(h)} re f`;
  const line = (x: number, y: number, u: number, v: number) => `${n(x)} ${n(y)} m ${n(u)} ${n(v)} l S`;
  const out = [box(-b, -b, W + 2 * b, H + 2 * b, d.field)];
  // A band that ends at the edge runs on into the bleed.
  for (const s of d.bands) { const t = s.y <= 1e-6 ? b : 0, u = s.y + s.h >= d.h - 1e-6 ? b : 0; out.push(box(-b, s.y * k - t, W + 2 * b, s.h * k + t + u, s.color)); }
  const e = (d.logo.w * k) / art.w;
  for (const l of layersOf(d, art)) {
    const path = l.d.replace(/([MLZ])([^MLZ]*)/g, (_, c: string, p: string) => (c === "Z" ? "h " : `${p.split(" ").map((v, i) => n((i ? d.logo.y : d.logo.x) * k + +v * e)).join(" ")} ${c === "M" ? "m" : "l"} `));
    out.push(`${rgb(l.color)} rg ${rgb(l.color)} RG 1 j ${n(l.line * e)} w ${path}${l.line ? "B*" : "f*"}`);
  }
  // Marks: white under black, so they show on any cloth. The header is sewn over the ones on the flag.
  const marks = [`[12 8] 0 d ${line(HEADER * k, 0, HEADER * k, H)} [] 0 d`, ...[RING.y * k, H - RING.y * k].flatMap((y) => {
    const x = RING.x * k, r = RING.r * k, c = r * 0.5523;
    return [`${n(x + r)} ${n(y)} m ${n(x + r)} ${n(y + c)} ${n(x + c)} ${n(y + r)} ${n(x)} ${n(y + r)} c ${n(x - c)} ${n(y + r)} ${n(x - r)} ${n(y + c)} ${n(x - r)} ${n(y)} c ${n(x - r)} ${n(y - c)} ${n(x - c)} ${n(y - r)} ${n(x)} ${n(y - r)} c ${n(x + c)} ${n(y - r)} ${n(x + r)} ${n(y - c)} ${n(x + r)} ${n(y)} c S`, line(x - r * 1.6, y, x + r * 1.6, y), line(x, y - r * 1.6, x, y + r * 1.6)];
  })].join(" ");
  out.push(`1 1 1 RG 2.4 w ${marks}`, `0 0 0 RG 0.8 w ${marks}`);
  for (const x of [0, W]) for (const [y, u] of [[-b - 5, -b - 25], [H + b + 5, H + b + 25]]) out.push(line(x, y, x, u));
  for (const y of [0, H]) for (const [x, u] of [[-b - 5, -b - 25], [W + b + 5, W + b + 25]]) out.push(line(x, y, u, y));
  const colors = colorsOf(d, art).join("  "), low = H + b + 14;
  const text = [pdfText(10, low, 9, `${ascii(title).trim() || "Flag"}  ${size.says} finished (${size.w} x ${size.h} in), ${BLEED} in bleed on every side`, "0 0 0", true), pdfText(10, low + 13, 9, `Dashed line: white canvas header ${(HEADER * k / IN).toFixed(1)} in. Circles: 2 grommets.`, "0 0 0"), ...(d.layout === "banner" ? [pdfText(10, low + 25, 9, `RGB colors: ${colors}`, "0 0 0")] : [pdfText(W * 0.62, low + 13, 9, `RGB colors: ${colors}`, "0 0 0")])];
  return pdfFile([{ w: W + 2 * o, h: H + 2 * o, body: `1 0 0 1 ${n(o)} ${n(o)} cm ${out.join("\n")}\n${text.join("\n")}` }]);
}
