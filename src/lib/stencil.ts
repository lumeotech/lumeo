import { hexToRgb, hsl } from "./color.ts";
import { cleanWords } from "./game/link.ts";
import { simplify, traceMask, type Loop, type Pt } from "./neon.ts";
import { A4, ascii, pdfFile, pdfText } from "./pdf.ts";

/**
 * /stencil: a logo (and a short word) as a spray-paint stencil that can be cut. Works on a 1-bit cut mask (1 = cut
 * away, the paint goes through; 0 = the sheet). A piece of sheet that no sheet path joins to the outside (the middle of
 * an O) would fall out when cut, so it gets bridges: straight strips of sheet across the cut. Then the cut file (SVG in
 * mm), the tiled print (PDF on A4) and the share link. Pure, no browser.
 */

/** The sheet's pieces, 4-connected (pixels that only touch at a corner are not held together). Outside the frame is sheet. */
export function sheetRegions(mask: ArrayLike<number>, w: number, h: number): { label: Int32Array; area: number[]; edge: boolean[]; cx: number[]; cy: number[] } {
  const label = new Int32Array(w * h).fill(-1), area: number[] = [], edge: boolean[] = [], cx: number[] = [], cy: number[] = [], stack: number[] = [];
  for (let s = 0; s < w * h; s++) {
    if (mask[s] || label[s] >= 0) continue;
    const id = area.length;
    let n = 0, sx = 0, sy = 0, touches = false;
    label[s] = id; stack.push(s);
    while (stack.length) {
      const i = stack.pop()!, x = i % w, y = (i / w) | 0;
      n++; sx += x; sy += y;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) touches = true;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) {
        if (j >= 0 && !mask[j] && label[j] < 0) { label[j] = id; stack.push(j); }
      }
    }
    area.push(n); edge.push(touches); cx.push(sx / n); cy.push(sy / n);
  }
  return { label, area, edge, cx, cy };
}

/** How many pieces of sheet would fall out: those not joined to the outside. */
export const islandCount = (mask: ArrayLike<number>, w: number, h: number) => sheetRegions(mask, w, h).edge.filter((e) => !e).length;

export type Bridge = { a: Pt; b: Pt };
export type Stencil = { mask: Uint8Array; w: number; h: number; bridges: Bridge[]; islands: number; filled: number };

/** Sheet pixels within `r` of the segment a–b, ends included: the bridge itself. */
function lay(m: Uint8Array, w: number, h: number, a: Pt, b: Pt, r: number) {
  const x0 = Math.max(0, Math.floor(Math.min(a.x, b.x) - r - 1)), x1 = Math.min(w - 1, Math.ceil(Math.max(a.x, b.x) + r + 1));
  const y0 = Math.max(0, Math.floor(Math.min(a.y, b.y) - r - 1)), y1 = Math.min(h - 1, Math.ceil(Math.max(a.y, b.y) + r + 1));
  const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const u = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / L2)), ex = a.x + dx * u - x, ey = a.y + dy * u - y;
    if (ex * ex + ey * ey <= r * r) m[y * w + x] = 0;
  }
}

/**
 * The cut mask with bridges laid in until every piece of sheet holds to the outside. Each island gets its shortest
 * bridge, and a second one on its far side when it is big enough to swing on one; `bridge` is the bridge's width in
 * pixels. Islands under `speck` pixels are cut away with their surroundings: too small to hold, they would only tear.
 */
