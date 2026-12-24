import type { Kit } from "../kit.ts";
import type { Layer, Layout, Rect } from "../layout.ts";
import type { Frame, LayerPose } from "../motion.ts";
import { describeChange } from "./describe.ts";
import { flattenFrame, type Flat } from "./flatten.ts";
import type { History } from "./history.ts";
import { sameNodes, subtree } from "./layers.ts";
import type { Doc, Node, TextNode } from "./model.ts";
import { REST, easeInOut } from "./timeline.ts";

/**
 * Making-of: a design's own edit history as a short video. The undo history already is the list of states in the order
 * they were made, without the ones that were undone, so this file only adds what it lacks: the states that fall off its
 * end (or that a reload would lose), and the way from states to a video: which steps count, which belong together, how
 * long each lasts and how one becomes the next. Pure; making-render.ts draws it with the editor's own drawLayout.
 */

// ---- the step log ----------------------------------------------------------------------------------------------

/** States older than the undo history, oldest first. Every `stride`-th one is kept (`since`: how many came after the last kept one), so a long job thins out evenly. */
export type StepLog = { docs: Doc[]; stride: number; since: number };
export const emptyLog = (): StepLog => ({ docs: [], stride: 1, since: 0 });
/** At most this many older states, and this much picture data in them. Documents share the layers that did not change. */
export const LOG_STEPS = 400, LOG_BYTES = 32_000_000;

const srcOf = (n: Node) => ("src" in n && typeof n.src === "string" ? n.src : "");
/** Characters of the distinct pictures in these states. */
function pictureBytes(docs: Doc[]) {
  const seen = new Set<string>();
  for (const d of docs) for (const id in d.nodes) { const s = srcOf(d.nodes[id]); if (s.length > 1000) seen.add(s); }
  let sum = 0;
  for (const s of seen) sum += s.length;
  return sum;
}

function thinned(log: StepLog, bytes: number): StepLog {
  let { docs, stride, since } = log;
  while (docs.length > LOG_STEPS || (docs.length > 2 && pictureBytes(docs) > bytes)) {
    if (docs.length % 2 === 0) since += stride; // the newest one goes too
    docs = docs.filter((_, i) => i % 2 === 0);
    stride *= 2;
  }
  return { docs, stride, since };
}

/** Takes the states the undo history just dropped off its end (it is capped). The history itself is never touched. */
export function follow(log: StepLog, was: History<Doc>, now: History<Doc>): StepLog {
  const gone = now.past.length ? was.past.indexOf(now.past[0]) : -1;
  if (gone <= 0) return log;
  let since = log.since;
  const docs = log.docs.slice();
  for (const d of was.past.slice(0, gone)) if (++since >= log.stride) { docs.push(d); since = 0; }
  return thinned({ docs, stride: log.stride, since }, LOG_BYTES);
}

/** Every state still known, first to last. What was undone is not in it: the undo history lets go of it. */
export const statesOf = (log: StepLog, h: History<Doc>): Doc[] => [...log.docs, ...h.past, h.present];

/** The log as it is stored: each picture once, and the layers that did not change shared between the states. */
export type PackedLog = { v: 1; stride: number; pics: string[]; docs: Doc[] };

export function packLog(log: StepLog, h: History<Doc>): PackedLog {
  const kept = thinned({ ...log, docs: statesOf(log, h) }, LOG_BYTES);
  const pics: string[] = [], at = new Map<string, number>(), lite = new Map<Node, Node>();
  const small = (n: Node): Node => {
    const src = srcOf(n);
    if (src.length <= 1000) return n;
    let l = lite.get(n);
    if (!l) {
      let i = at.get(src);
      if (i === undefined) { i = pics.push(src) - 1; at.set(src, i); }
      lite.set(n, (l = { ...n, src: `pic:${i}` } as Node));
    }
    return l;
  };
  return { v: 1, stride: kept.stride, pics, docs: kept.docs.map(({ version, name, roots, nodes }) => ({ version, name, roots, nodes: Object.fromEntries(Object.entries(nodes).map(([id, n]) => [id, small(n)])) })) };
}

