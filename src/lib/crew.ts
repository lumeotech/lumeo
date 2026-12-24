import { blend, hexToRgb, luminance, type RGB } from "./color.ts";
import { cleanWords, LIMITS } from "./game/link.ts";

/**
 * /crew: a team's photos in one brand style. What can be worked out without a screen lives here: the join link, the
 * color grade that makes mismatched selfies read as one set, where the faces go on the team wall, and the small tag a
 * finished profile picture carries (name, role, crew) so the lead's wall can read it back. Pure, no browser.
 */

export const NAME_MAX = 32, ROLE_MAX = 28, CREW_MAX = LIMITS.title, WALL_MAX = 12;
export const cleanName = (v: unknown) => cleanWords(v, NAME_MAX);
export const cleanRole = (v: unknown) => cleanWords(v, ROLE_MAX);
export const cleanCrew = (v: unknown) => cleanWords(v, CREW_MAX);

/** The join link: a ready-made kit by its id with the crew's name in the address, or an own kit packed after the # in /play's format (its title is the crew's name). */
export function crewLink(origin: string, kit: { id: string; crew: string } | { packed: string }): string {
  if ("packed" in kit) return `${origin}/crew?join=1#${kit.packed}`;
  const q = new URLSearchParams({ kit: kit.id });
  if (kit.crew) q.set("c", kit.crew);
  return `${origin}/crew?${q}`;
}

/** What a /crew address asks for. Neither a kit nor a packed kit: the lead's page, to start a crew. */
export function readCrewLink(search: string, hash: string): { kit: string | null; crew: string; packed: string | null } {
  const q = new URLSearchParams(search), packed = hash.replace(/^#/, "");
  return { kit: q.get("kit") || null, crew: cleanCrew(q.get("c")), packed: packed.length > 1 ? packed : null };
}

/**
 * The grade's three inks from the kit's palette: shadows in its darkest color pushed towards black, highlights in its
 * lightest pushed towards white, and the accent in between at the height of its own lightness, so the ramp never turns
 * back on itself (a face stays a face).
 */
export function gradeInks(palette: string[]): { dark: RGB; mid: RGB; light: RGB; at: number } {
  const rgb = palette.map(hexToRgb), lum = (c: RGB) => luminance(c);
  const byLight = [...rgb].sort((a, b) => lum(a) - lum(b));
  const dark = blend([0, 0, 0], byLight[0], 0.35), light = blend([255, 255, 255], byLight[byLight.length - 1], 0.45);
  const mid = rgb[1] ?? blend(dark, light, 0.5);
  const l0 = Math.sqrt(lum(dark)), l1 = Math.sqrt(lum(light)), lm = Math.sqrt(lum(mid));
  const at = l1 - l0 < 0.05 ? 0.5 : Math.min(0.72, Math.max(0.3, (lm - l0) / (l1 - l0)));
  return { dark, mid, light, at };
}

/** 256 RGB triples: the grade's color for every grey level. */
export function gradeLut(palette: string[]): Uint8Array {
  const { dark, mid, light, at } = gradeInks(palette), lut = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255, c = t < at ? blend(mid, dark, t / at) : blend(light, mid, (t - at) / (1 - at));
    lut.set(c.map((v) => Math.round(v)), i * 3);
  }
  return lut;
}

/** The oval a face goes in, as shares of the square photo: the camera guide and where the light is measured. */
export const FACE = { cx: 0.5, cy: 0.45, rx: 0.2, ry: 0.27 } as const;

/**
 * The same light for everyone: the face oval's darkest and brightest 2% become black and white of the grade, then a
 * gentle S-curve, then the kit's inks. A dim webcam and a bright phone photo come out the same. `rgba` changes in place;
 * see-through pixels keep their see-through.
 */
export function gradePixels(rgba: Uint8ClampedArray, w: number, h: number, lut: Uint8Array): void {
  const grey = new Uint8Array(w * h), seen = new Uint32Array(256);
  for (let i = 0; i < w * h; i++) grey[i] = (rgba[i * 4] * 54 + rgba[i * 4 + 1] * 183 + rgba[i * 4 + 2] * 19) >> 8;
  let count = 0;
  const step = Math.max(1, Math.round(Math.min(w, h) / 160));
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
    const dx = (x / w - FACE.cx) / FACE.rx, dy = (y / h - FACE.cy) / FACE.ry;
    if (dx * dx + dy * dy <= 1 && rgba[(y * w + x) * 4 + 3] > 128) { seen[grey[y * w + x]]++; count++; }
  }
  const share = (k: number) => { let sum = 0; for (let v = 0; v < 256; v++) { sum += seen[v]; if (sum >= count * k) return v; } return 255; };
  let [lo, mid, hi] = count > 20 ? [share(0.02), share(0.5), share(0.98)] : [0, 128, 255];
  if (hi - lo < 48) { lo = mid - 24; hi = mid + 24; }
  // The face's middle tone lands at the same place for everyone, a little above the middle of the ramp; its spread
  // fills most of the ramp, and the room around it runs out to both ends.
  const map = new Uint8Array(256);
  for (let v = 0; v < 256; v++) {
    const t = Math.min(1, Math.max(0, 0.6 + ((v - mid) / (hi - lo)) * 0.84)), s = t * t * (3 - 2 * t);
    map[v] = Math.round((t * 0.45 + s * 0.55) * 255);
  }
  for (let i = 0; i < w * h; i++) {
    const k = map[grey[i]] * 3;
    rgba[i * 4] = lut[k]; rgba[i * 4 + 1] = lut[k + 1]; rgba[i * 4 + 2] = lut[k + 2];
  }
}

