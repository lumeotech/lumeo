import { contrast } from "./color.ts";

/**
 * First look (/look): an estimate of which parts of a post people see first, and in what order. It is a model of
 * visual attention built from what is known to pull the eye (contrast against the surround, a color that stands
 * apart, the size of type, edges and fine detail, faces, and the pull toward the middle), never eye tracking. Pure:
 * the page hands in the pixels and, for a /design frame, where its headline, logo and button are.
 */

export type Pixels = { w: number; h: number; rgba: Uint8ClampedArray | Uint8Array };
/** A box as fractions of the picture, 0 to 1. */
export type Box = { x: number; y: number; w: number; h: number };
export type Role = "headline" | "support" | "logo" | "button" | "face" | "spot";
/** A part of the post whose place is known: a /design layer, a box marked by hand, or a face. `text` is the type size as a share of the picture's height. */
export type Known = { role: Role; box: Box; text?: number };
export type Region = { role: Role; box: Box; score: number; pop: number; rank: number };
export type Map2 = { w: number; h: number; s: Float32Array };
export type Attention = { map: Map2; regions: Region[] };

export const GRID = 128;
export const MAX_REGIONS = 5;
export const LABEL: Record<Role, string> = { headline: "Headline", support: "Supporting line", logo: "Logo", button: "Button", face: "Face", spot: "Area" };

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Area-averaged copy at most `long` cells on its long side: L (0 to 1) and two opponent color axes. Transparent pixels sit on white. */
function shrink(p: Pixels, long = GRID) {
  const k = Math.min(1, long / Math.max(p.w, p.h)), w = Math.max(1, Math.round(p.w * k)), h = Math.max(1, Math.round(p.h * k));
  const r = new Float32Array(w * h), g = new Float32Array(w * h), b = new Float32Array(w * h), n = new Float32Array(w * h);
  for (let y = 0; y < p.h; y++) {
    const gy = Math.min(h - 1, Math.floor((y * h) / p.h)) * w;
    for (let x = 0; x < p.w; x++) {
      const i = (y * p.w + x) * 4, a = p.rgba[i + 3] / 255, c = gy + Math.min(w - 1, Math.floor((x * w) / p.w));
      r[c] += p.rgba[i] * a + 255 * (1 - a); g[c] += p.rgba[i + 1] * a + 255 * (1 - a); b[c] += p.rgba[i + 2] * a + 255 * (1 - a); n[c]++;
    }
  }
  const L = new Float32Array(w * h), rg = new Float32Array(w * h), by = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const R = r[i] / n[i] / 255, G = g[i] / n[i] / 255, B = b[i] / n[i] / 255;
    L[i] = 0.2126 * R + 0.7152 * G + 0.0722 * B; rg[i] = R - G; by[i] = (R + G) / 2 - B;
  }
  return { w, h, L, rg, by };
}

/** Box blur of radius r (edges clamped), done twice so it is close to a Gaussian without a soft halo far out. */
function blur(a: Float32Array, w: number, h: number, r: number): Float32Array {
  if (r < 1) return a;
  let src = a;
  for (let pass = 0; pass < 2; pass++) {
    const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0;
      for (let d = -r; d <= r; d++) s += src[y * w + Math.min(w - 1, Math.max(0, x + d))];
      tmp[y * w + x] = s / (2 * r + 1);
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0;
      for (let d = -r; d <= r; d++) s += tmp[Math.min(h - 1, Math.max(0, y + d)) * w + x];
      out[y * w + x] = s / (2 * r + 1);
    }
    src = out;
  }
  return src;
}

