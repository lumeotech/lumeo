import type { Market } from "./chain-hub.ts";
import { contrast, hexToRgb, rgbToHex } from "./color.ts";
import { formatById, type FormatId } from "./formats.ts";
import { colorOf, SAMPLE_KIT, textPair, type FontKey, type Kit } from "./kit.ts";
import { fit, measure, type Layer, type Layout, type PathLayer, type Rect, type TextBlock } from "./layout.ts";

/**
 * The example visuals on a project's hub page: one set over five channels (post, story, square, market card, X banner),
 * drawn from the kit and public facts only. Shapes are seeded by the token's address, so two projects with close
 * colors still get different sets. The logo file is only placed whole, never redrawn: on a coin's face or in a square
 * of the banner's grid. Pure, like the layout engine: the page draws these plans with LayoutSvg.
 */
export type VisualFacts = { token: string; name: string; symbol: string; site: string | null; line: string; market: Market | null; /** The logo file's own background, when it has one (an app icon): it goes under the logo, so the file's edge does not show. */ plate?: string | null };

const WHITE = "#FFFFFF", BLACK = "#0B0A0A";
const f1 = (v: number) => Math.round(v * 10) / 10;
const usd = (n: number) => `$${Math.trunc(n).toLocaleString("en-US")}`;
/** `t` of the way from one color to the other. */
const mix = (a: string, b: string, t: number) => { const x = hexToRgb(a), y = hexToRgb(b); return rgbToHex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t) as [number, number, number]); };

type Ctx = { kit: Kit; W: number; H: number; ground: string; text: string; accent: string; second: string; plate: string; rnd: () => number; out: Layer[] };

/** The kit's text or ground color when it reads on `bg`, else black or white, whichever reads better. */
const inkOn = (c: Ctx, bg: string) =>
  [c.text, c.ground].filter((x) => contrast(x, bg) >= 4.5).sort((a, b) => contrast(b, bg) - contrast(a, bg))[0] ?? (contrast(WHITE, bg) >= contrast(BLACK, bg) ? WHITE : BLACK);

export function context(kit: Kit, f: Pick<VisualFacts, "token" | "plate">, id: FormatId, n: number): Ctx {
  const { width: W, height: H } = formatById(id)!, { text, ground } = textPair(kit);
  let s = (parseInt(f.token.slice(2, 10), 16) ^ Math.imul(n + 1, 0x9e3779b1)) >>> 0 || 1;
  const rnd = () => ((s = (Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9) >>> 0) / 4294967296);
  const accent = colorOf(kit, "accent") ?? text;
  return { kit, W, H, ground, text, accent, second: colorOf(kit, "extra") ?? mix(accent, text, 0.55), plate: f.plate ?? ground, rnd, out: [] };
}

const done = (c: Ctx, id: FormatId): Layout => {
  const all = { x: 0, y: 0, w: c.W, h: c.H };
  return { id: `hub-${id}`, variant: "poster", format: id, width: c.W, height: c.H, ground: c.ground, usesBackground: false, layers: c.out, safe: all, logoClear: all, checks: [], pass: true };
};

// ---- shapes ----------------------------------------------------------------------------------------------------

export const rect = (c: Ctx, r: Rect, color: string, o: { opacity?: number; radius?: number; sweep?: string[] } = {}) =>
  c.out.push({ type: "fill", shape: "rect", rect: r, color, opacity: o.opacity ?? 1, radius: o.radius ?? 0, ...(o.sweep ? { sweep: o.sweep } : {}) });
const disc = (c: Ctx, x: number, y: number, r: number, color: string, o: { opacity?: number; sweep?: string[]; ring?: string } = {}) =>
  c.out.push({ type: "fill", shape: "circle", rect: { x: x - r, y: y - r, w: 2 * r, h: 2 * r }, color, opacity: o.opacity ?? 1, radius: 0, ...(o.sweep ? { sweep: o.sweep } : {}), ...(o.ring ? { fx: { stroke: { color: o.ring, width: r * 0.012, opacity: 0.55 } } } : {}) });
