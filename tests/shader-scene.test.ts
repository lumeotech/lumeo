import assert from "node:assert/strict";
import { test } from "node:test";
import { parseShader, SHADER_LOOKS, shaderScene } from "../src/lib/shader-scene.ts";
import { palette, SAMPLE_KIT } from "../src/lib/kit.ts";
import { STARTER_KITS } from "../src/lib/starter-kits.ts";

test("a kit meets every look once before one comes again, each time by the same address", () => {
  for (const colors of [palette(SAMPLE_KIT), ...STARTER_KITS.map((k) => k.colors)]) {
    const four = [0, 1, 2, 3].map((t) => shaderScene(colors, t));
    assert.equal(new Set(four.map((x) => x.look)).size, SHADER_LOOKS.length);
    assert.deepEqual(four[0], shaderScene(colors, 0));
    for (const x of [...four, shaderScene(colors, 400)]) assert.equal(parseShader(x.src)?.look, x.look, x.src);
  }
});

test("other addresses are not shader scenes", () => {
  for (const src of ["/scenes/wave.webp", "shader:", "shader:waves:1", "blob:shader:silk:1", "shader:silk:100"]) assert.equal(parseShader(src), null, src);
});
