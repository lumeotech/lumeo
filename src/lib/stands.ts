import { colorName, contrast, hexToRgb } from "./color.ts";
import { labelAt, type Mark } from "./logo-mark.ts";
import { ascii, pdfFile, pdfText } from "./pdf.ts";

/**
 * A card stunt: every seat of a stand holds up one card, red on one side and white on the other, say, and together the
 * cards show a logo. Everybody turns their card over and it is a word. This file works out where the seats are, which two
 * colors each of them holds and when it turns, and writes the seat sheet. Meters: x along the stand, y away from the
 * pitch, z up. Pure, no browser.
 */
export type SizeId = "gym" | "arena" | "stadium";
type Shape = {
  name: string; rows: number; blocks: number;
  /** The front row's width, and the radius it is bent to around the pitch. */
  width: number; bend: number;
  rise: number; depth: number;
  /** Where the picture reads right: out on the pitch, `z` over it. */
  eye: { y: number; z: number };
};
export const SIZES: Record<SizeId, Shape> = {
  gym: { name: "School gym", rows: 13, blocks: 3, width: 25.7, bend: 1e6, rise: 0.48, depth: 0.76, eye: { y: -22, z: 8 } },
  arena: { name: "Arena", rows: 46, blocks: 5, width: 42.5, bend: 90, rise: 0.52, depth: 0.74, eye: { y: -42, z: 22 } },
  stadium: { name: "Stadium", rows: 92, blocks: 9, width: 72.8, bend: 150, rise: 0.56, depth: 0.72, eye: { y: -74, z: 34 } },
};
export const PITCH = 0.48, AISLE = 0.85, WALL = 1.15, CARD = { w: 0.45, h: 0.5, z: 1.34 } as const, WORD = 12;
/** What the stand reads from: the front of the lowest step up to the back of the highest. */
export const back = (s: Shape) => s.rows * s.depth, top = (s: Shape) => WALL + s.rows * s.rise;

export type Stand = {
  size: SizeId; n: number;
  /** Where each card is held, and which way its seat faces (0 is straight at the pitch). */
  x: Float32Array; y: Float32Array; z: Float32Array; turn: Float32Array;
  row: Uint16Array; block: Uint16Array; seat: Uint16Array;
};

/** Half the angle the stand spans, seen from the middle of its bend. */
export const halfAngle = (s: Shape) => s.width / 2 / s.bend;
export function standOf(size: SizeId): Stand {
  const s = SIZES[size], half = halfAngle(s), step = (half * 2) / s.blocks, all: number[][] = [];
  for (let r = 0; r < s.rows; r++) for (let b = 0; b < s.blocks; b++) {
    const radius = s.bend + (r + 0.5) * s.depth, count = Math.floor((step * radius - AISLE) / PITCH + 1e-6), mid = -half + (b + 0.5) * step;
    for (let i = 0; i < count; i++) {
      const a = mid + ((i - (count - 1) / 2) * PITCH) / radius;
      // Written so that a straight stand (a bend of a thousand kilometers) loses no digits.
      all.push([Math.sin(a) * radius, (r + 0.5) * s.depth - 2 * radius * Math.sin(a / 2) ** 2, WALL + r * s.rise + CARD.z, a, r, b, i + 1]);
    }
  }
  const col = (k: number) => Float32Array.from(all, (p) => p[k]), whole = (k: number) => Uint16Array.from(all, (p) => p[k]);
  return { size, n: all.length, x: col(0), y: col(1), z: col(2), turn: col(3), row: whole(4), block: whole(5), seat: whole(6) };
}

/** A, B ... Z, AA, AB: the front row is A. */
export const rowName = (r: number): string => (r >= 26 ? rowName(Math.floor(r / 26) - 1) : "") + String.fromCharCode(65 + (r % 26));

// ---- the picture, as it is seen from the pitch