const path = (c: Ctx, d: string, o: Partial<PathLayer>) =>
  c.out.push({ type: "path", name: "Shape", d, rect: { x: 0, y: 0, w: c.W, h: c.H }, fill: null, fillOpacity: 1, stroke: null, strokeWidth: 0, opacity: 1, ...o });

/** The logo, whole, as large as `w` x `h` allows. */
function logo(c: Ctx, x: number, y: number, w: number, h: number) {
  const a = c.kit.logo.aspect, lw = Math.min(w, h * a), lh = lw / a;
  c.out.push({ type: "logo", rect: { x: x - lw / 2, y: y - lh / 2, w: lw, h: lh } });
}

/** The token as a thick coin in kit colors: a milled edge pushed back toward `dx`,`dy`, and the logo on the face, its diagonal `mark` radii. */
export function coin(c: Ctx, x: number, y: number, r: number, dx: number, dy: number, face = c.accent, mark = 1.36) {
  const len = Math.hypot(dx, dy), nx = (-dy / len) * r, ny = (dx / len) * r, edge = mix(face, BLACK, 0.42);
  const shade = contrast(c.ground, BLACK) > 8 ? 0.24 : 0.4;
  c.out.push({ type: "gradient", rect: { x: x + dx * 1.6 - r * 1.5, y: y + dy * 1.6 - r * 1.5, w: r * 3, h: r * 3 }, color: BLACK, dir: "r", stops: [[0, shade], [0.6, shade * 0.8], [0.78, shade * 0.3], [1, 0]] });
  path(c, `M${f1(x + nx)} ${f1(y + ny)}L${f1(x + dx + nx)} ${f1(y + dy + ny)}A${f1(r)} ${f1(r)} 0 0 1 ${f1(x + dx - nx)} ${f1(y + dy - ny)}L${f1(x - nx)} ${f1(y - ny)}Z`, { fill: edge });
  disc(c, x + dx, y + dy, r, edge);
  const at = Math.atan2(dy, dx);
  let mill = "";
  for (let k = -17; k <= 17; k++) { const a = at + (k / 17) * (Math.PI / 2) * 0.98, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; mill += `M${f1(px)} ${f1(py)}L${f1(px + dx)} ${f1(py + dy)}`; }
  path(c, mill, { stroke: mix(face, WHITE, 0.25), strokeWidth: Math.max(1.5, r * 0.011), opacity: 0.5 });
  disc(c, x, y, r, face, { sweep: [mix(face, WHITE, 0.38), face, mix(face, BLACK, 0.14)] });
  disc(c, x, y, r * 0.86, mix(face, BLACK, 0.3));
  disc(c, x, y, r * 0.845, c.plate, { ring: mix(face, WHITE, 0.3) });
  // The logo's box sits inside the face: its diagonal is the face's diameter, less a margin.
  const a = c.kit.logo.aspect, d = r * mark, w = (d * a) / Math.hypot(a, 1);
  logo(c, x, y, w, w / a);
}

