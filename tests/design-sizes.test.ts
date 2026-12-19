import assert from "node:assert/strict";
import { test } from "node:test";
import { planFrame } from "../src/lib/design/adapt.ts";
import { checkFrame } from "../src/lib/design/checks.ts";
import { designFile, parseDesign } from "../src/lib/design/file.ts";
import { addMaterial } from "../src/lib/design/materials.ts";
import { absRect, emptyDoc, safeOf, textLines, type Doc, type FrameNode, type TextNode } from "../src/lib/design/model.ts";
import { moveNodes, updateNode } from "../src/lib/design/ops.ts";
import { adaptToAll, engineVariant, MORE_SIZES, refitForKit, sizeFamily, sizeFiles, sizeLabel, sizePlan, SIZES, tweakedIn, updateSizes } from "../src/lib/design/sizes.ts";
import { kitChoices } from "../src/lib/design/kits.ts";
import { emptyPlan } from "../src/lib/design/timeline.ts";
import { layoutsFor, relayFrame, rewordFrame } from "../src/lib/design/write.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";

const kit = SAMPLE_KIT;
const SENTENCE = "New release: faster exports for every format, and a calmer studio";

function design(variant: string, o: { material?: boolean; moved?: boolean } = {}): { doc: Doc; id: string } {
  const r = planFrame(emptyDoc("Launch"), kit, SENTENCE, "post-16x9", { variant, strict: true, seed: 4 })!;
  let doc = r.doc;
  if (o.material) doc = addMaterial(doc, kit, r.id, { look: "silk", seed: 3 }, "block").doc;
  if (o.moved) doc = moveNodes(doc, kit, [headline(doc, r.id).id], 4, 0);
  return { doc, id: r.id };
}
const texts = (d: Doc, id: string) => (d.nodes[id] as FrameNode).children.map((c) => d.nodes[c]).filter((n): n is TextNode => n.type === "text").sort((a, b) => b.size - a.size);
const headline = (d: Doc, id: string) => texts(d, id)[0];
const copyIn = (d: Doc, src: string, format: string) => sizeFamily(d, src).copies.find((c) => (d.nodes[c] as FrameNode).format === format)!;

test("every size: each layout, plain, with a material and moved by hand, passes the six checks in every size", () => {
  for (const variant of layoutsFor(kit, "post-16x9", SENTENCE, 4).map((l) => l.variant)) for (const o of [{}, { material: true }, { material: true, moved: true }]) {
    const { doc, id } = design(variant, o);
    const all = adaptToAll(doc, kit, id, [...SIZES, ...MORE_SIZES]);
    assert.equal(all.ids.length, 5, "the source's own 16:9 is not made again");
    for (const r of all.results) assert.equal(r.pass, true, `${variant} ${JSON.stringify(o)} ${r.format}: ${r.failing.join(", ")}`);
    for (const c of all.ids) assert.equal(checkFrame(all.doc, kit, c).pass, true);
  }
});

test("a copy is laid out again for its shape, not scaled", () => {
  // Moved by hand: no longer the engine's layout, so it flows.
  const { doc, id } = design("stack", { material: true, moved: true });
  assert.equal(engineVariant(doc, kit, id), null);
  const all = adaptToAll(doc, kit, id);
  const story = copyIn(all.doc, id, "story"), f = all.doc.nodes[story] as FrameNode;
  const h = headline(all.doc, story), safe = safeOf(f);
  assert.ok(h.w >= safe.w * 0.8, "the headline is re-wrapped to the story's width");
  const mat = f.children.map((c) => all.doc.nodes[c]).find((n) => n.type === "material")!;
  assert.ok(mat.y + mat.h <= h.y + 1, "in a tall frame the material block goes above the words");
  assert.ok(textLines(kit, h).length !== textLines(kit, headline(doc, id)).length || h.size / headline(doc, id).size > 1.05, "the type is not one uniform scale of the source");
  // Untouched: the engine plans it again in the same layout.
  const e = design("center");
  assert.equal(engineVariant(e.doc, kit, e.id), "center");
  const ea = adaptToAll(e.doc, kit, e.id);
  for (const c of ea.ids) assert.equal((ea.doc.nodes[c] as FrameNode).size?.variant, "center");
});

test("copies are linked to their source, keep its words, day and kit, and are not made twice", () => {
  const { doc, id } = design("stack");
  const dayed = updateNode(doc, kit, id, { day: "2026-12-21" } as Partial<FrameNode>);
  const all = adaptToAll(dayed, kit, id);
  assert.deepEqual(sizeFamily(all.doc, all.ids[1]), { source: id, copies: all.ids });
  for (const c of all.ids) {
    const f = all.doc.nodes[c] as FrameNode;
    assert.equal(f.size?.of, id);
    assert.equal(f.day, "2026-12-21");
    assert.equal(headline(all.doc, c).text, headline(doc, id).text);
    for (const [cid, sid] of Object.entries(f.size!.ids)) { assert.ok(all.doc.nodes[cid]); assert.ok(doc.nodes[sid]); }
  }
  assert.equal(adaptToAll(all.doc, kit, all.ids[0]).ids.length, 0, "from a copy, the family's sizes are already made");
  const back = parseDesign(designFile(all.doc))!;
  assert.deepEqual((back.doc.nodes[all.ids[0]] as FrameNode).size, (all.doc.nodes[all.ids[0]] as FrameNode).size, "the link survives save and open");
});

