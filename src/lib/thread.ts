import { contrast, hexToRgb } from "./color.ts";
import { labelAt, type Mark } from "./logo-mark.ts";
import { A4, ascii, pdfFile, pdfText } from "./pdf.ts";
import { tilePages } from "./stencil.ts";

/**
 * /thread: a logo as string art. Nails stand in a ring and one thread runs from nail to nail; where many lines cross,
 * the board gets covered. Each line is the one that brings the board closest to the logo, worked out the way light adds
 * up (linear), and starts at the nail the last one ended on. The logo's colors go on first, each its own unbroken run.
 * Every line has to cross the board outside the logo too, so a last run in the board's own color covers that again: it
 * is what gives the logo its edge. Pure, no browser.
 */
export const NAILS = [200, 240, 288] as const, LINES = [2000, 3000, 4000] as const, BOARDS_CM = [30, 40, 60] as const;
/** The thread's width as a share of the ring's: 0.22 mm on a 36 cm ring. */
export const THREAD = 1 / 1600;
/** Board left around the ring of nails, in cm. */
export const RIM_CM = 2;
export const ringCm = (board: number) => board - RIM_CM * 2;
/** Threads as sold are this thick or close to it, in mm. */
export const threadMm = (board: number) => Math.round(ringCm(board) * 10 * THREAD * 20) / 20;

/** The ring's width in the picture the lines are tried on, in pixels; how far out the logo reaches; what a covered point outside the logo costs against a bare one inside; the thinnest line that still reads. All but the first as shares of the ring or of one. */
const N = 400, REACH = 0.8, OUTSIDE = 0.25, THIN = 0.025;

export type Run = { color: string; /** The nails in order; each two neighbours are one straight line of thread. */ path: number[] };
export type Winding = { nails: number; board: string; runs: Run[] };
export type Target = { /** Which thread each point should show, -1 for bare board, -2 off the ring. */ label: Int8Array; threads: string[]; board: string; /** Its thin lines are too thin for thread to draw: letters run together. */ thin?: boolean };

/** Where a nail stands on a ring 1 wide, from its top left. Nail 1 is at the top and the rest go clockwise (counted from 0 here). */
export function nailAt(k: number, nails: number): { x: number; y: number } {
  const a = (k / nails) * Math.PI * 2 - Math.PI / 2;
  return { x: 0.5 + Math.cos(a) / 2, y: 0.5 + Math.sin(a) / 2 };
}
export const gapOf = (a: number, b: number, nails: number) => { const d = Math.abs(a - b); return Math.min(d, nails - d); };
/** Nails closer than this are never joined: the line would only run along the ring. */
export const leastGap = (nails: number) => Math.round(nails / 10);