export function makeStencil(cut: ArrayLike<number>, w: number, h: number, bridge: number, speck = 12): Stencil {
  const m = Uint8Array.from(cut, (v) => (v ? 1 : 0)), r = Math.max(0.75, bridge / 2), bridges: Bridge[] = [];
  let { label, area, edge, cx, cy } = sheetRegions(m, w, h), filled = 0;
  for (let i = 0; i < m.length; i++) if (!m[i] && !edge[label[i]] && area[label[i]] < speck) m[i] = 1;
  filled = edge.filter((e, id) => !e && area[id] < speck).length;
  ({ label, area, edge, cx, cy } = sheetRegions(m, w, h));
  const islands = edge.filter((e) => !e).length;
  const dist = new Int32Array(w * h), from = new Int32Array(w * h);
  for (let round = 0; round < 64; round++) {
    const loose = edge.flatMap((e, id) => (e ? [] : [id]));
    if (!loose.length) break;
    let laid = 0;
    for (const id of loose) {
      // Out from the island through the cut, nearest first, until the cut meets sheet that already holds.
      dist.fill(-1);
      let queue: number[] = [];
      for (let i = 0; i < m.length; i++) if (label[i] === id) { dist[i] = 0; from[i] = i; queue.push(i); }
      const hits: { a: number; b: number; len: number }[] = [];
      let most = Infinity;
      for (let d = 0; queue.length && d <= most; d++) {
        const next: number[] = [];
        for (const i of queue) {
          const x = i % w, y = (i / w) | 0;
          for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
            const nx = x + ox, ny = y + oy;
            if ((!ox && !oy) || nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const j = ny * w + nx;
            // Already in the next ring: keep whichever island pixel is nearer as the crow flies, so bridges run straight across.
            if (dist[j] === d + 1 && m[j]) {
              const e = (o: number) => Math.hypot((o % w) - nx, ((o / w) | 0) - ny);
              if (e(from[i]) < e(from[j])) from[j] = from[i];
            }
            if (dist[j] >= 0) continue;
            if (!m[j]) {
              // A 4-connected step only: the bridge must meet the sheet along an edge.
              if (edge[label[j]] && (ox === 0 || oy === 0) && d > 0) {
                const a = from[i];
                hits.push({ a, b: j, len: Math.hypot((a % w) - nx, ((a / w) | 0) - ny) });
                if (most === Infinity) most = d * 3 + bridge * 2 + 4;
              }
              continue;
            }
            dist[j] = d + 1; from[j] = from[i]; next.push(j);
          }
        }
        queue = next;
      }
      if (!hits.length) continue;
      hits.sort((p, q) => p.len - q.len);
      const pt = (i: number) => ({ x: i % w, y: (i / w) | 0 }), c = { x: cx[id], y: cy[id] }, first = hits[0];
      const chosen = [first], fa = pt(first.a), fv = { x: fa.x - c.x, y: fa.y - c.y };
      // A second bridge on the far side, unless the island is small next to the bridge.
      if (area[id] > (bridge * 6) ** 2) {
        const far = hits.find((q) => {
          const p = pt(q.a), v = { x: p.x - c.x, y: p.y - c.y }, n = Math.hypot(v.x, v.y) * Math.hypot(fv.x, fv.y);
          return n > 0 && (v.x * fv.x + v.y * fv.y) / n < -0.2 && q.len <= first.len * 3 + bridge * 4;
        });
        if (far) chosen.push(far);
      }
      for (const q of chosen) {
        const a = pt(q.a), b = pt(q.b), L = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
        // Run a little into the sheet at both ends so the strip joins it squarely.
        const A = { x: a.x - ux * r, y: a.y - uy * r }, B = { x: b.x + ux * r, y: b.y + uy * r };
        lay(m, w, h, A, B, r);
        bridges.push({ a: A, b: B });
        laid++;
      }
    }
    if (!laid) break;
    ({ label, area, edge, cx, cy } = sheetRegions(m, w, h));
  }
  return { mask: m, w, h, bridges, islands, filled };
}