/** The attention map: 0 to 1 per cell, 1 where the eye is pulled hardest. All zero for a plain picture. */
export function attentionMap(p: Pixels): Map2 & { L: Float32Array; rg: Float32Array; by: Float32Array } {
  const { w, h, L, rg, by } = shrink(p), N = w * h, R = Math.max(3, Math.round(0.08 * Math.max(w, h)));
  const Ls = blur(L, w, h, 1), Lsur = blur(L, w, h, R), Lmid = blur(L, w, h, 3);
  const rgs = blur(rg, w, h, 1), bys = blur(by, w, h, 1), rgSur = blur(rg, w, h, R), bySur = blur(by, w, h, R);
  let mrg = 0, mby = 0;
  for (let i = 0; i < N; i++) { mrg += rgs[i]; mby += bys[i]; }
  mrg /= N; mby /= N;
  const edge = new Float32Array(N);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const at = (dx: number, dy: number) => Ls[Math.min(h - 1, Math.max(0, y + dy)) * w + Math.min(w - 1, Math.max(0, x + dx))];
    const gx = at(1, -1) + 2 * at(1, 0) + at(1, 1) - at(-1, -1) - 2 * at(-1, 0) - at(-1, 1);
    const gy = at(-1, 1) + 2 * at(0, 1) + at(1, 1) - at(-1, -1) - 2 * at(0, -1) - at(1, -1);
    edge[y * w + x] = Math.hypot(gx, gy);
  }
  const edges = blur(edge, w, h, 2);
  // Fixed scales, not each map's own maximum: a grey picture must not have its noise blown up into "color pop".
  const raw = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const lum = clamp01((Math.abs(Ls[i] - Lsur[i]) + 0.5 * Math.abs(Ls[i] - Lmid[i])) / 0.45);
    const col = clamp01((Math.hypot(rgs[i] - mrg, bys[i] - mby) + Math.hypot(rgs[i] - rgSur[i], bys[i] - bySur[i])) / 0.6);
    const x = ((i % w) + 0.5) / w - 0.5, y = (Math.floor(i / w) + 0.5) / h - 0.5;
    const centre = Math.exp(-(x * x + y * y) / (2 * 0.3 * 0.3));
    raw[i] = (0.38 * lum + 0.32 * col + 0.3 * clamp01(edges[i] / 1.2)) * (0.6 + 0.4 * centre);
  }
  const s = blur(raw, w, h, 1);
  let max = 0;
  for (let i = 0; i < N; i++) max = Math.max(max, s[i]);
  if (max < 0.02) s.fill(0);
  else for (let i = 0; i < N; i++) s[i] /= max;
  return { w, h, s, L, rg, by };
}

type Full = ReturnType<typeof attentionMap>;
type Cells = { x0: number; y0: number; x1: number; y1: number };
const toCells = (m: Map2, b: Box): Cells => {
  const x0 = Math.max(0, Math.min(m.w - 1, Math.floor(b.x * m.w))), y0 = Math.max(0, Math.min(m.h - 1, Math.floor(b.y * m.h)));
  return { x0, y0, x1: Math.max(x0 + 1, Math.min(m.w, Math.ceil((b.x + b.w) * m.w))), y1: Math.max(y0 + 1, Math.min(m.h, Math.ceil((b.y + b.h) * m.h))) };
};

/** How far a box's own mean color sits from the ring around it, 0 to 1: a button that melts into its ground is near 0. */
export function popOf(m: Full, b: Box): number {
  const c = toCells(m, b), pad = Math.max(2, Math.round(0.3 * Math.max(c.x1 - c.x0, c.y1 - c.y0)));
  const o = { x0: Math.max(0, c.x0 - pad), y0: Math.max(0, c.y0 - pad), x1: Math.min(m.w, c.x1 + pad), y1: Math.min(m.h, c.y1 + pad) };
  const inn = [0, 0, 0, 0], ring = [0, 0, 0, 0];
  for (let y = o.y0; y < o.y1; y++) for (let x = o.x0; x < o.x1; x++) {
    const i = y * m.w + x, t = x >= c.x0 && x < c.x1 && y >= c.y0 && y < c.y1 ? inn : ring;
    t[0] += m.L[i]; t[1] += m.rg[i]; t[2] += m.by[i]; t[3]++;
  }
  if (!ring[3]) return 0;
  const d = (k: number) => inn[k] / inn[3] - ring[k] / ring[3];
  return clamp01((Math.abs(d(0)) + 0.8 * Math.hypot(d(1), d(2))) / 0.5);
}

