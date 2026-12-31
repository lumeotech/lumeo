import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { checkFrame } from "../src/lib/design/checks.ts";
import { designFile, parseDesign } from "../src/lib/design/file.ts";
import { flattenFrame } from "../src/lib/design/flatten.ts";
import { kitChoices } from "../src/lib/design/kits.ts";
import { emptyDoc, type Doc, type FrameNode, type TextNode } from "../src/lib/design/model.ts";
import { deleteNodes, moveNodes, updateNode } from "../src/lib/design/ops.ts";
import { adaptScenes, sizeFamily, sizePlan, updateScenes } from "../src/lib/design/sizes.ts";
import { MIN_HOLD, atRest, entersFor, motionsOf, sceneFrame, timeline, videoSizeFor } from "../src/lib/design/timeline.ts";
import {
  addVideoTemplate, countIsOld, dateWords, daysLeft, fillTemplate, isoOf, startValues, templateOf, valuesOf, VIDEO_TEMPLATES, videoTemplate,
  type Values, type VideoTemplateId,
} from "../src/lib/design/video-templates.ts";
import type { Kit } from "../src/lib/kit.ts";

const KITS = kitChoices(null).map((c) => c.kit), K = KITS[0], NOW = new Date(2026, 11, 19, 23, 30);
// Copies to other sizes count the days from today, so today is NOW here: the sample countdown must not run out.
mock.timers.enable({ apis: ["Date"], now: NOW });
const PNG = "data:image/png;base64,iVBORw0KGgo=";
const add = (id: VideoTemplateId, kit: Kit = K, sentence = "", d: Doc = emptyDoc(), v?: Values) => addVideoTemplate(d, kit, id, v ?? startValues(videoTemplate(id)!, kit, sentence, NOW), NOW, "abc123");
const text = (d: Doc, id: string) => (d.nodes[id] as TextNode | undefined)?.text;
const misses = (d: Doc, kit: Kit, id: string) => checkFrame(d, kit, id).checks.filter((c) => !c.pass).map((c) => `${kit.name} ${d.nodes[id].name} ${(d.nodes[id] as FrameNode).format}: ${c.name}, ${c.detail}`);

test("every template has 2 to 4 scenes, runs 8 to 15 seconds, and holds every scene at rest", () => {
  for (const t of VIDEO_TEMPLATES) {
    const { doc, frames } = add(t.id), { scenes, total } = timeline(doc, doc.video);
    assert.deepEqual(scenes.map((s) => s.frame), frames);
    assert.ok(frames.length >= 2 && frames.length <= 4 && total >= 8 && total <= 15, `${t.id}: ${frames.length} scenes, ${total} s`);
    for (const s of scenes) {
      const ms = motionsOf(doc, doc.video, s.frame), { layout, owners } = flattenFrame(doc, K, s.frame);
      for (const c of (doc.nodes[s.frame] as FrameNode).children) assert.ok(doc.video!.motion[c] && entersFor(doc.nodes[c]).includes(doc.video!.motion[c].enter), c);
      assert.ok(s.seconds - s.enterEnd >= MIN_HOLD - 1e-6);
      assert.ok(atRest(sceneFrame(doc, s, ms, layout, owners, s.enterEnd + 0.1)));
    }
    const first = scenes[0], poses = sceneFrame(doc, first, motionsOf(doc, doc.video, first.frame), flattenFrame(doc, K, first.frame).layout, flattenFrame(doc, K, first.frame).owners, 0).layers;
    assert.ok(poses.slice(1).some((p) => p.alpha === 1 && p.scale > 1), `${t.id}: a picture is there from the first moment`);
  }
});

test("every scene passes its checks in every kit and every size, before any Auto-fix", () => {
  const bad: string[] = [];
  for (const kit of KITS) for (const t of VIDEO_TEMPLATES) {
    const r = add(t.id, kit);
    for (const f of r.frames) bad.push(...misses(r.doc, kit, f));
    const s = adaptScenes(r.doc, kit, r.frames[0], ["square", "instagram-portrait", "story", "link-preview", "x-banner"]);
    assert.equal(s.ids.length, 5 * r.frames.length);
    for (const f of s.ids) { bad.push(...misses(s.doc, kit, f)); assert.equal((s.doc.nodes[f] as FrameNode).size!.variant, "video"); }
  }
  assert.deepEqual(bad, []);
});