type V3 = [number, number, number];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** The camera of the spot where the picture reads right. */
export function spotOf(size: SizeId): { eye: V3; at: V3 } {
  const s = SIZES[size];
  return { eye: [0, s.eye.y, s.eye.z], at: [0, back(s) * 0.5, WALL + (s.rows * s.rise) / 2 + CARD.z] };
}
/** Every seat on that camera's picture plane: `u` to the right, `v` down, one unit away. */
export function seen(stand: Stand): { u: Float32Array; v: Float32Array } {
  const { eye, at } = spotOf(stand.size), d = sub(at, eye), l = Math.hypot(...d), fwd = d.map((k) => k / l) as V3, up: V3 = [0, -fwd[2], fwd[1]], u = new Float32Array(stand.n), v = new Float32Array(stand.n);
  for (let i = 0; i < stand.n; i++) { const p = sub([stand.x[i], stand.y[i], stand.z[i]], eye), z = dot(p, fwd); u[i] = p[0] / z; v[i] = -dot(p, up) / z; }
  return { u, v };
}

/** The picture's place: the part of the stand every column has, and how big one seat is there. */
function frame(stand: Stand) {
  const s = SIZES[stand.size], { u, v } = seen(stand), rows = Array.from({ length: s.rows }, () => ({ v: 0, n: 0 }));
  let wide = 0;
  for (let i = 0; i < stand.n; i++) { wide = Math.max(wide, Math.abs(u[i])); if (stand.block[i] === (s.blocks - 1) / 2) { rows[stand.row[i]].v += v[i]; rows[stand.row[i]].n++; } }
  const at = rows.map((r) => r.v / r.n), tall = at.map((a, r) => (r + 1 < s.rows ? a - at[r + 1] : at[r - 1] - a)), low = at[0] + tall[0] / 2, high = at.at(-1)! - tall.at(-1)! / 2;
  return { u, v, wide, tall, low, high, across: PITCH / Math.hypot(s.eye.y - back(s) / 2, 0) };
}
type Frame = ReturnType<typeof frame>;

/** The mark's color at every seat, or -1: what covers most of the card's place in the picture. Lines thinner than a card are drawn bolder. */
function lay(stand: Stand, f: Frame, mark: Mark, fill: { w: number; h: number }): { on: Int8Array; bolder: boolean } {
  const scale = Math.min((fill.h * (f.low - f.high)) / mark.h, (fill.w * f.wide * 2) / mark.w), mid = (f.low + f.high) / 2, cell = Math.max(f.across, f.tall[Math.floor(f.tall.length / 2)]) / scale, grow = Math.min(0.04, Math.max(0, (1.7 * cell - mark.stroke) / 2)), on = new Int8Array(stand.n), votes = new Int32Array(8);
  for (let i = 0; i < stand.n; i++) {
    votes.fill(0);
    let hit = 0;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const l = labelAt(mark, (f.u[i] + (a * f.across) / 3) / scale, (f.v[i] - mid + (b * f.tall[stand.row[i]]) / 3) / scale, grow); if (l >= 0) { hit++; votes[l]++; } }
    on[i] = hit >= 5 ? votes.indexOf(Math.max(...votes)) : -1;
  }
  return { on, bolder: grow > 0 };
}

// Letters drawn seat by seat, for a stand too small for real type: five rows high, as wide as each letter needs.
const GLYPHS: Record<string, string> = Object.fromEntries(
  `A=.#.|#.#|###|#.#|#.# B=##.|#.#|##.|#.#|##. C=.##|#..|#..|#..|.## D=##.|#.#|#.#|#.#|##. E=###|#..|##.|#..|### F=###|#..|##.|#..|#.. G=###|#..|#.#|#.#|### H=#.#|#.#|###|#.#|#.# I=#|#|#|#|# J=..#|..#|..#|#.#|.#. K=#.#|#.#|##.|#.#|#.# L=#..|#..|#..|#..|### M=#...#|##.##|#.#.#|#...#|#...# N=#..#|##.#|#.##|#..#|#..# O=###|#.#|#.#|#.#|### P=###|#.#|###|#..|#.. Q=###|#.#|#.#|###|..# R=##.|#.#|##.|#.#|#.# S=###|#..|###|..#|### T=###|.#.|.#.|.#.|.#. U=#.#|#.#|#.#|#.#|### V=#.#|#.#|#.#|#.#|.#. W=#...#|#...#|#.#.#|##.##|#...# X=#.#|#.#|.#.|#.#|#.# Y=#.#|#.#|.#.|.#.|.#. Z=###|..#|.#.|#..|### 0=###|#.#|#.#|#.#|### 1=.#|##|.#|.#|.# 2=###|..#|###|#..|### 3=###|..#|.##|..#|### 4=#.#|#.#|###|..#|..# 5=###|#..|###|..#|### 6=###|#..|###|#.#|### 7=###|..#|.#.|.#.|.#. 8=###|#.#|###|#.#|### 9=###|#.#|###|..#|### !=#|#|#|.|# ?=###|..#|.##|...|.#. .=.|.|.|.|# -=..|..|##|..|.. &=.#.|#.#|.#.|#.#|.## '=#|#|.|.|.`.split(" ").map((g) => [g[0], g.slice(2)]),
);
/** What a word may be made of, in capitals: the cards and the PDF can show all of it. */
export const cleanWord = (s: string) => [...ascii(s.normalize("NFKD")).toUpperCase()].filter((c) => c === " " || c in GLYPHS).join("").replace(/\s+/g, " ").trimStart().slice(0, WORD);