/** What fills a field of color, one of four by the token: arcs, stripes, rays or dots. */
export function motif(c: Ctx, r: Rect, on: string, kind: number) {
  const a = on === c.second ? c.accent : c.second, b = mix(on, contrast(WHITE, on) > contrast(BLACK, on) ? WHITE : BLACK, 0.16), big = Math.max(r.w, r.h);
  const clip = (x: number, y: number) => [Math.max(r.x, Math.min(r.x + r.w, x)), Math.max(r.y, Math.min(r.y + r.h, y))];
  if (kind === 0) {
    // Quarter rings out of one corner of the field.
    const top = c.rnd() < 0.5, step = Math.min(r.w, r.h) / 5.5, cx = r.x + r.w, cy = top ? r.y : r.y + r.h;
    for (let k = 5; k >= 1; k--) {
      const q = k * step, s = top ? 1 : -1;
      path(c, `M${f1(cx)} ${f1(cy + s * q)}A${f1(q)} ${f1(q)} 0 0 ${top ? 1 : 0} ${f1(cx - q)} ${f1(cy)}L${f1(cx)} ${f1(cy)}Z`, { fill: [a, on, b][k % 3] });
    }
  } else if (kind === 1) {
    // Diagonal stripes, cut by the field's own edges.
    const n = 7, w = (r.w + r.h) / n;
    for (let k = 0; k < n; k++) {
      const x0 = r.x - r.h + k * w;
      // Both long sides, with a point where each crosses the field's left and right edge, so the cut is straight.
      const side = (x: number) => [0, r.x - x, r.x + r.w - x, r.h].filter((t) => t >= 0 && t <= r.h).sort((p, q) => p - q).map((t): [number, number] => [x + t, r.y + r.h - t]);
      const pts = [...side(x0), ...side(x0 + w * 0.5).reverse()];
      path(c, `M${pts.map(([x, y]) => clip(x, y).map(f1).join(" ")).join("L")}Z`, { fill: k % 3 === 1 ? a : b });
    }
  } else if (kind === 2) {
    // Rays from the field's middle.
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2, turn = c.rnd() * 0.3;
    const hit = (t: number) => { const dx = Math.cos(t), dy = Math.sin(t), k = Math.min(Math.abs(r.w / 2 / (dx || 1e-9)), Math.abs(r.h / 2 / (dy || 1e-9))); return `${f1(cx + dx * k)} ${f1(cy + dy * k)}`; };
    for (let k = 0; k < 14; k++) {
      const t0 = turn + (k / 14) * Math.PI * 2, pts = [0, 1, 2, 3, 4, 5, 6].map((j) => hit(t0 + (j / 6) * (Math.PI / 14)));
      path(c, `M${f1(cx)} ${f1(cy)}L${pts.join("L")}Z`, { fill: k % 3 === 1 ? a : b });
    }
  } else {
    // Dots that shrink away from one corner.
    const step = big / 15, left = c.rnd() < 0.5;
    let d = "";
    for (let y = r.y + step / 2; y < r.y + r.h; y += step) for (let x = r.x + step / 2; x < r.x + r.w; x += step) {
      const t = Math.hypot(x - (left ? r.x : r.x + r.w), y - r.y) / (big * 1.15), q = step * 0.46 * Math.max(0, 1 - t);
      if (q > 1) d += `M${f1(x - q)} ${f1(y)}a${f1(q)} ${f1(q)} 0 1 0 ${f1(2 * q)} 0a${f1(q)} ${f1(q)} 0 1 0 ${f1(-2 * q)} 0Z`;
    }
    path(c, d, { fill: a });
  }
}

/** A grid of square blocks in kit colors, `logos` of them holding the logo. */
function blocks(c: Ctx, x0: number, cols: number, n: number, s: number, logos: number) {
  const inks = [c.accent, c.second, c.text, mix(c.ground, c.accent, 0.3)], marks = new Set<number>();
  while (marks.size < logos) marks.add(Math.floor(c.rnd() * cols * n));
  for (let i = 0; i < cols * n; i++) {
    const x = x0 + (i % cols) * s, y = Math.floor(i / cols) * s, a = Math.floor(c.rnd() * 4), b = (a + 1 + Math.floor(c.rnd() * 3)) % 4, kind = Math.floor(c.rnd() * 5), q = Math.floor(c.rnd() * 4);
    if (marks.has(i)) { rect(c, { x, y, w: s + 0.5, h: s + 0.5 }, c.plate); logo(c, x + s / 2, y + s / 2, s * 0.66, s * 0.66); continue; }
    rect(c, { x, y, w: s + 0.5, h: s + 0.5 }, inks[a]);
    const [X, Y] = [[x, y], [x + s, y], [x + s, y + s], [x, y + s]][q], [P, Q] = [[[x + s, y], [x, y + s]], [[x + s, y + s], [x, y]], [[x, y + s], [x + s, y]], [[x, y], [x + s, y + s]]][q];
    if (kind <= 1) path(c, `M${X} ${Y}L${P[0]} ${P[1]}A${s} ${s} 0 0 1 ${Q[0]} ${Q[1]}Z`, { fill: inks[b] });
    else if (kind === 2) disc(c, x + s / 2, y + s / 2, s * 0.32, inks[b]);
    else if (kind === 3) path(c, `M${X} ${Y}L${P[0]} ${P[1]}L${Q[0]} ${Q[1]}Z`, { fill: inks[b] });
    else for (let j = 0; j < 3; j++) rect(c, q % 2 ? { x: x + (s * (2 * j + 1)) / 7, y, w: s / 7, h: s } : { x, y: y + (s * (2 * j + 1)) / 7, w: s, h: s / 7 }, inks[b]);
  }
}