/** A part's pull: the strongest third of the map inside it, how far it stands apart, its size (type size for words), a lift for faces. */
export function scoreBox(m: Full, k: Known): { score: number; pop: number } {
  const c = toCells(m, k.box), vals: number[] = [];
  for (let y = c.y0; y < c.y1; y++) for (let x = c.x0; x < c.x1; x++) vals.push(m.s[y * m.w + x]);
  vals.sort((a, b) => b - a);
  const top = vals.slice(0, Math.max(1, Math.ceil(vals.length * 0.3))), peak = top.reduce((a, b) => a + b, 0) / top.length;
  const pop = popOf(m, k.box);
  const size = k.text !== undefined ? 0.55 + 0.45 * clamp01(k.text / 0.08) : 0.55 + 0.45 * clamp01(Math.sqrt((k.box.w * k.box.h) / 0.12));
  return { score: (0.65 * peak + 0.35 * pop) * size * (k.role === "face" ? 1.3 : 1), pop };
}

const area = (b: Box) => b.w * b.h;
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** The hot spots of the map as boxes: cells above the line, joined when they sit close (letters into words). */
export function hotSpots(m: Map2, line = 0.45): Box[] {
  const { w, h, s } = m, on = new Uint8Array(w * h), near = new Uint8Array(w * h), d = 2;
  for (let i = 0; i < w * h; i++) on[i] = s[i] >= line ? 1 : 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on[y * w + x]) {
    for (let yy = Math.max(0, y - d); yy <= Math.min(h - 1, y + d); yy++) for (let xx = Math.max(0, x - d); xx <= Math.min(w - 1, x + d); xx++) near[yy * w + xx] = 1;
  }
  const seen = new Uint8Array(w * h), out: Box[] = [];
  for (let start = 0; start < w * h; start++) {
    if (!near[start] || seen[start]) continue;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    const stack = [start];
    seen[start] = 1;
    while (stack.length) {
      const i = stack.pop()!, x = i % w, y = (i - x) / w;
      if (on[i]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) if (j >= 0 && near[j] && !seen[j]) { seen[j] = 1; stack.push(j); }
    }
    if (x1 < 0) continue;
    const b = { x: x0 / w, y: y0 / h, w: (x1 - x0 + 1) / w, h: (y1 - y0 + 1) / h };
    if (area(b) >= 0.002 && area(b) <= 0.6) out.push(b);
  }
  return out;
}

/** A hot spot's box pulled in to where the picture changes: the surround blur also lights a rim of plain ground round a shape. */
export function tighten(m: Full, b: Box): Box {
  let { x0, y0, x1, y1 } = toCells(m, b);
  const at = (x: number, y: number) => { const i = y * m.w + x; return [m.L[i], m.rg[i], m.by[i]]; };
  const rim: number[][] = [];
  for (let x = x0; x < x1; x++) rim.push(at(x, y0), at(x, y1 - 1));
  for (let y = y0; y < y1; y++) rim.push(at(x0, y), at(x1 - 1, y));
  const g = [0, 1, 2].map((k) => rim.reduce((s, c) => s + c[k], 0) / rim.length);
  const plain = (c: number[]) => Math.abs(c[0] - g[0]) + 0.8 * Math.hypot(c[1] - g[1], c[2] - g[2]) < 0.06;
  const col = (x: number) => { for (let y = y0; y < y1; y++) if (!plain(at(x, y))) return false; return true; };
  const row = (y: number) => { for (let x = x0; x < x1; x++) if (!plain(at(x, y))) return false; return true; };
  for (let moved = true; moved;) {
    moved = false;
    if (x1 - x0 > 2 && col(x0)) { x0++; moved = true; }
    if (x1 - x0 > 2 && col(x1 - 1)) { x1--; moved = true; }
    if (y1 - y0 > 2 && row(y0)) { y0++; moved = true; }
    if (y1 - y0 > 2 && row(y1 - 1)) { y1--; moved = true; }
  }
  return { x: x0 / m.w, y: y0 / m.h, w: (x1 - x0) / m.w, h: (y1 - y0) / m.h };
}

/**
 * The parts of a post in the order the eye is estimated to reach them. Every known part is ranked; hot spots that no
 * known part covers fill the list up to five, so a loud sticker or a stray badge shows up even when nobody named it.
 */
