import assert from "node:assert/strict";
import { test } from "node:test";
import { cardExample } from "../src/lib/card-examples.ts";
import { CARD_TYPES, planCard } from "../src/lib/cards.ts";
import { layoutToFrame, planFrame } from "../src/lib/design/adapt.ts";
import { checkFrame } from "../src/lib/design/checks.ts";
import { designFile, parseDesign } from "../src/lib/design/file.ts";
import { carriedKit, kitChoices, kitFromStored, storedFromKit } from "../src/lib/design/kits.ts";
import { describeDesign, designsFile, lookOf, nameFrom, oldDesignStep, parseDesigns, readStart, startHref, writeVerdict } from "../src/lib/design/library.ts";
import { emptyDoc, type FrameNode } from "../src/lib/design/model.ts";
import { makeNode, addNode, moveNodes } from "../src/lib/design/ops.ts";
import { formatById } from "../src/lib/formats.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";
import { STARTER_KITS } from "../src/lib/starter-kits.ts";

const kit = SAMPLE_KIT;
const post = (name: string, words = "Season 2 is open: 40 new quests") => planFrame(emptyDoc(name), kit, words, "post-16x9", { variant: "stack", seed: 7 })!;

test("a tab only writes over the revision it last saw", () => {
  assert.equal(writeVerdict(undefined, 0), "ok"); // a new design
  assert.equal(writeVerdict(3, 3), "ok");
  assert.equal(writeVerdict(4, 3), "changed"); // another tab saved
  assert.equal(writeVerdict(undefined, 3), "gone"); // another tab deleted it
  assert.equal(writeVerdict(1, 0), "changed"); // never over a design this tab has not seen
});

test("the earlier single design is copied once, refreshed only while untouched, and never written over", () => {
  assert.equal(oldDesignStep(null, null, undefined), "skip"); // nothing kept before
  assert.equal(oldDesignStep({ savedAt: 10 }, null, undefined), "new");
  const copied = { id: "d", rev: 1, at: 10 };
  assert.equal(oldDesignStep({ savedAt: 10 }, copied, { rev: 1 }), "skip"); // already here
  assert.equal(oldDesignStep({ savedAt: 10 }, copied, undefined), "skip"); // deleted since: it stays deleted
  assert.equal(oldDesignStep({ savedAt: 20 }, copied, { rev: 1 }), "refresh"); // an older tab saved again
  assert.equal(oldDesignStep({ savedAt: 20 }, copied, { rev: 2 }), "new"); // both were edited: keep both
  assert.equal(oldDesignStep({ savedAt: 20 }, copied, undefined), "new");
});

test("a design's card names its first frame and the worst frame's checks", () => {
  const a = post("Quests"), b = planFrame(a.doc, kit, "Second one", "story", {})!;
  const check = (d: typeof a.doc) => describeDesign(d, (id) => checkFrame(d, kit, id));
  assert.deepEqual(check(b.doc), { name: "Quests", frames: 2, w: 1600, h: 900, format: "post-16x9", passed: 6, total: 6 });
  const story = b.doc.nodes[b.id] as FrameNode, logo = story.children.find((id) => b.doc.nodes[id].type === "logo")!;
  const off = moveNodes(b.doc, kit, [logo], -400, 0);
  assert.ok(check(off).passed < 6, "a failing second frame marks the whole design");
  assert.deepEqual(describeDesign(emptyDoc("Blank")), { name: "Blank", frames: 0, w: 0, h: 0, format: null, passed: 0, total: 0 });
  // a loose layer or a hidden frame is not a visual
  const loose = addNode(emptyDoc(), kit, makeNode(kit, { type: "text", text: "note", size: 20 }, 0, 0, null));
  assert.equal(describeDesign(loose).frames, 0);
});

