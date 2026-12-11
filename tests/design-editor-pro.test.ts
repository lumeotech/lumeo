import assert from "node:assert/strict";
import { test } from "node:test";
import { clashes, commandById, commandForCombo, comboOf, COMMANDS, rank, shownKeys } from "../src/lib/design/commands.ts";
import { describeChange } from "../src/lib/design/describe.ts";
import { commit, redo, redoName, seal, startHistory, undo, undoName } from "../src/lib/design/history.ts";
import { layerRows, openTo, rowRange, sameNodes, subtree } from "../src/lib/design/layers.ts";
import { emptyDoc, type Doc } from "../src/lib/design/model.ts";
import { addNode, deleteNodes, makeNode, moveNodes, resizeNode, updateNode } from "../src/lib/design/ops.ts";
import { evalSum, resolveInput, scrub, shared } from "../src/lib/design/numeric.ts";
import { lerpView, redlines, rulerStep, rulerTicks, viewToFit, zoomAt } from "../src/lib/design/view.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";

const kit = SAMPLE_KIT;

function post(): { doc: Doc; frame: string; head: string; sub: string } {
  let d = emptyDoc();
  const f = makeNode(kit, { type: "frame", format: "post-16x9", name: "Post image" }, 0, 0, null);
  d = addNode(d, kit, f);
  const t = { ...makeNode(kit, { type: "text", text: "Ship day", size: 80 }, 120, 300, f.id), name: "Headline" };
  d = addNode(d, kit, t);
  const s = { ...makeNode(kit, { type: "text", text: "v2 is live", size: 32, font: "body" }, 120, 500, f.id), name: "Supporting line" };
  d = addNode(d, kit, s);
  return { doc: d, frame: f.id, head: t.id, sub: s.id };
}

// ---- commands and shortcuts --------------------------------------------------------------------------------------

test("no shortcut runs two commands, and every id is unique", () => {
  assert.deepEqual(clashes(), []);
  assert.equal(new Set(COMMANDS.map((c) => c.id)).size, COMMANDS.length);
  assert.deepEqual(clashes([{ id: "a", label: "A", group: "Edit", keys: ["Ctrl+K"] }, { id: "b", label: "B", group: "Edit", keys: ["Ctrl+K"] }]), ["Ctrl+K: a and b"]);
});

test("a keyboard event becomes a combo whatever Shift does to the character", () => {
  assert.equal(comboOf({ key: "z", code: "KeyZ", ctrlKey: true }), "Ctrl+Z");
  assert.equal(comboOf({ key: "Z", code: "KeyZ", metaKey: true, shiftKey: true }), "Ctrl+Shift+Z");
  // Shift+[ types "{" on a US keyboard; the combo still names the key.
  assert.equal(comboOf({ key: "{", code: "BracketLeft", ctrlKey: true, shiftKey: true }), "Ctrl+Shift+[");
  assert.equal(comboOf({ key: "?", code: "Slash", shiftKey: true }), "Shift+/");
  assert.equal(comboOf({ key: ")", code: "Digit0", shiftKey: true }), "Shift+0");
  // Alt+A on a Mac types "å": the physical key still counts.
  assert.equal(comboOf({ key: "å", code: "KeyA", altKey: true }), "Alt+A");
  assert.equal(comboOf({ key: "Shift", code: "ShiftLeft", shiftKey: true }), null);
  assert.equal(commandForCombo("Shift+/"), "view.shortcuts");
  assert.equal(commandForCombo("Ctrl+Shift+["), "object.back");
  assert.equal(commandForCombo("Ctrl+Y"), "edit.redo");
  assert.equal(commandForCombo("Ctrl+Q"), null);
});

