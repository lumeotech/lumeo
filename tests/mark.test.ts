import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanMark, decodeBits, embedMark, encodeBits, fromBits, LOUD, MARK_MAX, markQuietly, readMark, toBits, type Pixels } from "../src/lib/mark.ts";

let seed = 7;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const picture = (w: number, h: number, f: (x: number, y: number) => [number, number, number]): Pixels => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set([...f(x, y), 255], (y * w + x) * 4);
  return { data, width: w, height: h };
};
/** Flat grounds, a disc, a ramp, bars like text and a grainy strip: a brand post, roughly. */
const post = (w: number, h: number) => picture(w, h, (x, y) => {
  if (Math.hypot(x - w * 0.7, y - h * 0.45) < h * 0.3) return [255, 107, 53];
  if (y > h * 0.8) { const n = rnd() * 40; return [60 + n, 50 + n, 90 + n]; }
  if (x < w * 0.45 && y > h * 0.3 && y < h * 0.5 && x % 23 < 11) return [240, 236, 228];
  return [20 + (30 * x) / w, 18, 40 + (30 * y) / h];
});
const cut = (p: Pixels, x0: number, y0: number, w: number, h: number) => picture(w, h, (x, y) => { const i = ((y + y0) * p.width + x + x0) * 4; return [p.data[i], p.data[i + 1], p.data[i + 2]]; });
/** Each new pixel the mean of the pixels it covers, on a whole-number grid of quarter pixels. */
const shrink = (p: Pixels, w: number, h: number) => picture(w, h, (x, y) => {
  const s = [0, 0, 0];
  for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) { const i = (Math.floor(((y + (b + 0.5) / 4) * p.height) / h) * p.width + Math.floor(((x + (a + 0.5) / 4) * p.width) / w)) * 4; for (let c = 0; c < 3; c++) s[c] += p.data[i + c] / 16; }
  return s.map(Math.round) as [number, number, number];
});
const LQ = [16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99];
/** What JPEG throws away: each 8 x 8 block's brightness, rounded to the standard table at that quality. The color is dropped. */
function jpegGrey(p: Pixels, quality: number): Pixels {
  const k = quality < 50 ? 5000 / quality : 200 - quality * 2, Q = LQ.map((q) => Math.max(1, Math.min(255, Math.floor((q * k + 50) / 100))));
  const C = Array.from({ length: 8 }, (_, u) => Array.from({ length: 8 }, (_, x) => Math.cos(((2 * x + 1) * u * Math.PI) / 16) * (u ? 0.5 : Math.SQRT1_2 / 2)));
  const y = new Float64Array(p.width * p.height).map((_, i) => 0.299 * p.data[i * 4] + 0.587 * p.data[i * 4 + 1] + 0.114 * p.data[i * 4 + 2] - 128), w = p.width - (p.width % 8), h = p.height - (p.height % 8);
  const b = new Float64Array(64), t = new Float64Array(64);
  for (let by = 0; by < h; by += 8) for (let bx = 0; bx < w; bx += 8) {
    for (let v = 0; v < 8; v++) for (let u = 0; u < 8; u++) { let s = 0; for (let x = 0; x < 8; x++) s += y[(by + v) * p.width + bx + x] * C[u][x]; t[v * 8 + u] = s; }
    for (let v = 0; v < 8; v++) for (let u = 0; u < 8; u++) { let s = 0; for (let x = 0; x < 8; x++) s += t[x * 8 + u] * C[v][x]; b[v * 8 + u] = Math.round(s / Q[v * 8 + u]) * Q[v * 8 + u]; }
    for (let v = 0; v < 8; v++) for (let x = 0; x < 8; x++) { let s = 0; for (let u = 0; u < 8; u++) s += b[v * 8 + u] * C[u][x]; t[v * 8 + x] = s; }
    for (let v = 0; v < 8; v++) for (let x = 0; x < 8; x++) { let s = 0; for (let u = 0; u < 8; u++) s += t[u * 8 + x] * C[u][v]; y[(by + v) * p.width + bx + x] = s; }
  }
  return picture(p.width, p.height, (x, j) => { const v = y[j * p.width + x] + 128; return [v, v, v]; });
}

