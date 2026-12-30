import type { Traits } from "./brand-sound.ts";
import { blend, contrast, hexToRgb, rgbToHex } from "./color.ts";
import { crc32 } from "./crew.ts";
import type { FontKey } from "./kit.ts";

/**
 * A brand's own record. The side is cut the way a lathe does it: one spiral from the rim to the label whose sideways
 * wiggle is the sound itself. Everything here is in millimeters, samples and turns, and pure: the page, the files and
 * the shader read the same numbers.
 */
export const RATE = 48000, RPM = 100 / 3;
/** Samples in one turn: a whole number at 33⅓. */
export const TURN = (RATE * 60) / RPM;
export const DISC = 150.5, LABEL = 50, HOLE = 3.63, RIM = 146.1, LAST = 57;
/** Each track is its loop this many times over: about half a minute. */
export const PLAYS = 2;
const LEAD = { turns: 1, mm: 3 }, GAP = { turns: 1, mm: 2.6 }, OUT = { turns: 2, mm: 7 };
/** The widest wiggle to one side and the groove's half width, in parts of the way to the next groove. */
const SWING = 0.31, HALF = 0.17;

/** A stretch of the spiral with one pitch. `track` is -1 where there is no sound; `r` is where it starts. */
export type Seg = { from: number; samples: number; r: number; pitch: number; track: number };
export type Side = { segs: Seg[]; /** Samples in each track's loop. */ loops: number[]; total: number; /** mm between two grooves of music. */ pitch: number; /** mm the needle moves aside for a full sample. */ swing: number; half: number };

/** Lays the tracks out on the side. `loops` are their lengths in samples. */
export function cut(loops: number[], plays = PLAYS): Side {
  const music = loops.reduce((a, n) => a + n * plays, 0) / TURN, pitch = Math.min(1.4, (RIM - LAST - LEAD.mm - OUT.mm - GAP.mm * (loops.length - 1)) / music), segs: Seg[] = [];
  let from = 0, r = RIM;
  const add = (samples: number, step: number, track: number) => { segs.push({ from, samples, r, pitch: step, track }); from += samples; r -= (samples / TURN) * step; };
  add(LEAD.turns * TURN, LEAD.mm / LEAD.turns, -1);
  loops.forEach((n, i) => { if (i) add(GAP.turns * TURN, GAP.mm / GAP.turns, -1); add(n * plays, pitch, i); });
  add(OUT.turns * TURN, (r - LAST) / OUT.turns, -1);
  return { segs, loops, total: from, pitch, swing: pitch * SWING, half: pitch * HALF };
}

const segAt = (s: Side, n: number) => s.segs.findLast((g) => g.from <= n) ?? s.segs[0];
/** The middle of the groove at sample `n` of the side, without its wiggle. Past the end it stays in the last, closed groove. */
export function radiusAt(s: Side, n: number): number { const k = Math.min(Math.max(0, n), s.total), g = segAt(s, k); return g.r - ((k - g.from) / TURN) * g.pitch; }
/** The sample whose groove lies at `r`: the exact way back. */
export function sampleAt(s: Side, r: number): number { const g = s.segs.findLast((x) => x.r >= r) ?? s.segs[0]; return Math.min(s.total, Math.max(0, g.from + ((g.r - r) / g.pitch) * TURN)); }
/** Of the grooves on a ray, the one nearest to `r`. `turn` is the ray's angle on the disc, in turns. */
export function grooveNear(s: Side, r: number, turn: number): number { const f = ((turn % 1) + 1) % 1, k = Math.round(sampleAt(s, r) / TURN - f); return (Math.max(0, k) + f) * TURN; }

/** Which track sample `n` of the side is in, and where in that track's loop. Null in the silent parts. */
export function soundAt(s: Side, n: number): { track: number; at: number } | null {
  if (n < 0 || n >= s.total) return null;
  const g = segAt(s, n);
  return g.track < 0 ? null : { track: g.track, at: (n - g.from) % s.loops[g.track] };
}
/** Where a track starts, in samples of the side. */
export const trackStart = (s: Side, track: number) => s.segs.find((g) => g.track === track)!.from;