/** The word one dot to a seat, or as big as whole dots allow, and no letter cut by an aisle. Null when the stand is too narrow for it. */
function spell(stand: Stand, word: string): Int8Array | null {
  const s = SIZES[stand.size], letters = [...word].map((c) => (c === " " ? null : GLYPHS[c].split("|"))), per = stand.seat.reduce((a, b) => Math.max(a, b), 0), seats = per * s.blocks;
  for (let k = Math.floor((s.rows - 2) / 5); k > 0; k--) for (let from = Math.floor(seats / 2); from >= 0; from--) {
    // Letters go down one by one from `from`; one that would lie across an aisle moves on to the next block.
    const at: number[] = [];
    let x = from;
    for (const l of letters) { const w = l ? l[0].length * k : k; if (l && Math.floor(x / per) !== Math.floor((x + w - 1) / per)) x = Math.ceil(x / per) * per; at.push(x); x += w + k; }
    x -= k;
    if (x > seats || from > seats - x + 1) continue;
    const on = new Int8Array(stand.n).fill(-1), first = Math.floor((s.rows - 5 * k) / 2);
    for (let i = 0; i < stand.n; i++) { const c = stand.block[i] * per + stand.seat[i] - 1, y = 4 - Math.floor((stand.row[i] - first) / k), n = at.findLastIndex((a) => a <= c), l = letters[n]; if (l && stand.row[i] >= first && l[y]?.[Math.floor((c - at[n]) / k)] === "#") on[i] = 0; }
    return on;
  }
  return null;
}
/** A stand this small spells with `spell`; the others read the word off a drawn one. */
export const bySeat = (size: SizeId) => size === "gym";

// ---- the plan

export type CardColor = { hex: string; name: string; letter: string };
export type Plan = {
  colors: CardColor[];
  /** Which color each seat shows first and second. */
  a: Uint8Array; b: Uint8Array;
  /** Cards to print: how many there are of each pair of sides. */
  cards: { a: number; b: number; n: number }[];
  bolder: boolean;
};
const WHITE = "#FFFFFF", INK = "#14161C", GREY = "#8C95A6";
const reads = (field: string, on: string[]) => Math.min(...on.map((c) => contrast(c, field)));

/** `word` is the drawn word, or the word itself where the seats spell it. */
export function planOf(stand: Stand, logo: Mark, word: Mark | string): Plan | null {
  const f = frame(stand), one = lay(stand, f, logo, { w: 0.8, h: 0.88 }), two = typeof word === "string" ? spell(stand, word) : lay(stand, f, word, { w: 0.86, h: 0.62 }).on;
  if (!two || !one.on.some((l) => l >= 0)) return null;
  const used = logo.colors.map((hex, l) => ({ hex: hex.toUpperCase(), l, n: one.on.reduce((n, v) => n + Number(v === l), 0) })).filter((c) => c.n), shown = used.filter((c) => c.n > stand.n * 0.002).map((c) => c.hex), marks = shown.length ? shown : used.map((c) => c.hex);
  const field = [WHITE, INK].find((c) => reads(c, marks) >= 1.5) ?? [WHITE, INK, GREY].sort((a, b) => reads(b, marks) - reads(a, marks))[0];
  const main = [...used].sort((a, b) => b.n - a.n)[0].hex, type = contrast(main, WHITE) >= 2 ? WHITE : INK;
  const hexes = [...new Set([...used.map((c) => c.hex), field, main, type])], at = (hex: string) => hexes.indexOf(hex), byLabel = logo.colors.map((c) => at(c.toUpperCase()));
  const a = Uint8Array.from(one.on, (l) => (l < 0 ? at(field) : byLabel[l])), b = Uint8Array.from(two, (l) => at(l < 0 ? main : type)), pairs = new Map<number, number>();
  for (let i = 0; i < stand.n; i++) { const k = a[i] * 16 + b[i]; pairs.set(k, (pairs.get(k) ?? 0) + 1); }
  return { colors: named(hexes), a, b, cards: [...pairs].map(([k, n]) => ({ a: k >> 4, b: k & 15, n })).sort((x, y) => y.n - x.n), bolder: one.bolder };
}