/**
 * The team wall: a title band on top, then circles in rows as large as fit, each with two lines of words under it.
 * Rows are filled evenly (7 on a wide wall go 4 + 3), the last row centred.
 */
export type WallPlan = { pad: number; title: { x: number; y: number; size: number }; r: number; cells: { cx: number; cy: number }[]; name: number; role: number };
export function wallPlan(n: number, W: number, H: number): WallPlan {
  const pad = Math.round(Math.min(W, H) * 0.07), titleSize = Math.round(Math.min(W, H) * 0.085), top = pad + titleSize * 1.5;
  const areaW = W - pad * 2, areaH = H - top - pad, count = Math.max(1, Math.min(WALL_MAX, n));
  let best = { rows: 1, cols: count, r: 0 };
  for (let rows = 1; rows <= count; rows++) {
    const cols = Math.ceil(count / rows), cellW = areaW / cols, cellH = areaH / rows;
    // A cell: the circle, a gap, a name line and a role line (together 0.62 of the circle's width).
    const r = Math.min(cellW * 0.42, cellH / 2.7);
    if (r > best.r) best = { rows, cols, r };
  }
  const { rows, r } = best, cellH = r * 2.7, blockH = cellH * rows, y0 = top + (areaH - blockH) / 2, cells: { cx: number; cy: number }[] = [];
  const per = Math.ceil(count / rows);
  for (let row = 0, left = count; row < rows; row++) {
    const inRow = Math.min(per, left), cellW = areaW / per, x0 = pad + (areaW - cellW * inRow) / 2;
    for (let c = 0; c < inRow; c++) cells.push({ cx: x0 + cellW * (c + 0.5), cy: y0 + row * cellH + r });
    left -= inRow;
  }
  return { pad, title: { x: pad, y: pad + titleSize * 0.85, size: titleSize }, r, cells, name: Math.max(14, Math.round(r * 0.24)), role: Math.max(11, Math.round(r * 0.17)) };
}

/** The X header's people: a row on the right, clear of the bottom-left corner the profile picture covers. */
export function headerFaces(n: number, W = 1500, H = 500): { cx: number; cy: number; r: number }[] {
  const count = Math.min(WALL_MAX, n), right = W - 70, left = W * 0.36, r = Math.min(62, (right - left) / (1.72 * Math.max(1, count) + 0.28));
  return Array.from({ length: count }, (_, i) => ({ cx: right - r - i * r * 1.72, cy: H - 70 - r, r }));
}

// The tag: a PNG tEXt chunk "lumeo-crew" with a little JSON, put in before IEND. X and Telegram strip it, the file sent
// to the lead keeps it.
const KEY = "lumeo-crew", SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
export const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (const v of b) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const isPng = (b: Uint8Array) => b.length > 20 && SIGNATURE.every((v, i) => b[i] === v);

export type CrewTag = { name: string; role: string; crew: string };

export function tagPng(png: Uint8Array, tag: CrewTag): Uint8Array<ArrayBuffer> {
  if (!isPng(png)) throw new Error("Not a PNG");
  const text = new TextEncoder().encode(`${KEY}\0${JSON.stringify({ name: cleanName(tag.name), role: cleanRole(tag.role), crew: cleanCrew(tag.crew) })}`);
  const body = new Uint8Array(4 + text.length);
  body.set([116, 69, 88, 116]); body.set(text, 4); // "tEXt"
  const chunk = new Uint8Array(12 + text.length), view = new DataView(chunk.buffer);
  view.setUint32(0, text.length); chunk.set(body, 4); view.setUint32(8 + text.length, crc32(body));
  const end = png.length - 12; // IEND is always the last 12 bytes
  const out = new Uint8Array(png.length + chunk.length);
  out.set(png.subarray(0, end)); out.set(chunk, end); out.set(png.subarray(end), end + chunk.length);
  return out;
}

/** The tag in a PNG, or null: not a PNG, no tag, or a tag that does not read. */
export function readTag(png: Uint8Array): CrewTag | null {
  if (!isPng(png)) return null;
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  for (let at = 8; at + 12 <= png.length;) {
    const len = view.getUint32(at), type = String.fromCharCode(...png.subarray(at + 4, at + 8));
    if (at + 12 + len > png.length) return null;
    if (type === "tEXt") {
      const data = png.subarray(at + 8, at + 8 + len), zero = data.indexOf(0);
      if (zero > 0 && new TextDecoder().decode(data.subarray(0, zero)) === KEY) {
        try {
          const v = JSON.parse(new TextDecoder().decode(data.subarray(zero + 1)));
          return { name: cleanName(v?.name), role: cleanRole(v?.role), crew: cleanCrew(v?.crew) };
        } catch { return null; }
      }
    }
    if (type === "IEND") return null;
    at += 12 + len;
  }
  return null;
}