export function firstLook(p: Pixels, known: Known[] = []): Attention {
  const m = attentionMap(p);
  const spots = hotSpots(m).map((b) => tighten(m, b)).filter((b) => known.reduce((s, k) => s + overlap(b, k.box), 0) <= 0.35 * area(b));
  const parts: Known[] = [...known, ...spots.map((box) => ({ role: "spot" as const, box }))];
  const scored = parts.map((k) => ({ role: k.role, box: k.box, ...scoreBox(m, k) }));
  const keep = scored.filter((r) => r.role !== "spot").concat(scored.filter((r) => r.role === "spot").sort((a, b) => b.score - a.score).slice(0, Math.max(0, MAX_REGIONS - known.length)));
  const regions = keep.sort((a, b) => b.score - a.score).map((r, i) => ({ ...r, rank: i + 1 }));
  return { map: { w: m.w, h: m.h, s: m.s }, regions };
}

// ---- what it says ----------------------------------------------------------------------------------------------

export const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
/** Spots are numbered among themselves so the list reads "Area 1", "Area 2". */
export function labels(regions: Region[]): string[] {
  let spot = 0;
  return regions.map((r) => (r.role === "spot" ? `${LABEL.spot} ${++spot}` : LABEL[r.role]));
}
/** "1 Headline, 2 Logo, 3 Button". */
export const orderLine = (regions: Region[], n = 3) => labels(regions).slice(0, n).map((l, i) => `${i + 1} ${l}`).join(", ");

/** What the page says about the logo and the button: which are past third place, and which were never found or marked. */
export const WEAK = 0.5;
/** Past third place, or in the first three only because there is little else and pulling less than half as hard as the first. */
const buried = (r: Region, regions: Region[]) => (r.role === "logo" || r.role === "button") && (r.rank > 3 || r.score < WEAK * regions[0].score);

export function verdict(regions: Region[], fromDesign = false): { late: Region[]; unmarked: ("logo" | "button")[]; line: string } {
  const late = regions.filter((r) => buried(r, regions));
  const unmarked = (["logo", "button"] as const).filter((role) => !regions.some((r) => r.role === role));
  const first = regions.length ? labels(regions)[0] : "";
  const firstName = regions[0]?.role === "spot" ? first.toLowerCase() : `the ${first.toLowerCase()}`;
  const name = (r: Region) => `the ${LABEL[r.role].toLowerCase()} comes ${ordinal(r.rank)}${r.rank <= 3 ? ` but pulls less than half as hard as ${firstName}` : ""}`;
  let line: string;
  if (late.length) {
    const tail = late.every((r) => r.rank > 3) ? `${late.length > 1 ? "neither is" : "it is not"} among the first three places the eye goes` : `${late.length > 1 ? "both are" : "it is"} easy to miss`;
    line = `In this estimate ${late.map(name).join(" and ")}, so ${tail}.`;
  }
  else if (unmarked.length === 2) line = fromDesign ? "This frame has no logo and no button." : "Mark your logo and your button to see where they land.";
  else {
    const top = regions.filter((r) => (r.role === "logo" || r.role === "button") && r.rank <= 3);
    line = top.length === 2 ? "The logo and the button are both in the first three looks." : top.length ? `The ${LABEL[top[0].role].toLowerCase()} is in the first three looks.` : "";
    if (unmarked.length) line += fromDesign ? ` This frame has no ${unmarked[0]}.` : ` Mark your ${unmarked[0]} to check it too.`;
  }
  return { late, unmarked, line: line.trim() };
}

/** The kit's colors by role and the frame's ground, sent along from /design so a fix can name a kit color. */
export type Paints = { ground: string; button: string | null; roles: Record<string, string> };
/** One fix: a sentence /design's talk-to-edit applies (with its brand checks), and the same advice in plain words for an upload. */
export type Fix = { target: "button" | "logo"; say: string; advice: string };

const PAINT_WORD: Record<string, string> = { accent: "accent", extra: "extra", text: "text" };
export const LOW_POP = 0.25;

