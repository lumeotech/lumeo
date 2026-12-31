import { blend, contrast, hexToRgb, rgbToHex } from "./color.ts";
import { labelAt, smoothDistanceAt, type Mark } from "./logo-mark.ts";

/**
 * Light around a black hole that does not spin. A ray follows u'' = 3u² - u, with u = 1/r over the angle it has swept:
 * the null geodesic of the Schwarzschild metric. Lengths are in GM/c², so the horizon is at 2, the photon sphere at 3,
 * and a ray that would have missed the middle by less than 3√3 falls in. The eye is far away and looks along one axis
 * through the hole, so one table by that miss distance (the impact parameter b) serves the whole picture. Pure, no browser.
 */
export const CRITICAL = 3 * Math.sqrt(3);
const RIGHT = Math.PI / 2, TAU = Math.PI * 2;

/** One step of the ray by Runge and Kutta: [u, du/dψ] after the angle h. */
function step(u: number, v: number, h: number): [number, number] {
  const f = (w: number) => w * (3 * w - 1), k1 = f(u), v2 = v + (h / 2) * k1, k2 = f(u + (h / 2) * v), v3 = v + (h / 2) * k2, k3 = f(u + (h / 2) * v2), v4 = v + h * k3, k4 = f(u + h * v3);
  return [u + (h / 6) * (v + 2 * v2 + 2 * v3 + v4), v + (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4)];
}

/**
 * Follows the ray that misses the middle by b from infinitely far away. Gives the angle it has swept around the hole
 * when it meets the flat panel that stands `far` behind the hole, or when it is gone for good (then `hit` is false).
 * A ray nothing bends sweeps half a turn. Null: it fell in.
 */
export function trace(b: number, far = Infinity, h = 0.02): { swept: number; hit: boolean } | null {
  if (!(b > CRITICAL)) return null;
  // The panel's own curve in these terms is u = -cos ψ / far; the ray meets it where the two cross.
  let u = 0, v = 1 / b, a = 0;
  const over = (w: number, at: number) => w + Math.cos(at) / far;
  for (let i = 0; i < 40 / h; i++) {
    const [u1, v1] = step(u, v, h);
    if (u1 > 0.5) return null;
    if (u1 <= 0 || over(u1, a + h) <= 0) {
      const panel = over(u1, a + h) <= 0 && Math.cos(a + h) < 0;
      let lo = 0, hi = h;
      for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2, w = step(u, v, m)[0]; if (w <= 0 || (panel && over(w, a + m) <= 0)) hi = m; else lo = m; }
      const end = a + hi;
      return { swept: end, hit: panel && step(u, v, hi)[0] > 1e-12 };
    }
    u = u1; v = v1; a += h;
  }
  return null;
}
/** The same ray as points in its own plane, x along the eye's line of sight (the eye is far away at the left), from x = -reach until it is as far out again or has fallen in. */
export function pathOf(b: number, reach: number, h = 0.01): [number, number][] {
  const out: [number, number][] = [[-reach, b]];
  let u = 0, v = 1 / b;
  for (let a = h; a < 40; a += h) {
    [u, v] = step(u, v, h);
    if (u <= 0) break;
    const r = 1 / Math.min(u, 0.5);
    if (out.length > 1 || -r * Math.cos(a) > -reach) out.push([-r * Math.cos(a), r * Math.sin(a)]);
    if (u >= 0.5 || (v < 0 && r > reach)) break;
  }
  return out;
}
/** By how much the hole turns the light that passes at b, in radians. */
export const deflection = (b: number, h?: number): number | null => { const r = trace(b, Infinity, h); return r && r.swept - Math.PI; };