/** A stored log, or an empty one when it is missing or not one of ours. */
export function unpackLog(p: PackedLog | null | undefined): StepLog {
  if (p?.v !== 1 || !Array.isArray(p.docs) || !Array.isArray(p.pics)) return emptyLog();
  const full = new Map<Node, Node>();
  const big = (n: Node): Node => {
    const m = /^pic:(\d+)$/.exec(srcOf(n));
    if (!m) return n;
    let f = full.get(n);
    if (!f) full.set(n, (f = { ...n, src: p.pics[Number(m[1])] ?? "" } as Node));
    return f;
  };
  return { stride: p.stride || 1, since: 0, docs: p.docs.map((d) => ({ ...d, nodes: Object.fromEntries(Object.entries(d.nodes).map(([id, n]) => [id, big(n)])) })) };
}

// ---- from states to steps ---------------------------------------------------------------------------------------

/** One visible change to one frame. `from` null: the frame was not there yet. */
export type Step = { frame: string; from: Look | null; to: Look; name: string };
/** A frame as it looked in one state. `flat` null: it did not exist, or was deleted. */
type Look = { doc: Doc; flat: Flat | null; sig: string };

/** Fewer steps than this do not make a video. */
export const MIN_STEPS = 3;

/** Numbers a picture instead of writing it out, so two looks compare as short strings. */
function signer() {
  const ids = new Map<string, number>();
  const short = (s: string) => { let i = ids.get(s); if (i === undefined) ids.set(s, (i = ids.size)); return `#${i}`; };
  return (f: Flat) => JSON.stringify([f.layout.width, f.layout.height, f.layout.layers, f.owners], (_, v) => (typeof v === "string" && v.length > 400 ? short(v) : typeof v === "number" ? Math.round(v * 100) / 100 : v));
}

/** Equal by value. A picture is one very long string, so nothing here writes values out to compare them. */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const A = a as Record<string, unknown>, B = b as Record<string, unknown>;
  return Object.keys({ ...A, ...B }).every((k) => same(A[k], B[k]));
}

/** What changed in a frame between two states: which layers and which of their fields. Null when layers came or went. */
function touched(a: Doc, b: Doc, frame: string): { ids: string; keys: Set<string>; first: string } | null {
  const ids: string[] = [], keys = new Set<string>(), A = subtree(a, frame), B = subtree(b, frame);
  if (A.length !== B.length) return null;
  for (const n of B) {
    const was = a.nodes[n.id] as Record<string, unknown> | undefined, now = n as Record<string, unknown>;
    if (!was) return null;
    if (was === now) continue;
    const diff = Object.keys({ ...was, ...now }).filter((k) => !same(was[k], now[k]));
    if (diff.length) { ids.push(n.id); diff.forEach((k) => keys.add(k)); }
  }
  return ids.length ? { ids: ids.join(), keys, first: ids[0] } : null;
}
const only = (keys: Set<string>, ...ks: string[]) => [...keys].every((k) => ks.includes(k));
const kindOf = (keys: Set<string>) => (keys.has("text") ? "text" : only(keys, "x", "y") ? "move" : only(keys, "x", "y", "w", "h") ? "resize" : [...keys].filter((k) => !"xywh".includes(k)).sort().join());

/** A nudge, a letter or a slider step that carries on what the step before it did to the same layer. */
function carriesOn(a: Doc, b: Doc, c: Doc, frame: string): boolean {
  const one = touched(a, b, frame), two = touched(b, c, frame);
  if (!one || !two || one.ids !== two.ids || kindOf(one.keys) !== kindOf(two.keys)) return false;
  if (kindOf(one.keys) !== "move" && kindOf(one.keys) !== "resize") return true;
  const p = a.nodes[one.first], q = b.nodes[one.first], r = c.nodes[one.first];
  const go = [q.x - p.x, q.y - p.y, q.w - p.w, q.h - p.h], next = [r.x - q.x, r.y - q.y, r.w - q.w, r.h - q.h];
  // Small steps are nudges; a longer one carries on only when it goes the same way.
  return next.every((v) => Math.abs(v) <= 24) || go.reduce((s, v, i) => s + v * next[i], 0) > 0;
}

/** The part of a document under one frame, for naming a change to it. */
const part = (d: Doc, frame: string): Doc => ({ version: 1, name: "", roots: d.nodes[frame] ? [frame] : [], nodes: d.nodes[frame] ? Object.fromEntries(subtree(d, frame).map((n) => [n.id, n])) : {} });

