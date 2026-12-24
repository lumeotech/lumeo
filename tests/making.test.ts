import assert from "node:assert/strict";
import { test } from "node:test";
import { flattenFrame } from "../src/lib/design/flatten.ts";
import { MAX_HISTORY, commit, startHistory, undo, type History } from "../src/lib/design/history.ts";
import { LENGTHS, LOG_BYTES, LOG_STEPS, MIN_STEPS, between, emptyLog, follow, makingAt, mix, packLog, planMaking, statesOf, stepsOf, thinSteps, unpackLog, type StepLog } from "../src/lib/design/making.ts";
import { emptyDoc, type Doc, type FrameNode, type ImageNode, type TextNode } from "../src/lib/design/model.ts";
import { addNode, deleteNodes, makeNode, moveNodes, updateNode } from "../src/lib/design/ops.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";

const K = SAMPLE_KIT;
/** An editing session, driven as the editor drives it: every change is committed, and the log follows the history. */
class Session {
  h: History<Doc>; log: StepLog = emptyLog();
  constructor(d: Doc) { this.h = startHistory(d); }
  get doc() { return this.h.present; }
  set(h: History<Doc>) { this.log = follow(this.log, this.h, h); this.h = h; }
  do(d: Doc, group?: string) { this.set(commit(this.h, d, group ?? null)); }
  undo() { this.set(undo(this.h)); }
  states() { return statesOf(this.log, this.h); }
}
function start() {
  const s = new Session(emptyDoc());
  const f = makeNode(K, { type: "frame", format: "post-16x9" }, 0, 0, null) as FrameNode;
  s.do(addNode(s.doc, K, f));
  return { s, f: f.id };
}
const hasNaN = (v: unknown): boolean => (typeof v === "number" ? !Number.isFinite(v) : !!v && typeof v === "object" && Object.values(v).some(hasNaN));
const add = (s: Session, f: string, kind: "rect" | "text" | "logo", x: number, y: number) => {
  const n = kind === "rect" ? makeNode(K, { type: "rect", w: 300, h: 200, fill: "accent" }, x, y, f) : makeNode(K, { type: kind }, x, y, f);
  s.do(addNode(s.doc, K, n));
  return n.id;
};
const names = (s: Session, f: string[]) => stepsOf(s.states(), K, f).map((x) => x.name);

test("steps come in the order they were made, named after what they did", () => {
  const { s, f } = start();
  const box = add(s, f, "rect", 100, 100), text = add(s, f, "text", 200, 400);
  s.do(moveNodes(s.doc, K, [box], 400, 0));
  s.do(updateNode(s.doc, K, text, { text: "Ship it" } as Partial<TextNode>));
  const steps = stepsOf(s.states(), K, [f]);
  assert.equal(steps.length, 5);
  assert.match(steps[0].name, /^Add /);
  assert.match(steps[3].name, /^Move /);
  assert.match(steps[4].name, /^Edit text of /);
  steps.slice(1).forEach((x, i) => assert.equal(x.from, steps[i].to));
});

test("what nobody can see is not a step, nor is moving the whole frame on the canvas", () => {
  const { s, f } = start();
  const box = add(s, f, "rect", 100, 100), before = names(s, [f]).length;
  s.do({ ...s.doc, name: "Another name" });
  s.do(updateNode(s.doc, K, box, { name: "Box" }));
  s.do(updateNode(s.doc, K, box, { locked: true }));
  s.do(moveNodes(s.doc, K, [f], 333.3, 71.7));
  assert.equal(names(s, [f]).length, before);
});

test("undone work is gone, and so is a detour that was taken back by hand", () => {
  const { s, f } = start();
  const box = add(s, f, "rect", 100, 100), clean = names(s, [f]);
  const wrong = add(s, f, "logo", 700, 100);
  s.do(moveNodes(s.doc, K, [wrong], 200, 0));
  s.undo(); s.undo();
  assert.deepEqual(names(s, [f]), clean);
  // Added, moved and deleted with the Delete key: the picture is back where it was.
  const again = add(s, f, "text", 700, 100);
  s.do(moveNodes(s.doc, K, [again], 200, 0));
  s.do(deleteNodes(s.doc, K, [again]));
  assert.deepEqual(names(s, [f]), clean);
  s.do(moveNodes(s.doc, K, [box], 90, 0));
  assert.equal(names(s, [f]).length, clean.length + 1);
});

