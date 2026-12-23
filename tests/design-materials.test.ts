import assert from "node:assert/strict";
import { test } from "node:test";
import { autoFixFrame, checkFrame } from "../src/lib/design/checks.ts";
import { designFile, parseDesign } from "../src/lib/design/file.ts";
import { flattenFrame, kitPalette } from "../src/lib/design/flatten.ts";
import {
  addMaterial, castBack, fillsFrame, materialKey, materialNeeds, nextSeed, parseMaterialKey, renderSide, validGpuSrc,
} from "../src/lib/design/materials.ts";
import { absRect, emptyDoc, overlaps, type Doc, type FrameNode, type MaterialNode } from "../src/lib/design/model.ts";
import { addNode, makeNode, updateNode } from "../src/lib/design/ops.ts";
import { SAMPLE_KIT, type Kit } from "../src/lib/kit.ts";

const kit = SAMPLE_KIT;
const other: Kit = { ...kit, colors: kit.colors.map((c) => ({ ...c, value: c.role === "accent" ? "#3366FF" : c.value })) };

function post(): { doc: Doc; frame: string; head: string } {
  let d = emptyDoc();
  const f = makeNode(kit, { type: "frame", format: "post-16x9" }, 0, 0, null);
  d = addNode(d, kit, f);
  const t = makeNode(kit, { type: "text", text: "Season 2 is open", size: 80 }, 120, 380, f.id);
  return { doc: addNode(d, kit, t), frame: f.id, head: t.id };
}

test("a material is stored as look and seed, and flattens to a picture keyed by look, seed and kit", () => {
  const { doc, frame } = post();
  const { doc: d, id } = addMaterial(doc, kit, frame, { look: "silk", seed: 27 }, "background");
  const n = d.nodes[id] as MaterialNode;
  assert.deepEqual([n.type, n.look, n.seed, n.x, n.y, n.w, n.h], ["material", "silk", 27, 0, 0, 1600, 900]);
  assert.equal((d.nodes[frame] as FrameNode).children[0], id, "a background goes under everything");
  assert.ok(!JSON.stringify(n).includes("#"), "no hex value is stored");
  const { layout, owners } = flattenFrame(d, kit, frame);
  const i = owners.indexOf(id), layer = layout.layers[i];
  assert.equal(layer.type, "image");
  assert.equal(layer.type === "image" && layer.src, `material:${kitPalette(kit).join(",")}|shader:silk:27`);
});

test("same seed and kit give the same key; a new seed or another kit gives another", () => {
  const p = kitPalette(kit), logo = kit.logo.src;
  assert.equal(materialKey({ look: "glass", seed: 4 }, p, logo), materialKey({ look: "glass", seed: 4 }, p, logo));
  assert.notEqual(materialKey({ look: "glass", seed: 4 }, p, logo), materialKey({ look: "glass", seed: 5 }, p, logo));
  // Switching the kit re-colors it: the key carries the new kit's colors.
  const { doc, frame } = post();
  const { doc: d, id } = addMaterial(doc, kit, frame, { look: "orbit", seed: 9 }, "block");
  const src = (k: Kit) => { const f = flattenFrame(d, k, frame); const x = f.layout.layers[f.owners.indexOf(id)]; return x.type === "image" ? x.src : ""; };
  assert.notEqual(src(kit), src(other));
  assert.ok(src(other).includes("#3366FF"));
  // The 3D logo's key names the logo it casts.
  assert.notEqual(materialKey({ look: "chrome", seed: 1 }, p, "data:image/png;base64,AAAA"), materialKey({ look: "chrome", seed: 1 }, p, "data:image/png;base64,BBBB"));
});

test("a key reads back into what draws it", () => {
  const p = kitPalette(kit);
  assert.deepEqual(parseMaterialKey(materialKey({ look: "tiles", seed: 3 }, p, ""))?.spec, { kind: "shader", scene: "shader:tiles:3" });
  const c = parseMaterialKey(materialKey({ look: "liquid", seed: 6, angle: "side" }, p, "x"))?.spec;
  assert.deepEqual(c, { kind: "logo3d", look: "liquid", at: 0.15, back: castBack(6) });
  const g = "/api/compute/output?u=https%3A%2F%2Fexample.com%2Fa.png";
  assert.deepEqual(parseMaterialKey(materialKey({ look: "gpu", seed: 1, src: g }, p, ""))?.spec, { kind: "gpu", src: g });
  for (const bad of ["material:#zzzzzz|shader:silk:1", "material:#000000|shader:nope:1", "material:#000000|gpu:https://evil.example/a.png", "shader:silk:1"]) assert.equal(parseMaterialKey(bad), null, bad);
});

test("Shuffle always gives another of the hundred seeds; render sides come in steps", () => {
  for (let s = 0; s < 100; s++) for (const r of [0, 0.5, 0.999]) { const n = nextSeed(s, () => r); assert.ok(n !== s && n >= 0 && n < 100); }
  assert.equal(renderSide("silk", 1600), 2048, "1600 rounds up to the next step");
  assert.equal(renderSide("chrome", 9000), 2048, "the 3D logo stays at 2048");
  assert.equal(renderSide("pixels", 9000), 4096);
  assert.equal(renderSide("gpu", 10), 512);
});

test("the canvas asks for each material once, at preview size", () => {
  const { doc, frame } = post();
  let d = addMaterial(doc, kit, frame, { look: "silk", seed: 1 }, "background").doc;
  d = addMaterial(d, kit, frame, { look: "chrome", seed: 2, angle: "turned" }, "block").doc;
  const needs = materialNeeds(d, kitPalette(kit), kit.logo.src);
  assert.equal(needs.length, 2);
  assert.ok(needs.every(([, side]) => side <= 1536));
});