const P = post(1200, 675), marked = (text: string, loud?: number): Pixels => ({ ...P, data: embedMark(P, text, loud).data });

test("mark: the text is cleaned to what a mark can hold, and survives the trip through bits", () => {
  assert.equal(cleanMark(" @Lumeo_Tech "), "lumeo_tech");
  assert.equal(cleanMark("Łódź shop!"), "dshop");
  assert.equal(cleanMark("a".repeat(40)).length, MARK_MAX);
  for (const s of ["a", "lumeo.studio_42", "0-9", "zzzzzzzzzzzzzzz"]) assert.equal(fromBits(toBits(s)), s);
});

test("mark: one wrong bit fails the checksum, and an empty text is never read", () => {
  for (let i = 0; i < 104; i++) { const b = toBits("lumeo"); b[i] ^= 1; assert.equal(fromBits(b), null); }
  assert.equal(fromBits(toBits("")), null);
});

test("mark: the error-correcting code repairs one value in ten turned round", () => {
  const bits = toBits("lumeo.studio_42"), soft = Float64Array.from(encodeBits(bits));
  for (let i = 0; i < soft.length; i += 10) soft[i] = -soft[i];
  assert.deepEqual(decodeBits(soft), bits);
});

test("mark: reads back untouched, and flat parts move one step at most", () => {
  const m = embedMark(P, "lumeo", LOUD[0]);
  assert.deepEqual({ ...readMark({ ...P, data: m.data })!, sync: 0 }, { text: "lumeo", cut: 1, sync: 0 });
  assert.ok(m.psnr > 45, String(m.psnr));
  const flat = picture(640, 640, () => [106, 47, 214]);
  assert.equal(embedMark(flat, "lumeo", LOUD.at(-1)).most, 1);
});

test("mark: a hard edge on a flat ground does not make the flat side louder", () => {
  const p = picture(800, 800, (x, y) => (Math.floor(x / 80) % 2 ? [245, 243, 238] : [12, 12, 14])), m = embedMark(p, "lumeo");
  assert.equal(m.most, 1);
});

test("mark: reads back after JPEG 60, after 75% size and JPEG 75, and after 60% size", () => {
  const m = marked("lumeo.studio_42", LOUD.at(-1));
  assert.equal(readMark(jpegGrey(m, 60))?.text, "lumeo.studio_42");
  assert.equal(readMark(jpegGrey(shrink(m, 900, 506), 75))?.text, "lumeo.studio_42");
  assert.equal(readMark(shrink(m, 720, 405))?.text, "lumeo.studio_42");
});

test("mark: reads back from a piece, and says how much of the picture is left", () => {
  const r = readMark(jpegGrey(cut(marked("lumeo", LOUD.at(-1)), 97, 41, 960, 560), 85));
  assert.equal(r?.text, "lumeo");
  assert.ok(Math.abs(1 / r!.cut - 0.8) < 0.03, String(r!.cut));
});

test("mark: finds nothing in unmarked pictures, noise, stripes and checkers", () => {
  const all: Pixels[] = [P, jpegGrey(P, 60), picture(500, 400, () => { const v = rnd() * 255; return [v, v, v]; }), picture(500, 400, (x) => (x % 8 < 4 ? [0, 0, 0] : [255, 255, 255])), picture(512, 512, (x, y) => ((x >> 3) + (y >> 3)) % 2 ? [200, 200, 200] : [60, 60, 60]), picture(400, 400, () => [255, 255, 255]), picture(20, 20, () => [1, 2, 3])];
  for (const [i, p] of all.entries()) assert.equal(readMark(p), null, String(i));
});

test("mark: goes no louder than the trials need", async () => {
  const seen: Pixels[] = [], gentle = await markQuietly(P, "lumeo", async (p) => { seen.push(p); return p; });
  assert.ok(gentle.kept.every((k) => k.ok));
  assert.equal(gentle.psnr, embedMark(P, "lumeo", LOUD[0]).psnr);
  const lost = await markQuietly(P, "lumeo", async () => P);
  assert.ok(lost.kept.every((k) => !k.ok));
  assert.equal(lost.psnr, embedMark(P, "lumeo", LOUD.at(-1)).psnr);
});
