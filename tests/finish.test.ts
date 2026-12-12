import assert from "node:assert/strict";
import { test } from "node:test";
import { hexToRgb, luminance } from "../src/lib/color.ts";
import { finishRamp, lightField } from "../src/lib/finish.ts";

test("the ramp holds the kit's own accent and runs from shade to light on dark and light kits, with two colors or four", () => {
  for (const p of [["#0B0A0A", "#FF6B35", "#FFF7F0", "#7A3CE0"], ["#0B0A0A", "#FF6B35"], ["#FFFFFF", "#2255EE", "#111111", "#112266"], ["#FAF7F0", "#D0421B"]]) {
    const r = finishRamp(p);
    assert.equal(r.length, 5);
    assert.ok(r.some((c) => c.join() === hexToRgb(p[1]).join()), p.join());
    assert.ok(luminance(r[4]) > luminance(r[0]), p.join());
  }
});

test("a picture's light fills 0 to 1, and a flat picture gives an even middle", () => {
  const w = 40, h = 20, px = (f: (x: number) => number) => Array.from({ length: w * h }, (_, i) => { const v = f(i % w); return [v, v, v, 255]; }).flat();
  const slope = lightField(px((x) => x * 6));
  assert.ok(slope[0] < 0.01 && slope[w - 1] > 0.99);
  assert.ok(lightField(px(() => 90)).every((v) => v === 0.5));
});

test("greys go toward the kit's ground and colored parts keep the accent", () => {
  // black, a grey and an orange of the same lightness, white
  const px = [0, 0, 0, 255, 128, 128, 128, 255, 255, 80, 40, 255, 255, 255, 255, 255];
  const dark = lightField(px), light = lightField(px, true);
  assert.ok(dark[1] < dark[2] - 0.2, String(dark));
  assert.ok(light[1] > light[2] + 0.2, String(light));
});