test("shortcuts read well on screen, with Mac symbols on a Mac", () => {
  assert.equal(shownKeys(commandById("view.shortcuts")!), "?");
  assert.equal(shownKeys(commandById("edit.redo")!), "Ctrl Shift Z");
  assert.equal(shownKeys(commandById("view.zoomIn")!), "Ctrl +");
  assert.equal(shownKeys(commandById("view.zoomIn")!, true), "⌘+");
  assert.equal(shownKeys(commandById("edit.redo")!, true), "⌘⇧Z");
  assert.equal(shownKeys(commandById("edit.nudgeLeft")!), "Left");
});

test("the command menu finds actions by the start of their words and by extra words", () => {
  const visible = COMMANDS.filter((c) => !c.hidden);
  const find = (q: string) => rank(visible, q, (c) => `${c.label} ${c.words ?? ""}`).map((c) => c.id);
  assert.equal(find("auto l")[0], "object.autoLayout");
  assert.equal(find("zoom sel")[0], "view.selection");
  assert.ok(find("png").includes("lumeo.export"));
  assert.ok(find("fix").includes("lumeo.autofix"));
  assert.deepEqual(find("qqqq"), []);
  assert.equal(find("").length, visible.length);
});

// ---- number fields -----------------------------------------------------------------------------------------------

test("number fields take sums, and +, * and / change the current value", () => {
  assert.equal(evalSum("1600/2"), 800);
  assert.equal(evalSum("96 + 24 * 2"), 144);
  assert.equal(evalSum("(10+5)*2"), 30);
  assert.equal(evalSum("-5"), -5);
  assert.equal(evalSum("1,5"), 1.5);
  for (const bad of ["", "abc", "2+", "1/0", "alert(1)", "(1+2"]) assert.equal(evalSum(bad), null, bad);
  assert.equal(resolveInput("+10", 90), 100);
  assert.equal(resolveInput("*2", 90), 180);
  assert.equal(resolveInput("/3", 90), 30);
  assert.equal(resolveInput("-5", 90), -5);
  assert.equal(resolveInput("+x", 90), null);
});

test("several layers with different values read as Mixed; scrubbing moves one step per 2 px", () => {
  assert.equal(shared([10, 10, 10]), 10);
  assert.equal(shared([10, 12]), null);
  assert.equal(shared([]), null);
  assert.equal(scrub(100, 20, 1), 110);
  assert.equal(scrub(100, 20, 1, { shift: true }), 200);
  assert.equal(scrub(1.05, 6, 0.05), 1.2);
  assert.equal(scrub(100, -8, 1), 96);
});

// ---- view, rulers and red lines ----------------------------------------------------------------------------------

test("zooming about a point keeps that point still; fit centres the box", () => {
  const v = { x: 100, y: 50, zoom: 0.5 };
  const z = zoomAt(v, 2, 400, 300);
  const before = { x: (400 - v.x) / v.zoom, y: (300 - v.y) / v.zoom }, after = { x: (400 - z.x) / z.zoom, y: (300 - z.y) / z.zoom };
  assert.ok(Math.abs(before.x - after.x) < 1e-9 && Math.abs(before.y - after.y) < 1e-9);
  assert.equal(zoomAt({ x: 0, y: 0, zoom: 8 }, 4, 0, 0).zoom, 8);
  const f = viewToFit({ x: 0, y: 0, w: 1600, h: 900 }, 1000, 800, 64);
  assert.ok(Math.abs(f.zoom - (1000 - 128) / 1600) < 1e-9);
  assert.ok(Math.abs(f.x + 800 * f.zoom - 500) < 1e-9 && Math.abs(f.y + 450 * f.zoom - 400) < 1e-9);
  // An animated zoom starts and ends on the two views.
  const a = { x: 0, y: 0, zoom: 1 }, b = { x: -500, y: -200, zoom: 2 };
  assert.deepEqual(lerpView(a, b, 0, 1000, 800), a);
  const end = lerpView(a, b, 1, 1000, 800);
  assert.ok(Math.abs(end.x - b.x) < 1e-6 && Math.abs(end.y - b.y) < 1e-6 && Math.abs(end.zoom - 2) < 1e-9);
});