/** The one change most likely to bring a buried button (first) or logo into the first three, or null when neither is buried. */
export function pickFix(regions: Region[], paints?: Paints | null): Fix | null {
  const button = regions.find((r) => r.role === "button" && buried(r, regions)), logo = regions.find((r) => r.role === "logo" && buried(r, regions));
  if (button) {
    if (button.pop < LOW_POP) {
      const ground = paints?.ground, now = paints?.button ? paints.roles[paints.button] : null;
      const best = ground ? Object.keys(PAINT_WORD).filter((r) => paints!.roles[r] && r !== paints!.button).sort((a, b) => contrast(paints!.roles[b], ground) - contrast(paints!.roles[a], ground))[0] : undefined;
      if (best && (!now || contrast(paints!.roles[best], ground!) > contrast(now, ground!) + 0.5)) {
        return { target: "button", say: `use our ${PAINT_WORD[best]} color on the button`, advice: `Raise the button's contrast: give it your ${PAINT_WORD[best]} color, which stands apart from the background.` };
      }
      if (!paints) return { target: "button", say: "use our accent color on the button", advice: "Raise the button's contrast: give it a color that stands apart from the background around it." };
    }
    return { target: "button", say: "make the button bigger", advice: "Make the button bigger, so it holds its own next to the louder parts." };
  }
  if (logo) return { target: "logo", say: "make the logo bigger", advice: "Make the logo bigger, or give it a quieter spot with nothing louder right next to it." };
  return null;
}

/** "Button: 5th to 2nd" for each of the logo and the button whose place changed between two versions. */
export function compareLine(a: Region[], b: Region[]): string {
  const moves = (["button", "logo"] as const).flatMap((role) => {
    const x = a.find((r) => r.role === role), y = b.find((r) => r.role === role);
    return x && y && x.rank !== y.rank ? [`${LABEL[role]}: ${ordinal(x.rank)} to ${ordinal(y.rank)}`] : [];
  });
  return moves.join(" · ");
}

// ---- handing a frame over from /design and a fix back -------------------------------------------------------------

/** sessionStorage: the /design frame sent to /look. */
export const LOOK_HANDOFF = "lumeo.look.handoff.v1";
/** sessionStorage: the fix /look sends back to /design. */
export const LOOK_FIX = "lumeo.look.fix.v1";
/** sessionStorage: what /look has open (two versions at most). */
export const LOOK_STATE = "lumeo.look.state.v1";

export type Shot = { src: string; w: number; h: number; name: string; known: Known[]; paints: Paints | null; design: string | null; frame: string | null };
export type LookFix = { design: string | null; frame: string | null; say: string };

const isBox = (b: unknown): b is Box => !!b && typeof b === "object" && ["x", "y", "w", "h"].every((k) => Number.isFinite((b as Record<string, number>)[k]));
const ROLES = new Set<Role>(["headline", "support", "logo", "button", "face", "spot"]);

/** A shot read back from storage, checked field by field (it may be old or edited by hand). */
export function cleanShot(v: unknown): Shot | null {
  const s = v as Partial<Shot> | null;
  if (!s || typeof s.src !== "string" || !/^data:image\/(png|jpeg|webp);/.test(s.src) || !(Number(s.w) > 0) || !(Number(s.h) > 0)) return null;
  const known = Array.isArray(s.known) ? s.known.filter((k): k is Known => !!k && ROLES.has(k.role) && isBox(k.box)).map((k) => ({ role: k.role, box: k.box, ...(Number.isFinite(k.text) ? { text: k.text } : {}) })) : [];
  const p = s.paints;
  const paints = p && typeof p.ground === "string" && p.roles && typeof p.roles === "object" ? { ground: p.ground, button: typeof p.button === "string" ? p.button : null, roles: Object.fromEntries(Object.entries(p.roles).filter(([, v]) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v))) } : null;
  return { src: s.src, w: Number(s.w), h: Number(s.h), name: String(s.name ?? "Post").slice(0, 60), known, paints, design: typeof s.design === "string" ? s.design : null, frame: typeof s.frame === "string" ? s.frame : null };
}

/**
 * Where a shot from /design goes: a newer copy of the frame already in A becomes B (the after), anything else
 * starts over in A. An upload fills the empty side, or B.
 */
export function placeShot(open: { a: Shot | null; b: Shot | null }, s: Shot): { a: Shot | null; b: Shot | null } {
  if (s.frame) return open.a?.frame === s.frame && open.a.design === s.design ? { a: open.a, b: s } : { a: s, b: null };
  return open.a ? { a: open.a, b: s } : { a: s, b: open.b };
}