const linear = (hex: string) => hexToRgb(hex).map((v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
const encoded = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

export const WHITE = "#FFFFFF", BLACK = "#121214";
/** The board a logo shows on best. */
export const boardFor = (m: Mark) => (m.colors.length && contrast(WHITE, m.colors[0]) >= 2 ? WHITE : BLACK);

/** The logo on the ring in at most `most` thread colors: the largest ones stay, the rest take the nearest of those. */
export function targetOf(m: Mark, board: string, most: number): Target {
  const size = m.colors.map((_, c) => m.label.reduce((n, l) => n + (l === c ? 1 : 0), 0)), rgb = m.colors.map(hexToRgb);
  const keep = m.colors.map((_, c) => c).sort((a, b) => size[b] - size[a]).slice(0, most);
  const to = rgb.map((v) => keep.reduce((a, b, i) => (Math.hypot(...rgb[b].map((x, k) => x - v[k])) < Math.hypot(...rgb[keep[a]].map((x, k) => x - v[k])) ? i : a), 0));
  // A thread that would vanish on the board is swapped for one that shows.
  const threads = keep.map((c) => (contrast(m.colors[c], board) >= 1.4 ? m.colors[c] : contrast(WHITE, board) > contrast(BLACK, board) ? WHITE : BLACK));
  let far = 0;
  for (let i = 0; i < m.n * m.n; i++) if (m.label[i] >= 0) far = Math.max(far, Math.hypot((i % m.n) + 0.5 - m.n / 2, ((i / m.n) | 0) + 0.5 - m.n / 2));
  // Mark points run from -0.5 to 0.5 over the logo's longer side, which is 0.8 of its field.
  const k = far / (m.n * 0.8) / (REACH / 2), label = new Int8Array(N * N);
  for (let i = 0; i < N * N; i++) {
    const u = ((i % N) + 0.5) / N - 0.5, v = (((i / N) | 0) + 0.5) / N - 0.5, l = Math.hypot(u, v) > 0.5 ? -2 : labelAt(m, u * k, v * k);
    label[i] = l < 0 ? l : to[l];
  }
  return { label, threads, board, thin: m.stroke / k < THIN };
}

/**
 * Winds the thread. Yields the winding after every line, so a page can show it growing; the same one fills up as it goes.
 * `lines` is a ceiling: a run stops when no line from where it stands makes the board look more like the logo.
 */
export function* wind(t: Target, nails: number, lines: number): Generator<Winding, Winding> {
  const out: Winding = { nails, board: t.board, runs: [] }, base = linear(t.board), ink = [...t.threads, t.board].map(linear), px = new Float32Array(N * N * 3), goal = new Float32Array(N * N * 3), P = new Float32Array(N * N), Q = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) for (let k = 0; k < 3; k++) { px[i * 3 + k] = base[k]; goal[i * 3 + k] = t.label[i] < 0 ? base[k] : ink[t.label[i]][k]; }
  const size = t.threads.map((_, c) => t.label.reduce((n, l) => n + (l === c ? 1 : 0), 0)), all = size.reduce((a, b) => a + b, 0) || 1, last = t.threads.length, least = leastGap(nails);
  const at = Array.from({ length: nails }, (_, k) => { const p = nailAt(k, nails); return [Math.min(N - 1.001, p.x * N), Math.min(N - 1.001, p.y * N)] as const; });
  let left = lines;
  for (const c of [...size.keys()].sort((a, b) => size[b] - size[a]).concat(last)) {
    if (c < last && !size[c]) continue;
    const color = ink[c], path: number[] = [], used = new Uint8Array(nails * nails);
    // What covering a point with this thread would change: P for a little of it, Q for a lot.
    const price = (i: number) => {
      let p = 0, q = 0;
      for (let k = 0; k < 3; k++) { const d = color[k] - px[i * 3 + k]; p += 2 * d * (px[i * 3 + k] - goal[i * 3 + k]); q += d * d; }
      const w = t.label[i] === -2 ? 0 : t.label[i] < 0 ? OUTSIDE : 1;
      P[i] = p * w; Q[i] = q * w;
    };
    for (let i = 0; i < N * N; i++) price(i);
    /** Walks a line point by point, each step shared by the two pixels it falls between: what it gains, or (put) laying it. */
    const along = (a: number, b: number, put: boolean) => {
      const [ax, ay] = at[a], dx = at[b][0] - ax, dy = at[b][1] - ay, flat = Math.abs(dx) >= Math.abs(dy), n = Math.max(1, Math.round(Math.abs(flat ? dx : dy))), w = (THREAD * N * Math.hypot(dx, dy)) / n;
      let sum = 0;
      for (let s = 0; s <= n; s++) {
        const x = ax + (dx * s) / n, y = ay + (dy * s) / n, X = flat ? Math.min(N - 1, Math.round(x)) : Math.floor(x), Y = flat ? Math.floor(y) : Math.min(N - 1, Math.round(y));
        const f = flat ? y - Y : x - X, i = Y * N + X, j = Math.min(N * N - 1, i + (flat ? N : 1)), u = (1 - f) * w, v = f * w;
        if (!put) { sum += u * (P[i] + u * Q[i]) + v * (P[j] + v * Q[j]); continue; }
        for (let k = 0; k < 3; k++) { px[i * 3 + k] += (color[k] - px[i * 3 + k]) * u; px[j * 3 + k] += (color[k] - px[j * 3 + k]) * v; }
        price(i); price(j);
      }
      return sum;
    };
    // The run starts at one end of the best line there is.
    let from = -1, was = -1, low = 0;
    for (let a = 0; a < nails; a += 2) for (let b = a + least; b < nails && b <= a + nails - least; b += 2) { const v = along(a, b, false); if (v < low) { low = v; from = a; } }
    if (from < 0) continue;
    path.push(from); out.runs.push({ color: c === last ? t.board : t.threads[c], path });
    for (let n = c === last ? left : Math.round((lines * 0.5 * size[c]) / all); n > 0; n--) {
      let to = -1;
      low = 0;
      for (let b = 0; b < nails; b++) {
        if (b === was || used[from * nails + b] || gapOf(from, b, nails) < least) continue;
        const v = along(from, b, false);
        if (v < low) { low = v; to = b; }
      }
      if (to < 0) break;
      along(from, to, true);
      used[from * nails + to] = used[to * nails + from] = 1;
      path.push(to); was = from; from = to; left--;
      yield out;
    }
    if (path.length < 2) out.runs.pop();
  }
  return out;
}

export const linesOf = (w: Winding) => w.runs.reduce((n, r) => n + r.path.length - 1, 0);
/** The straight thread between nails in one run, in meters, on a ring this many cm wide. */
export const metersOf = (r: Run, nails: number, ring: number) =>
  r.path.reduce((s, b, i) => { if (!i) return 0; const p = nailAt(r.path[i - 1], nails), q = nailAt(b, nails); return s + Math.hypot(p.x - q.x, p.y - q.y); }, 0) * (ring / 100);

/**
 * How close the wound board comes to the logo, from 0 to 1: the thread laid again from the step list, both pictures
 * softened by a few mm as they are from across a room, and compared (correlation). 0.9 and up reads at a glance.
 */
export function likeness(t: Target, w: Winding): number {
  const px = new Float32Array(N * N * 3), base = linear(t.board), ink = t.threads.map(linear), want = new Float32Array(N * N * 3);
  for (let i = 0; i < N * N; i++) for (let k = 0; k < 3; k++) { px[i * 3 + k] = base[k]; want[i * 3 + k] = t.label[i] < 0 ? base[k] : ink[t.label[i]][k]; }
  for (const r of w.runs) {
    const c = linear(r.color);
    for (let s = 1; s < r.path.length; s++) {
      const p = nailAt(r.path[s - 1], w.nails), q = nailAt(r.path[s], w.nails), long = Math.hypot(q.x - p.x, q.y - p.y) * N, n = Math.ceil(long * 1.5), a = (THREAD * N * long) / n;
      for (let e = 0; e < n; e++) {
        const f = (e + 0.5) / n, x = Math.min(N - 1, Math.floor((p.x + (q.x - p.x) * f) * N)), y = Math.min(N - 1, Math.floor((p.y + (q.y - p.y) * f) * N)), i = (y * N + x) * 3;
        for (let k = 0; k < 3; k++) px[i + k] += (c[k] - px[i + k]) * a;
      }
    }
  }
  const soft = (a: Float32Array) => {
    const G = [0.07, 0.24, 0.38, 0.24, 0.07], b = new Float32Array(a.length);
    for (const [from, to, d] of [[a, b, 3], [b, a, N * 3]] as const) for (let i = 0; i < a.length; i++) { let s = 0; for (let k = -2; k <= 2; k++) { const j = i + k * d; s += G[k + 2] * from[j >= 0 && j < a.length ? j : i]; } to[i] = s; }
    return a.map(encoded);
  };
  const A = soft(px), B = soft(want);
  let n = 0, a = 0, b = 0, ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < N * N; i++) if (t.label[i] !== -2) for (let k = 0; k < 3; k++) { const x = A[i * 3 + k] - encoded(base[k]), y = B[i * 3 + k] - encoded(base[k]); n++; a += x; b += y; ab += x * y; aa += x * x; bb += y * y; }
  const spread = Math.sqrt((aa - (a * a) / n) * (bb - (b * b) / n));
  return spread ? (ab - (a * b) / n) / spread : 0;
}