/** The tables' first axis: ln(b / 3√3 - 1), from a hair outside the shadow to far beyond any picture. */
export const LOW = -10, HIGH = 6, ROWS = 1024;
const DROW = (HIGH - LOW) / (ROWS - 1);
export const missOf = (row: number) => CRITICAL * (1 + Math.exp(LOW + row * DROW));
/** Swept angle by row, for a panel `far` behind the hole. A new distance takes a new table, a few thousandths of a second. */
export function lensOf(far: number, out: Float32Array = new Float32Array(ROWS)): Float32Array {
  for (let i = 0; i < ROWS; i++) out[i] = trace(missOf(i), far, 0.04)!.swept;
  return out;
}
/** From this b on, u = sin φ / b + (1 - cos φ)² / b² is the path to a thousandth of GM/c², and a hole may be as small as it likes: the table ends, this does not. */
export const WEAK = 800;
/** What the picture reads from the table, the way the shader does it: where on the panel the ray lands, from the point behind the hole. Null: it does not. */
export function landing(table: Float32Array, b: number, far: number): number | null {
  if (b <= CRITICAL) return null;
  if (b > WEAK) { const s = Math.sqrt(far * far + b * b); return b - (s + far) ** 2 / (s * b); }
  const at = Math.min(ROWS - 1.001, Math.max(0, (Math.log(b / CRITICAL - 1) - LOW) / DROW)), i = Math.floor(at), a = table[i] + (table[i + 1] - table[i]) * (at - i) - Math.PI;
  return Math.cos(a) > 0 ? -far * Math.tan(a) : null;
}
/** Across a turn and a half in COLUMNS steps: u at each row's b and each angle, for what lies near the hole. Zero once the ray is gone. The rows below the shadow's edge fall in. */
export const COLUMNS = 256, SWEEP = 3 * Math.PI, INNER = 96;
/** Rows 0 to INNER are b from 0 to 3√3, the rest are the lens table's rows, every (ROWS - 1) / (PATHS - INNER - 1)th. */
export const PATHS = 352;
export function pathsOf(): Float32Array {
  const out = new Float32Array(PATHS * COLUMNS), h = SWEEP / (COLUMNS - 1) / 2;
  for (let j = 0; j < PATHS; j++) {
    let u = 0, v = 1 / (j < INNER ? CRITICAL * Math.max(1e-3, j / INNER) : CRITICAL * (1 + Math.exp(LOW + ((HIGH - LOW) * (j - INNER)) / (PATHS - INNER - 1))));
    for (let i = 1; i < COLUMNS && u >= 0; i++) {
      // At 0.6 it is well inside the horizon and stays there.
      for (let k = 0; k < 2 && u >= 0 && u < 0.6; k++) [u, v] = step(u, v, h);
      out[j * COLUMNS + i] = Math.min(0.6, Math.max(0, u));
    }
  }
  return out;
}
/** How far from the middle a point right behind the hole closes into a ring, for a panel `far` behind it. */
export function ringOf(far: number): number {
  let lo = CRITICAL * 1.2, hi = 4 * Math.sqrt(far) + 40;
  const lands = (b: number) => { const r = trace(b, far)!; return r.swept > 1.5 * Math.PI || !r.hit ? -1 : -Math.tan(r.swept - Math.PI); };
  for (let k = 0; k < 50; k++) { const m = (lo + hi) / 2; if (lands(m) > 0) hi = m; else lo = m; }
  return (lo + hi) / 2;
}

export const PANEL = 1024, FRAME = 1.12;
/** The mark's outline is as rough as its cells, and the hole magnifies: three times 1 4 6 4 1 both ways takes the steps out. */
function smoothed(m: Mark): Mark {
  let a: Float32Array = m.field; const n = m.n;
  for (const d of [1, n, 1, n, 1, n]) { const b = a.slice(); for (let i = 2 * d; i < a.length - 2 * d; i++) b[i] = (a[i - 2 * d] + a[i + 2 * d] + 4 * (a[i - d] + a[i + d]) + 6 * a[i]) / 16; a = b; }
  return { ...m, field: a };
}
/** The logo as the picture behind the hole: premultiplied colors, and an alpha that crosses 1/2 on the outline and runs from 0 to 1 over `soft`, so the edge can be drawn as sharp as the screen. */
export function panelOf(mark: Mark, colors: string[] = mark.colors): { w: number; h: number; rgba: Uint8Array; soft: number } {
  const m = smoothed(mark), n = PANEL, soft = (8 * FRAME) / n, rgba = new Uint8Array(n * n * 4), ink = colors.map(hexToRgb);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = ((x + 0.5) / n - 0.5) * FRAME, v = ((y + 0.5) / n - 0.5) * FRAME, a = Math.min(1, Math.max(0, 0.5 - smoothDistanceAt(m, u, v) / soft));
    if (a <= 0) continue;
    const c = ink[Math.max(0, labelAt(m, u, v, soft))] ?? ink[0], i = (y * n + x) * 4;
    for (let k = 0; k < 3; k++) rgba[i + k] = Math.round(c[k] * a);
    rgba[i + 3] = Math.round(a * 255);
  }
  return { w: n, h: n, rgba, soft };
}