/** Each color with a name and a letter nobody else in the plan has. */
function named(hexes: string[]): CardColor[] {
  const names = new Set<string>(), letters = new Set<string>();
  return hexes.map((hex) => {
    const plain = hex === INK ? "black" : colorName(hex);
    let name = plain; for (let k = 2; names.has(name); k++) name = `${plain} ${k}`;
    names.add(name);
    const main = plain.split(" ").at(-1)!.toUpperCase(), letter = [...main, ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].find((c) => !letters.has(c))!;
    letters.add(letter);
    return { hex, name, letter };
  });
}

/** Seconds after the call at which each seat starts to turn its card: row by row from the front, or outward from one seat. Nobody is exactly on time. */
export function waveOf(stand: Stand, from: number | null): { at: Float32Array; total: number } {
  const s = SIZES[stand.size], at = new Float32Array(stand.n), sway = (i: number) => { const h = Math.sin(i * 12.9898) * 43758.5453; return h - Math.floor(h); };
  let far = 0;
  for (let i = 0; i < stand.n; i++) { at[i] = from === null ? stand.row[i] / s.rows + 0.06 * Math.abs(stand.x[i]) / s.width : Math.hypot(stand.x[i] - stand.x[from], (stand.row[i] - stand.row[from]) * s.depth); far = Math.max(far, at[i]); }
  const long = 1.1 + s.rows * 0.013;
  for (let i = 0; i < stand.n; i++) at[i] = (at[i] / far) * long + sway(i) ** 3 * 0.32;
  return { at, total: long + 0.32 + FLIP };
}
export const FLIP = 0.42;

// ---- what goes to the people in the stand

export const seatLine = (stand: Stand, plan: Plan, i: number) => ({ block: stand.block[i] + 1, row: rowName(stand.row[i]), seat: stand.seat[i], first: plan.colors[plan.a[i]], second: plan.colors[plan.b[i]] });

export function csvOf(stand: Stand, plan: Plan): string {
  const lines = ["Block,Row,Seat,Picture 1,Picture 1 color,Picture 2,Picture 2 color"];
  for (let i = 0; i < stand.n; i++) { const s = seatLine(stand, plan, i); lines.push([s.block, s.row, s.seat, s.first.name, s.first.hex, s.second.name, s.second.hex].join(",")); }
  return lines.join("\r\n") + "\r\n";
}

const n2 = (v: number) => String(Math.round(v * 100) / 100), num = (n: number) => n.toLocaleString("en-US");
const rgb = (hex: string) => hexToRgb(hex).map((v) => n2(v / 255)).join(" "), rect = (x: number, y: number, w: number, h: number) => `${n2(x)} ${n2(y)} ${n2(w)} ${n2(h)} re`;
const LETTER = { w: 215.9, h: 279.4 }, EDGE = 12, DARK = "0.08 0.09 0.11", SOFT = "0.38 0.4 0.45";
/** About how wide a line of Helvetica is; only used to center a letter or two. */
const wide = (t: string, size: number) => [...t].reduce((n, c) => n + (/[MW]/.test(c) ? 0.86 : /[I1 .]/.test(c) ? 0.42 : 0.66), 0) * size;