// ---- the print and the link --------------------------------------------------------------------------------------

/** The template at real size on A4 pages (pages with no nail on them are left out), then the numbered list of nails. */
export function threadPdf(w: Winding, boardCm: number, name: string): Uint8Array {
  const B = boardCm * 10, R = ringCm(boardCm) * 5, f = (v: number) => (Math.round(v * 100) / 100).toString(), body: string[] = ["0.15 w 0.6 G", `0 0 ${B} ${B} re S`, `${f(B / 2 - 5)} ${f(B / 2)} m ${f(B / 2 + 5)} ${f(B / 2)} l ${f(B / 2)} ${f(B / 2 - 5)} m ${f(B / 2)} ${f(B / 2 + 5)} l S`, "0 G 0 g"];
  const spot = (k: number, r: number) => { const p = nailAt(k, w.nails); return { x: B / 2 + (p.x - 0.5) * 2 * r, y: B / 2 + (p.y - 0.5) * 2 * r }; };
  for (let k = 0; k < w.nails; k++) {
    const p = spot(k, R), q = spot(k, R + 2.2), n = spot(k, R + 5.6), text = String(k + 1), big = (k + 1) % 10 === 0 || k === 0;
    body.push(`${f(p.x - 1)} ${f(p.y)} m ${f(p.x + 1)} ${f(p.y)} l ${f(p.x)} ${f(p.y - 1)} m ${f(p.x)} ${f(p.y + 1)} l ${f(p.x)} ${f(p.y)} m ${f(q.x)} ${f(q.y)} l S`);
    // The nails stand a few mm apart, so every other number sits further out.
    const o = k % 2 ? spot(k, R + 9.4) : n, size = big ? 2.7 : 2.3;
    body.push(pdfText(o.x - text.length * size * 0.28, o.y + size * 0.36, size, text, big ? "0.85 0.25 0.05" : "0.15 0.15 0.15", big));
  }
  const title = ascii(name).slice(0, 24) || "Logo", tiles = tilePages({ w: B, h: B }, body.join("\n"), `${title}, ${boardCm} cm board`, "",
    (x, y, pw, ph) => Array.from({ length: w.nails }, (_, k) => spot(k, R)).some((p) => p.x > x && p.x < x + pw && p.y > y && p.y < y + ph));

  // The list: five nails to a group, four groups to a row, runs one after another.
  const lists: { w: number; h: number; body: string }[] = [], ROW = 4.3, COLS = 4, per = 5;
  let page: string[] = [], y = 0, col = 0;
  const turn = () => { page = [pdfText(14, 16, 5, `${title}: the steps`, "0 0 0", true), pdfText(14, 22, 2.8, "Read each row left to right: go round the outside of each nail, then on to the next. The small number counts the steps.")]; lists.push({ ...A4, body: "" }); y = 30; col = 0; };
  const put = () => { lists[lists.length - 1].body = page.join("\n"); };
  turn();
  w.runs.forEach((r, i) => {
    if (col) { y += ROW; col = 0; }
    if (y > 260) { put(); turn(); }
    const on = i === w.runs.length - 1 && r.color === w.board, name = `Thread ${i + 1}: ${r.color}${on ? ", the board's own color, over the rest" : ""}. Tie it to nail ${r.path[0] + 1}. ${r.path.length - 1} lines, ${Math.ceil(metersOf(r, w.nails, ringCm(boardCm)))} m.`;
    y += 3; page.push(pdfText(14, y, 3.4, name, "0 0 0", true)); y += ROW + 1.5;
    for (let s = 1; s < r.path.length; s += per) {
      if (y > 283) { put(); turn(); }
      const x = 14 + col * 46;
      page.push(pdfText(x, y, 1.9, String(s), "0.6 0.6 0.6"), ...r.path.slice(s, s + per).map((k, j) => pdfText(x + 7.5 + j * 7.2, y, 3, String(k + 1), "0.05 0.05 0.05")));
      if (++col === COLS) { col = 0; y += ROW; }
    }
  });
  put();
  return pdfFile([...tiles, ...lists]);
}