test("a kit's look changes with its colors, type, logo and rules, not with its name", () => {
  const look = lookOf(kit);
  assert.equal(lookOf({ ...kit, name: "Other" }), look);
  for (const k of [{ ...kit, colors: kit.colors.map((c, i) => (i ? c : { ...c, value: "#000001" })) }, { ...kit, logo: { ...kit.logo, aspect: 2 } }, { ...kit, rules: { ...kit.rules, minTextContrast: 7 } }]) assert.notEqual(lookOf(k), look);
});

test("start links carry the words, the format, the layout and the kit, and refuse anything else", () => {
  const s = { sentence: "50% off & more: 日本語 #now", format: "story", variant: "stack", kitId: "kit_ab12" } as const;
  const href = startHref(s);
  assert.ok(href.startsWith("/design#"), "the words stay in the fragment");
  assert.deepEqual(readStart(href.slice("/design".length)), s);
  assert.deepEqual(readStart(startHref({ format: "square" }).slice(7)), { sentence: null, format: "square", variant: null, kitId: null });
  for (const bad of ["", "#start", "#start&f=nope", "#start&f=token-logo", "#remake=abc"]) assert.equal(readStart(bad), null, bad);
  assert.equal(readStart("#start&f=square&k=%3Cscript%3E")!.kitId, null);
  assert.equal(nameFrom("Season 2 is open: 40 new quests"), "Season 2 is open");
  assert.equal(nameFrom("  "), "Untitled design");
});

test("one file holds every design with its kit, and opens like any design file", () => {
  const a = post("One").doc, b = post("Two", "v2 is live").doc, stored = storedFromKit(kit, "kit_x");
  const back = parseDesigns(designsFile([{ doc: a, kit: stored }, { doc: b }]));
  assert.deepEqual(back.map((d) => d.doc.name), ["One", "Two"]);
  assert.deepEqual(back[0].doc, a);
  assert.equal(parseDesigns(designFile(a)).length, 1, "a single .lumeo file opens too");
  for (const bad of ["", "{}", "null", '{"lumeoDesigns":1,"designs":[{"a":1},null]}', '{"lumeoDesigns":2,"designs":[]}']) assert.deepEqual(parseDesigns(bad), [], bad);
});

test("a design keeps its brand when the library no longer has its kit", () => {
  const list = kitChoices(null), mine = kitFromStored({ ...STARTER_KITS[2], colors: [...STARTER_KITS[2].colors], useExtra: true, rules: { banned: ["moon"], disclaimer: "", handle: "", minLogo: 0 } });
  const kept = { kitId: "kit_gone", kit: JSON.parse(JSON.stringify(storedFromKit(mine, "kit_gone"))) };
  const got = carriedKit(kept, list)!;
  assert.equal(lookOf(got.kit), lookOf(mine));
  assert.equal(got.own, false);
  // saved again under its carried id, it is found the same way
  assert.equal(carriedKit({ kitId: got.id, kit: kept.kit }, list)!.id, got.id);
  assert.equal(carriedKit({ kitId: list[0].id, kit: kept.kit }, list), list[0], "the library's own kit comes first");
  assert.equal(carriedKit({ kitId: "kit_gone" }, list), null);
});

test("a card's chart and badges are still there when the design is opened again", () => {
  for (const type of CARD_TYPES) {
    if (type === "announcement") continue;
    const l = planCard(kit, formatById("post-16x9")!, cardExample(type, new Date("2026-12-12T12:00:00Z"), "#F4F1EA")!, 1).find((x) => x.pass)!;
    const { doc } = layoutToFrame(emptyDoc(type), kit, l, { x: 0, y: 0 });
    const back = parseDesign(designFile(doc))!.doc;
    assert.deepEqual(back, doc, type);
  }
  // a link, or anything that is not one inline picture, is still dropped
  for (const src of ["https://x.example/a.svg", "data:image/svg+xml,<svg/>", 'data:image/svg+xml;charset=utf-8,a" onload="x', "data:text/html;base64,AAAA"]) {
    const d = addNode(emptyDoc(), kit, makeNode(kit, { type: "image", src, w: 10, h: 10 }, 0, 0, null));
    assert.deepEqual(parseDesign(designFile(d))!.doc.roots, [], src);
  }
});