/** The box round the cut pixels. */
export function cutBox(mask: ArrayLike<number>, w: number, h: number): { x: number; y: number; w: number; h: number } {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let i = 0; i < w * h; i++) if (mask[i]) { const x = i % w, y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return x1 < 0 ? { x: 0, y: 0, w: 0, h: 0 } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

export const SIZES_CM = [10, 20, 40, 60] as const;
export type SizeCm = (typeof SIZES_CM)[number];
export const BRIDGES = ["thin", "normal", "sturdy"] as const;
export type BridgeWidth = (typeof BRIDGES)[number];
/** Bridge widths in mm: thin enough to hide in the spray, wide enough not to tear in thin sheet. */
export const BRIDGE_MM: Record<BridgeWidth, number> = { thin: 2, normal: 3.5, sturdy: 6 };
export const BRIDGE_NAME: Record<BridgeWidth, string> = { thin: "Thin", normal: "Normal", sturdy: "Sturdy" };
/** Sheet left round the art, in mm, so the spray has somewhere to land. */
export const MARGIN_MM = 20;

/** Corners rounded by at most `r` along each side (Chaikin's cut, bounded): the pixel steps melt, real corners stay sharp. */
export function round(l: Loop, r: number, passes = 2): Loop {
  let p = l;
  for (let k = 0; k < passes; k++) p = p.flatMap((a, i) => {
    const b = p[(i + 1) % p.length], u = Math.min(0.25, r / (Math.hypot(b.x - a.x, b.y - a.y) || 1));
    return [{ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u }, { x: b.x - (b.x - a.x) * u, y: b.y - (b.y - a.y) * u }];
  });
  return p;
}

/** A whole stencil for an art width in mm: the bridges at their width in mm, the cut paths in mm on the sheet. */
export function stencilFor(cut: ArrayLike<number>, w: number, h: number, widthMm: number, bridgeMm: number) {
  const box = cutBox(cut, w, h), mmPx = widthMm / Math.max(1, box.w), st = makeStencil(cut, w, h, bridgeMm / mmPx);
  const toMm = (p: Pt) => ({ x: (p.x - box.x) * mmPx + MARGIN_MM, y: (p.y - box.y) * mmPx + MARGIN_MM });
  // The pixel steps rounded off within a pixel, then straight runs kept within a sixth of a mm (never under the steps' size).
  const loops = traceMask(st.mask, w, h).filter((l) => l.length >= 3).map((l) => simplify(round(l, 0.75), Math.max(0.5, 0.15 / mmPx)).map(toMm));
  return { stencil: st, loops, box, mmPx, sheet: { w: box.w * mmPx + MARGIN_MM * 2, h: box.h * mmPx + MARGIN_MM * 2 } };
}

const n2 = (v: number) => (Math.round(v * 100) / 100).toString();
const d = (l: Loop) => `M${l.map((p) => `${n2(p.x)} ${n2(p.y)}`).join("L")}Z`;

/** The cut file: one closed path per cut in black hairline, the sheet's edge in blue, all in mm. */
export function cutSvg(loops: Loop[], sheet: { w: number; h: number }, title: string): string {
  const W = n2(sheet.w), H = n2(sheet.h), esc = title.replace(/[<>&"]/g, "");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}">
<title>${esc} stencil, cut file (mm)</title>
<path id="sheet-edge" d="M0 0H${W}V${H}H0Z" fill="none" stroke="#0057FF" stroke-width="0.2"/>
<g id="cuts" fill="none" stroke="#000000" stroke-width="0.1">
${loops.map((l) => `<path d="${d(l)}"/>`).join("\n")}
</g>
</svg>
`;
}

/** The blank edge a home printer leaves, in mm, and how far neighbouring pages overlap for taping. */
export const PAGE_MARGIN = 10, OVERLAP = 12;

/** How a sheet W × H mm splits onto A4 pages: portrait or landscape, whichever takes fewer. */
export function tilePlan(W: number, H: number) {
  const fit = (pw: number, ph: number) => {
    const aw = pw - PAGE_MARGIN * 2, ah = ph - PAGE_MARGIN * 2;
    const count = (len: number, a: number) => (len <= a ? 1 : Math.ceil((len - OVERLAP) / (a - OVERLAP)));
    return { pw, ph, aw, ah, cols: count(W, aw), rows: count(H, ah) };
  };
  const p = fit(A4.w, A4.h), l = fit(A4.h, A4.w), best = l.cols * l.rows < p.cols * p.rows ? l : p;
  const pages: { col: number; row: number; x: number; y: number }[] = [];
  for (let row = 0; row < best.rows; row++) for (let col = 0; col < best.cols; col++) pages.push({ col, row, x: col * (best.aw - OVERLAP), y: row * (best.ah - OVERLAP) });
  return { ...best, pages };
}

/**
 * A sheet split onto A4 pages, each cropped to the printable area, with crop marks at its corners, a dashed line where
 * the next page overlaps and the page's place in the grid. `body` draws the sheet in mm; `whole` is the line under a sheet
 * that fits on one page. Pages `holds` says no to (by the area of the sheet they show) are left out.
 */
export function tilePages(sheet: { w: number; h: number }, body: string, name: string, whole: string, holds: (x: number, y: number, w: number, h: number) => boolean = () => true): { w: number; h: number; body: string }[] {
  const t = tilePlan(sheet.w, sheet.h), one = t.pages.length === 1, shown = t.pages.filter((pg) => one || holds(pg.x, pg.y, t.aw, t.ah));
  return shown.map((pg, i) => {
    const m = PAGE_MARGIN, aw = t.aw, ah = t.ah, out: string[] = [];
    // A single page centres the sheet; tiles start at the area's corner.
    const ox = one ? m + (aw - sheet.w) / 2 : m - pg.x, oy = one ? m + (ah - sheet.h) / 2 : m - pg.y;
    out.push(`q ${m} ${m} ${aw} ${ah} re W n 1 0 0 1 ${n2(ox)} ${n2(oy)} cm ${body}`);
    out.push(`0.25 w 0.2 0.34 1 RG 0 0 ${n2(sheet.w)} ${n2(sheet.h)} re S Q`);
    const mark = 6, g = 1.5;
    out.push("0.15 w 0 G");
    for (const [x, y, sx, sy] of [[m, m, -1, -1], [m + aw, m, 1, -1], [m, m + ah, -1, 1], [m + aw, m + ah, 1, 1]]) {
      out.push(`${x + sx * g} ${y} m ${x + sx * (g + mark)} ${y} l S ${x} ${y + sy * g} m ${x} ${y + sy * (g + mark)} l S`);
    }
    if (!one) {
      out.push("[1.5 1.5] 0 d 0.55 G");
      if (pg.col > 0) out.push(`${m + OVERLAP} ${m} m ${m + OVERLAP} ${m + ah} l S`);
      if (pg.row > 0) out.push(`${m} ${m + OVERLAP} m ${m + aw} ${m + OVERLAP} l S`);
      out.push("[] 0 d");
    }
    const label = one ? whole : `${name}, page ${i + 1} of ${shown.length} (row ${pg.row + 1}, column ${pg.col + 1}). Print at 100%. The strip before a dashed line repeats the page before: lay it on top, match, tape.`;
    out.push(pdfText(m, t.ph - m + 4.5, 2.6, label));
    return { w: t.pw, h: t.ph, body: out.join("\n") };
  });
}

/** The print: the cuts filled black on A4 pages. Vector. */
export function tiledPdf(loops: Loop[], sheet: { w: number; h: number }, title: string): Uint8Array {
  const name = `${ascii(title).slice(0, 24) || "Stencil"} stencil`, shapes = loops.map((l) => `${l.map((p, i) => `${n2(p.x)} ${n2(p.y)} ${i ? "l" : "m"}`).join(" ")} h`).join("\n");
  return pdfFile(tilePages(sheet, `0 g\n${shapes}\nf`, name, `${name}, ${n2(sheet.w / 10)} x ${n2(sheet.h / 10)} cm sheet. Print at 100%, cut out the black.`));
}

/** The wall's own middle tone. */
const WALL_TONE: Record<StencilWall, string> = { concrete: "#8F8C88", brick: "#8E4A36" };

/** The spray color: whichever of the kit's colors (or near-black) stands out most from the wall, a brand color ahead of a grey. */
export function sprayColor(palette: string[], wall: StencilWall): string {
  const w = hexToRgb(WALL_TONE[wall]), far = (c: string) => { const x = hexToRgb(c); return Math.hypot(x[0] - w[0], x[1] - w[1], x[2] - w[2]) + 80 * hsl(x)[1]; };
  return [...palette, "#141414"].reduce((a, b) => (far(b) > far(a) ? b : a));
}

export const WALLS = ["concrete", "brick"] as const;
export type StencilWall = (typeof WALLS)[number];
export const WALL_NAME: Record<StencilWall, string> = { concrete: "Concrete", brick: "Brick" };
export const WORD_MAX = 14;
export const cleanStencilWord = (v: unknown) => cleanWords(v, WORD_MAX);

type Look = { size: SizeCm; bridge: BridgeWidth; wall: StencilWall };

/** The share link: a ready-made kit by its id with the word in the address, or the whole kit packed after the # in /play's format. */
export function stencilLink(origin: string, look: Look, kit: { id: string; word: string } | { packed: string }): string {
  const q = new URLSearchParams({ cm: String(look.size), bridge: look.bridge, wall: look.wall });
  if ("packed" in kit) return `${origin}/stencil?${q}#${kit.packed}`;
  q.set("kit", kit.id);
  if (kit.word) q.set("t", kit.word);
  return `${origin}/stencil?${q}`;
}

/** What a /stencil address asks for; anything it does not know falls back to the defaults. */
export function readStencilLink(search: string, hash: string): Look & { kit: string | null; word: string | null; packed: string | null } {
  const q = new URLSearchParams(search), size = Number(q.get("cm")) as SizeCm, bridge = q.get("bridge") as BridgeWidth, wall = q.get("wall") as StencilWall, packed = hash.replace(/^#/, "");
  return {
    size: SIZES_CM.includes(size) ? size : 20,
    bridge: BRIDGES.includes(bridge) ? bridge : "normal",
    wall: WALLS.includes(wall) ? wall : "concrete",
    kit: q.get("kit") || null,
    word: q.has("t") ? cleanStencilWord(q.get("t")) : null,
    packed: packed.length > 1 ? packed : null,
  };
}