/**
 * The visible steps of these frames in the order they were made. Left out: changes nobody can see (a name, a lock, a
 * layer moved behind nothing), and every detour that came back to exactly the picture it left. Nudges, typing and
 * slider moves on one layer in a row are one step.
 */
export function stepsOf(states: Doc[], kit: Kit, frames: string[]): Step[] {
  const sign = signer(), last = new Map<string, { nodes: Node[]; look: Look }>();
  let events: { frame: string; look: Look }[] = [];
  for (const doc of states) for (const frame of frames) {
    const here = !!doc.nodes[frame], nodes = here ? subtree(doc, frame) : [], was = last.get(frame);
    if (was && sameNodes(was.nodes, nodes)) continue;
    const flat = here ? flattenFrame(doc, kit, frame) : null, look: Look = { doc, flat, sig: flat ? sign(flat) : "" };
    last.set(frame, { nodes, look });
    if (look.sig === (was?.look.sig ?? "")) continue;
    // Back at a picture this frame had before: what happened in between led nowhere.
    let k = -1;
    for (let i = events.length - 1; i >= 0; i--) if (events[i].frame === frame && events[i].look.sig === look.sig) { k = i; break; }
    if (!look.sig) events = events.filter((e) => e.frame !== frame);
    else if (k >= 0) events = events.filter((e, i) => i <= k || e.frame !== frame);
    else events.push({ frame, look });
  }
  const steps: Step[] = [];
  for (const { frame, look } of events) {
    const prev = steps[steps.length - 1];
    if (prev?.frame === frame && prev.from && carriesOn(prev.from.doc, prev.to.doc, look.doc, frame)) { prev.to = look; continue; }
    steps.push({ frame, from: steps.findLast((s) => s.frame === frame)?.to ?? null, to: look, name: "" });
  }
  // Merging can close a detour of its own (nudged there and back).
  return named(steps.filter((s) => s.from?.sig !== s.to.sig));
}

/** Links each step to the one before it in its frame, and names it. */
function named(steps: Step[]): Step[] {
  const at = new Map<string, Look>();
  return steps.map(({ frame, to }) => {
    const from = at.get(frame) ?? null;
    at.set(frame, to);
    const name = from ? describeChange(part(from.doc, frame), part(to.doc, frame)) : to.flat!.layout.layers.length > 1 ? `Start of ${to.flat!.frame.name}` : `Add ${to.flat!.frame.name}`;
    return { frame, from, to, name };
  });
}

/** At most `max` steps, dropped evenly. Never the last step of a frame, so each still arrives at its finished look. */
export function thinSteps(steps: Step[], max: number): Step[] {
  const over = steps.length - max;
  if (over <= 0) return steps;
  const final = new Set(steps.map((s, i) => [s.frame, i] as const).reduce((m, [f, i]) => m.set(f, i), new Map<string, number>()).values());
  const free = steps.map((_, i) => i).filter((i) => i > 0 && !final.has(i)), n = Math.min(over, free.length), gone = new Set<number>();
  for (let j = 0; j < n; j++) gone.add(free[Math.floor(((j + 0.5) * free.length) / n)]);
  return named(steps.filter((_, i) => !gone.has(i)));
}

// ---- steps in time ---------------------------------------------------------------------------------------------

export const LENGTHS = [6, 10, 15] as const;
export type Length = (typeof LENGTHS)[number];

export type TimedStep = Step & { start: number; seconds: number };
export type Making = {
  steps: TimedStep[]; total: number;
  /** When the finished design is on screen for good; each finished frame then shows from `at`, the first one last. */
  holdAt: number; finals: { frame: string; layout: Layout; at: number }[];
  /** Steps that were made but did not fit in this length. */
  left: number;
};

/** No step is shorter than this, so every change can be seen. */
const STEP_MIN = 0.24, STEP_MAX = 2.4, SLIDE = 0.35;

