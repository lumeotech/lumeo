import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { SURFACES, surfaceJob, surfaceSrc } from "../src/lib/background.ts";
import { blur, boxOf, logoShape, outlineField, puffField, relief } from "../src/lib/cast.ts";
import { FORMATS, formatById } from "../src/lib/formats.ts";
import { palette } from "../src/lib/kit.ts";
import { introLength, schedule } from "../src/lib/motion.ts";
import { parseAnnouncement } from "../src/lib/parse.ts";
import { planPosts } from "../src/lib/poster.ts";
import { STARTER_KITS } from "../src/lib/starter-kits.ts";
import { SAMPLE_KIT, type Kit } from "../src/lib/kit.ts";

const N = 64;
/** An n × n picture from a color for each pixel (null: clear). */
const draw = (at: (x: number, y: number) => [number, number, number] | null) =>
  Uint8ClampedArray.from({ length: N * N * 4 }, (_, i) => { const c = at((i >> 2) % N, ((i >> 2) / N) | 0); return c ? (i % 4 === 3 ? 255 : c[i % 4]) : 0; });
const disc = (x: number, y: number, r: number) => Math.hypot(x - 31.5, y - 31.5) < r;
const area = (m: Uint8Array) => m.reduce((a, b) => a + b, 0);

test("the outline field is the distance to the edge, below zero inside", () => {
  const mask = Uint8Array.from({ length: N * N }, (_, i) => (disc(i % N, (i / N) | 0, 16) ? 1 : 0)), d = outlineField(mask, N);
  for (const [x, y] of [[32, 32], [40, 32], [60, 32], [32, 4], [10, 10]]) assert.ok(Math.abs(d[y * N + x] * N - (Math.hypot(x - 31.5, y - 31.5) - 16)) < 1.2, `${x},${y}`);
});

test("the shape is the logo's own; a mark on a plate is cut from the plate; nothing gives nothing", () => {
  const ring = logoShape(draw((x, y) => (disc(x, y, 22) && !disc(x, y, 12) ? [255, 90, 40] : null)), N)!;
  assert.equal(area(ring), area(Uint8Array.from({ length: N * N }, (_, i) => (disc(i % N, (i / N) | 0, 22) && !disc(i % N, (i / N) | 0, 12) ? 1 : 0))));
  const icon = logoShape(draw((x, y) => (x > 7 && x < 56 && y > 7 && y < 56 ? (disc(x, y, 10) ? [255, 255, 255] : [20, 20, 30]) : null)), N)!;
  assert.ok(Math.abs(area(icon) - Math.PI * 100) < 20, `${area(icon)}`);
  const flat = logoShape(draw((x, y) => (disc(x, y, 22) ? [20, 20, 30] : null)), N)!;
  assert.ok(area(flat) > 1400, "a plain disc is its own shape");
  const fade = logoShape(draw((x, y) => (disc(x, y, 22) ? [x * 4, 60, 255 - x * 4] : null)), N)!;
  assert.equal(area(fade), area(flat), "a plate that fades from color to color has no mark on it");
  assert.equal(logoShape(draw(() => null), N), null);
  assert.deepEqual(boxOf(icon, N), { cx: 32, cy: 32, side: 20 });
  // A glass logo: see-through in the middle, and still one piece. With nothing in the middle it stays a ring.
  const glass = draw((x, y) => (disc(x, y, 22) ? [255, 90, 40] : null));
  for (let i = 0; i < N * N; i++) if (disc(i % N, (i / N) | 0, 12)) glass[i * 4 + 3] = 60;
  assert.equal(area(logoShape(glass, N)!), area(flat));
});

test("a surface job says nothing of a brand, is the same every time, and its picture is on the site", () => {
  for (const s of SURFACES) {
    const j = surfaceJob(s.id, "sd15");
    assert.deepEqual(j, surfaceJob(s.id, "sd15"));
    assert.ok(j.width === 768 && j.height === 768 && j.steps <= 30 && j.prompt.length < 1000 && j.negative.length < 500);
    assert.ok(existsSync(`public${surfaceSrc(s.id)}`) && existsSync(`public/surfaces/${s.id}-s.webp`), s.id);
  }
});

const kitOf = (k: (typeof STARTER_KITS)[number]): Kit => ({ ...SAMPLE_KIT, name: k.name, logo: { src: k.logo.src, aspect: k.logo.aspect }, colors: SAMPLE_KIT.colors.map((c, i) => ({ ...c, value: k.colors[i] })) });

test("the poster with a cast logo passes its checks in every kit, format and logo shape, with the logo file flat beside it", () => {
  const p = parseAnnouncement("Orbit 2.0 is live: sync is 40% faster");
  for (const k of [SAMPLE_KIT, ...STARTER_KITS.map(kitOf)]) for (const aspect of [0.4, 1, 4]) for (const f of FORMATS) if (f.text) {
    const kit = { ...k, logo: { ...k.logo, aspect } }, where = `${k.name} ${f.id} ${aspect}`, l = planPosts(kit, f, p, 3, { cast: "blob:cast" })[0];
    assert.equal(l.variant, "poster", `${where}: ${palette(kit)}`);
    assert.ok(l.pass && l.layers.filter((x) => x.type === "logo").length === 1, where);
    assert.ok(l.layers.some((x) => x.type === "image" && x.src === "blob:cast") && !l.layers.some((x) => x.type === "gradient"), where);
  }
});

test("in a clip the cast is there from the first frame and the words come in", () => {
  const l = planPosts(SAMPLE_KIT, formatById("post-16x9")!, parseAnnouncement("Orbit 2.0 is live"), 3, { cast: "blob:cast" })[0], plan = schedule(l);
  l.layers.forEach((x, i) => { if (x.type === "image" || x.type === "fill") assert.ok(plan[i].start < 0); });
  assert.ok(introLength(l) < 3);
});

test("a filled shape puffs up like a balloon: a bar to a half circle, nothing outside it", () => {
  const n = 128, bar = Uint8Array.from({ length: n * n }, (_, i) => { const x = i % n, y = (i / n) | 0; return x >= 54 && x < 74 && y > 6 && y < 122 ? 1 : 0; });
  const puff = puffField(outlineField(bar, n), n), row = 64 * n;
  assert.ok(Math.abs(Math.sqrt(puff[row + 64]) - 10 / n) < 0.008, String(Math.sqrt(puff[row + 64]) * n));
  assert.ok(puff[row + 56] < puff[row + 64] * 0.6 && puff[row + 56] > 0);
  assert.equal(puff[row + 40], 0);
});

test("a surface loses its grain, keeps its folds and fills 0 to 1", () => {
  const n = 300, fold = (i: number) => 0.5 + 0.2 * Math.sin(((i % n) / n) * Math.PI * 4), noisy = Float32Array.from({ length: n * n }, (_, i) => fold(i) + ((i % 2) - 0.5) * 0.1);
  const smooth = blur(noisy, n, n, 2);
  assert.ok(smooth.every((v, i) => i % n < 8 || i % n > n - 9 || Math.abs(v - fold(i)) < 0.02));
  const { height, steep } = relief(noisy, n, n);
  assert.ok(Math.min(...height.subarray(0, n)) < 0.05 && Math.max(...height.subarray(0, n)) > 0.95);
  assert.ok(steep > 3 && steep < 6, String(steep));
});