// ---- words -----------------------------------------------------------------------------------------------------

type Say = { size: number; min: number; lines?: number; font?: FontKey; weight?: number; ls?: number; lh?: number; color: string; valign?: "top" | "bottom"; align?: "start" | "end" };

/** Words in a box at the largest size that fits; nothing is drawn when even the smallest does not. Returns the box used. */
export function say(c: Ctx, text: string, r: Rect, o: Say): Rect {
  const font = o.font ?? c.kit.type.display, ls = o.ls ?? (o.font ? 0 : -0.035), lh = o.lh ?? (o.font ? 1.25 : 0.98);
  const got = fit(text, r, { start: o.size, min: o.min, maxLines: o.lines ?? 1, lh, font, ls });
  if (!got) return { ...r, h: 0 };
  const h = got.lines.length * got.size * lh, top = o.valign === "bottom" ? r.y + r.h - h : r.y, width = (t: string) => measure(t, got.size, font, ls), w = Math.max(...got.lines.map(width));
  const block: TextBlock = {
    role: "label", font, weight: o.weight ?? (o.font ? 500 : 800), size: got.size, letterSpacing: ls, color: o.color, anchor: "start",
    lines: got.lines.map((t, i) => ({ text: t, x: o.align === "end" ? r.x + r.w - width(t) : r.x, y: top + got.size * (lh * i + lh / 2 + 0.34) })), box: { x: o.align === "end" ? r.x + r.w - w : r.x, y: top, w, h },
  };
  c.out.push({ type: "text", block });
  return block.box;
}

/** A solid label with its words centered by measure, e.g. the ticker. Returns its box. */
function pill(c: Ctx, text: string, x: number, y: number, size: number, fill: string): Rect {
  const w = measure(text, size, c.kit.type.text) + size * 1.3, h = size * 1.9;
  rect(c, { x, y, w, h }, fill, { radius: h / 2 });
  say(c, text, { x: x + size * 0.65, y: y + h / 2 - size * 0.625, w, h: size * 1.3 }, { size, min: size * 0.9, font: c.kit.type.text, weight: 600, color: inkOn(c, fill) });
  return { x, y, w, h };
}

const CHAIN = "Robinhood Chain";
const shortToken = (t: string) => `${t.slice(0, 6)}…${t.slice(-4)}`;
/** The ticker as it is, or the name when the token has none. */
const tickerOf = (f: VisualFacts) => { const s = (f.symbol || f.name).replace(/^\$/, ""); return `$${s.length > 14 ? `${s.slice(0, 13)}…` : s}`; };

// ---- the five --------------------------------------------------------------------------------------------------