test("ruler labels step by 1, 2 or 5 times ten and stay apart, counted from the focused frame", () => {
  assert.equal(rulerStep(1), 100);
  assert.equal(rulerStep(0.5), 200);
  assert.equal(rulerStep(0.1), 1000);
  assert.equal(rulerStep(4), 20);
  const t = rulerTicks(50, 0.5, 600, 0);
  assert.equal(t[0].label, 0);
  assert.ok(t.every((x, i) => i === 0 || Math.abs(x.at - t[i - 1].at - 100) < 1e-9));
  assert.ok(t.some((x) => x.label === 0 && x.at === 50));
  // With a frame at canvas x 300 focused, its left edge reads 0.
  const f = rulerTicks(0, 1, 800, 300);
  assert.equal(f.find((x) => x.label === 0)!.at, 300);
});

test("red lines measure from a layer to each edge of its frame, or the gap to a layer beside it", () => {
  const frame = { x: 0, y: 0, w: 1600, h: 900 };
  const inside = redlines({ x: 100, y: 200, w: 400, h: 100 }, frame);
  assert.deepEqual(inside.map((r) => [r.axis, r.value]), [["x", 100], ["x", 1100], ["y", 200], ["y", 600]]);
  const beside = redlines({ x: 0, y: 0, w: 100, h: 100 }, { x: 160, y: 20, w: 50, h: 50 });
  assert.deepEqual(beside.map((r) => [r.axis, r.a, r.b, r.value]), [["x", 100, 160, 60]]);
  assert.equal(beside[0].at, 45);
  const diag = redlines({ x: 0, y: 0, w: 100, h: 100 }, { x: 150, y: 130, w: 50, h: 50 });
  assert.deepEqual(diag.map((r) => [r.axis, r.value]), [["x", 50], ["y", 30]]);
});

// ---- undo names --------------------------------------------------------------------------------------------------

test("every undo step has a name taken from what changed", () => {
  const p = post();
  const moved = moveNodes(p.doc, kit, [p.head], 10, 0);
  assert.equal(describeChange(p.doc, moved), "Move Headline");
  assert.equal(describeChange(p.doc, moveNodes(p.doc, kit, [p.head, p.sub], 10, 0)), "Move 2 layers");
  assert.equal(describeChange(p.doc, updateNode(p.doc, kit, p.head, { hidden: true })), "Hide Headline");
  assert.equal(describeChange(p.doc, updateNode(p.doc, kit, p.head, { locked: true })), "Lock Headline");
  assert.equal(describeChange(p.doc, updateNode(p.doc, kit, p.head, { name: "Title" })), "Rename Title");
  assert.equal(describeChange(p.doc, updateNode(p.doc, kit, p.head, { text: "Ship week" } as never)), "Edit text of Headline");
  assert.equal(describeChange(p.doc, updateNode(p.doc, kit, p.head, { color: "accent" } as never)), "Recolor Headline");
  assert.equal(describeChange(p.doc, resizeNode(p.doc, kit, p.frame, { x: 0, y: 0, w: 1200, h: 900 })), "Resize Post image");
  assert.equal(describeChange(p.doc, deleteNodes(p.doc, kit, [p.frame])), "Delete Post image");
  assert.equal(describeChange(p.doc, deleteNodes(p.doc, kit, [p.head, p.sub])), "Delete 2 layers");
  const r = makeNode(kit, { type: "rect" }, 0, 0, p.frame);
  assert.equal(describeChange(p.doc, addNode(p.doc, kit, r)), "Add Rectangle");
  assert.equal(describeChange(p.doc, { ...p.doc, name: "Launch" }), "Rename design");
});