test("Update sizes pushes the source's words and keeps layers moved by hand, unless asked to reset", () => {
  for (const o of [{}, { moved: true, material: true }]) {
    const { doc, id } = design("stack", o);
    let d = adaptToAll(doc, kit, id).doc;
    const sq = copyIn(d, id, "square"), story = copyIn(d, id, "story");
    const sqHead = headline(d, sq).id;
    // Someone nudges the square's headline by hand.
    d = moveNodes(d, kit, [sqHead], 6, 0);
    const nudged = absRect(d, sqHead);
    assert.deepEqual(tweakedIn(d, sq), [sqHead]);
    d = updateNode(d, kit, texts(d, id)[1].id, { text: "faster exports, calmer studio" } as Partial<TextNode>);
    const up = updateSizes(d, kit, story);
    assert.equal(up.results.length, 3);
    assert.ok(up.results.every((r) => r.pass), up.results.map((r) => r.failing).join());
    assert.equal(up.kept, 1);
    for (const c of [sq, story]) assert.equal(texts(up.doc, c)[1].text, "faster exports, calmer studio");
    assert.equal(headline(up.doc, sq).id, sqHead, "the same layer keeps its id");
    assert.deepEqual(absRect(up.doc, sqHead), nudged, "the hand-moved headline stays where it was put");
    assert.equal((up.doc.nodes[sq] as FrameNode).x, (d.nodes[sq] as FrameNode).x, "the copy stays in its place on the canvas");
    // New words that collide with a kept layer: still every size passes (Auto-fix pulls them apart).
    const longer = updateSizes(updateNode(d, kit, headline(d, id).id, { text: "Faster exports" } as Partial<TextNode>), kit, id);
    assert.ok(longer.results.every((r) => r.pass), longer.results.map((r) => r.failing).join());
    for (const c of [sq, story]) assert.equal(headline(longer.doc, c).text, "Faster exports");
    const reset = updateSizes(d, kit, id, { reset: true });
    assert.equal(reset.kept, 0);
    assert.deepEqual(tweakedIn(reset.doc, sq), []);
  }
});

test("the sizes ZIP: a PNG per size named by its shape, the post once, an MP4 per size", () => {
  assert.equal(sizeLabel(1600, 900), "16x9");
  assert.equal(sizeLabel(1080, 1350), "4x5");
  assert.equal(sizeLabel(1080, 1920), "9x16");
  assert.equal(sizeLabel(1200, 630), "1200x630");
  const { doc, id } = design("stack");
  const posted = updateNode(doc, kit, id, { posts: [{ lang: "en", text: "v2 is out." }, { lang: "es", text: "v2 ya está." }], alt: "Launch post image." } as Partial<FrameNode>);
  const all = adaptToAll(posted, kit, id);
  const files = sizeFiles(all.doc, all.ids[2], { video: true });
  assert.deepEqual(files.png.map((p) => p.name), ["launch-16x9.png", "launch-1x1.png", "launch-4x5.png", "launch-9x16.png"]);
  assert.deepEqual(files.mp4.map((p) => p.name), ["launch-16x9.mp4", "launch-1x1.mp4", "launch-4x5.mp4", "launch-9x16.mp4"]);
  assert.deepEqual(files.texts.map((t) => t.name), ["post.txt", "post-es.txt", "alt.txt"]);
  // No post written: the frame's own words are the post.
  assert.equal(sizeFiles(adaptToAll(doc, kit, id).doc, id).texts[0].text, "New release: faster exports for every format, and a calmer studio\n");
});

test("the video in each size: the copies play as the scenes, each layer with its source layer's motion", () => {
  const a = design("stack"), b = planFrame(a.doc, kit, "Community call this Friday", "post-16x9", { variant: "stack", strict: true, seed: 5 })!;
  let d = b.doc;
  d = { ...d, video: { ...emptyPlan(), scenes: [{ frame: a.id, seconds: 4, transition: "fade" }, { frame: b.id, seconds: null, transition: "pixel" }], motion: { [headline(d, a.id).id]: { enter: "type", at: 0.2, exit: null } }, music: "pulse" } };
  d = adaptToAll(d, kit, a.id, ["story"]).doc;
  d = adaptToAll(d, kit, b.id, ["story"]).doc;
  const sa = copyIn(d, a.id, "story"), sb = copyIn(d, b.id, "story");
  const plan = sizePlan(d, d.video, sa)!;
  assert.deepEqual(plan.scenes, [{ frame: sa, seconds: 4, transition: "fade" }, { frame: sb, seconds: null, transition: "pixel" }]);
  assert.deepEqual(plan.motion[headline(d, sa).id], { enter: "type", at: 0.2, exit: null });
  assert.equal(plan.music, "pulse");
  assert.equal(sizePlan(d, d.video, a.id)!.scenes!.length, 2, "the original size plays as it is");
  // A size only one scene has: just that scene.
  d = adaptToAll(d, kit, a.id, ["square"]).doc;
  assert.equal(sizePlan(d, d.video, copyIn(d, a.id, "square"))!.scenes!.length, 1);
});

