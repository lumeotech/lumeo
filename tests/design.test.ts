import assert from "node:assert/strict";
import { test } from "node:test";
import { layoutToFrame, planFrame, X_FORMATS } from "../src/lib/design/adapt.ts";
import { adaptFrame, adaptToAll } from "../src/lib/design/sizes.ts";
import { kitChoices } from "../src/lib/design/kits.ts";
import { autoFixFrame, checkFrame, textOverlaps } from "../src/lib/design/checks.ts";
import { designFile, parseDesign } from "../src/lib/design/file.ts";
import { flattenFrame } from "../src/lib/design/flatten.ts";
import { canRedo, canUndo, commit, redo, seal, startHistory, undo } from "../src/lib/design/history.ts";
import { absRect, emptyDoc, paintHex, safeOf, type Doc, type FrameNode, type TextNode } from "../src/lib/design/model.ts";
import {
  addNode, deleteNodes, duplicateNodes, groupNodes, makeNode, moveNodes, reorder, reparent, resizeNode, setAutoLayout, ungroup, updateNode, DEFAULT_AUTO,
} from "../src/lib/design/ops.ts";
import { alignNodes, distributeNodes, snapRect, snapTargets } from "../src/lib/design/snap.ts";
import { FORMATS, formatById } from "../src/lib/formats.ts";
import { SAMPLE_KIT, type Kit } from "../src/lib/kit.ts";
import { planLayouts } from "../src/lib/layout.ts";
import { parseAnnouncement } from "../src/lib/parse.ts";

const kit = SAMPLE_KIT;

/** A Post image frame at (0,0) with a headline inside its safe area. */
function postFrame(): { doc: Doc; frame: string; head: string } {
  let d = emptyDoc();
  const f = makeNode(kit, { type: "frame", format: "post-16x9" }, 0, 0, null);
  d = addNode(d, kit, f);
  const t = makeNode(kit, { type: "text", text: "Weekend update: v2 is live", size: 80 }, 120, 400, f.id);
  d = addNode(d, kit, t);
  return { doc: d, frame: f.id, head: t.id };
}

// ---- model and commands ----------------------------------------------------------------------------------------

test("a frame takes its format's size; children are placed relative to it", () => {
  const { doc, frame, head } = postFrame();
  assert.equal(doc.nodes[frame].w, 1600);
  assert.equal(doc.nodes[frame].h, 900);
  const moved = moveNodes(doc, kit, [frame], 1000, 50);
  assert.deepEqual([absRect(moved, head).x, absRect(moved, head).y], [1120, 450]);
});

test("text height follows its wrapped lines; a narrower box wraps to more lines", () => {
  const { doc, head } = postFrame();
  const h1 = doc.nodes[head].h;
  const narrow = updateNode(doc, kit, head, { w: 400 });
  assert.ok(narrow.nodes[head].h > h1 * 1.5, `${narrow.nodes[head].h} vs ${h1}`);
});

test("the logo always keeps the kit's ratio, even when resized freely", () => {
  const wide: Kit = { ...kit, logo: { ...kit.logo, aspect: 2 } };
  let d = emptyDoc();
  const l = makeNode(wide, { type: "logo", w: 200 }, 0, 0, null);
  d = addNode(d, wide, l);
  assert.equal(d.nodes[l.id].h, 100);
  d = resizeNode(d, wide, l.id, { x: 0, y: 0, w: 300, h: 300 });
  assert.equal(d.nodes[l.id].w, 300);
  assert.equal(d.nodes[l.id].h, 150);
});

test("a text read from the chain cannot be retyped", () => {
  let d = emptyDoc();
  const t = makeNode(kit, { type: "text", text: "91,435,455.49 LUMEO burned", source: { tx: `0x${"ab".repeat(32)}`, exact: "91435455.49", figure: "91,435,455.49", mustRead: "91,435,455.49 LUMEO", block: 1, kind: "figure" } }, 0, 0, null);
  d = addNode(d, kit, t);
  d = updateNode(d, kit, t.id, { text: "999,999,999 LUMEO burned" } as Partial<TextNode>);
  assert.equal((d.nodes[t.id] as TextNode).text, "91,435,455.49 LUMEO burned");
});

