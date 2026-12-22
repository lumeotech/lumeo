/**
 * The brand in the terminal (/t/<slug>): `curl lumeo.technology/t/<slug>` prints the logo drawn with ANSI truecolor
 * half blocks, the name in block letters in the kit's colors, the kit's colors and the brand page's link. Pure: no
 * imports, so the edge cache (cloudflare/edge-cache.ts) can share termKey() and the browser page can share ansiSpans().
 */

/** A picture as RGBA bytes, straight (not premultiplied) alpha. */
export type Img = { w: number; h: number; data: Uint8ClampedArray };
export type TermBrand = { name: string; tagline: string; colors: string[]; logo: Img | null; link: string; linkLabel: string };

export const WIDTHS = [40, 80, 120] as const;
export type TermWidth = (typeof WIDTHS)[number];

/** The width asked for in ?w=, snapped to the nearest of 40, 80 and 120 columns; 80 without one. */
export function termWidth(q: string | null | undefined): TermWidth {
  const n = Number(q);
  if (!q || !Number.isFinite(n)) return 80;
  return WIDTHS.reduce((best, w) => (Math.abs(w - n) < Math.abs(best - n) ? w : best));
}

/** Colors for curl, Wget, HTTPie, xh and PowerShell; plain text for everyone else (scripts, bots, AI agents). ?color=1 or 0 decides. */
export function termColor(ua: string | null | undefined, q: string | null | undefined): boolean {
  if (q === "1" || q === "0") return q === "1";
  return /^(curl|wget|httpie|xh)\/|powershell\//i.test(ua ?? "");
}

/** What the edge keeps one copy of per location: the address plus color and width. Null for a browser (a page load or the router), which gets the page. */
export function termKey(url: URL, headers: Headers): string | null {
  if (!/^\/t\/[a-z0-9-]{2,42}$/i.test(url.pathname) || /text\/html/.test(headers.get("accept") ?? "") || headers.has("rsc")) return null;
  const color = termColor(headers.get("user-agent"), url.searchParams.get("color"));
  return `${url.origin}${url.pathname.toLowerCase()}?color=${color ? 1 : 0}&w=${termWidth(url.searchParams.get("w"))}`;
}

// ---- colors ---------------------------------------------------------------------------------------------------