/** A cover with the cards to print and how to run it, then one page a block. US Letter. */
export function seatPdf(stand: Stand, plan: Plan, name: string, word: string): Uint8Array {
  const s = SIZES[stand.size], pages = [{ ...LETTER, body: cover(stand, plan, ascii(name).trim() || "Your logo", word) }];
  for (let b = 0; b < s.blocks; b++) pages.push({ ...LETTER, body: blockPage(stand, plan, b) });
  return pdfFile(pages);
}

/** One picture of the whole stand, small: every row a line of cards, front row at the bottom. */
function small(stand: Stand, of: Uint8Array, plan: Plan, x: number, y: number, w: number): { body: string; h: number } {
  const s = SIZES[stand.size], { u, v } = seen(stand), wideU = Math.max(...u), low = Math.max(...v), high = Math.min(...v), k = w / 2 / (wideU * 1.01), tall = ((low - high) * k) / s.rows, out: string[][] = plan.colors.map(() => []);
  for (let i = 0; i < stand.n;) {
    let j = i; while (j + 1 < stand.n && of[j + 1] === of[i] && stand.row[j + 1] === stand.row[i] && stand.block[j + 1] === stand.block[i]) j++;
    const half = ((PITCH / 2) * k) / Math.hypot(s.eye.y, 0), mid = (v[i] + v[j]) / 2;
    out[of[i]].push(rect(x + w / 2 + u[i] * k - half, y + (mid - high) * k, (u[j] - u[i]) * k + 2 * half, tall * 1.5));
    i = j + 1;
  }
  return { body: out.flatMap((r, c) => (r.length ? [`${rgb(plan.colors[c].hex)} rg`, ...r, "f"] : [])).join("\n"), h: (low - high) * k + tall * 1.5 };
}

function cover(stand: Stand, plan: Plan, name: string, word: string): string {
  const s = SIZES[stand.size], out: string[] = [], w = (LETTER.w - 2 * EDGE - 8) / 2, text = (x: number, y: number, size: number, t: string, c = DARK, bold = false) => out.push(pdfText(x, y, size, t, c, bold));
  text(EDGE, 24, 9, "Card stunt", DARK, true);
  text(EDGE, 32, 4.4, `${name}, then ${word}. ${s.name}: ${num(stand.n)} seats in ${s.blocks} blocks, ${s.rows} rows.`, SOFT);
  let y = 42;
  const first = small(stand, plan.a, plan, EDGE + 1, y + 1, w - 2), second = small(stand, plan.b, plan, EDGE + w + 9, y + 1, w - 2);
  for (const [x, p] of [[EDGE, first], [EDGE + w + 8, second]] as const) out.push(`${DARK} rg ${rect(x, y, w, p.h + 2)} f`, p.body);
  y += first.h + 9;
  text(EDGE, y, 4, "Picture 1", DARK, true); text(EDGE + w + 8, y, 4, "Picture 2", DARK, true);
  y += 14;
  text(EDGE, y, 6, `${num(stand.n)} cards to print, one for each seat`, DARK, true); y += 6;
  text(EDGE, y, 3.6, "Each card has two sides. Side 1 is held toward the pitch first.", SOFT); y += 8;
  for (const c of plan.cards) {
    const a = plan.colors[c.a], b = plan.colors[c.b];
    [a, b].forEach((k, i) => { const x = EDGE + i * 12; out.push(`${rgb(k.hex)} rg 0.6 0.62 0.66 RG 0.2 w ${rect(x, y - 5, 11, 7)} B`, pdfText(x + 5.5 - wide(k.letter, 4) / 2, y, 4, k.letter, contrast(k.hex, WHITE) >= 2 ? "1 1 1" : DARK, true)); });
    text(EDGE + 28, y, 4.2, `${num(c.n)} cards`, DARK, true); text(EDGE + 62, y, 4.2, `side 1 ${a.name} (${a.letter}, ${a.hex}), side 2 ${b.name} (${b.letter}, ${b.hex})`);
    y += 9.5;
  }
  y += 6;
  text(EDGE, y, 6, "On the day", DARK, true);
  ["1. Block 1 is on the left, seen from the pitch. Seat 1 is on the left of its block, and row A is at the front.", "2. Lay each card on its seat before the doors open, following the page for that block.", "3. Ask people to hold the card in front of the face with side 1 toward the pitch.", "4. On the call, row A turns its card over. Each row follows the row in front of it."].forEach((t, i) => text(EDGE, y + 7.5 + i * 6, 3.8, t));
  return out.join("\n");
}