test("delete removes a frame with everything inside it", () => {
  const { doc, frame, head } = postFrame();
  const d = deleteNodes(doc, kit, [frame]);
  assert.equal(d.roots.length, 0);
  assert.equal(d.nodes[head], undefined);
});

test("duplicate copies a frame deeply under new ids", () => {
  const { doc, frame } = postFrame();
  const { doc: d, ids } = duplicateNodes(doc, kit, [frame]);
  assert.equal(d.roots.length, 2);
  const copy = d.nodes[ids[0]] as FrameNode;
  assert.equal(copy.children.length, 1);
  assert.notEqual(copy.children[0], (doc.nodes[frame] as FrameNode).children[0]);
  assert.equal(d.nodes[copy.children[0]].parent, copy.id);
});

test("reorder, reparent, group and ungroup keep every layer where it is on screen", () => {
  const { doc, frame, head } = postFrame();
  const r = makeNode(kit, { type: "rect", w: 100, h: 100 }, 1800, 100, null);
  let d = addNode(doc, kit, r);
  d = reparent(d, kit, r.id, frame);
  assert.equal(d.nodes[r.id].parent, frame);
  assert.deepEqual([absRect(d, r.id).x, absRect(d, r.id).y], [1800, 100]);
  d = reorder(d, kit, [r.id], "back");
  assert.equal((d.nodes[frame] as FrameNode).children[0], r.id);
  const before = absRect(d, head);
  const g = groupNodes(d, kit, [r.id, head]);
  assert.ok(g.id);
  assert.deepEqual(absRect(g.doc, head), before);
  const u = ungroup(g.doc, kit, g.id!);
  assert.deepEqual(absRect(u.doc, head), before);
  assert.equal(u.doc.nodes[g.id!], undefined);
});

test("auto layout stacks children with gap and padding, and the frame hugs them", () => {
  let d = emptyDoc();
  const f = makeNode(kit, { type: "frame", w: 10, h: 10, fill: null }, 0, 0, null);
  d = addNode(d, kit, f);
  const a = makeNode(kit, { type: "rect", w: 100, h: 40 }, 0, 0, f.id), b = makeNode(kit, { type: "rect", w: 60, h: 30 }, 0, 0, f.id);
  d = addNode(addNode(d, kit, a), kit, b);
  d = setAutoLayout(d, kit, f.id, { ...DEFAULT_AUTO, dir: "column", gap: 10, pad: 20, align: "center" });
  assert.deepEqual([d.nodes[a.id].y, d.nodes[b.id].y], [20, 70]);
  assert.equal(d.nodes[b.id].x, 20 + (100 - 60) / 2);
  assert.deepEqual([d.nodes[f.id].w, d.nodes[f.id].h], [140, 120]);
  // Children of an auto-layout frame are placed by it, not by hand.
  assert.equal(moveNodes(d, kit, [a.id], 50, 50).nodes[a.id].y, 20);
});

// ---- undo / redo -----------------------------------------------------------------------------------------------

test("undo and redo step through history; a drag is one step", () => {
  const { doc, head } = postFrame();
  let h = startHistory(doc);
  h = commit(h, moveNodes(h.present, kit, [head], 10, 0), "drag");
  h = commit(h, moveNodes(h.present, kit, [head], 10, 0), "drag");
  h = commit(h, moveNodes(h.present, kit, [head], 10, 0), "drag");
  h = seal(h);
  h = commit(h, updateNode(h.present, kit, head, { opacity: 0.5 }));
  assert.equal(h.past.length, 2);
  h = undo(h);
  assert.equal(h.present.nodes[head].x, 150);
  h = undo(h);
  assert.equal(h.present.nodes[head].x, 120);
  assert.equal(canUndo(h), false);
  h = redo(h);
  assert.equal(h.present.nodes[head].x, 150);
  assert.equal(canRedo(h), true);
  h = commit(h, moveNodes(h.present, kit, [head], 0, 5));
  assert.equal(canRedo(h), false, "a new change drops the redo branch");
});