test("after every size, Write rewrites the original in place and Update sizes carries it to the copies", () => {
  // The original keeps its 3D logo block: Write still sees the engine layout, so it lays the frame out again, not a new frame.
  const { doc, id } = design("stack", { material: true });
  const all = adaptToAll(doc, kit, id);
  assert.equal(engineVariant(all.doc, kit, id), "stack");
  const f0 = all.doc.nodes[id] as FrameNode, mat = f0.children.find((c) => all.doc.nodes[c].type === "material")!;
  const NEW = "Every size in one click: the post, the story and the square";
  const w = relayFrame(all.doc, kit, id, NEW, "stack")!;
  assert.ok(w, "the new words fit the same layout");
  assert.equal(w.roots.length, all.doc.roots.length, "no frame was added");
  const f1 = w.nodes[id] as FrameNode;
  assert.equal(f1.sentence, NEW);
  assert.ok(f1.children.includes(mat), "the material stays in the frame");
  assert.deepEqual(absRect(w, mat), absRect(all.doc, mat), "and where it was");
  assert.equal(headline(w, id).id, headline(all.doc, id).id, "the headline keeps its id, so the copies still follow it");
  assert.equal(headline(w, id).text, "Every size in one click");
  assert.equal(engineVariant(w, kit, id), "stack", "still the layout, so the next keystroke lays it out again too");
  const up = updateSizes(w, kit, id);
  for (const r of up.results) assert.equal(r.pass, true, `${r.format}: ${r.failing.join(", ")}`);
  for (const c of sizeFamily(up.doc, id).copies) assert.equal(headline(up.doc, c).text, "Every size in one click");
});

test("This frame on a frame edited by hand changes its words where they are", () => {
  const { doc, id } = design("stack", { material: true, moved: true });
  assert.equal(engineVariant(doc, kit, id), null);
  const h = headline(doc, id);
  const w = rewordFrame(doc, kit, id, "Ship day: three sizes from one design")!;
  assert.equal(w.roots.length, 1);
  assert.equal(headline(w, id).text, "Ship day");
  assert.equal(texts(w, id)[1].text, "three sizes from one design");
  assert.equal(headline(w, id).x, h.x, "nothing moves");
  assert.equal((w.nodes[id] as FrameNode).sentence, "Ship day: three sizes from one design");
  assert.equal(texts(rewordFrame(doc, kit, id, "Ship day")!, id).filter((t) => !t.hidden).length, 1, "no supporting line hides it");
});

test("a kit switch leaves every ready design passing, in each ready-made kit and each size", () => {
  let fitted = 0;
  for (const { name, kit: to } of kitChoices(null).slice(1)) for (const variant of layoutsFor(kit, "post-16x9", "One brand. Every visual.", 7).map((l) => l.variant)) {
    const r = planFrame(emptyDoc("First"), kit, "One brand. Every visual.", "post-16x9", { variant, seed: 7 })!;
    const { doc } = adaptToAll(addMaterial(r.doc, kit, r.id, { look: "chrome", seed: 27 }, "block").doc, kit, r.id);
    const out = refitForKit(doc, kit, to);
    fitted += out.fitted;
    assert.equal(out.left, 0, `${name} ${variant}`);
    for (const id of doc.roots) if (checkFrame(doc, kit, id).pass) assert.equal(checkFrame(out.doc, to, id).pass, true, `${name} ${variant}`);
    for (const id of doc.roots) assert.deepEqual(tweakedIn(out.doc, id), [], "a refit is not a hand move");
  }
  assert.ok(fitted > 0, "some kits need it");
});

test("a kit switch refits only what it broke", () => {
  const neon = kitChoices(null).find((c) => c.name === "Neon")!.kit;
  const r = planFrame(emptyDoc("First"), kit, "One brand. Every visual.", "post-16x9", { variant: "stack", seed: 7 })!;
  assert.deepEqual(checkFrame(r.doc, neon, r.id).checks.filter((c) => !c.pass).map((c) => c.name), ["Safe area"]);
  assert.equal(refitForKit(r.doc, kit, neon).fitted, 1);
  assert.equal(refitForKit(r.doc, kit, kit).doc, r.doc, "nothing to do, same document");
  const bad = moveNodes(r.doc, kit, [headline(r.doc, r.id).id], -400, 0);
  assert.equal(checkFrame(bad, kit, r.id).pass, false);
  assert.equal(refitForKit(bad, kit, neon).doc, bad, "a frame that already failed is the person's to fix");
});