/** Feed post: the words on the kit's ground, a field of the accent with its pattern, and the coin across the seam. */
export function chainPost(kit: Kit, f: VisualFacts): Layout {
  const c = context(kit, f, "post-16x9", 0), { W, H } = c, m = 80, field = { x: W * 0.64, y: 0, w: W * 0.36, h: H };
  rect(c, { x: 0, y: 0, w: W, h: H }, c.ground);
  rect(c, field, c.accent);
  motif(c, field, c.accent, parseInt(f.token.slice(-2), 16) % 4);
  coin(c, W * 0.735, H * 0.5, 262, 46, 34);
  const w = W * 0.735 - 262 - m - 50, p = pill(c, tickerOf(f), m, m, 30, c.accent);
  say(c, CHAIN, { x: p.x + p.w + 24, y: m + p.h / 2 - 19, w: w - p.w - 24, h: 38 }, { size: 30, min: 18, font: kit.type.text, color: c.text });
  say(c, f.line, { x: m, y: 220, w, h: H - 220 - 190 }, { size: 138, min: 44, lines: 5, color: c.text, valign: "bottom" });
  rect(c, { x: m, y: H - m - 62, w, h: 2 }, c.text, { opacity: 0.22 });
  say(c, f.site ?? shortToken(f.token), { x: m, y: H - m - 34, w, h: 38 }, { size: 28, min: 18, font: kit.type.text, color: c.text });
  return done(c, "post-16x9");
}

/** Story: the accent edge to edge, the ticker as large as it goes, coins falling past it. */
function story(kit: Kit, f: VisualFacts): Layout {
  const c = context(kit, f, "story", 1), { W, H } = c, m = 84, cut = H * 0.71, flip = c.rnd() < 0.5 ? 1 : -1;
  rect(c, { x: 0, y: 0, w: W, h: H }, c.accent);
  motif(c, { x: 0, y: 0, w: W, h: cut }, c.accent, (parseInt(f.token.slice(-2), 16) + 1) % 4);
  coin(c, W / 2 + flip * 330, 270, 140, 18, 32, c.second);
  rect(c, { x: 0, y: cut, w: W, h: H - cut }, c.ground);
  coin(c, W / 2 - flip * 40, cut - 520, 385, 44, 66, c.second);
  const t = say(c, tickerOf(f), { x: m, y: cut + 70, w: W - 2 * m, h: 270 }, { size: 290, min: 70, color: c.text, ls: -0.05 });
  say(c, `On ${CHAIN}`, { x: m, y: t.y + t.h + 14, w: W - 2 * m, h: 80 }, { size: 58, min: 30, font: kit.type.text, color: c.text });
  return done(c, "story");
}

/** Square: the name run off both sides in rows, with one row in the accent and the coin over it. */
function square(kit: Kit, f: VisualFacts): Layout {
  const c = context(kit, f, "square", 2), { W, H } = c, word = (f.name.length <= 16 ? f.name : f.symbol || f.name).toUpperCase(), rows = 5, rh = H / rows, mid = 2;
  rect(c, { x: 0, y: 0, w: W, h: H }, c.ground);
  const size = rh * 0.98, one = measure(`${word} `, size, kit.type.display, -0.05), times = Math.min(12, Math.ceil((W * 1.6) / one) + 1), text = Array(times).fill(word).join(" ");
  for (let k = 0; k < rows; k++) {
    const hot = k === mid, color = hot ? inkOn(c, c.accent) : mix(c.ground, c.text, k % 2 ? 0.16 : 0.92);
    if (hot) rect(c, { x: 0, y: k * rh, w: W, h: rh }, c.accent);
    const x = -one * (0.15 + 0.7 * c.rnd());
    c.out.push({ type: "text", block: { role: "label", font: kit.type.display, weight: 800, size, letterSpacing: -0.05, color, anchor: "start", lines: [{ text, x, y: k * rh + rh / 2 + size * 0.35 }], box: { x, y: k * rh, w: one * times, h: rh } } });
  }
  coin(c, W * 0.5, H * 0.5, 272, 34, 44, c.second);
  return done(c, "square");
}