test("long words and a partner's logo still pass, in three kits and the vertical and square sizes", () => {
  const bad: string[] = [];
  for (const kit of KITS.slice(0, 4)) for (const t of VIDEO_TEMPLATES) for (const aspect of [0.4, 1, 6]) {
    const v: Values = { text: Object.fromEntries(t.fields.map((f) => [f.id, f.date ? "2027-12-31" : f.id === "number" ? "1,234,567,890.12" : "Interoperability with every wallet and all the apps people use today, in one careful release for everyone".slice(0, f.max)])), partner: t.partner ? { src: PNG, aspect, on: "text" } : null };
    const r = add(t.id, kit, "", emptyDoc(), v), s = adaptScenes(r.doc, kit, r.frames[0], ["square", "story"]);
    for (const f of [...r.frames, ...s.ids]) bad.push(...misses(s.doc, kit, f));
  }
  assert.deepEqual(bad, []);
});

test("words come from the sentence in Write, figures exactly as typed", () => {
  const m = startValues(videoTemplate("milestone")!, K, "1,204.5k swaps settled: thank you all", NOW);
  assert.deepEqual([m.text.number, m.text.what, m.text.end], ["1,204.5k", "swaps settled", "thank you all"]);
  const l = startValues(videoTemplate("launch")!, K, "Season 2 is open: 40 new quests", NOW);
  assert.deepEqual([l.text.title, l.text.line], ["Season 2 is open", "40 new quests"]);
  assert.equal(startValues(videoTemplate("partnership")!, K, "One app. Two teams.", NOW).text.line, "One app. Two teams.");
  const long = startValues(videoTemplate("launch")!, K, "A headline that is much too long to fit on a square or a vertical video at all", NOW);
  assert.equal(long.text.title, startValues(videoTemplate("launch")!, K, "", NOW).text.title, "words with no room leave the sample");
  const { doc, frames } = add("milestone", K, "0.10% fee: the same for everyone");
  assert.equal(text(doc, `${frames[0]}-number`), "0.10%");
});

test("the countdown counts calendar days from today, whatever the hour", () => {
  assert.equal(daysLeft("2026-12-31", NOW), 12);
  assert.equal(daysLeft("2026-12-19", NOW), 0);
  assert.equal(daysLeft("2026-12-18", NOW), null);
  assert.equal(daysLeft("soon", NOW), null);
  assert.equal(isoOf(dateWords("2027-03-01")), "2027-03-01");
  const { doc, frames } = add("countdown"), v = valuesOf(doc, K, frames[0])!;
  assert.equal(v.text.date, "2026-12-31");
  assert.equal(text(doc, `${frames[0]}-days`), "12");
  const one = fillTemplate(doc, K, frames[1], { ...v, text: { ...v.text, date: "2026-12-20" } }, NOW);
  assert.deepEqual([text(one, `${frames[0]}-days`), text(one, `${frames[0]}-label`), text(one, `${frames[2]}-date`)], ["1", "day to go", "December 20,\n2026"]);
  const today = fillTemplate(one, K, frames[1], { ...v, text: { ...v.text, date: "2026-12-19" } }, NOW);
  assert.deepEqual([text(today, `${frames[0]}-days`), text(today, `${frames[0]}-label`)], ["Today", undefined]);
  // Opened again five days later.
  const later = new Date(2026, 11, 24);
  assert.equal(countIsOld(doc, K, frames[0], NOW), false);
  assert.equal(countIsOld(doc, K, frames[0], later), true);
  assert.equal(text(fillTemplate(doc, K, frames[0], v, later), `${frames[0]}-days`), "7");
});

test("new words change the words and keep what was changed by hand", () => {
  const { doc, frames } = add("launch"), title = `${frames[1]}-title`, look = `${frames[1]}-look`, line = `${frames[1]}-line`;
  let d = moveNodes(doc, K, [title], 0, 40);
  d = updateNode(d, K, look, { seed: 80 } as never);
  const v = valuesOf(d, K, frames[2])!, next = fillTemplate(d, K, frames[0], { ...v, text: { ...v.text, title: "V2 is live", end: "Go and see " } }, NOW);
  assert.equal(text(next, title), "V2 is live");
  assert.equal(next.nodes[title].y, d.nodes[title].y, "a layer moved by hand stays where it was put");
  assert.equal((next.nodes[look] as { seed?: number }).seed, 80);
  assert.equal(valuesOf(next, K, frames[0])!.text.end, "Go and see ", "a space being typed is kept");
  const empty = fillTemplate(next, K, frames[0], { text: { ...v.text, line: "" } }, NOW);
  assert.equal(empty.nodes[line], undefined);
  const back = fillTemplate(empty, K, frames[0], { text: { ...v.text, line: "Back again" } }, NOW);
  assert.equal(text(back, line), "Back again");
  assert.ok(back.video!.motion[line] && (back.nodes[frames[1]] as FrameNode).children.includes(line));
  const gone = deleteNodes(doc, K, [look]);
  assert.equal(fillTemplate(gone, K, frames[0], { text: { ...v.text, title: "Other" } }, NOW).nodes[look], undefined, "a deleted layer stays deleted");
});