// ---- snap / align ----------------------------------------------------------------------------------------------

test("a moving layer snaps to the frame's safe area edge, with a guide", () => {
  const { doc, frame, head } = postFrame();
  const s = safeOf(doc.nodes[frame] as FrameNode);
  const r = { ...absRect(doc, head), x: s.x + 5 };
  const res = snapRect(r, snapTargets(doc, frame, [head]), 8);
  assert.equal(res.dx, -5);
  assert.ok(res.guides.some((g) => g.axis === "x" && g.at === s.x));
  assert.deepEqual(snapRect({ ...r, x: s.x + 40 }, snapTargets(doc, frame, [head]), 8).guides.filter((g) => g.axis === "x"), []);
});

test("align puts one layer on the safe area; several align to their own box; distribute evens the gaps", () => {
  const { doc, frame, head } = postFrame();
  const s = safeOf(doc.nodes[frame] as FrameNode);
  const right = alignNodes(doc, kit, [head], "right");
  assert.ok(Math.abs(right.nodes[head].x + right.nodes[head].w - (s.x + s.w)) < 1e-6);
  let d = emptyDoc();
  const ids = [0, 30, 200].map((x, i) => { const n = makeNode(kit, { type: "rect", w: 20, h: 20 + i * 10 }, x, i * 7, null); d = addNode(d, kit, n); return n.id; });
  const top = alignNodes(d, kit, ids, "top");
  assert.deepEqual(ids.map((id) => top.nodes[id].y), [0, 0, 0]);
  const even = distributeNodes(d, kit, ids, "x");
  assert.equal(even.nodes[ids[1]].x, 100);
});

// ---- brand checks ----------------------------------------------------------------------------------------------

test("a clean frame passes all six checks", () => {
  const { doc, frame } = postFrame();
  const rep = checkFrame(doc, kit, frame);
  assert.equal(rep.checks.length, 6);
  assert.equal(rep.pass, true, rep.checks.filter((c) => !c.pass).map((c) => c.detail).join("; "));
});

test("text off the safe area fails, and Auto-fix brings it back", () => {
  const { doc, frame, head } = postFrame();
  const out = moveNodes(doc, kit, [head], 1200, 0);
  const rep = checkFrame(out, kit, frame);
  const safe = rep.checks.find((c) => c.name === "Safe area")!;
  assert.equal(safe.pass, false);
  assert.deepEqual(safe.nodes, [head]);
  assert.equal(checkFrame(autoFixFrame(out, kit, frame), kit, frame).pass, true);
});

test("contrast is measured from what is under the text: light on a light panel fails, Auto-fix picks a readable kit color", () => {
  const { doc, frame, head } = postFrame();
  const t = doc.nodes[head];
  assert.equal(checkFrame(doc, kit, frame).pass, true, "kit text on the kit ground reads");
  const panel = makeNode(kit, { type: "rect", fill: "text", w: t.w + 40, h: t.h + 40 }, t.x - 20, t.y - 20, frame);
  const d = addNode(doc, kit, panel, 0);
  const c = checkFrame(d, kit, frame).checks.find((x) => x.name === "Text contrast")!;
  assert.equal(c.pass, false, "cream text on a cream panel");
  assert.deepEqual(c.nodes, [head]);
  const fixed = autoFixFrame(d, kit, frame);
  assert.equal(checkFrame(fixed, kit, frame).pass, true);
  assert.equal((fixed.nodes[head] as TextNode).color, "ground");
});