/** Market card: the main pool's own figures, with bars drawn to one scale, beside the banner's blocks. Says where and when they were read. */
function market(kit: Kit, f: VisualFacts): Layout | null {
  const k = f.market;
  if (!k) return null;
  const c = context(kit, f, "post-16x9", 3), { W, H } = c, m = 80, w = W - H / 2 - 2 * m, most = Math.max(k.volume24hUsd, k.liquidityUsd, 1);
  rect(c, { x: 0, y: 0, w: W, h: H }, c.ground);
  blocks(c, W - H / 2, 2, 4, H / 4, 2);
  const p = pill(c, tickerOf(f), m, m, 30, c.accent);
  say(c, "Main pool", { x: p.x + p.w + 24, y: m + p.h / 2 - 19, w: w - p.w - 24, h: 38 }, { size: 30, min: 18, font: kit.type.text, color: c.text });
  const bar = (label: string, v: number, y: number, color: string, size: number) => {
    say(c, label, { x: m, y, w, h: 40 }, { size: 30, min: 20, font: kit.type.text, color: c.text });
    const b = say(c, usd(v), { x: m, y: y + 50, w, h: size }, { size, min: 40, color: c.text });
    rect(c, { x: m, y: b.y + b.h + 14, w, h: 26 }, c.text, { opacity: 0.1, radius: 13 });
    rect(c, { x: m, y: b.y + b.h + 14, w: Math.max(26, (w * v) / most), h: 26 }, color, { radius: 13 });
  };
  bar("Volume, 24 hours", k.volume24hUsd, 204, c.accent, 160);
  bar("Liquidity", k.liquidityUsd, 500, c.second, 112);
  const read = new Date(k.checkedAt).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  say(c, `${k.trades24h.toLocaleString("en-US")} trades in 24 hours. DEX Screener, ${read}`, { x: m, y: H - m - 34, w, h: 38 }, { size: 28, min: 16, font: kit.type.text, color: c.text });
  return done(c, "post-16x9");
}

/** X banner: the block grid, with the name clear of the avatar's corner. */
function banner(kit: Kit, f: VisualFacts): Layout {
  const c = context(kit, f, "x-banner", 4), { W, H } = c, n = 4, s = H / n, cols = 6, x0 = W - cols * s;
  rect(c, { x: 0, y: 0, w: W, h: H }, c.ground);
  blocks(c, x0, cols, n, s, 4);
  const x = 70, w = x0 - x - 60;
  const t = say(c, f.name, { x, y: 60, w, h: 200 }, { size: 150, min: 34, lines: 2, color: c.text });
  say(c, f.site ? `${f.site}  ·  ${CHAIN}` : CHAIN, { x, y: t.y + t.h + 16, w, h: 44 }, { size: 30, min: 16, font: kit.type.text, color: c.text });
  return done(c, "x-banner");
}

export type Visual = { label: string; layout: Layout };

/** The set in page order: post, story, square, market card (when the pool has figures), X banner. */
export function chainVisuals(kit: Kit, f: VisualFacts): Visual[] {
  const m = market(kit, f);
  return [{ label: "Post", layout: chainPost(kit, f) }, { label: "Story", layout: story(kit, f) }, { label: "Square", layout: square(kit, f) }, ...(m ? [{ label: "Market card", layout: m }] : []), { label: "X banner", layout: banner(kit, f) }];
}

export const exampleLabel = (name: string) => `Example by Lumeo, not from ${name}`;

/** The visual with the example label in a strip under it, so a downloaded file still says who made it. The visual itself is unchanged. */
export function labelled(l: Layout, name: string): Layout {
  const h = Math.round(Math.max(l.width, l.height) * 0.045), box = { x: h * 0.7, y: l.height + h * 0.22, w: l.width - h * 1.4, h: h * 0.56 };
  const put = (text: string) => {
    const c: Ctx = { kit: SAMPLE_KIT, W: l.width, H: l.height + h, ground: BLACK, text: WHITE, accent: WHITE, second: WHITE, plate: BLACK, rnd: () => 0, out: [] };
    rect(c, { x: 0, y: l.height, w: l.width, h }, BLACK);
    say(c, text, box, { size: h * 0.42, min: 14, font: "text", weight: 600, color: "#FCD34D" });
    return c.out;
  };
  // A name too long for the strip is left out; the label never is.
  const strip = put(exampleLabel(name));
  return { ...l, height: l.height + h, layers: [...l.layers, ...(strip.length > 1 ? strip : put("Example by Lumeo, not from the project"))] };
}