test("a partner's logo takes the place of their name, and goes into the file", () => {
  const { doc, frames } = add("partnership"), v = valuesOf(doc, K, frames[0])!;
  assert.equal(doc.nodes[`${frames[0]}-partner`].type, "text");
  const d = fillTemplate(doc, K, frames[0], { text: { ...v.text, partner: "Acme Labs" }, partner: { src: PNG, aspect: 3, on: "ground" } }, NOW);
  assert.equal(d.nodes[`${frames[0]}-partner`].type, "image");
  assert.equal(d.nodes[`${frames[2]}-partner`].type, "image");
  assert.equal(text(d, `${frames[1]}-title`), "Lumeo × Acme Labs");
  for (const f of frames) assert.deepEqual(misses(d, K, f), []);
  const opened = parseDesign(designFile(d))!.doc, back = valuesOf(opened, K, frames[1])!;
  assert.deepEqual([back.text.partner, back.partner!.src, back.partner!.on, Math.round(back.partner!.aspect)], ["Acme Labs", PNG, "ground", 3]);
  // The file rounds start times to a tenth, so compare what plays.
  assert.deepEqual(timeline(opened, opened.video), timeline(d, d.video));
  assert.equal(templateOf(frames[1])!.t.id, "partnership");
  assert.equal(valuesOf(fillTemplate(d, K, frames[0], { ...v, partner: null }, NOW), K, frames[0])!.partner, null);
});

test("every size makes the whole video in each shape, and Update sizes carries new words to all of them", () => {
  const before = add("countdown"), r = add("feature", K, "", before.doc), s = adaptScenes(r.doc, K, r.frames[2], ["square", "story"]);
  assert.equal(s.ids.length, 8);
  assert.deepEqual(adaptScenes(s.doc, K, r.frames[0], ["square", "story"]).ids, [], "sizes that are there are not made twice");
  for (const [fmt, w, h] of [["square", 1080, 1080], ["story", 1080, 1920]] as const) {
    const first = sizeFamily(s.doc, r.frames[0]).copies.find((c) => (s.doc.nodes[c] as FrameNode).format === fmt)!, plan = sizePlan(s.doc, s.doc.video, first)!, tl = timeline(s.doc, plan, first);
    assert.equal(tl.scenes.length, 4);
    assert.deepEqual(videoSizeFor(s.doc.nodes[first].w, s.doc.nodes[first].h), { width: w, height: h });
    assert.deepEqual(tl.scenes.map((x) => x.transition), ["cut", "pixel", "pixel", "pixel"]);
    const enters = (d: Doc, f: string, p = d.video) => (d.nodes[f] as FrameNode).children.map((c) => motionsOf(d, p, f)[c].enter);
    assert.deepEqual(enters(s.doc, tl.scenes[0].frame, plan), enters(s.doc, r.frames[0]), "each layer keeps its motion");
  }
  // Frames do not sit on one another.
  const rects = s.doc.roots.map((id) => s.doc.nodes[id]);
  for (const a of rects) for (const b of rects) if (a.id < b.id) assert.ok(a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h, `${a.name} on ${b.name}`);
  const v = valuesOf(s.doc, K, r.frames[0])!, d = fillTemplate(s.doc, K, r.frames[0], { text: { ...v.text, title: "Dark mode" } }, NOW), u = updateScenes(d, K, r.frames[0]);
  assert.equal(u.results.length, 8);
  assert.ok(u.results.every((x) => x.pass));
  assert.equal(s.ids.filter((c) => (u.doc.nodes[c] as FrameNode).children.some((x) => text(u.doc, x) === "Dark mode")).length, 2);
});

test("a scene edited by hand still goes into every size, through the general reflow", () => {
  const { doc, frames } = add("launch"), d = moveNodes(doc, K, [`${frames[1]}-title`], 0, -60), r = adaptScenes(d, K, frames[0], ["square"]);
  assert.equal(r.ids.length, 3);
  assert.deepEqual(r.ids.map((c) => (r.doc.nodes[c] as FrameNode).size!.variant), ["video", null, "video"]);
  assert.ok(r.results.every((x) => x.pass), JSON.stringify(r.results));
});

test("a template added to a design with its own frames plays alone and leaves the rest of the canvas as it was", () => {
  const one = add("milestone"), two = addVideoTemplate(one.doc, K, "launch", startValues(videoTemplate("launch")!, K, "", NOW), NOW);
  assert.deepEqual(timeline(two.doc, two.doc.video).scenes.map((s) => s.frame), two.frames);
  for (const f of one.frames) assert.deepEqual(two.doc.nodes[f], one.doc.nodes[f]);
});