test("text over a picture gets a kit scrim from Auto-fix", () => {
  const { doc, frame, head } = postFrame();
  const img = makeNode(kit, { type: "image", src: "data:image/png;base64,AAAA", w: 1600, h: 900 }, 0, 0, frame);
  const d = addNode(doc, kit, img, 0);
  const rep = checkFrame(d, kit, frame);
  assert.equal(rep.checks.find((x) => x.name === "Text contrast")!.pass, false, "an unknown picture cannot guarantee contrast");
  const fixed = autoFixFrame(d, kit, frame);
  assert.equal(checkFrame(fixed, kit, frame).pass, true);
  assert.ok(Object.values(fixed.nodes).some((n) => n.name === "Scrim"));
});

test("text in the logo's clear space fails; Auto-fix moves it out", () => {
  const { doc, frame, head } = postFrame();
  const t = doc.nodes[head];
  const logo = makeNode(kit, { type: "logo", w: 100 }, t.x, t.y - 110, frame);
  const d = addNode(doc, kit, logo);
  const c = checkFrame(d, kit, frame).checks.find((x) => x.name === "Clear space")!;
  assert.equal(c.pass, false);
  assert.deepEqual(c.nodes, [head]);
  assert.equal(checkFrame(autoFixFrame(d, kit, frame), kit, frame).pass, true);
});

test("a color the kit lacks fails Color accuracy and maps to a kit role; a long headline fails Text limits", () => {
  const { doc, frame, head } = postFrame();
  const r = makeNode(kit, { type: "rect", fill: "extra", w: 50, h: 50 }, 1300, 100, frame);
  let d = addNode(doc, kit, r);
  assert.equal(checkFrame(d, kit, frame).checks.find((x) => x.name === "Color accuracy")!.pass, false, "the sample kit has no extra color");
  assert.equal(checkFrame(autoFixFrame(d, kit, frame), kit, frame).checks.find((x) => x.name === "Color accuracy")!.pass, true);
  d = updateNode(doc, kit, head, { text: "x".repeat(90), w: 1300, size: 30 } as Partial<TextNode>);
  assert.equal(checkFrame(d, kit, frame).checks.find((x) => x.name === "Text limits")!.pass, false);
});

test("switching the kit re-colors the design: colors are kit roles, not hex values", () => {
  const { doc, frame } = postFrame();
  const other: Kit = { ...kit, colors: [{ role: "ground", value: "#F4F1EA" }, { role: "accent", value: "#1D4ED8" }, { role: "text", value: "#0B0A0A" }] };
  const a = flattenFrame(doc, kit, frame).layout.layers[0], b = flattenFrame(doc, other, frame).layout.layers[0];
  assert.equal(a.type === "fill" && a.color, paintHex(kit, "ground"));
  assert.equal(b.type === "fill" && b.color, "#F4F1EA");
});

// ---- layouts, formats, files -----------------------------------------------------------------------------------

test("a planned studio layout becomes an editable frame that still passes", () => {
  const f = formatById("post-16x9")!;
  for (const l of planLayouts(kit, f, parseAnnouncement("Weekend update: v2 is live"), 1)) {
    const { doc, id } = layoutToFrame(emptyDoc(), kit, l, { x: 0, y: 0 }, { scene: "glow" });
    const rep = checkFrame(doc, kit, id);
    assert.equal(rep.pass, true, `${l.variant}: ${rep.checks.filter((c) => !c.pass).map((c) => c.detail).join("; ")}`);
    assert.ok(Object.values(doc.nodes).some((n) => n.type === "logo"));
  }
});

test("one design adapts to every size and each copy passes the six checks", () => {
  const l = planLayouts(kit, formatById("post-16x9")!, parseAnnouncement("Community call this Friday"), 2)[0];
  const { doc, id } = layoutToFrame(emptyDoc(), kit, l, { x: 0, y: 0 });
  const all = adaptToAll(doc, kit, id);
  assert.equal(all.ids.length, 3);
  for (const fid of all.ids) {
    const fr = all.doc.nodes[fid] as FrameNode;
    const rep = checkFrame(all.doc, kit, fid);
    assert.equal(rep.pass, true, `${fr.format}: ${rep.checks.filter((c) => !c.pass).map((c) => c.detail).join("; ")}`);
  }
  const story = adaptFrame(doc, kit, id, "story").doc;
  assert.equal(Object.values(story.nodes).filter((n) => n.type === "frame" && n.format === "story").length, 1);
});