/** The cutter is a chisel with a width of its own: finer wiggles than this many samples to each side are rounded off. */
const CHISEL = 9;
/** What goes into the groove: both channels as one, rounded by the cutter and brought to full swing. The sound you hear is not touched. */
export function press(l: Float32Array, r: Float32Array): Float32Array<ArrayBuffer> {
  const n = l.length, out: Float32Array<ArrayBuffer> = new Float32Array(n), bell = Array.from({ length: 2 * CHISEL + 1 }, (_, k) => 0.5 + 0.5 * Math.cos((Math.PI * (k - CHISEL)) / (CHISEL + 1))), all = bell.reduce((a, b) => a + b, 0) * 2;
  let top = 1e-6;
  // The loop goes round, so its ends are neighbors.
  for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < bell.length; k++) { const j = (((i + k - CHISEL) % n) + n) % n; s += bell[k] * (l[j] + r[j]); } out[i] = s / all; top = Math.max(top, Math.abs(out[i])); }
  for (let i = 0; i < n; i++) out[i] /= top;
  return out;
}
/** Samples in one step of the loudness that goes with a wave. */
export const BLOCK = 480;
/** How strongly the groove swings, step by step: from far off that is all the eye sees of the wave. */
export const loudOf = (w: Float32Array): Float32Array<ArrayBuffer> => Float32Array.from({ length: Math.ceil(w.length / BLOCK) }, (_, b) => { let s = 0; for (let k = b * BLOCK; k < Math.min(w.length, (b + 1) * BLOCK); k++) s += w[k] ** 2; return Math.sqrt(s / BLOCK); });
/** The value between four neighbors, `f` of the way from b to c. The shader does the same sum. */
export const between = (a: number, b: number, c: number, d: number, f: number) => b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
export function wiggleAt(s: Side, waves: Float32Array[], n: number): number {
  const at = soundAt(s, n);
  if (!at) return 0;
  const w = waves[at.track], m = w.length, i = Math.floor(at.at), v = (k: number) => w[(((i + k) % m) + m) % m];
  return s.swing * between(v(-1), v(0), v(1), v(2), at.at - i);
}
/** The groove itself: a point on the disc, in mm from the hole, with the disc lying still. Samples run counterclockwise. */
export function grooveAt(s: Side, waves: Float32Array[], n: number): [number, number] {
  const r = radiusAt(s, n) + wiggleAt(s, waves, n), a = (n / TURN) * Math.PI * 2;
  return [r * Math.cos(a), r * Math.sin(a)];
}

// ---- the deck ---------------------------------------------------------------------------------------------------

/** The tonearm turns about a post beside the record; the needle can only stand on its arc. */
export const POST = [204, 84] as const, ARM = 228;
/** The direction from the hole to the needle when it stands at radius `r`. */
export const needleAngle = (r: number) => { const d = Math.hypot(...POST); return Math.atan2(POST[1], POST[0]) - Math.acos(Math.max(-1, Math.min(1, (d * d + r * r - ARM * ARM) / (2 * d * r)))); };
/** How far the disc has turned when the needle is at sample `n`: it runs clockwise, so the angle falls. */
export const spinAt = (s: Side, n: number) => needleAngle(radiusAt(s, n)) - (n / TURN) * Math.PI * 2;

/** The moment a strobe would pick near `n`: the highest crest within half a flash, so the wave stands still for the eye. */
export function strobe(s: Side, waves: Float32Array[], n: number, reach = 420): number {
  const at = soundAt(s, n);
  if (!at) return n;
  const w = waves[at.track], m = w.length;
  let best = 0, top = -Infinity, sum = 0;
  const SOFT = 24;
  const v = (k: number) => w[(((Math.floor(at.at) + k) % m) + m) % m];
  for (let k = -reach - SOFT; k <= reach + SOFT; k++) { sum += v(k); if (k >= -reach + SOFT) { sum -= v(k - 2 * SOFT); if (sum > top) { top = sum; best = k - SOFT; } } }
  return n + best;
}

export const STYLES = ["solid", "clear", "split", "splatter", "black"] as const;
export type Style = (typeof STYLES)[number];
export const STYLE_NAME: Record<Style, string> = { solid: "Solid", clear: "See-through", split: "Two-tone", splatter: "Splatter", black: "Black" };
/** The brand sound's moods in the order they are cut: the loudest at the rim, where the groove is longest. */
export const ORDER = ["bold", "bright", "playful", "calm"] as const;