test("old files open; a file with materials is version 2 and keeps them; bad materials are dropped", () => {
  const { doc, frame } = post();
  assert.equal(JSON.parse(designFile(doc)).lumeoDesign, 1, "a design without materials is still written as version 1");
  const { doc: d, id } = addMaterial(doc, kit, frame, { look: "holo", seed: 41, angle: "side" }, "block");
  const text = designFile(d);
  assert.equal(JSON.parse(text).lumeoDesign, 2);
  const back = parseDesign(text)!.doc.nodes[id] as MaterialNode;
  assert.deepEqual([back.look, back.seed, back.angle], ["holo", 41, "side"]);
  const raw = JSON.parse(text);
  raw.doc.nodes[id] = { ...raw.doc.nodes[id], look: "gpu", src: "https://evil.example/x.png" };
  assert.equal(parseDesign(JSON.stringify(raw))!.doc.nodes[id], undefined, "a GPU picture from another site is refused");
  raw.doc.nodes[id] = { ...raw.doc.nodes[id], look: "glass", seed: 4000, src: undefined };
  assert.equal((parseDesign(JSON.stringify(raw))!.doc.nodes[id] as MaterialNode).seed, 99);
  assert.equal(parseDesign(JSON.stringify({ ...raw, lumeoDesign: 5 })), null, "a newer file is refused, not half opened");
  assert.ok(validGpuSrc("data:image/jpeg;base64,/9j/AAAA"));
});

test("text on a busy material background fails contrast; Auto-fix gives it a kit-ground scrim", () => {
  const { doc, frame, head } = post();
  assert.equal(checkFrame(doc, kit, frame).pass, true);
  const { doc: d, id } = addMaterial(doc, kit, frame, { look: "silk", seed: 5 }, "background");
  const c = checkFrame(d, kit, frame).checks.find((x) => x.name === "Text contrast")!;
  assert.equal(c.pass, false);
  assert.match(c.detail, /busy Silk/);
  assert.deepEqual(new Set(c.nodes), new Set([head, id]));
  const fixed = autoFixFrame(d, kit, frame);
  assert.equal(checkFrame(fixed, kit, frame).pass, true);
  assert.ok(Object.values(fixed.nodes).some((n) => n.name === "Scrim" && n.type === "rect" && n.fill === "ground"));
  assert.ok(fixed.nodes[id], "the background stays");
});

test("a material block under text moves off it when the frame has room", () => {
  const { doc, frame, head } = post();
  let { doc: d, id } = addMaterial(doc, kit, frame, { look: "tiles", seed: 8 }, "block");
  // Put the block under the headline.
  const t = absRect(d, head);
  d = updateNode(d, kit, id, { x: t.x + 40, y: t.y - 60, w: 300, h: 300 });
  assert.equal(checkFrame(d, kit, frame).checks.find((x) => x.name === "Text contrast")!.pass, false);
  const fixed = autoFixFrame(d, kit, frame);
  assert.equal(checkFrame(fixed, kit, frame).pass, true);
  assert.ok(!overlaps(absRect(fixed, id), absRect(fixed, head)), "the material moved, the words did not get a scrim");
  assert.ok(!Object.values(fixed.nodes).some((n) => n.name === "Scrim"));
  assert.ok(fillsFrame(absRect(d, frame), absRect(d, frame)));
});

test("a placed block lands under the frame's words and does not touch the logo's clear space rule", () => {
  const { doc, frame, head } = post();
  const { doc: d, id } = addMaterial(doc, kit, frame, { look: "pillars", seed: 2 }, "block");
  const kids = (d.nodes[frame] as FrameNode).children;
  assert.ok(kids.indexOf(id) < kids.indexOf(head));
  assert.ok(!overlaps(absRect(d, id), absRect(d, head)), "a block lands where the words are not");
  assert.equal(checkFrame(d, kit, frame).pass, true);
  const logo = makeNode(kit, { type: "logo", w: 160 }, 1300, 640, frame);
  const withLogo = addNode(d, kit, logo);
  assert.equal(checkFrame(withLogo, kit, frame).checks.find((x) => x.name === "Clear space")!.pass, true);
});

test("Text contrast names the layer right under the words, not the background below it", () => {
  const { doc, frame, head } = post();
  const bg = addMaterial(doc, kit, frame, { look: "silk", seed: 27 }, "background");
  const { doc: d0, id: block } = addMaterial(bg.doc, kit, frame, { look: "chrome", seed: 27, angle: "turned" }, "block");
  const t = absRect(d0, head), contrast = (d: Doc) => checkFrame(d, kit, frame).checks.find((x) => x.name === "Text contrast")!;
  assert.match(contrast(d0).detail, /busy Silk/, "the block is clear of the words: only the background is under them");
  const d = updateNode(d0, kit, block, { x: t.x, y: t.y - 60, w: 400, h: 400 });
  assert.match(contrast(d).detail, /busy Chrome/);
  assert.deepEqual(new Set(contrast(d).nodes), new Set([head, block]));
  assert.equal(checkFrame(autoFixFrame(d, kit, frame), kit, frame).pass, true);
  // On a solid shape the words do not sit on a material, whatever is behind the shape.
  const plate = makeNode(kit, { type: "rect", w: t.w + 40, h: t.h + 40, fill: "text" }, t.x - 20, t.y - 20, frame);
  const kids = (d.nodes[frame] as FrameNode).children;
  const onPlate = contrast(addNode(d, kit, plate, kids.indexOf(head)));
  assert.equal(onPlate.pass, false);
  assert.doesNotMatch(onPlate.detail, /busy/);
});