test("a saved design opens again unchanged; bad fields are dropped", () => {
  const { doc, frame } = postFrame();
  const back = parseDesign(designFile(doc));
  assert.deepEqual(back?.doc, doc);
  const raw = JSON.parse(designFile(doc));
  const f = raw.doc.nodes[frame];
  f.fill = "#FF00FF";
  raw.doc.nodes.evil = { type: "image", src: "https://example.com/x.png", x: 0, y: 0, w: 1, h: 1 };
  f.children.push("evil");
  const opened = parseDesign(JSON.stringify(raw))!;
  assert.equal((opened.doc.nodes[frame] as FrameNode).fill, "ground", "a hex color is not a kit role");
  assert.equal(opened.doc.nodes.evil, undefined, "remote images are refused");
  assert.equal(parseDesign("{\"hello\":1}"), null);
});

test("Auto-fix moves a layer back first and only then measures contrast where it lands", () => {
  const { doc, frame, head } = postFrame();
  // A bright accent panel on the right half; the headline is dragged onto it and past the frame's edge.
  const panel = makeNode(kit, { type: "rect", fill: "text", w: 800, h: 900 }, 800, 0, frame);
  let d = addNode(doc, kit, panel, 0);
  d = moveNodes(d, kit, [head], 1200, -200);
  const fixed = autoFixFrame(d, kit, frame);
  assert.equal(checkFrame(fixed, kit, frame).pass, true);
  const scrims = Object.values(fixed.nodes).filter((n) => n.name === "Scrim");
  for (const s of scrims) {
    const sr = absRect(fixed, s.id), tr = absRect(fixed, head);
    assert.ok(sr.x <= tr.x && sr.y <= tr.y && sr.x + sr.w >= tr.x + tr.w && sr.y + sr.h >= tr.y + tr.h, "a scrim sits right under the text it serves");
  }
});

test("a frame made from a transaction carries the locked figure, the proof line and the QR, and passes in every text format", () => {
  const tx = `0x${"81".repeat(32)}`;
  const source = { tx, exact: "91435455.491427345059578471", figure: "91,435,455.49", mustRead: "91,435,455.49 LUMEO", block: 132269773, token: `0x${"5b".repeat(20)}` };
  for (const f of FORMATS.filter((x) => x.text)) {
    for (const seed of [1, 2, 3]) {
      const r = planFrame(emptyDoc(), kit, "91,435,455.49 LUMEO burned: sent to the burn address, so they can never move again", f.id, { tx: source, seed, variant: "stack" });
      assert.ok(r, f.id);
      const rep = checkFrame(r!.doc, kit, r!.id);
      assert.equal(rep.pass, true, `${f.id}/${seed}: ${rep.checks.filter((c) => !c.pass).map((c) => c.detail).join("; ")}`);
      const nodes = Object.values(r!.doc.nodes);
      const fig = nodes.find((n) => n.type === "text" && n.source?.kind === "figure") as TextNode | undefined;
      assert.ok(fig && fig.text.includes("91,435,455.49"), `${f.id}: the figure is locked to its source`);
      assert.ok(nodes.some((n) => n.type === "text" && n.source?.kind === "proof"), `${f.id}: proof line`);
    }
  }
});

test("a planned layout keeps its exact line breaks when it becomes a frame", () => {
  for (const f of FORMATS.filter((x) => x.text)) {
    for (const l of planLayouts(kit, f, parseAnnouncement("New release: faster exports for every format, and a calmer studio"), 4)) {
      const { doc, id } = layoutToFrame(emptyDoc(), kit, l, { x: 0, y: 0 });
      const planned = l.layers.flatMap((x) => (x.type === "text" ? [x.block.lines.map((ln) => ln.text)] : []));
      const now = flattenFrame(doc, kit, id).layout.layers.flatMap((x) => (x.type === "text" ? [x.block.lines.map((ln) => ln.text)] : []));
      assert.deepEqual(now, planned, `${f.id}/${l.variant}`);
    }
  }
});

