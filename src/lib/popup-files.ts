import { blur } from "./cast.ts";
import { blend, hexToRgb, rgbToHex } from "./color.ts";
import type { Img } from "./embroider.ts";
import { trace, type Pt } from "./morph.ts";
import { A4, ascii, pdfFile, pdfText } from "./pdf.ts";
import { sheetRegions } from "./stencil.ts";
import { cutLines, dashOf, onSheet, PAGE, place, thin, type Dress, type Fold, type PopUp } from "./popup.ts";

/** The files of /popup, true size in mm: the PDF to print, cut and fold, and an SVG for a cutting machine. Pure, no browser. */

export const PAPERS = { letter: { name: "US Letter", w: 215.9, h: 279.4 }, a4: { name: "A4", ...A4 } } as const;
export type PaperId = keyof typeof PAPERS;
const n2 = (v: number) => String(Math.round(v * 100) / 100), H = PAGE.h * 2, HALF = PAGE.w / 2;

/** Cuts and the two kinds of folds in groups of their own. The frame comes last, so the sheet lies still until then. */
export function cardSvg(c: PopUp, title: string): string {
  const X = (x: number) => n2(x + HALF), Y = (v: number) => n2(PAGE.h - v), group = (id: string, color: string, body: string[]) => `<g id="${id}" fill="none" stroke="${color}" stroke-width="0.2">\n${body.join("\n")}\n</g>`;
  const folds = (kind: Fold["kind"]) => c.folds.filter((f) => f.kind === kind).map((f) => `<path stroke-dasharray="${dashOf(kind, f.x1 - f.x0).map(n2).join(" ")}" d="M${X(f.x0)} ${Y(f.v)}H${X(f.x1)}"/>`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE.w}mm" height="${H}mm" viewBox="0 0 ${PAGE.w} ${H}">
<title>${title.replace(/[<>&"]/g, "")} pop-up card (mm)</title>
${group("valley-fold", "#0057FF", folds("valley"))}
${group("mountain-fold", "#E5004C", folds("mountain"))}
${group("cut", "#000000", [...cutLines(c).map((l) => `<path d="M${l.map(([x, v]) => `${X(x)} ${Y(v)}`).join("L")}"/>`), `<path d="M0 0H${PAGE.w}V${H}H0Z"/>`])}
</svg>
`;
}

const INK = "0.09 0.07 0.11", SOFT = "0.36 0.34 0.4";
const rgb = (hex: string) => hexToRgb(hex).map((v) => n2(v / 255)).join(" ");
/** About how wide Helvetica sets a text, in sizes. */
const wide = (s: string) => [...s].reduce((n, c) => n + (/[iljtfI.,:;'|!() ]/.test(c) ? 0.29 : /[mwMW]/.test(c) ? 0.84 : /[A-Z]/.test(c) ? 0.69 : 0.55), 0);
function wrap(text: string, size: number, width: number): string[] {
  const out: string[] = [];
  for (const word of text.split(" ")) { const last = out.at(-1); if (last !== undefined && wide(`${last} ${word}`) * size <= width) out[out.length - 1] = `${last} ${word}`; else out.push(word); }
  return out;
}
const lines = (x: number, y: number, size: number, width: number, text: string, color = INK) => wrap(text, size, width).map((t, i) => pdfText(x, y + i * size * 1.38, size, t, color));
const poly = (l: Pt[], close = false) => `${l.map(([x, y], i) => `${n2(x)} ${n2(y)} ${i ? "l" : "m"}`).join(" ")}${close ? " h" : ""}`;
const dash = (kind: Fold["kind"], length: number) => `[${dashOf(kind, length).map(n2).join(" ")}] 0 d`;
const stroke = (a: Pt, b: Pt) => `${poly([a, b])} S`;

/** The outlines of a page of the card: [across, up from its own fold]. */
export const outline = (c: PopUp, page: Float32Array) => trace(page.map((v) => -v), c.w, c.h, 1e-4).map((o) => thin([...o, o[0]].map(([x, y]): Pt => [(x + 0.5) / c.p - HALF, (y + 0.5) / c.p])));
type Read = { layers: Pt[][][]; floor: Pt[][]; back: Pt[][]; cuts: Pt[][]; parts: { color: string; loops: Pt[][] }[] };
/** A plate's logo for the small pictures: every part in its own middle color, on the front layer's own page. */
function partsOf(c: PopUp, img: Img | null): Read["parts"] {
  if (!img || !c.logo.plate) return [];
  const k = c.logo.w / img.w, solid = Uint8Array.from({ length: img.w * img.h }, (_, i) => (img.rgba[i * 4 + 3] >= 128 ? 0 : 1)), { label, area } = sheetRegions(solid, img.w, img.h);
  return area.map((n, id) => ({ n, id })).filter(({ n }) => n > 1e-4 * solid.length).sort((a, b) => b.n - a.n).slice(0, 40).map(({ n, id }) => {
    const mean = [0, 0, 0], on = new Float32Array(solid.length); label.forEach((l, i) => { if (l === id) { on[i] = 1; for (let q = 0; q < 3; q++) mean[q] += img.rgba[i * 4 + q] / n; } });
    return { color: rgbToHex(mean as [number, number, number]), loops: trace(on, img.w, img.h).map((l) => thin(l.map(([x, y]): Pt => [(x + 0.5) * k - c.logo.w / 2, c.logo.y + c.logo.h - (y + 0.5) * k]), 0.15)) };
  });
}

/** The card standing open by \`deg\`, seen from the front, a little from the side and from above; \`box\` is [left, top, width, height]. */
function figure(c: PopUp, r: Read, d: Dress, deg: number, [bx, by, bw, bh]: number[], behind: boolean): string[] {
  const yaw = -0.4, pitch = 0.36, turn = (x: number, y: number, z: number): Pt => { const a = x * Math.cos(yaw) + z * Math.sin(yaw), b = -x * Math.sin(yaw) + z * Math.cos(yaw), near = 1 / (1 - (b * Math.cos(pitch) + y * Math.sin(pitch)) / 900); return [a * near, -(y * Math.cos(pitch) - b * Math.sin(pitch)) * near]; };
  const up = (depth: number) => ([x, s]: Pt): Pt => { const [y, z] = place(depth, s, deg); return turn(x, y, z); }, down = ([x, s]: Pt): Pt => turn(x, 0, s);
  const back = [[-HALF, 0], [HALF, 0], [HALF, PAGE.h], [-HALF, PAGE.h]] as Pt[], all = [...back.map(up(0)), ...back.map(down)], x0 = Math.min(...all.map((p) => p[0])), x1 = Math.max(...all.map((p) => p[0])), y0 = Math.min(...all.map((p) => p[1])), y1 = Math.max(...all.map((p) => p[1])), k = Math.min(bw / (x1 - x0), bh / (y1 - y0));
  const put = ([x, y]: Pt): Pt => [bx + bw / 2 + (x - (x0 + x1) / 2) * k, by + bh / 2 + (y - (y0 + y1) / 2) * k];
  const fill = (loops: Pt[][], to: (p: Pt) => Pt, color: string) => `${rgb(color)} rg ${loops.map((l) => poly(l.map((p) => put(to(p))), true)).join(" ")} B*`;
  const shade = (hex: string, by2: number) => rgbToHex(blend([0, 0, 0], hexToRgb(hex), by2));
  return [`[] 0 d 0.15 w ${INK} RG 1 j`, ...(behind ? [fill([back], down, d.behind), fill([back], up(0), shade(d.behind, 0.12))] : []), fill(r.floor, down, d.sheet), fill(r.back, up(0), shade(d.sheet, 0.07)),
    ...c.layers.map((l, i) => [...c.straps.filter((s) => s.layer === i).map((s) => { const a = place(s.from, s.at, deg), b = place(s.to, s.at, deg); return `${rgb(shade(d.inks[i], 0.14))} rg ${poly([put(turn(s.x0, ...a)), put(turn(s.x1, ...a)), put(turn(s.x1, ...b)), put(turn(s.x0, ...b))], true)} B`; }), fill(r.layers[i], up(l.depth), d.inks[i]), ...(i ? [] : r.parts.map((q) => fill(q.loops, up(l.depth), q.color).replace(/B\*$/, "f*")))]).reverse().flat()];
}
/** The sheet small, with one kind of its lines drawn strong. */
function mini(c: PopUp, r: Read, x: number, y: number, h: number, strong: "cut" | "fold", d: Dress): string[] {
  const k = h / H, at = ([a, v]: Pt): Pt => [x + (a + HALF) * k, y + (PAGE.h - v) * k], cut = strong === "cut" ? `${INK} RG 0.4 w` : "0.72 0.7 0.74 RG 0.2 w", fold = strong === "fold" ? `${INK} RG 0.45 w` : "0.72 0.7 0.74 RG 0.2 w";
  return [`${rgb(d.sheet)} rg [] 0 d ${cut} ${n2(x)} ${n2(y)} ${n2(PAGE.w * k)} ${n2(h)} re B`, ...r.cuts.map((l) => `${poly(l.map(at))} S`), fold, ...c.folds.map((f) => `${dash(f.kind, (f.x1 - f.x0) * k * 2.2).replace(/[\d.]+(?= |\])/g, (v) => n2(+v / 2.2))} ${stroke(at([f.x0, f.v]), at([f.x1, f.v]))}`), "[] 0 d"];
}

/** The logo's own colors on the front layer, in rows of 0.3 mm inside its outline. */
function picture(c: PopUp, img: Img, put: (p: Pt) => Pt, sheet: string[]): string[] {
  const { logo } = c, k = logo.w / img.w, mask = new Float32Array(img.w * img.h); for (let i = 0; i < mask.length; i++) mask[i] = img.rgba[i * 4 + 3] >= 128 ? 1 : 0;
  const at = (x: number, y: number): Pt => put([x * k - logo.w / 2, onSheet(c.layers[0].depth, logo.y + logo.h - y * k)]), edge = trace(blur(mask, img.w, img.h, 1), img.w, img.h).map((l) => poly(thin(l.map(([x, y]) => at(x + 0.5, y + 0.5))), true)), out = [`q ${sheet.join(" ")} W* n ${edge.join(" ")} W* n`], step = 2;
  let was = "";
  for (let y = 0; y < img.h; y += step) for (let x = 0; x < img.w;) {
    const color = (q: number) => { const i = (y * img.w + q) * 4; return mask[y * img.w + q] ? ((img.rgba[i] >> 2) << 12) | ((img.rgba[i + 1] >> 2) << 6) | (img.rgba[i + 2] >> 2) : -1; }, on = color(x), from = x;
    while (x < img.w && color(x) === on) x++;
    if (on < 0) continue;
    // Rows and runs overlap a little: no hairline of paper shows between them, and the outline cuts off the rest.
    const [a, b] = at(from - (from && color(from - 1) < 0 ? 2 : 0), y), [e, f] = at(x + 2, y + step + 1), fill = `${[on >> 12, (on >> 6) & 63, on & 63].map((v) => n2(v / 63)).join(" ")} rg `;
    out.push(`${fill === was ? "" : fill}${n2(a)} ${n2(b)} ${n2(e - a)} ${n2(f - b)} re f`); was = fill;
  }
  return [...out, "Q"];
}

/** pdfFile rounds points per mm to 2.83, which would make the card 0.4 mm short: this puts it right. */
const EXACT = `${(72 / 25.4 / 2.83).toFixed(6)} 0 0 ${(72 / 25.4 / 2.83).toFixed(6)} 0 0 cm`;
export type Job = { title: string; paper: PaperId; dress: Dress; /** The logo itself, when it has more than one color or sits on a plate. */ img: Img | null };
/** Three pages: how to make it, the sheet to cut at true size, and the plain card that goes behind it. */
export function cardPdf(c: PopUp, { title, paper, dress: d, img }: Job): Uint8Array {
  const { w, h } = PAPERS[paper], ox = (w - PAGE.w) / 2, oy = 8, name = ascii(title).trim().slice(0, 26) || "Your logo", at = ([x, v]: Pt): Pt => [ox + x + HALF, oy + PAGE.h - v], frame = `${n2(ox)} ${oy} ${PAGE.w} ${H} re`;
  const r: Read = { layers: c.layers.map((l) => outline(c, l.paper)), floor: outline(c, c.floor), back: outline(c, c.back), cuts: cutLines(c), parts: partsOf(c, img) };

  // The sheet. Every line lies on a white one, so it shows on dark ink too.
  const twice = (path: string, before = "") => [`[] 0 d 1 G 0.8 w ${path}`, `${before} 0 G 0.3 w ${path}`];
  const sheet = [...(d.sheet === "#FFFFFF" ? [] : [`${rgb(d.sheet)} rg ${frame} f`]),
    ...c.layers.map((l, i) => `${rgb(d.inks[i])} rg ${r.layers[i].map((o) => poly(o.map(([x, s]) => at([x, onSheet(l.depth, s)])), true)).join(" ")} f* ${c.straps.filter((s) => s.layer === i).map((s) => { const [x, y] = at([s.x0, onSheet(s.to, s.at)]); return `${n2(x)} ${n2(y)} ${n2(s.x1 - s.x0)} ${n2(s.from - s.to)} re f`; }).join(" ")}`).reverse(),
    ...(img ? picture(c, img, at, r.layers[0].map((o) => poly(o.map(([x, s]) => at([x, onSheet(c.layers[0].depth, s)])), true))) : []),
    ...r.cuts.flatMap((l) => twice(`${poly(l.map(at))} S`, "[] 0 d")), ...c.folds.flatMap((f) => twice(stroke(at([f.x0, f.v]), at([f.x1, f.v])), dash(f.kind, f.x1 - f.x0))), `[] 0 d 0 G 0.3 w ${frame} S`,
    ...lines(ox, oy + H + 4.6, 3.1, 74, "Page 2: the sheet you cut. Set the print scale to 100%, not to \"fit\"."), ...ruler(ox + PAGE.w - 100, oy + H + 3.2)];

  const mid = oy + PAGE.h, behind = [`${rgb(d.behind)} rg ${frame} f`, `0 G 0.3 w [] 0 d ${frame} S`, ...[[ox - 7, ox - 1.5], [ox + PAGE.w + 1.5, ox + PAGE.w + 7]].map(([a, b]) => `${dash("valley", 5.5)} ${stroke([a, mid], [b, mid])}`), "[] 0 d",
    ...lines(ox, oy + H + 4.6, 3.1, PAGE.w, `Page 3: the card behind. Cut the frame and fold it between the two marks, color inside. To save ink, cut a sheet of colored paper to ${PAGE.w} x ${H} mm (7 x 10 in) instead.`)];

  return pdfFile([guide(c, r, d, w, name), sheet, behind].map((page) => ({ w, h, body: [EXACT, ...page].join("\n") })));
}
/** A line of 100 mm to hold a ruler to. */
const ruler = (x: number, y: number) => [`[] 0 d 0 G 0.3 w ${stroke([x, y], [x + 100, y])} ${Array.from({ length: 11 }, (_, i) => stroke([x + i * 10, y - (i % 5 ? 0.8 : 1.6)], [x + i * 10, y])).join(" ")}`, pdfText(x, y + 3.8, 3.1, "This line is 100 mm long. If yours is not, change the print scale.", SOFT)];

export const STEPS = [
  ["Score the dashed lines", "Go over every dashed line with a ruler and an empty pen. Press, but do not cut."],
  ["Cut the solid lines", "Use a craft knife on a cutting mat. Small shapes first, the outer frame last. Holes fall out."],
  ["Fold", "Dash-dot lines fold away from you: they are the front edges of the straps. All other dashed lines fold toward you. Shut the card slowly and press it flat."],
  ["Add the card behind", "Fold page 3 in half, color inside. Glue it to the back of the sheet, only along the outer edges, so the layers stay free to move."],
] as const;

function guide(c: PopUp, r: Read, d: Dress, w: number, name: string): string[] {
  const m = 16, W = w - 2 * m, half = W / 2, out: string[] = [];
  out.push(...figure(c, r, d, 90, [m + half + 2, 14, half - 2, 66], true));
  out.push(pdfText(m, 24, 10, name, INK, true), pdfText(m, 33.5, 7, "Pop-up card", INK, true));
  out.push(...lines(m, 42, 3.7, half - 4, `Page 2 is the sheet you cut, page 3 the plain card behind it. Shut, it is 7 x 5 in (${PAGE.w} x ${PAGE.h} mm).`));
  out.push(pdfText(m, 60, 3.7, "Try it on plain paper first.", INK, true), ...lines(m, 65.2, 3.7, half - 4, "Then print it on heavy paper, about 65 lb cover (175 gsm). You need a craft knife, a ruler, an empty pen and a glue stick."));

  // The key, with a cut through the card beside it: which corner is which fold.
  const y = 96; out.push(`${INK} RG 0.5 w [] 0 d ${stroke([m, y - 7], [m + W, y - 7])}`, pdfText(m, y, 4.6, "The lines", INK, true));
  ([["Cut", "solid", null], ["Fold toward you (valley)", "dashes: the line sinks, both sides come up", "valley"], ["Fold away from you (mountain)", "dash, dot, dash: the line rises, both sides go down", "mountain"]] as const).forEach(([t, how, kind], i) => out.push(`0 G 0.4 w ${kind ? dash(kind, 26) : "[] 0 d"} ${stroke([m, y + 9 + i * 10], [m + 26, y + 9 + i * 10])} [] 0 d`, pdfText(m + 31, y + 8.4 + i * 10, 3.7, t, INK, true), pdfText(m + 31, y + 12.6 + i * 10, 3.2, how, SOFT)));
  const sx = m + W - 62, sy = y + 32, p = (z: number, u: number): Pt => [sx + 8 + z, sy - u], knee = (z: number, u: number, kind: Fold["kind"]) => { const [a, b] = p(z, u), k = 0.55; return `${kind === "valley" ? "1 1 1 rg" : `${INK} rg`} ${n2(a - 1.3)} ${n2(b)} m ${n2(a - 1.3)} ${n2(b - 1.3 * k)} ${n2(a - 1.3 * k)} ${n2(b - 1.3)} ${n2(a)} ${n2(b - 1.3)} c ${n2(a + 1.3 * k)} ${n2(b - 1.3)} ${n2(a + 1.3)} ${n2(b - 1.3 * k)} ${n2(a + 1.3)} ${n2(b)} c ${n2(a + 1.3)} ${n2(b + 1.3 * k)} ${n2(a + 1.3 * k)} ${n2(b + 1.3)} ${n2(a)} ${n2(b + 1.3)} c ${n2(a - 1.3 * k)} ${n2(b + 1.3)} ${n2(a - 1.3)} ${n2(b + 1.3 * k)} ${n2(a - 1.3)} ${n2(b)} c h B`; };
  out.push(`${INK} RG 0.6 w ${poly([p(0, 33), p(0, 0), p(48, 0)])} S ${poly([p(0, 22), p(20, 22), p(20, 0)])} S 0.4 w`, knee(0, 0, "valley"), knee(0, 22, "valley"), knee(20, 0, "valley"), knee(20, 22, "mountain"), pdfText(...p(23, 22.6), 3.2, "mountain: the front", INK), pdfText(...p(23, 18.6), 3.2, "edge of a strap", INK), pdfText(...p(23, 3.2), 3.2, "valley: all the others", INK), pdfText(...p(6, 23.6), 3, "strap", SOFT), pdfText(...p(9.5, 9), 3, "layer", SOFT));

  const top = y + 43, rowH = 66, col = half + 3; out.push(`${INK} RG 0.5 w ${stroke([m, top - 4], [m + W, top - 4])}`);
  STEPS.forEach(([head, text], i) => {
    const x = m + (i % 2) * col, t = top + 5 + Math.floor(i / 2) * rowH, tx = x + 40;
    out.push(...(i < 2 ? mini(c, r, x, t - 2, 52, i ? "cut" : "fold", d) : figure(c, r, d, i === 2 ? 48 : 90, [x - 1, t - 2, 39, 46], i === 3)));
    out.push(pdfText(tx, t + 1.6, 3.9, `${i + 1}. ${head}`, INK, true), ...lines(tx, t + 7.6, 3.7, half - 41, text));
  });
  return out;
}