test("nudges, typing and a drag that goes on are one step; a drag another way is its own", () => {
  const { s, f } = start();
  const box = add(s, f, "rect", 100, 100), text = add(s, f, "text", 200, 500), n = names(s, [f]).length;
  for (let i = 0; i < 12; i++) s.do(moveNodes(s.doc, K, [box], 10, 0));
  assert.equal(names(s, [f]).length, n + 1);
  for (const w of ["S", "Sh", "Shi", "Ship"]) s.do(updateNode(s.doc, K, text, { text: w } as Partial<TextNode>));
  assert.equal(names(s, [f]).length, n + 2);
  s.do(moveNodes(s.doc, K, [box], 200, 0));
  s.do(moveNodes(s.doc, K, [box], 150, 0));
  assert.equal(names(s, [f]).length, n + 3);
  s.do(moveNodes(s.doc, K, [box], 0, 300));
  assert.equal(names(s, [f]).length, n + 4);
});

test("a long job is thinned evenly and still ends on the finished frame", () => {
  const { s, f } = start();
  const ids = Array.from({ length: 80 }, (_, i) => add(s, f, i % 3 ? "rect" : "text", (i % 10) * 140, Math.floor(i / 10) * 90));
  const all = stepsOf(s.states(), K, [f]), few = thinSteps(all, 20);
  assert.equal(all.length, 81);
  assert.equal(few.length, 20);
  assert.equal(few[19].to, all[80].to);
  few.slice(1).forEach((x, i) => assert.equal(x.from, few[i].to));
  // Even: no two kept steps are further apart than twice the average gap.
  const at = few.map((x) => all.findIndex((y) => y.to === x.to));
  assert.ok(Math.max(...at.slice(1).map((v, i) => v - at[i])) <= Math.ceil((81 / 20) * 2), at.join());
  assert.ok(ids.length);
});

test("states that fall off the undo history are kept, thinned under a cap, and undo is unchanged", () => {
  const { s, f } = start();
  const box = add(s, f, "rect", 100, 100);
  let plain = s.h;
  for (let i = 0; i < 1500; i++) {
    const d = updateNode(s.doc, K, box, { x: 100 + (i % 900), y: i % 700 });
    plain = commit(plain, d);
    s.do(d);
  }
  assert.deepEqual(s.h, plain);
  assert.equal(s.h.past.length, MAX_HISTORY);
  assert.ok(s.log.docs.length <= LOG_STEPS && s.log.docs.length > LOG_STEPS / 4, String(s.log.docs.length));
  assert.equal(s.states()[0].roots.length, 0); // still starts at the empty canvas
  const xs = s.log.docs.slice(3).map((d) => d.nodes[box].y), gaps = new Set(xs.slice(1).map((y, i) => (y - xs[i] + 700) % 700));
  assert.equal(gaps.size, 1, "older states are evenly spaced");
});

test("the stored log keeps each picture once, stays under the cap, and comes back the same", () => {
  const { s, f } = start();
  const pic = (c: string) => `data:image/png;base64,${c.repeat(2_000_000)}`;
  const img = { ...makeNode(K, { type: "image", src: pic("A") } as never, 100, 100, f) } as ImageNode;
  s.do(addNode(s.doc, K, img));
  for (let i = 0; i < 30; i++) s.do(moveNodes(s.doc, K, [img.id], 40, i % 2 ? -30 : 30));
  const packed = packLog(s.log, s.h);
  assert.equal(packed.pics.length, 1);
  assert.ok(JSON.stringify({ ...packed, pics: [] }).length < 60_000);
  assert.deepEqual(unpackLog(structuredClone(packed)).docs, s.states());
  assert.deepEqual(unpackLog(null), emptyLog());
  assert.deepEqual(unpackLog({ v: 2 } as never), emptyLog());
  // Many big pictures: older states go until the pictures fit.
  for (let i = 0; i < 24; i++) s.do(updateNode(s.doc, K, img.id, { src: pic(String.fromCharCode(66 + i)) } as Partial<ImageNode>));
  assert.ok(packLog(s.log, s.h).pics.reduce((n, p) => n + p.length, 0) <= LOG_BYTES);
});

test("the log goes on after a reload", () => {
  const { s, f } = start();
  add(s, f, "rect", 100, 100); add(s, f, "text", 100, 500);
  const before = names(s, [f]), again = new Session(structuredClone(s.doc));
  again.log = unpackLog(structuredClone(packLog(s.log, s.h)));
  assert.deepEqual(names(again, [f]), before);
  add(again, f, "logo", 900, 100);
  assert.equal(names(again, [f]).length, before.length + 1);
});