test("undo and redo carry their step names, and a drag stays one named step", () => {
  const p = post();
  let h = startHistory(p.doc);
  assert.equal(undoName(h), null);
  h = commit(h, moveNodes(h.present, kit, [p.head], 5, 0), "drag", "Move Headline");
  h = commit(h, moveNodes(h.present, kit, [p.head], 5, 0), "drag", "Move Headline");
  h = seal(h);
  h = commit(h, updateNode(h.present, kit, p.sub, { hidden: true }), null, "Hide Supporting line");
  assert.equal(h.past.length, 2);
  assert.equal(undoName(h), "Hide Supporting line");
  h = undo(h);
  assert.equal(undoName(h), "Move Headline");
  assert.equal(redoName(h), "Hide Supporting line");
  h = undo(h);
  assert.equal(undoName(h), null);
  assert.equal(redoName(h), "Move Headline");
  h = redo(h);
  assert.equal(undoName(h), "Move Headline");
  assert.equal(redoName(h), "Hide Supporting line");
  // A new edit after undo drops the redo steps and their names.
  h = commit(h, updateNode(h.present, kit, p.head, { opacity: 0.5 }), null, "Opacity of Headline");
  assert.equal(redoName(h), null);
  assert.equal(h.names.length, h.past.length);
});

// ---- layers panel ------------------------------------------------------------------------------------------------

test("the layers list shows the top of the paint order first, searches by name, and Shift-click takes a range", () => {
  const p = post();
  const rows = layerRows(p.doc, {});
  assert.deepEqual(rows.map((r) => [r.id, r.depth]), [[p.frame, 0], [p.sub, 1], [p.head, 1]]);
  assert.deepEqual(layerRows(p.doc, { [p.frame]: true }).map((r) => r.id), [p.frame]);
  // Search opens the frames that hold a match, even collapsed ones.
  const found = layerRows(p.doc, { [p.frame]: true }, "headl");
  assert.deepEqual(found.map((r) => [r.id, r.match]), [[p.frame, false], [p.head, true]]);
  assert.deepEqual(rowRange(rows, p.frame, p.head), [p.frame, p.sub, p.head]);
  assert.deepEqual(rowRange(rows, p.head, p.sub), [p.sub, p.head]);
  assert.deepEqual(rowRange(rows, null, p.sub), [p.sub]);
  // Picking a layer on the canvas opens its frame in the panel.
  assert.deepEqual(openTo(p.doc, { [p.frame]: true }, [p.head]), {});
  const same = { x: false };
  assert.equal(openTo(p.doc, same, [p.head]), same);
});

test("a frame counts as unchanged (canvas bitmap and checks kept) until one of its own layers changes", () => {
  const { doc, frame, head } = post();
  const other = makeNode(kit, { type: "frame", format: "square", name: "Square" }, 3000, 0, null);
  const d = addNode(doc, kit, other);
  const before = subtree(d, frame);
  assert.equal(before.length, 3);
  // A change in another frame leaves this one's layers the same objects.
  const elsewhere = updateNode(d, kit, other.id, { name: "Square 2" });
  assert.ok(sameNodes(before, subtree(elsewhere, frame)));
  // A change inside it does not.
  assert.ok(!sameNodes(before, subtree(moveNodes(d, kit, [head], 10, 0), frame)));
  assert.ok(!sameNodes(before, subtree(deleteNodes(d, kit, [head]), frame)));
});

test("a drag whose first move changes nothing is still named by what it did", () => {
  const { doc, head } = post();
  // A no-op update (new objects, same values) is not a rename of nothing.
  const same = { ...doc, nodes: { ...doc.nodes, [head]: { ...doc.nodes[head] } } };
  assert.equal(describeChange(doc, same), "Edit");
  let h = startHistory(doc);
  h = commit(h, same, "rotate", describeChange(doc, same));
  const turned = updateNode(same, kit, head, { rotate: 15 } as never);
  h = commit(h, turned, "rotate", describeChange(same, turned));
  assert.equal(undoName(h), "Turn Headline");
});
