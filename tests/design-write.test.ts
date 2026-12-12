import assert from "node:assert/strict";
import test from "node:test";
import { planFrame } from "../src/lib/design/adapt.ts";
import { checkFrame } from "../src/lib/design/checks.ts";
import { designFile, parseDesign } from "../src/lib/design/file.ts";
import { descendants, emptyDoc, type Doc, type FrameNode, type TextNode } from "../src/lib/design/model.ts";
import { addNode, makeNode, moveNodes, updateNode } from "../src/lib/design/ops.ts";
import { canRelay, frameSentence, layoutOf, layoutsFor, MAX_LINES, planLines, relayFrame } from "../src/lib/design/write.ts";
import { SAMPLE_KIT as kit } from "../src/lib/kit.ts";
import { frameToTemplate } from "../src/lib/my-templates.ts";
import { kitChoices } from "../src/lib/design/kits.ts";
import { TEXT_VARIANTS } from "../src/lib/layout.ts";

const SAY = "Season 2 is open: 40 new quests";
const post = (sentence = SAY, variant = "stack") => planFrame(emptyDoc("Quests"), kit, sentence, "post-16x9", { variant, strict: true, seed: 7, name: "Post image" })!;
const texts = (d: Doc, id: string) => descendants(d, id).map((x) => d.nodes[x]).filter((n): n is TextNode => n.type === "text");
const reopen = (d: Doc) => parseDesign(designFile(d))!.doc;

test("a frame keeps its sentence, and Write knows its layout again after it was saved and opened", () => {
  for (const variant of TEXT_VARIANTS) {
    const r = post(SAY, variant), d = reopen(r.doc);
    assert.equal(frameSentence(d, r.id), SAY, variant);
    assert.equal(layoutOf(d, kit, r.id, layoutsFor(kit, "post-16x9", SAY, 7)), variant);
  }
});

test("another layout replaces the layers in place and keeps the frame's id, name, spot, background and day", () => {
  const a = post();
  const d: Doc = { ...a.doc, nodes: { ...a.doc.nodes, [a.id]: { ...(a.doc.nodes[a.id] as FrameNode), x: 300, y: 40, name: "Launch", scene: "mesh", day: "2026-12-14" } } };
  const b = planFrame(d, kit, "Second one", "story", {})!;
  const out = relayFrame(b.doc, kit, a.id, "Season 3 is open: 60 new quests", "center")!;
  const f = out.nodes[a.id] as FrameNode;
  assert.deepEqual([f.name, f.x, f.y, f.scene, f.day, f.seed, f.sentence], ["Launch", 300, 40, "mesh", "2026-12-14", 7, "Season 3 is open: 60 new quests"]);
  assert.deepEqual(out.roots, [a.id, b.id]);
  assert.ok(checkFrame(out, kit, a.id).pass);
  assert.deepEqual(texts(out, a.id).map((t) => t.text), ["Season 3 is open", "60 new quests"]);
  // No layer of the old layout is left behind, and the other frame is untouched.
  assert.deepEqual(new Set(Object.keys(out.nodes)), new Set([a.id, b.id, ...descendants(out, a.id), ...descendants(out, b.id)]));
  assert.deepEqual(descendants(out, b.id).map((x) => out.nodes[x]), descendants(b.doc, b.id).map((x) => b.doc.nodes[x]));
  assert.equal(layoutOf(out, kit, a.id, layoutsFor(kit, "post-16x9", f.sentence!, 7)), "center");
});

test("a frame someone changed by hand is no longer one of the layouts", () => {
  const r = post(), all = layoutsFor(kit, "post-16x9", SAY, 7), logo = descendants(r.doc, r.id).find((x) => r.doc.nodes[x].type === "logo")!;
  assert.equal(layoutOf(moveNodes(r.doc, kit, [logo], 4, 0), kit, r.id, all), null);
  assert.equal(layoutOf(updateNode(r.doc, kit, texts(r.doc, r.id)[0].id, { color: "accent" }), kit, r.id, all), null);
  assert.equal(layoutOf(addNode(r.doc, kit, makeNode(kit, { type: "rect" }, 10, 10, r.id)), kit, r.id, all), null);
  // Moving the whole frame is not a change to its layout.
  assert.equal(layoutOf(moveNodes(r.doc, kit, [r.id], 500, 90), kit, r.id, all), "stack");
});

