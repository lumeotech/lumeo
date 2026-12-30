import { ascii, pdfText } from "@/lib/pdf";
import { hexToRgb } from "@/lib/color";
import { partName, partsOf, type Brick, type Build } from "@/lib/bricks";

/**
 * The building instructions: one page a step, drawn at a slant from above the way brick instructions are, with the
 * step's own bricks bright and outlined and the ones already there pale. The same shapes go to a canvas or a PDF.
 * Millimeters, y down.
 */
export const PAPERS = { letter: { name: "US Letter", w: 279.4, h: 215.9 }, a4: { name: "A4", w: 297, h: 210 } } as const;
export type PaperId = keyof typeof PAPERS;
type Shape =
  | { k: "poly"; pts: number[]; fill?: string; line?: string; width?: number; /** A path that is only drawn along, not closed. */ open?: boolean }
  /** Round studs lying in the slanted plane: their middles, and the plane as a matrix. */
  | { k: "dots"; at: number[]; m: [number, number, number, number]; r: number; fill: string }
  | { k: "text"; x: number; y: number; size: number; text: string; color: string; bold?: boolean; end?: boolean };
export type Page = { w: number; h: number; shapes: Shape[] };

const INK = "#15171C", TURN = -0.32, LEAN = 0.98;
const mix = (hex: string, to: string, k: number) => { const a = hexToRgb(hex), b = hexToRgb(to); return `#${a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, "0")).join("")}`; };
/** Black lines do not show on black or dark blue bricks: those get light ones. */
const lineOn = (hex: string) => { const [r, g, b] = hexToRgb(hex); return 0.3 * r + 0.6 * g + 0.1 * b < 60 ? "#C4C8CE" : INK; };
/** Studs and courses to paper: `k` mm a stud, the point (0, 0, 0) at (x, y). */
function slant(k: number, x: number, y: number) {
  const c = Math.cos(TURN), s = Math.sin(TURN), e = Math.sin(LEAN), up = Math.cos(LEAN) * 1.2;
  const m: [number, number, number, number] = [c * k, s * e * k, -s * k, c * e * k];
  return { m, p: (a: number, b: number, z: number): [number, number] => [x + m[0] * a + m[2] * b, y + m[1] * a + m[3] * b - z * up * k] };
}
type Tone = (b: Brick, i: number) => { hex: string; edge: string; width: number };

/** Bricks drawn from the bottom course up; in a course the sides first, then the tops, which nothing in it can cover. */
function pile(out: Shape[], bricks: Brick[], tone: Tone, n: number, view: ReturnType<typeof slant>, from = 0) {
  const top = bricks.reduce((m, b) => Math.max(m, b.z), -1), full = (z: number) => { const f = new Uint8Array(n * n); for (const b of bricks) if (b.z === z) for (let y = b.y; y < b.y + b.d; y++) f.fill(1, y * n + b.x, y * n + b.x + b.w); return f; };
  const { p, m } = view, quad = (a: [number, number, number], b: [number, number, number], c: [number, number, number], d: [number, number, number]) => [a, b, c, d].flatMap((v) => p(...v));
  let here = full(0);
  for (let z = 0; z <= top; z++) {
    const over = full(z + 1), own = bricks.map((b, i) => ({ b, i })).filter((o) => o.b.z === z), sides: { far: number; shape: Shape }[] = [], studs = new Map<string, number[]>();
    for (const { b, i } of own) {
      const t = tone(b, i + from), { x, y, w, d } = b, line = { line: t.edge, width: t.width };
      // The viewer stands in front and a little to the left, so the front and the left sides show.
      let run = -1;
      for (let a = x; a <= x + w; a++) { const bare = a < x + w && (y + d >= n || !here[(y + d) * n + a]); if (bare && run < 0) run = a; if (!bare && run >= 0) { sides.push({ far: (run + a) / 2 * m[1] + (y + d) * m[3], shape: { k: "poly", pts: quad([run, y + d, z], [a, y + d, z], [a, y + d, z + 1], [run, y + d, z + 1]), fill: mix(t.hex, "#000000", 0.2), ...line } }); run = -1; } }
      run = -1;
      for (let a = y; a <= y + d; a++) { const bare = a < y + d && (x === 0 || !here[a * n + x - 1]); if (bare && run < 0) run = a; if (!bare && run >= 0) { sides.push({ far: x * m[1] + (run + a) / 2 * m[3], shape: { k: "poly", pts: quad([x, run, z], [x, a, z], [x, a, z + 1], [x, run, z + 1]), fill: mix(t.hex, "#000000", 0.36), ...line } }); run = -1; } }
      const at = studs.get(t.hex) ?? []; studs.set(t.hex, at);
      for (let v = y; v < y + d; v++) for (let u = x; u < x + w; u++) if (!over[v * n + u]) at.push(u + 0.5, v + 0.5);
    }
    out.push(...sides.sort((a, b) => a.far - b.far).map((s) => s.shape));
    const tops = own.map(({ b, i }) => { const t = tone(b, i + from); return { t, s: { k: "poly", pts: quad([b.x, b.y, z + 1], [b.x + b.w, b.y, z + 1], [b.x + b.w, b.y + b.d, z + 1], [b.x, b.y + b.d, z + 1]), fill: t.hex, line: t.edge, width: t.width } as Shape }; });
    out.push(...tops.sort((a, b) => a.t.width - b.t.width).map((t) => t.s));
    for (const [hex, at] of studs) if (at.length) out.push(...knobs(at, hex, z + 1, view));
    here = over;
  }
}
function knobs(at: number[], hex: string, z: number, { p, m }: ReturnType<typeof slant>): Shape[] {
  const on = (h: number) => { const o: number[] = []; for (let i = 0; i < at.length; i += 2) o.push(...p(at[i], at[i + 1], z + h)); return o; };
  return [{ k: "dots", at: on(0), m, r: 0.345, fill: mix(hex, "#000000", 0.42) }, { k: "dots", at: on(0.09), m, r: 0.315, fill: mix(hex, "#000000", 0.26) }, { k: "dots", at: on(0.17), m, r: 0.3, fill: mix(hex, "#FFFFFF", 0.16) }];
}