test("a picture painted over text fails Text contrast; Auto-fix puts it under the text", () => {
  const { doc, frame, head } = postFrame();
  const t = doc.nodes[head];
  const img = makeNode(kit, { type: "image", src: "data:image/png;base64,AAAA", w: 300, h: 200 }, t.x + 20, t.y, frame);
  const d = addNode(doc, kit, img);
  const c = checkFrame(d, kit, frame).checks.find((x) => x.name === "Text contrast")!;
  assert.equal(c.pass, false);
  assert.ok(c.nodes.includes(img.id) && c.nodes.includes(head));
  const fixed = autoFixFrame(d, kit, frame);
  const kids = (fixed.nodes[frame] as FrameNode).children;
  assert.ok(kids.indexOf(img.id) < kids.indexOf(head), "the picture now sits under the text");
  assert.equal(checkFrame(fixed, kit, frame).pass, true);
});

test("a headline dragged onto the supporting line fails Clear space; Auto-fix pulls the texts apart and keeps both in the safe area", () => {
  // The /design starter frame, as the editor makes it (a kit with no extra roles, like the sample kit).
  const r = planFrame(emptyDoc(), SAMPLE_KIT, "One brand. Every visual.", "post-16x9", { variant: "stack", seed: 7, at: { x: 0, y: 0 }, name: "Post image" })!;
  assert.equal(checkFrame(r.doc, SAMPLE_KIT, r.id).pass, true);
  const head = (r.doc.nodes[r.id] as FrameNode).children.find((id) => (r.doc.nodes[id] as TextNode).role === "headline" && r.doc.nodes[id].type === "text")!;
  let hit = 0;
  for (const [dx, dy] of [[-115, 77], [-60, 140], [0, 120], [40, 200]]) {
    const moved = moveNodes(r.doc, SAMPLE_KIT, [head], dx, dy);
    const { layout, owners } = flattenFrame(moved, SAMPLE_KIT, r.id);
    if (!textOverlaps(layout, owners).length) continue; // this drag did not reach the other text
    hit++;
    const clear = checkFrame(moved, SAMPLE_KIT, r.id).checks.find((c) => c.name === "Clear space")!;
    assert.equal(clear.pass, false, `drag ${dx},${dy}`);
    assert.match(clear.detail, /overlap/);
    const fixed = autoFixFrame(moved, SAMPLE_KIT, r.id);
    const after = flattenFrame(fixed, SAMPLE_KIT, r.id);
    assert.equal(textOverlaps(after.layout, after.owners).length, 0, `still overlapping after drag ${dx},${dy}`);
    assert.equal(checkFrame(fixed, SAMPLE_KIT, r.id).pass, true, `drag ${dx},${dy}`);
  }
  assert.ok(hit >= 2, `only ${hit} drags overlapped`);
});

test("a planned frame passes all six checks the moment it lands, in every kit, X format, variant and seed", () => {
  // The editor measures text the way the layout engine does, so text the engine set at the safe-area edge passes.
  const kits = [SAMPLE_KIT, ...kitChoices(null).map((c) => c.kit)];
  const failing: string[] = [];
  for (const k of kits) for (const s of ["Big sale today", "One brand. Every visual.", "We just shipped dark mode for everyone"])
    for (const f of X_FORMATS) for (const variant of [null, "stack", "center", "panel"]) for (const seed of [1, 2]) {
      const r = planFrame(emptyDoc(), k, s, f, { variant, seed, at: { x: 0, y: 0 } });
      if (!r) continue;
      const rep = checkFrame(r.doc, k, r.id);
      if (!rep.pass) failing.push(`${k.name} | ${s} | ${f} ${variant} ${seed}: ${rep.checks.filter((c) => !c.pass).map((c) => c.detail).join("; ")}`);
    }
  assert.deepEqual(failing.slice(0, 5), []);
});