const vivid = (h: string) => { const c = hexToRgb(h); return Math.max(...c) - Math.min(...c); };
/** The brand's colors handed out: a ground the whole logo stands out from, the grid on it, and the disc of matter from its dim side to its bright one. */
export function colorsOf(inLogo: string[], brand: string[]): { ground: string; line: string; disc: [string, string, string] } {
  const list = [...new Set([...brand, ...inLogo])].sort((a, b) => vivid(b) - vivid(a)), stands = (g: string) => Math.min(...inLogo.map((c) => contrast(c, g)));
  // Black is out: the hole would be lost in it.
  const ground = [...list.filter((c) => !inLogo.includes(c) && contrast(c, "#000000") >= 2.4), "#F4F1EA", "#FFFFFF", "#1B1464"].reduce((best, c) => (stands(best) >= 2 ? best : stands(c) > stands(best) ? c : best));
  const dark = contrast(ground, "#FFFFFF") > contrast(ground, "#000000"), body = list.filter((c) => c !== ground && vivid(c) > 60).sort((a, b) => contrast(b, ground) - contrast(a, ground))[0] ?? (dark ? "#FF8A1F" : "#FF4A1F");
  return { ground, line: dark ? "#FFFFFF" : "#111111", disc: [mixed(body, "#1A0410", 0.45), body, mixed(body, "#FFFFFF", 0.88)] };
}
const mixed = (a: string, b: string, k: number) => rgbToHex(blend(hexToRgb(b), hexToRgb(a), k));

/** Where the hole stands (in logo lengths from the logo's middle), how wide its shadow is, how far behind it the logo hangs (in GM/c²), and what else is shown. */
export type Setup = { x: number; y: number; size: number; far: number; grid: boolean; disc: boolean };
export const START: Setup = { x: 0.26, y: -0.08, size: 0.24, far: 34, grid: true, disc: false };
export const REACH = 0.9, SIZE = [0.1, 0.5] as const, FAR = [8, 120] as const;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v)), round = (v: number) => Math.round(v * 1000) / 1000;
export function gravityLink(origin: string, kit: { id: string } | { packed: string }, s: Setup): string {
  const q = new URLSearchParams({ ...("id" in kit ? { kit: kit.id } : {}), at: `${round(s.x)},${round(s.y)}`, size: String(round(s.size)), far: String(round(s.far)), ...(s.grid ? {} : { grid: "0" }), ...(s.disc ? { disc: "1" } : {}) }).toString();
  return `${origin}/gravity?${q.replace("%2C", ",")}${"packed" in kit ? `#${kit.packed}` : ""}`;
}
export function readGravityLink(search: string, hash: string): Setup & { kit: string | null; packed: string | null } {
  const q = new URLSearchParams(search), num = (k: string, was: number, lo: number, hi: number, v = q.get(k)) => (v && Number.isFinite(+v) ? clamp(+v, lo, hi) : was), [x, y] = (q.get("at") ?? "").split(",").map((v) => (v && Number.isFinite(+v) ? clamp(+v, -REACH, REACH) : null));
  return { kit: q.get("kit"), packed: hash.replace(/^#/, "") || null, x: x ?? START.x, y: y ?? START.y, size: num("size", START.size, ...SIZE), far: num("far", START.far, ...FAR), grid: q.get("grid") !== "0", disc: q.get("disc") === "1" };
}