export type Look = { nails: (typeof NAILS)[number]; lines: (typeof LINES)[number]; colors: 1 | 2; /** null: the one the logo shows on best. */ board: "white" | "black" | null };
/** The share link: the settings in the address, then a ready-made kit by its id or the logo packed after the #. */
export function threadLink(origin: string, look: Look, kit: { id: string } | { packed: string }): string {
  const q = new URLSearchParams({ nails: String(look.nails), lines: String(look.lines), colors: String(look.colors), ...(look.board ? { board: look.board } : {}), ...("id" in kit ? { kit: kit.id } : {}) });
  return `${origin}/thread?${q}${"packed" in kit ? `#${kit.packed}` : ""}`;
}
export function readThreadLink(search: string, hash: string): Look & { kit: string | null; packed: string | null } {
  const q = new URLSearchParams(search), nails = Number(q.get("nails")) as Look["nails"], lines = Number(q.get("lines")) as Look["lines"], board = q.get("board"), packed = hash.replace(/^#/, "");
  return { nails: NAILS.includes(nails) ? nails : 240, lines: LINES.includes(lines) ? lines : 3000, colors: q.get("colors") === "1" ? 1 : 2, board: board === "white" || board === "black" ? board : null, kit: q.get("kit"), packed: packed.length > 1 ? packed : null };
}