const icon = (out: Shape[], w: number, d: number, hex: string, x: number, y: number, k: number) => { const v = slant(k, x, y); pile(out, [{ x: 0, y: 0, z: 0, w: d, d: w, color: 0 }], () => ({ hex, edge: lineOn(hex) === INK ? mix(hex, "#000000", 0.55) : lineOn(hex), width: 0.25 }), d + 1, v); };

/** Page `s` of the instructions: what is built after step s, and the bricks that step takes. */
export function stepPage(b: Build, s: number, paper: PaperId): Page {
  const { w, h } = PAPERS[paper], shapes: Shape[] = [], step = b.steps[s], hex = b.colors.map((c) => c.hex), n = b.plate, parts = partsOf(b, step.from, step.to);
  // The parts take a column on the left, the model the rest.
  const left = 82, reach = n * (Math.abs(Math.cos(TURN)) + Math.abs(Math.sin(TURN))), k = Math.min((w - left - 16) / reach, (h - 26) / (reach * Math.sin(LEAN) + b.courses * 1.2 * Math.cos(LEAN))), v = slant(k, 0, 0), mid = v.p(n / 2, n / 2, b.courses / 2), view = slant(k, left + (w - left - 8) / 2 - mid[0], h / 2 - mid[1]);
  // The plate is pale like the bricks already there: a black one on every page would only cost ink.
  const plate = (z: number) => [[0, 0], [n, 0], [n, n], [0, n]].flatMap(([a, c]) => view.p(a, c, z)), p = (a: number, c: number, z: number) => view.p(a, c, z), pc = mix(b.plateColor.hex, "#FFFFFF", 0.62), rim = mix(pc, "#000000", 0.35);
  shapes.push({ k: "poly", pts: [...p(0, n, 0), ...p(n, n, 0), ...p(n, n, -0.35), ...p(0, n, -0.35)], fill: mix(pc, "#000000", 0.25), line: rim, width: 0.3 }, { k: "poly", pts: [...p(0, 0, 0), ...p(0, n, 0), ...p(0, n, -0.35), ...p(0, 0, -0.35)], fill: mix(pc, "#000000", 0.4), line: rim, width: 0.3 }, { k: "poly", pts: plate(0), fill: pc, line: rim, width: 0.3 });
  const there = b.bricks.slice(0, step.to), full = new Uint8Array(n * n), bare: number[] = [];
  for (const q of there) if (!q.z) for (let y = q.y; y < q.y + q.d; y++) full.fill(1, y * n + q.x, y * n + q.x + q.w);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!full[y * n + x]) bare.push(x + 0.5, y + 0.5);
  shapes.push(...knobs(bare, pc, 0, view).filter((_, i) => i !== 1));
  pile(shapes, there, (q, i) => (i >= step.from ? { hex: hex[q.color], edge: lineOn(hex[q.color]), width: 0.55 } : { hex: mix(hex[q.color], "#FFFFFF", 0.5), edge: mix(hex[q.color], "#6b6b6b", 0.35), width: 0.18 }), n, view);

  shapes.push({ k: "text", x: 11, y: 44, size: 46, text: String(s + 1), color: INK, bold: true });
  shapes.push({ k: "text", x: 12.6, y: 55, size: 8, text: `of ${b.steps.length}`, color: INK });
  const row = Math.min(17, (h - 80) / parts.length);
  parts.forEach((q, i) => { const y = 72 + i * row, z = Math.min(4.6, row * 0.3); shapes.push({ k: "text", x: 12, y: y + 3.4, size: Math.min(9.5, row * 0.62), text: `${q.count}x`, color: INK, bold: true }); icon(shapes, q.w, q.d, hex[q.color], 38, y + 1.4, z); });
  return { w, h, shapes };
}

