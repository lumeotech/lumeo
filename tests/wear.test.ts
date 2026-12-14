import assert from "node:assert/strict";
import { test } from "node:test";
import { cutGround } from "../src/lib/cutout.ts";
import { readScene, wearPath } from "../src/lib/scene-link.ts";
import { placed } from "../src/lib/wear.ts";
import { drawIntro, INTRO_SECONDS } from "../src/lib/intro.ts";

/** A dark disc on a background given per pixel. */
function picture(n: number, back: (x: number, y: number) => number[]) {
  const px = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const in1 = Math.max(0, Math.min(1, n * 0.3 - Math.hypot(x - n / 2, y - n / 2) + 0.5)), b = back(x, y);
    px.set([0, 1, 2].map((c) => b[c] * (1 - in1) + 30 * in1).concat(255), (y * n + x) * 4);
  }
  return px;
}
const alpha = (px: Uint8ClampedArray, n: number, x: number, y: number) => px[(y * n + x) * 4 + 3];

test("a plain background goes, the subject stays, and its edge keeps none of the old color", () => {
  const n = 100, px = picture(n, (x, y) => [160 + ((x * 7 + y * 3) % 5), 195, 217]);
  assert.equal(cutGround(px, n, n), true);
  assert.equal(alpha(px, n, 2, 2), 0);
  assert.equal(alpha(px, n, 50, 50), 255);
  for (let i = 0; i < n * n; i++) if (px[i * 4 + 3] > 40) assert.ok(px[i * 4 + 2] < 60, `blue left at ${i % n},${(i / n) | 0}`);
});

test("a photo's background is left alone, and a picture that came cut out is used as it is", () => {
  const n = 100;
  assert.equal(cutGround(picture(n, (x, y) => [x * 2.5, y * 2.5, 120]), n, n), false);
  assert.equal(cutGround(new Uint8ClampedArray(n * n * 4).fill(200), n, n), false, "one flat color and nothing on it");
  const cut = picture(n, () => [0, 0, 0]);
  for (let i = 0; i < n * n; i++) if (Math.hypot((i % n) - 50, ((i / n) | 0) - 50) > 30) cut[i * 4 + 3] = 0;
  const before = cut.slice();
  assert.equal(cutGround(cut, n, n), true);
  assert.deepEqual(cut, before);
});

test("the community link carries the scene, colors and name, and refuses anything else", () => {
  const path = wearPath("shader:twist:20", ["#101828", "#5B7CFA", "#F5F7FF"], "Nord & Co #1");
  assert.deepEqual(readScene(path.slice(path.indexOf("?"))), { scene: "shader:twist:20", colors: ["#101828", "#5B7CFA", "#F5F7FF"], name: "Nord & Co #1" });
  for (const q of ["", "?s=twist:20", "?s=wave:1&c=101828-5B7CFA", "?s=twist:20&c=101828-red", "?s=twist:20&c=101828"]) assert.equal(readScene(q), null, q);
});

test("a picture always covers its frame, wherever it is moved", () => {
  for (const [w, h] of [[800, 800], [1200, 600], [500, 1200]]) for (const zoom of [1, 2.4]) for (const x of [-1, 0, 1]) for (const y of [-1, 1]) {
    const p = placed(w, h, 100, { zoom, x, y });
    assert.ok(p.x <= 0.001 && p.y <= 0.001 && p.x + p.w >= 99.999 && p.y + p.h >= 99.999);
  }
});

test("the intro's picture covers the whole frame at every moment, in every size", () => {
  for (const [w, h] of [[1920, 1080], [1080, 1080], [1080, 1920]]) for (const name of [null, "Midnight"]) for (let t = 0; t <= INTRO_SECONDS; t += 0.05) {
    let box: number[] = [];
    const ctx = { drawImage: (_: unknown, ...b: number[]) => { box = b; }, measureText: () => ({ width: 400 }), save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, fillText() {} } as unknown as CanvasRenderingContext2D;
    drawIntro(ctx, w, h, {} as CanvasImageSource, t, name, "x");
    const [x, y, dw, dh] = box;
    assert.ok(x <= 0 && y <= 0 && x + dw >= w && y + dh >= h, `${w}x${h} at ${t.toFixed(2)} s: ${box.map(Math.round)}`);
  }
});