test("every step starts and ends exactly on a state, and the last frame is the finished design", () => {
  const { s, f } = start();
  const box = add(s, f, "rect", 100, 100), text = add(s, f, "text", 200, 400);
  s.do(updateNode(s.doc, K, text, { text: "Built one step at a time", size: 90 } as Partial<TextNode>));
  s.do(updateNode(s.doc, K, box, { x: 700, w: 500, rotate: 12, opacity: 0.5, shadow: 0.4 }));
  s.do(updateNode(s.doc, K, box, { fill: "text" } as never));
  const logo = add(s, f, "logo", 1200, 80);
  s.do(updateNode(s.doc, K, logo, { x: 90 }));
  const steps = stepsOf(s.states(), K, [f]), end = flattenFrame(s.doc, K, f).layout;
  assert.ok(steps.length >= MIN_STEPS);
  for (const x of steps) {
    const first = between(x, K, 0), last = between(x, K, 1);
    assert.deepEqual(last, { layout: x.to.flat!.layout, area: last.area });
    if (x.from) assert.deepEqual(first.layout, x.from.flat!.layout); else assert.equal(first.layout.layers.length, 0);
    for (const q of [0.05, 0.3, 0.5, 0.8, 0.95]) {
      const m = between(x, K, q);
      assert.equal(m.motion!.layers.length, m.layout.layers.length);
      assert.ok(!hasNaN(m) && m.motion!.layers.every((p) => p.alpha >= 0 && p.alpha <= 1));
    }
  }
  for (const total of LENGTHS) {
    const m = planMaking(steps, s.doc, K, [f], total);
    assert.ok(m.holdAt < total - 1, "holds on the finished design");
    for (const t of [m.holdAt, total - 1 / 30, total]) assert.deepEqual(makingAt(m, K, t), { index: -1, now: { layout: end, area: null }, before: null, slide: 1, pointer: null, mark: 0 });
    assert.equal(makingAt(m, K, 0).index, 0);
    m.steps.slice(1).forEach((x, i) => assert.ok(Math.abs(x.start - m.steps[i].start - m.steps[i].seconds) < 1e-9));
  }
});

test("a moved layer glides, and typed words appear letter by letter", () => {
  const { s, f } = start();
  const box = add(s, f, "rect", 100, 100), text = add(s, f, "text", 200, 400);
  s.do(moveNodes(s.doc, K, [box], 600, 0));
  s.do(updateNode(s.doc, K, text, { text: "Hello" } as Partial<TextNode>));
  const [, , , move, type] = stepsOf(s.states(), K, [f]);
  const xs = [0, 0.25, 0.5, 0.75, 1].map((q) => { const l = between(move!, K, q).layout.layers.find((x) => x.type === "fill" && x.rect.w === 300); return l?.type === "fill" ? l.rect.x : NaN; });
  assert.deepEqual([...xs].sort((a, b) => a - b), xs);
  assert.equal(xs[0], 100); assert.equal(xs[4], 700); assert.ok(xs[2] > 100 && xs[2] < 700);
  const seen = new Set([0.5, 0.7, 0.8, 0.9, 0.99].map((q) => { const l = between(type!, K, q).layout.layers.find((x) => x.type === "text"); return l?.type === "text" ? l.block.lines.map((x) => x.text).join("") : ""; }));
  assert.ok(seen.size > 2 && seen.has("Hello"), [...seen].join("|"));
  assert.equal(mix("#000000", "#ffffff", 0.5), "#808080");
});

test("several frames: their steps in the order worked, one finished frame after another, ending on the first", () => {
  const { s, f } = start();
  const g = makeNode(K, { type: "frame", format: "post-16x9" }, 2000, 0, null) as FrameNode;
  add(s, f, "rect", 100, 100);
  s.do(addNode(s.doc, K, g));
  add(s, g.id, "text", 100, 100); add(s, f, "logo", 800, 100); add(s, g.id, "rect", 500, 100);
  const steps = stepsOf(s.states(), K, [f, g.id]);
  assert.deepEqual(steps.map((x) => (x.frame === f ? 0 : 1)), [0, 0, 1, 1, 0, 1]);
  const m = planMaking(steps, s.doc, K, [f, g.id], 10);
  assert.deepEqual(m.finals.map((x) => x.frame), [g.id, f]);
  assert.deepEqual(makingAt(m, K, 10).now.layout, flattenFrame(s.doc, K, f).layout);
  assert.ok(makingAt(m, K, m.finals[1].at + 0.1).before, "slides from one finished frame to the next");
  // Only one of them asked for: the other frame's steps are left out.
  assert.deepEqual(new Set(stepsOf(s.states(), K, [g.id]).map((x) => x.frame)), new Set([g.id]));
});