type Rgb = [number, number, number];
export const hexRgb = (hex: string): Rgb | null => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
const lum = ([r, g, b]: Rgb) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
const sat = ([r, g, b]: Rgb) => (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const WHITE: Rgb = [255, 255, 255], BLACK: Rgb = [0, 0, 0];

/** The kit's colors that read on a dark terminal and on a light one (not near black or white), most colorful first. */
function inkColors(colors: Rgb[]): Rgb[] {
  const mid = colors.filter((c) => lum(c) > 0.12 && lum(c) < 0.9).sort((a, b) => sat(b) - sat(a));
  if (mid.length) return mid;
  // A black and white kit: its lightest color, since most terminals are dark.
  return [colors.slice().sort((a, b) => lum(b) - lum(a))[0] ?? [244, 241, 234]];
}

// ---- pixels ---------------------------------------------------------------------------------------------------

export const blank = (w: number, h: number): Img => ({ w, h, data: new Uint8ClampedArray(w * h * 4) });
function put(img: Img, x: number, y: number, c: Rgb, a = 255) {
  if (x < 0 || y < 0 || x >= img.w || y >= img.h) return;
  const i = (y * img.w + x) * 4, d = img.data, k = a / 255, under = d[i + 3] / 255, out = k + under * (1 - k);
  if (out <= 0) return;
  for (let j = 0; j < 3; j++) d[i + j] = (c[j] * k + d[i + j] * under * (1 - k)) / out;
  d[i + 3] = out * 255;
}

const fg = (c: number[]) => `\x1b[38;2;${c[0]};${c[1]};${c[2]}m`;
const bg = (c: number[]) => `\x1b[48;2;${c[0]};${c[1]};${c[2]}m`;
export const RESET = "\x1b[0m";

/**
 * A picture as text, two pixels per character cell: ▀ in the top pixel's color over the bottom one's. A pixel under half
 * opacity is left to the terminal's own background. Without color only the shape is drawn. Every line is img.w columns.
 */
export function halfBlocks(img: Img, color: boolean): string[] {
  const rows: string[] = [];
  const px = (x: number, y: number) => { if (y >= img.h) return null; const i = (y * img.w + x) * 4, d = img.data; return d[i + 3] >= 128 ? [d[i], d[i + 1], d[i + 2]] : null; };
  for (let y = 0; y < img.h; y += 2) {
    let line = "", f = "", b = "";
    const pen = (nf: string, nb: string, ch: string) => {
      if (nb !== b) { line += nb || "\x1b[49m"; b = nb; }
      if (nf && nf !== f) { line += nf; f = nf; }
      line += ch;
    };
    for (let x = 0; x < img.w; x++) {
      const t = px(x, y), u = px(x, y + 1);
      if (!color) { line += t && u ? "█" : t ? "▀" : u ? "▄" : " "; continue; }
      if (!t && !u) pen("", "", " ");
      else if (t && !u) pen(fg(t), "", "▀");
      else if (!t && u) pen(fg(u!), "", "▄");
      else if (t!.join() === u!.join()) pen(fg(t!), "", "█");
      else pen(fg(t!), bg(u!), "▀");
    }
    rows.push(color && (f || b) ? line + RESET : line);
  }
  return rows;
}

/** Columns a line takes on screen: escapes take none. */
export const visibleWidth = (line: string) => [...line.replace(/\x1b\[[0-9;]*m/g, "")].length;

// ---- block letters (5 x 7, drawn as half blocks: 4 rows tall) ---------------------------------------------------

const G = (s: string) => s.split(" ");
const FONT: Record<string, string[]> = {
  A: G(".###. #...# #...# ##### #...# #...# #...#"), B: G("####. #...# #...# ####. #...# #...# ####."),
  C: G(".###. #...# #.... #.... #.... #...# .###."), D: G("####. #...# #...# #...# #...# #...# ####."),
  E: G("##### #.... #.... ####. #.... #.... #####"), F: G("##### #.... #.... ####. #.... #.... #...."),
  G: G(".###. #...# #.... #.### #...# #...# .####"), H: G("#...# #...# #...# ##### #...# #...# #...#"),
  I: G("### .#. .#. .#. .#. .#. ###"), J: G("..### ...#. ...#. ...#. ...#. #..#. .##.."),
  K: G("#...# #..#. #.#.. ##... #.#.. #..#. #...#"), L: G("#.... #.... #.... #.... #.... #.... #####"),
  M: G("#...# ##.## #.#.# #.#.# #...# #...# #...#"), N: G("#...# ##..# #.#.# #..## #...# #...# #...#"),
  O: G(".###. #...# #...# #...# #...# #...# .###."), P: G("####. #...# #...# ####. #.... #.... #...."),
  Q: G(".###. #...# #...# #...# #.#.# #..#. .##.#"), R: G("####. #...# #...# ####. #.#.. #..#. #...#"),
  S: G(".#### #.... #.... .###. ....# ....# ####."), T: G("##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#.."),
  U: G("#...# #...# #...# #...# #...# #...# .###."), V: G("#...# #...# #...# #...# #...# .#.#. ..#.."),
  W: G("#...# #...# #...# #.#.# #.#.# #.#.# .#.#."), X: G("#...# #...# .#.#. ..#.. .#.#. #...# #...#"),
  Y: G("#...# #...# .#.#. ..#.. ..#.. ..#.. ..#.."), Z: G("##### ....# ...#. ..#.. .#... #.... #####"),
  0: G(".###. #...# #..## #.#.# ##..# #...# .###."), 1: G(".#. ##. .#. .#. .#. .#. ###"),
  2: G(".###. #...# ....# ...#. ..#.. .#... #####"), 3: G("####. ....# ....# .###. ....# ....# ####."),
  4: G("...#. ..##. .#.#. #..#. ##### ...#. ...#."), 5: G("##### #.... ####. ....# ....# #...# .###."),
  6: G(".###. #.... #.... ####. #...# #...# .###."), 7: G("##### ....# ...#. ..#.. .#... .#... .#..."),
  8: G(".###. #...# #...# .###. #...# #...# .###."), 9: G(".###. #...# #...# .#### ....# ....# .###."),
  " ": G("... ... ... ... ... ... ..."), "-": G(".... .... .... #### .... .... ...."), ".": G(". . . . . . #"),
  "!": G("# # # # # . #"), "?": G(".###. #...# ....# ...#. ..#.. ..... ..#.."), "'": G("# # . . . . ."),
  "&": G(".##.. #..#. #.#.. .#... #.#.# #..#. .##.#"), "$": G("..#.. .#### #.#.. .###. ..#.# ####. ..#.."),
  "+": G("..... ..#.. ..#.. ##### ..#.. ..#.. ....."), ":": G(". # . . . # ."),
};
const GLYPH_H = 7, GAP = 1;
const glyphW = (ch: string) => FONT[ch][0].length;
const runW = (s: string) => [...s].reduce((n, ch) => n + glyphW(ch) + GAP, 0) - GAP;

/** The name in lines of block letters no wider than `cols` columns, at most three lines. Letters the font lacks are dropped. */
export function nameLines(name: string, cols: number): string[] {
  const text = [...name.toUpperCase()].filter((ch) => FONT[ch]).join("").replace(/\s+/g, " ").trim();
  const lines: string[] = [];
  let cur = "";
  for (const word of text.split(" ").filter(Boolean)) {
    let w = word;
    // A word wider than a line is cut where it fills one.
    while (runW(w) > cols) {
      let n = 1;
      while (n < w.length && runW(w.slice(0, n + 1)) <= cols) n++;
      if (cur) { lines.push(cur); cur = ""; }
      lines.push(w.slice(0, n)); w = w.slice(n);
    }
    const next = cur ? `${cur} ${w}` : w;
    if (runW(next) <= cols) cur = next;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 3);
}

/**
 * Block letters as pixels: across the line the kit's two most colorful inks, top to bottom a gloss (lighter at the
 * top, deeper at the foot), like the chrome type on the site.
 */
export function letterImage(text: string, colors: Rgb[]): Img {
  const inks = inkColors(colors), a = inks[0], b = inks[1] ?? inks[0];
  const w = Math.max(1, runW(text)), img = blank(w, GLYPH_H + 1);
  let x0 = 0;
  for (const ch of text) {
    const rows = FONT[ch];
    rows.forEach((row, y) => [...row].forEach((on, x) => {
      if (on !== "#") return;
      const across = w > 1 ? (x0 + x) / (w - 1) : 0, base = mix(a, b, across), up = y / (GLYPH_H - 1);
      put(img, x0 + x, y, up < 0.5 ? mix(base, WHITE, 0.32 * (1 - up * 2)) : mix(base, BLACK, 0.22 * (up - 0.5) * 2));
    }));
    x0 += rows[0].length + GAP;
  }
  return img;
}

// ---- the logo on its plate ------------------------------------------------------------------------------------

/**
 * The logo centered on a rounded plate `size` pixels square, in the kit color that stands furthest from the logo's own
 * colors, so a black mark shows on a dark terminal and a white one on a light terminal. Without a logo picture the
 * plate carries the name's first letter. The plate has a soft gloss on its upper half.
 */
export function logoPlate(logo: Img | null, colors: Rgb[], name: string, size: number): Img {
  const img = blank(size, size), r = Math.max(2, Math.round(size / 8));
  // The logo's average color, weighted by how opaque each pixel is.
  let sum: Rgb = [0, 0, 0], n = 0;
  if (logo) for (let i = 0; i < logo.data.length; i += 4) { const k = logo.data[i + 3] / 255; sum = [sum[0] + logo.data[i] * k, sum[1] + logo.data[i + 1] * k, sum[2] + logo.data[i + 2] * k]; n += k; }
  const kit = colors.length ? colors : [[11, 10, 10] as Rgb, [244, 241, 234] as Rgb];
  const mark: Rgb = logo && n ? [sum[0] / n, sum[1] / n, sum[2] / n] : inkColors(kit)[0];
  const plate = kit.slice().sort((p, q) => Math.abs(lum(q) - lum(mark)) - Math.abs(lum(p) - lum(mark)))[0];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = Math.max(0, r - x - 0.5, x + 0.5 - (size - r)), dy = Math.max(0, r - y - 0.5, y + 0.5 - (size - r));
    if (dx * dx + dy * dy > r * r) continue;
    put(img, x, y, y < size / 2 ? mix(plate, WHITE, 0.14 * (1 - (2 * y) / size)) : plate);
  }
  const pad = Math.max(2, Math.round(size * 0.12)), box = size - pad * 2;
  if (logo && n) {
    const ox = Math.floor((size - logo.w) / 2), oy = Math.floor((size - logo.h) / 2);
    for (let y = 0; y < logo.h; y++) for (let x = 0; x < logo.w; x++) {
      const i = (y * logo.w + x) * 4;
      if (logo.data[i + 3]) put(img, ox + x, oy + y, [logo.data[i], logo.data[i + 1], logo.data[i + 2]], logo.data[i + 3]);
    }
    return img;
  }
  // No picture: the first letter, scaled up in whole pixels.
  const ch = [...name.toUpperCase()].find((c) => FONT[c] && c !== " ") ?? "?", rows = FONT[ch];
  const k = Math.max(1, Math.floor(Math.min(box / rows[0].length, box / GLYPH_H) * 0.8));
  const ox = Math.floor((size - rows[0].length * k) / 2), oy = Math.floor((size - GLYPH_H * k) / 2);
  const ink = kit.slice().sort((p, q) => Math.abs(lum(q) - lum(plate)) - Math.abs(lum(p) - lum(plate)))[0];
  rows.forEach((row, y) => [...row].forEach((on, x) => { if (on === "#") for (let j = 0; j < k * k; j++) put(img, ox + x * k + (j % k), oy + y * k + Math.floor(j / k), ink); }));
  return img;
}

/** How big the logo is drawn at a width: its plate's side in pixels (= columns), and the box the logo picture fits in. */
export function logoBox(cols: TermWidth): { plate: number; inner: number } {
  const plate = Math.max(16, Math.round(cols * 0.34) & ~1), pad = Math.max(2, Math.round(plate * 0.12));
  return { plate, inner: plate - pad * 2 };
}

// ---- the whole card -------------------------------------------------------------------------------------------

const center = (line: string, cols: number) => " ".repeat(Math.max(0, Math.floor((cols - visibleWidth(line)) / 2))) + line;
const clip = (s: string, n: number) => ([...s].length > n ? [...s].slice(0, n - 1).join("") + "…" : s);

/** The brand as text for a terminal `cols` wide: every line fits, colors only when `color`. Ends with a newline. */
export function renderTerm(brand: TermBrand, cols: TermWidth, color: boolean): string {
  const colors = brand.colors.map(hexRgb).filter((c): c is Rgb => !!c);
  const inner = cols - 4, out: string[] = [""];
  const dim = (s: string) => (color ? `\x1b[2m${s}${RESET}` : s);
  if (color) {
    out.push(...halfBlocks(logoPlate(brand.logo, colors, brand.name, logoBox(cols).plate), true).map((l) => center(l, cols)), "");
  }
  const lines = nameLines(brand.name, inner);
  for (const l of lines) out.push(...halfBlocks(letterImage(l, colors), color).map((r) => center(r, cols)));
  // A name the font has no letters for (another script, emoji) is printed as it is.
  if (!lines.length) out.push(center(color ? `\x1b[1m${fg(inkColors(colors)[0])}${clip(brand.name, inner)}${RESET}` : clip(brand.name, inner), cols));
  out.push("");
  if (brand.tagline) out.push(center(dim(clip(brand.tagline, inner)), cols));
  if (colors.length) {
    // Each kit color as a swatch, with its hex where the width has room.
    const hex = brand.colors.filter((c) => hexRgb(c)).map((c) => c.toUpperCase());
    const labelled = hex.length * 11 - 2 <= inner;
    out.push(center(hex.map((h, i) => (color ? `${fg(colors[i])}██${RESET}` : "") + (labelled || !color ? `${color ? " " : ""}${h}` : "")).join(labelled || !color ? "  " : " "), cols));
  }
  // The label, then the link whole on its own line: a link is never cut, and one wider than the terminal wraps there.
  const link = color ? `\x1b[4m${brand.link}${RESET}` : brand.link;
  if (visibleWidth(`${brand.linkLabel} ${brand.link}`) <= inner) out.push(center(`${brand.linkLabel} ${link}`, cols));
  else out.push(center(dim(clip(brand.linkLabel, inner)), cols), center(link, cols));
  out.push("");
  return out.map((l) => (l.includes("\x1b") ? l : l.trimEnd())).join("\n") + "\n";
}

// ---- the browser's view of the same text ------------------------------------------------------------------------

export type Span = { text: string; fg: string | null; bg: string | null; bold: boolean; dim: boolean; underline: boolean };

/** ANSI text as styled runs, for the faux terminal on /t/<slug>. Knows the codes renderTerm writes. */
export function ansiSpans(line: string): Span[] {
  const out: Span[] = [];
  let s: Omit<Span, "text"> = { fg: null, bg: null, bold: false, dim: false, underline: false };
  const rgb = (p: string[], i: number) => `rgb(${p[i]},${p[i + 1]},${p[i + 2]})`;
  for (const part of line.split(/(\x1b\[[0-9;]*m)/)) {
    const m = /^\x1b\[([0-9;]*)m$/.exec(part);
    if (!m) { if (part) out.push({ text: part, ...s }); continue; }
    const p = m[1] ? m[1].split(";") : ["0"];
    for (let i = 0; i < p.length; i++) {
      const c = p[i];
      if (c === "0") s = { fg: null, bg: null, bold: false, dim: false, underline: false };
      else if (c === "1") s = { ...s, bold: true };
      else if (c === "2") s = { ...s, dim: true };
      else if (c === "4") s = { ...s, underline: true };
      else if (c === "49") s = { ...s, bg: null };
      else if ((c === "38" || c === "48") && p[i + 1] === "2") { s = { ...s, [c === "38" ? "fg" : "bg"]: rgb(p, i + 2) }; i += 4; }
    }
  }
  return out;
}