/** The video of these steps: `frames` are the frames it shows, the one it ends on first. */
export function planMaking(all: Step[], doc: Doc, kit: Kit, frames: string[], total: Length): Making {
  const shown = frames.filter((f) => all.some((s) => s.frame === f));
  const hold = Math.min(total * 0.4, total * 0.12 + 0.8 + 0.6 * (shown.length - 1));
  const steps = thinSteps(all, Math.floor((total - hold) / STEP_MIN));
  // Longer for words that are typed, a layout that arrives at once, and a change of frame.
  const weight = steps.map((s, i) => {
    const a = s.from?.flat?.owners.length ?? 0, b = s.to.flat?.owners.length ?? 0, letters = typedNodes(s).reduce((n, t) => n + t.edits, 0);
    return 1 + Math.min(1.2, letters / 30) + Math.min(1.2, Math.max(0, b - a - 1) * 0.15) + (i && steps[i - 1].frame !== s.frame ? 0.4 : 0);
  });
  const each = (total - hold) / Math.max(1, weight.reduce((x, y) => x + y, 0));
  let t = 0;
  const timed = steps.map((s, i) => { const seconds = Math.min(STEP_MAX, weight[i] * each), at = { ...s, start: t, seconds }; t += seconds; return at; });
  const order = [...shown.slice(1), ...shown.slice(0, 1)], per = Math.min(1, (total - t) / Math.max(1, order.length + 0.5));
  return { steps: timed, total, holdAt: t, left: all.length - steps.length, finals: order.map((frame, i) => ({ frame, layout: flattenFrame(doc, kit, frame).layout, at: t + i * per })) };
}

// ---- one state into the next -----------------------------------------------------------------------------------

/** The texts whose words a step changes, and how many letters that takes. */
function typedNodes(s: Step): { id: string; was: string[]; now: string[]; same: number; edits: number }[] {
  if (!s.from) return [];
  const out = [];
  for (const id in s.to.doc.nodes) {
    const a = s.from.doc.nodes[id], b = s.to.doc.nodes[id];
    if (a === b || a?.type !== "text" || b.type !== "text" || a.text === b.text || !s.to.flat?.owners.includes(id)) continue;
    const was = Array.from(a.text), now = Array.from(b.text);
    let same = 0;
    while (same < was.length && same < now.length && was[same] === now[same]) same++;
    out.push({ id, was, now, same, edits: was.length + now.length - 2 * same });
  }
  return out;
}

/** The words part of the way: the old letters go, then the new ones are typed. */
function typed(t: ReturnType<typeof typedNodes>[number], p: number): string {
  const n = Math.round(t.edits * p), gone = t.was.length - t.same;
  return (n <= gone ? t.was.slice(0, t.was.length - n) : t.now.slice(0, t.same + n - gone)).join("");
}

const HEX = /^#[0-9a-f]{6}$/i;
const channel = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
/** Any two values of the same shape, part of the way: numbers and hex colors glide, the rest switches half way. */
export function mix<T>(a: T, b: T, p: number): T {
  if (p <= 0) return a;
  if (p >= 1 || a === b) return b;
  if (typeof a === "number" && typeof b === "number") return (a + (b - a) * p) as T;
  if (typeof a === "string" && typeof b === "string" && HEX.test(a) && HEX.test(b)) return `#${[0, 1, 2].map((i) => Math.round(channel(a, i) + (channel(b, i) - channel(a, i)) * p).toString(16).padStart(2, "0")).join("")}` as T;
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) return a.map((x, i) => mix(x, b[i], p)) as T;
  if (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b)) {
    const A = a as Record<string, unknown>, B = b as Record<string, unknown>, out: Record<string, unknown> = {};
    for (const k of Object.keys({ ...A, ...B })) out[k] = mix(A[k] ?? none(B[k]), B[k] ?? none(A[k]), p);
    return out as T;
  }
  return p < 0.5 ? a : b;
}
/** The start of a turn, a shadow or an outline a layer did not have: the same one, with nothing to see yet. */
const none = (v: unknown): unknown => {
  if (!v || typeof v !== "object" || Array.isArray(v)) return v;
  const o: Record<string, unknown> = { ...v };
  for (const k in o) { if (k === "deg" || k === "alpha" || k === "opacity") o[k] = 0; else if (o[k] && typeof o[k] === "object") o[k] = none(o[k]); }
  return o;
};

