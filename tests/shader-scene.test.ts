import assert from "node:assert/strict";
import { test } from "node:test";
import { parseShader, SHADER_LOOKS, shaderScene } from "../src/lib/shader-scene.ts";
import { palette, SAMPLE_KIT } from "../src/lib/kit.ts";
import { STARTER_KITS } from "../src/lib/starter-kits.ts";
import { kitFromStored } from "../src/lib/design/kits.ts";
import { sceneEmbed } from "../src/lib/scene-link.ts";
import { shotSize } from "../src/lib/shot.ts";
import { cleanKit, kitFile, parseKitFile } from "../src/lib/studio-store.ts";

test("a kit meets every look once before one comes again, each time by the same address", () => {
  for (const colors of [palette(SAMPLE_KIT), ...STARTER_KITS.map((k) => k.colors)]) {
    const four = [0, 1, 2, 3].map((t) => shaderScene(colors, t));
    assert.equal(new Set(four.map((x) => x.look)).size, 4);
    assert.ok(four.every((x) => SHADER_LOOKS.includes(x.look)));
    assert.deepEqual(four[0], shaderScene(colors, 0));
    for (const x of [...four, shaderScene(colors, 400)]) assert.equal(parseShader(x.src)?.look, x.look, x.src);
  }
});

test("other addresses are not shader scenes", () => {
  for (const src of ["/scenes/wave.webp", "shader:", "shader:waves:1", "blob:shader:silk:1", "shader:silk:100"]) assert.equal(parseShader(src), null, src);
});

test("a kit with its own scene starts there, keeps to that look, and takes the scene along", () => {
  const colors = palette(SAMPLE_KIT), own = "shader:glass:71";
  assert.equal(shaderScene(colors, 0, own).src, own);
  const turns = [0, 1, 2, 3, 4, 5].map((t) => shaderScene(colors, t, own));
  assert.ok(turns.every((x) => x.look === "glass" && parseShader(x.src)));
  assert.equal(new Set(turns.map((x) => x.src)).size, 6);
  assert.equal(shaderScene(colors, 0, "blob:x").src, shaderScene(colors, 0).src);
  const logo = { src: "/kits/midnight.svg", aspect: 1, name: "midnight.svg" }, kit = cleanKit({ name: "Orbit", colors, logo, scene: own }, logo)!;
  assert.equal(kit.scene, own);
  assert.equal(parseKitFile(kitFile(kit), logo)?.scene, own);
  assert.equal(kitFromStored(kit).scene, own);
  assert.equal(cleanKit({ ...kit, scene: "javascript:1" }, logo)!.scene, undefined);
});

test("the website code carries the scene and the kit's colors, and lets clicks through", () => {
  const code = sceneEmbed("shader:silk:27", ["#0B0A0A", "#FF6B35", "#F4F1EA"], "https://lumeo.technology");
  assert.match(code, /src="https:\/\/lumeo\.technology\/scene\?s=silk:27&amp;c=0B0A0A-FF6B35-F4F1EA"/);
  assert.match(code, /pointer-events:none/);
  assert.match(code, /aria-hidden="true" tabindex="-1"/);
});

test("a screenshot of any shape fits the part of the picture every format shows", () => {
  for (const aspect of [0.46, 0.75, 1, 1.6, 16 / 9, 3]) {
    const { w, h } = shotSize(aspect);
    assert.ok(w <= 0.58 && h <= 0.5401 && Math.abs(w / h - aspect) < 0.01, `${aspect}: ${w} x ${h}`);
  }
});