// ---- what it looks like -------------------------------------------------------------------------------------------

/** The colors of one pressing: the sleeve and what is printed on it, the label, the vinyl, and the paper it all lies on. */
export type Dress = { ground: string; ink: string; bands: string[]; label: string; vinyl: [string, string, string]; paper: string };
const vivid = (c: string) => { const v = hexToRgb(c); return Math.max(...v) - Math.min(...v); }, far = (a: string, b: string) => Math.hypot(...hexToRgb(a).map((v, i) => v - hexToRgb(b)[i]));
/** `colors` are the brand's, `logo` the ones the logo itself is drawn in: the sleeve has to stand off from every one of those. */
export function dressOf(colors: string[], logo: string[]): Dress {
  const all = [...new Set([...colors, ...logo].map((c) => c.toUpperCase()))], used = logo.length ? logo : all.slice(0, 1), clear = (c: string) => Math.min(...used.map((u) => contrast(c, u)));
  const ground = [...all].filter((c) => clear(c) >= 2).sort((a, b) => vivid(b) - vivid(a))[0] ?? ["#F6EEDF", "#17131A"].sort((a, b) => clear(b) - clear(a))[0];
  const loud = [...all].sort((a, b) => vivid(b) - vivid(a)), one = loud.find((c) => c !== ground && vivid(c) > 40) ?? loud[0], two = [...all, "#F6EEDF", "#17131A"].filter((c) => c !== one).sort((a, b) => far(b, one) - far(a, one))[0], three = [...all, "#F6EEDF"].find((c) => c !== one && c !== two) ?? two;
  const paper = rgbToHex(blend(hexToRgb(one), [255, 250, 242], vivid(one) > 40 ? 0.3 : 0.12));
  return { ground, ink: ["#FFF6E8", "#17131A"].sort((a, b) => contrast(b, ground) - contrast(a, ground))[0], bands: all.filter((c) => far(c, ground) > 60).slice(0, 3), label: ground, vinyl: [one, two, three], paper };
}

/** Samples the needle moves when a hand turns the disc by `angle` (radians, counterclockwise): back that way, on the other. */
export const byHand = (angle: number) => (-angle / (Math.PI * 2)) * TURN;
/** The same angle, between half a turn back and half a turn on. */
export const wrap = (a: number) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;

// ---- files --------------------------------------------------------------------------------------------------------

/** Samples between two points of the drawn groove: what is quicker than that is averaged, or the file would be 60 MB. */
export const STEP = 32;
/** The whole side as one drawing at true size, one line for each stretch, seen from above as the disc lies on the deck. */
export function grooveSvg(s: Side, waves: Float32Array[], name = ""): string {
  const u = (v: number) => String(Math.round(v * 100)), parts = s.segs.map((g) => {
    let d = "", px = 0, py = 0;
    const w = g.track < 0 ? null : waves[g.track], n = Math.floor(g.samples / STEP);
    for (let i = 0; i <= n; i++) {
      const at = Math.min(g.from + i * STEP, s.total);
      let mean = 0;
      if (w && i < n) { for (let k = -STEP / 2; k < STEP / 2; k++) mean += w[(((i * STEP + k) % w.length) + w.length) % w.length]; mean /= STEP; }
      // Past the last sample of a stretch the spiral already belongs to the next one.
      const r = g.r - ((at - g.from) / TURN) * g.pitch + s.swing * mean, a = (at / TURN) * Math.PI * 2, x = Math.round(r * Math.cos(a) * 100), y = Math.round(-r * Math.sin(a) * 100);
      d += i ? `${x - px < 0 ? "" : " "}${x - px}${y - py < 0 ? "" : " "}${y - py}` : `M${x} ${y}l`;
      px = x; py = y;
    }
    return `<path d="${d}"/>`;
  });
  const safe = name.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), side = Math.ceil(DISC * 2) + 4;
  // Hundredths of a millimeter inside, millimeters outside.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${side}mm" height="${side}mm" viewBox="${-side * 50} ${-side * 50} ${side * 100} ${side * 100}"><title>${safe ? `${safe}: ` : ""}the groove at true size</title><g fill="none" stroke="#000" stroke-linejoin="round"><circle r="${u(DISC)}" stroke-width="20"/><circle r="${u(LABEL)}" stroke-width="20"/><circle r="${u(HOLE)}" stroke-width="20"/><g stroke-width="${u(s.half)}">${parts.join("")}</g></g></svg>`;
}