/** Layers are matched by the node they came from. One whose picture or outline changed is another layer: it fades over. */
function keysOf(f: Flat): string[] {
  const n = new Map<string, number>(), brief = (s: string) => (s.length < 400 ? s : `${s.length}${s.slice(s.length / 2, s.length / 2 + 60)}${s.slice(-60)}`);
  return f.layout.layers.map((l, i) => {
    const base = `${f.owners[i]}|${l.type}|${l.type === "fill" ? l.shape : l.type === "gradient" ? `${l.dir}${l.stops.length}` : l.type === "image" ? brief(l.src) : l.type === "path" ? brief(l.d) : l.type === "qr" ? l.data : ""}`;
    const k = n.get(base) ?? 0;
    n.set(base, k + 1);
    return `${base}|${k}`;
  });
}

const rectOf = (l: Layer): Rect | null => (l.type === "text" ? l.block.box : "rect" in l ? l.rect : null);
const union = (rs: Rect[]): Rect => { const x = Math.min(...rs.map((r) => r.x)), y = Math.min(...rs.map((r) => r.y)); return { x, y, w: Math.max(...rs.map((r) => r.x + r.w)) - x, h: Math.max(...rs.map((r) => r.y + r.h)) - y }; };

const inside = (r: Rect, l: Layout): Rect => { const x = Math.max(0, r.x), y = Math.max(0, r.y); return { x, y, w: Math.max(0, Math.min(l.width, r.x + r.w) - x), h: Math.max(0, Math.min(l.height, r.y + r.h) - y) }; };

/** A frame drawn at one moment: a layout, a pose per layer while something comes or goes, and where the change is. */
export type Moment = { layout: Layout; motion?: Frame; area: Rect | null };

function mixText(a: Extract<Layer, { type: "text" }>, b: Extract<Layer, { type: "text" }>, p: number): Layer {
  const { lines: la, ...ra } = a.block, { lines: lb, ...rb } = b.block, block = mix(ra, rb, p);
  // The lines break as they will at the end, and travel with their box.
  const same = la.length === lb.length && la.every((l, i) => l.text === lb[i].text);
  const lines = same ? mix(la, lb, p) : lb.map((l) => ({ text: l.text, x: l.x + block.box.x - rb.box.x, y: l.y + block.box.y - rb.box.y }));
  return { ...mix({ ...a, block: rb }, { ...b, block: rb }, p), block: { ...block, lines } } as Layer;
}

/** The step at `q` (0 to 1) of its change. At 0 and 1 it is exactly the state before and the state after. */
export function between(s: Step, kit: Kit, q: number): Moment {
  const to = s.to.flat!, blank: Flat = { layout: { ...to.layout, layers: [] }, owners: [], frame: to.frame }, from = s.from?.flat ?? blank;
  let next = to;
  const words = typedNodes(s);
  if (q > 0 && q < 1 && words.length) {
    const nodes = { ...s.to.doc.nodes };
    for (const w of words) nodes[w.id] = { ...(nodes[w.id] as TextNode), text: typed(w, q) };
    next = flattenFrame({ ...s.to.doc, nodes }, kit, s.frame);
  }
  const A = from.layout.layers, B = next.layout.layers, ka = keysOf(from), kb = keysOf(next), ia = new Map(ka.map((k, i) => [k, i])), ib = new Map(kb.map((k, i) => [k, i]));
  const comes = kb.filter((k) => !ia.has(k)), owned = new Set(to.owners.filter((_, i) => !ia.has(kb[i])));
  const p = easeInOut(q), spread = comes.length > 1 ? 0.6 : 0;

  // The new paint order, with each layer that leaves still above the one it was above.
  const order = [...kb];
  ka.forEach((k, i) => { if (!ib.has(k)) order.splice(i ? order.indexOf(ka[i - 1]) + 1 : 0, 0, k); });
  const layers: Layer[] = [], poses: LayerPose[] = [], areas: Rect[] = [], behind: Rect[] = [];
  for (const k of order) {
    const a = ia.has(k) ? A[ia.get(k)!] : null, b = ib.has(k) ? B[ib.get(k)!] : null, owner = b ? next.owners[ib.get(k)!] : from.owners[ia.get(k)!];
    const layer = a && b ? (a.type === "text" && b.type === "text" ? mixText(a, b, p) : mix(a, b, p)) : (b ?? a)!;
    let pose: LayerPose = REST;
    if (!a) { const e = easeInOut((q - (spread * comes.indexOf(k)) / comes.length) / (1 - spread)); pose = { ...REST, alpha: e, scale: owner === s.frame ? 1 : 0.94 + 0.06 * e }; }
    // What is replaced stays under the new one until that is in; what is deleted fades.
    else if (!b) pose = owned.has(owner) ? { ...REST, alpha: q < 1 ? 1 : 0 } : { ...REST, alpha: 1 - p, scale: 1 - 0.06 * p };
    layers.push(layer); poses.push(pose);
    const r = rectOf(layer), moved = !a || !b || !same(a, b);
    if (r && moved) (owner === s.frame ? behind : areas).push(r);
  }
  // A background scene is drawn past the edges: only what is in the frame counts.
  const area = areas.length ? inside(union(areas), next.layout) : behind.length ? inside(union(behind), next.layout) : null;
  if (q <= 0) return { layout: from.layout, area };
  if (q >= 1) return { layout: to.layout, area };
  const size = { width: mix(from.layout.width, to.layout.width, p), height: mix(from.layout.height, to.layout.height, p) };
  return { layout: { ...to.layout, ...size, layers }, motion: { bg: { scale: 1, dx: 0, dy: 0 }, layers: poses, lines: layers.map((l, i) => (l.type === "text" ? l.block.lines.map(() => poses[i]) : null)) }, area };
}