test("words typed on the canvas win over the sentence the frame started from", () => {
  const r = post(), [head] = texts(r.doc, r.id);
  assert.equal(frameSentence(updateNode(r.doc, kit, head.id, { text: "Season 4 is open" }), r.id), "Season 4 is open: 40 new quests");
  assert.equal(frameSentence(emptyDoc(), "none"), null);
});

test("Write never replaces a picture, a chain figure or a proof QR", () => {
  const r = post();
  assert.ok(canRelay(r.doc, r.id));
  const pic = addNode(r.doc, kit, makeNode(kit, { type: "image", src: "data:image/png;base64,AA==" }, 0, 0, r.id));
  assert.equal(canRelay(pic, r.id), false);
  assert.equal(relayFrame(pic, kit, r.id, SAY, "center"), null);
  const tx = { tx: `0x${"a".repeat(64)}`, exact: "1200.5", figure: "1,200.5", mustRead: "1,200.5 WETH", block: 1 };
  const chain = planFrame(emptyDoc(), kit, "1,200.5 WETH moved: read from the chain", "post-16x9", { seed: 4, tx })!;
  assert.equal((chain.doc.nodes[chain.id] as FrameNode).sentence, undefined);
  assert.equal(frameSentence(chain.doc, chain.id), null);
  assert.equal(canRelay(chain.doc, chain.id), false);
});

test("a layout without room for the words leaves the frame alone", () => {
  const r = post(), long = `${"extraordinarily ".repeat(9)}long`;
  assert.deepEqual(layoutsFor(kit, "x-banner", long, 7), []);
  assert.deepEqual(layoutsFor(kit, "post-16x9", "   ", 7), []);
  assert.equal(relayFrame(r.doc, kit, r.id, "We are hiring", "stat"), null);
});

test("several lines: one passing frame each, side by side, at most twelve, and what did not fit is named", () => {
  for (const k of kitChoices(null).slice(0, 4).map((c) => c.kit)) {
    const start = planFrame(emptyDoc(), k, SAY, "square", { seed: 7 })!;
    const r = planLines(start.doc, k, `Weekend update: v2 is live\n\n  Community call: this Friday  \n${"extraordinarily ".repeat(9)}long`, "post-16x9");
    assert.equal(r.ids.length, 2);
    assert.equal(r.failed.length, 1);
    for (const id of r.ids) assert.ok(checkFrame(r.doc, k, id).pass);
    const [a, b] = [start.id, ...r.ids].map((id) => r.doc.nodes[id]);
    assert.ok(b.x >= a.x + a.w);
    assert.ok(r.doc.nodes[r.ids[1]].x >= r.doc.nodes[r.ids[0]].x + r.doc.nodes[r.ids[0]].w);
  }
  assert.equal(planLines(emptyDoc(), kit, Array.from({ length: 20 }, (_, i) => `Update ${i + 1}`).join("\n"), "post-16x9").ids.length, MAX_LINES);
});

test("a template never carries the sentence of a frame inside it", () => {
  const a = post(), outer = addNode(a.doc, kit, makeNode(kit, { type: "frame", format: "post-16x9" }, 2000, 0, null));
  const host = outer.roots.at(-1)!, inner = { ...(outer.nodes[a.id] as FrameNode), parent: host };
  const d: Doc = { ...outer, roots: [host], nodes: { ...outer.nodes, [a.id]: inner, [host]: { ...(outer.nodes[host] as FrameNode), children: [a.id] } } };
  assert.ok(!JSON.stringify(Object.values(frameToTemplate(d, kit, host, "T")!.nodes).map((n) => ("sentence" in n ? n.sentence : null))).includes("Season"));
});