/** A picture's bytes with its print size written in, so it opens at the right number of inches. */
export function withDpi(png: Uint8Array, dpi: number): Uint8Array<ArrayBuffer> {
  const chunk = new Uint8Array(21), v = new DataView(chunk.buffer), per = Math.round(dpi / 0.0254);
  v.setUint32(0, 9); chunk.set([112, 72, 89, 115], 4); v.setUint32(8, per); v.setUint32(12, per); chunk[16] = 1; v.setUint32(17, crc32(chunk.subarray(4, 17)));
  // Right behind the header chunk: 8 bytes of signature and 25 of IHDR.
  const out = new Uint8Array(png.length + 21);
  out.set(png.subarray(0, 33)); out.set(chunk, 33); out.set(png.subarray(33), 54);
  return out;
}

// ---- the link -----------------------------------------------------------------------------------------------------

export const MAX_TITLE = 24, TRACKS = ORDER.length;
export const cleanTitle = (v: string) => v.replace(/\s+/g, " ").trimStart().slice(0, MAX_TITLE);
/** What the sound is made from. A link carries it, because another browser may read a logo's edge a hair differently. */
export type Tune = { traits: Traits; seed: number };
const KEYS: FontKey[] = ["display", "text", "mono"], E3 = 1000;
export function packTune({ traits: t, seed }: Tune): string {
  const two = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 1295).toString(36).padStart(2, "0");
  return [t.key, +t.minor, Math.round(t.bright * E3), KEYS.indexOf(t.instrument), t.outline ? t.outline.map(two).join("") : "0", Math.round((t.order + 1) * E3), t.id.toString(36), seed].join(".");
}
export function readTune(s: string | null): Tune | null {
  const m = /^(\d{1,2})\.([01])\.(\d{1,4})\.([012])\.(0|[0-9a-z]{32})\.(\d{1,4})\.([0-9a-z]{1,7})\.(\d{1,6})$/.exec(s ?? "");
  if (!m) return null;
  const [key, , bright, , , order] = m.slice(1).map(Number), id = parseInt(m[7], 36), seed = +m[8];
  if (key > 11 || bright > E3 || order > 2 * E3 || id > 0xffffffff || seed < 1) return null;
  return { seed, traits: { key, minor: m[2] === "1", bright: bright / E3, instrument: KEYS[+m[4]], outline: m[5] === "0" ? null : Array.from({ length: 16 }, (_, i) => parseInt(m[5].slice(i * 2, i * 2 + 2), 36) / 1295), order: order / E3 - 1, id } };
}
export type Choice = { style: Style; title: string; /** Up to four names; an empty one takes its mood's. */ tracks: string[]; tune: Tune | null };
export function vinylLink(origin: string, kit: { id: string } | { packed: string }, { style, title, tracks, tune }: Choice): string {
  const q = new URLSearchParams("id" in kit ? { kit: kit.id } : {});
  if (style !== "solid") q.set("vinyl", style);
  if (title.trim()) q.set("title", title.trim());
  tracks.slice(0, TRACKS).forEach((t, i) => { if (t.trim()) q.set(`t${i + 1}`, t.trim()); });
  if (tune) q.set("sound", packTune(tune));
  const s = q.toString();
  return `${origin}/vinyl${s ? `?${s}` : ""}${"packed" in kit ? `#${kit.packed}` : ""}`;
}
export function readVinylLink(search: string, hash: string): Choice & { kit: string | null; packed: string | null } {
  const q = new URLSearchParams(search), style = STYLES.find((s) => s === q.get("vinyl")) ?? "solid", words = (k: string) => cleanTitle(q.get(k) ?? "").trim();
  return { kit: q.get("kit"), packed: hash.replace(/^#/, "") || null, style, title: words("title"), tracks: ORDER.map((_, i) => words(`t${i + 1}`)), tune: readTune(q.get("sound")) };
}