/** The video at `t` seconds. `index` is the step under way, or -1 while the finished design holds. */
export type Shot = {
  index: number; now: Moment;
  /** The picture before it while one frame slides over to another. */
  before: Moment | null; slide: number;
  /** The pointer in the frame's pixels, pressed while the change runs, and how strongly the change is outlined. */
  pointer: { x: number; y: number; down: boolean } | null; mark: number;
};

const spot = (m: Moment) => {
  const { width: w, height: h } = m.layout, a = m.area ?? { x: 0, y: 0, w, h };
  return { x: Math.max(w * 0.04, Math.min(w * 0.94, a.x + a.w * 0.62)), y: Math.max(h * 0.05, Math.min(h * 0.92, a.y + a.h * 0.6)) };
};

export function makingAt(m: Making, kit: Kit, t: number): Shot {
  const still = (layout: Layout): Moment => ({ layout, area: null });
  if (t >= m.holdAt || !m.steps.length) {
    const i = Math.max(0, m.finals.findLastIndex((f) => t >= f.at)), f = m.finals[i], left = i ? m.finals[i - 1] : { frame: m.steps[m.steps.length - 1]?.frame, layout: m.steps[m.steps.length - 1]?.to.flat?.layout };
    const slide = left.layout && left.frame !== f.frame ? easeInOut((t - f.at) / SLIDE) : 1;
    return { index: -1, now: still(f.layout), before: slide < 1 ? still(left.layout!) : null, slide, pointer: null, mark: 0 };
  }
  const index = m.steps.findLastIndex((s) => t >= s.start), s = m.steps[index], prev = m.steps[index - 1], local = t - s.start;
  // The pointer gets there first, then the change runs, then it rests for what is left of the step. A video opens on the
  // change itself: nobody waits in front of an empty canvas.
  const lead = prev ? Math.min(0.45, s.seconds * 0.3) : 0.05, run = Math.min(words(s) ? 1.6 : 0.95, s.seconds * 0.6), q = Math.max(0, Math.min(1, (local - lead) / run));
  const now = between(s, kit, q), at = spot(now), turn = prev && prev.frame !== s.frame, slide = turn ? easeInOut(local / Math.min(SLIDE, lead)) : 1;
  const start = prev && !turn ? spot(between(prev, kit, 1)) : { x: now.layout.width * 0.86, y: now.layout.height * 0.94 }, go = easeInOut(local / lead);
  return {
    index, now, before: slide < 1 ? still(prev!.to.flat!.layout) : null, slide,
    pointer: { x: start.x + (at.x - start.x) * go, y: start.y + (at.y - start.y) * go, down: q > 0 && q < 1 },
    // A frame that has just arrived is all new: there is nothing to point out in it.
    mark: !s.from ? 0 : Math.min(1, Math.max(0, (local - lead * 0.6) / 0.12)) * Math.min(1, Math.max(0, (s.seconds - local) / 0.12)),
  };
}
const words = (s: Step) => typedNodes(s).length > 0;