/** What to buy, by color and size; as many pages as it takes. */
export function partsPages(b: Build, paper: PaperId, name: string): Page[] {
  const { w, h } = PAPERS[paper], parts = partsOf(b), pages: Page[] = [], cols = 3, row = 20, top = 64, rows = Math.floor((h - top - 14) / row), each = cols * rows, cell = (w - 24) / cols;
  for (let at = 0; at < parts.length; at += each) {
    const title = at ? "Parts list, continued" : ascii(name).trim() || "Your logo";
    // Helvetica Bold is at most about 0.7 of its size wide a letter on average, so a long name gets smaller letters.
    const shapes: Shape[] = [{ k: "text", x: 12, y: 32, size: Math.min(24, (w - 24) / (title.length * 0.7)), text: title, color: INK, bold: true }];
    shapes.push({ k: "text", x: 12, y: 45, size: 6, text: `${b.bricks.length} bricks in ${b.steps.length} steps. One ${b.plate} x ${b.plate} base plate, ${b.plateColor.name.toLowerCase()}. ${((b.plate * 8) / 25.4).toFixed(1)} in (${((b.plate * 8) / 10).toFixed(1)} cm) across.`, color: INK });
    parts.slice(at, at + each).forEach((q, i) => {
      const x = 12 + Math.floor(i / rows) * cell, y = top + (i % rows) * row, c = b.colors[q.color];
      icon(shapes, q.w, q.d, c.hex, x + 2, y + 2, 4.4);
      shapes.push({ k: "text", x: x + 31, y: y + 3, size: 9, text: `${q.count}x`, color: INK, bold: true }, { k: "text", x: x + 31, y: y + 9.4, size: 5, text: `${partName(q)}, ${c.name}`, color: INK });
    });
    pages.push({ w, h, shapes });
  }
  return pages;
}

/** `k` pixels a millimeter. */
export function paintPage(ctx: CanvasRenderingContext2D, page: Page, k: number, face = "Helvetica, Arial, sans-serif") {
  ctx.setTransform(k, 0, 0, k, 0, 0); ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, page.w, page.h); ctx.lineJoin = "round";
  for (const s of page.shapes) {
    if (s.k === "poly") {
      ctx.beginPath(); for (let i = 0; i < s.pts.length; i += 2) ctx.lineTo(s.pts[i], s.pts[i + 1]); if (!s.open) ctx.closePath();
      if (s.fill) { ctx.fillStyle = s.fill; ctx.fill(); }
      if (s.line) { ctx.strokeStyle = s.line; ctx.lineWidth = s.width ?? 0.2; ctx.stroke(); }
    } else if (s.k === "dots") {
      ctx.fillStyle = s.fill;
      for (let i = 0; i < s.at.length; i += 2) { ctx.setTransform(s.m[0] * k, s.m[1] * k, s.m[2] * k, s.m[3] * k, s.at[i] * k, s.at[i + 1] * k); ctx.beginPath(); ctx.arc(0, 0, s.r, 0, 7); ctx.fill(); }
      ctx.setTransform(k, 0, 0, k, 0, 0);
    } else { ctx.font = `${s.bold ? 700 : 400} ${s.size}px ${face}`; ctx.fillStyle = s.color; ctx.textAlign = s.end ? "right" : "left"; ctx.fillText(s.text, s.x, s.y); }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

const f2 = (v: number) => String(Math.round(v * 100) / 100), paint = (hex: string) => hexToRgb(hex).map((v) => f2(v / 255)).join(" ");
/** The page as a PDF drawing (lib/pdf). A stud is a dot: a line of no length with round ends, drawn in the slanted plane. */
export function pdfPage({ w, h, shapes }: Page): { w: number; h: number; body: string } {
  const out: string[] = ["1 j"];
  for (const s of shapes) {
    if (s.k === "poly") {
      const path = s.pts.reduce((t, v, i) => t + (i % 2 ? `${f2(v)} ${i === 1 ? "m" : "l"} ` : `${f2(v)} `), "");
      out.push(`${s.fill ? `${paint(s.fill)} rg ` : ""}${s.line ? `${paint(s.line)} RG ${f2(s.width ?? 0.2)} w ` : ""}${path}${s.fill && s.line ? "b" : s.fill ? "f" : s.open ? "S" : "s"}`);
    } else if (s.k === "dots") {
      const [a, b, c, d] = s.m, det = a * d - b * c;
      out.push(`q ${[a, b, c, d].map((v) => v.toFixed(4)).join(" ")} 0 0 cm 1 J ${paint(s.fill)} RG ${f2(s.r * 2)} w`);
      for (let i = 0; i < s.at.length; i += 2) { const x = f2((d * s.at[i] - c * s.at[i + 1]) / det), y = f2((a * s.at[i + 1] - b * s.at[i]) / det); out.push(`${x} ${y} m ${x} ${y} l`); }
      out.push("S Q");
    } else out.push(pdfText(s.x, s.y, s.size, s.text, paint(s.color), s.bold));
  }
  return { w, h, body: out.join("\n") };
}