function blockPage(stand: Stand, plan: Plan, block: number): string {
  const s = SIZES[stand.size], mine: number[] = [], fills: string[][] = plan.colors.map(() => []), type: string[] = [], lines: string[] = [];
  let most = 0;
  for (let i = 0; i < stand.n; i++) if (stand.block[i] === block) { mine.push(i); most = Math.max(most, stand.seat[i]); }
  const x0 = EDGE + 8, y0 = 36, w = Math.min(12, (LETTER.w - 2 * EDGE - 16) / most), h = Math.min(9, (LETTER.h - y0 - 12) / s.rows), size = Math.min(h * 0.74, w * 0.36);
  const place = (i: number) => ({ x: x0 + (stand.seat[i] - 1) * w, y: y0 + (s.rows - 1 - stand.row[i]) * h });
  const white: string[] = ["1 1 1 rg"], dark: string[] = [`${DARK} rg`];
  for (const i of mine) {
    const { x, y } = place(i);
    [plan.a[i], plan.b[i]].forEach((c, side) => {
      const { hex, letter } = plan.colors[c], tx = x + (side + 0.5) * (w / 2) - wide(letter, size) / 2;
      fills[c].push(rect(x + (side * w) / 2, y, w / 2, h));
      (contrast(hex, WHITE) >= 2 ? white : dark).push(`1 0 0 -1 ${n2(tx)} ${n2(y + h / 2 + size * 0.36)} Tm (${letter}) Tj`);
    });
    lines.push(`${rect(x, y, w, h)}`);
  }
  // One text object for all the letters of a color: a page has some three thousand of them.
  for (const t of [white, dark]) if (t.length > 1) type.push(`BT /F2 ${n2(size)} Tf`, ...t, "ET");
  const head: string[] = [pdfText(EDGE, 20, 8, `Block ${block + 1}`, DARK, true), pdfText(EDGE + 40, 20, 4, `of ${s.blocks}, ${num(mine.length)} seats. In each box: side 1 on the left, side 2 on the right.`, SOFT)];
  let kx = EDGE; for (const c of plan.colors) { const t = `${c.letter} ${c.name}`; head.push(`${rgb(c.hex)} rg 0.6 0.62 0.66 RG 0.2 w ${rect(kx, 25, 5, 5)} B`, pdfText(kx + 7, 29, 4, t, DARK)); kx += 12 + wide(t, 4) * 0.86; }
  const small = Math.min(3.2, h * 0.9);
  for (let n = 1; n <= most; n++) head.push(pdfText(x0 + (n - 0.5) * w - wide(String(n), small) / 2.4, y0 - 1.6, small, String(n), SOFT));
  for (let r = 0; r < s.rows; r++) { const y = y0 + (s.rows - 1 - r) * h + h / 2 + small * 0.36; head.push(pdfText(EDGE, y, small, rowName(r), DARK, true)); }
  head.push(pdfText(x0, y0 + s.rows * h + 5, 3.4, "Pitch side", SOFT));
  return [...head, ...fills.flatMap((f, c) => (f.length ? [`${rgb(plan.colors[c].hex)} rg`, ...f, "f"] : [])), ...type, "0.08 0.09 0.11 RG 0.22 w", ...lines, "S"].join("\n");
}

// ---- the share link

export type Setup = { size: SizeId; word: string };
export function standsLink(origin: string, s: Setup, kit: { id: string } | { packed: string }): string {
  const q = new URLSearchParams({ size: s.size, word: s.word, ...("id" in kit ? { kit: kit.id } : {}) });
  return `${origin}/stands?${q}${"packed" in kit ? `#${kit.packed}` : ""}`;
}
export function readStandsLink(search: string, hash: string): { size: SizeId; word: string | null; kit: string | null; packed: string | null } {
  const q = new URLSearchParams(search), size = q.get("size") ?? "", packed = hash.replace(/^#/, "");
  return { size: Object.hasOwn(SIZES, size) ? (size as SizeId) : "stadium", word: cleanWord(q.get("word") ?? "") || null, kit: q.get("kit"), packed: packed.length > 1 ? packed : null };
}
