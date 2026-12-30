"use client";

import { drop, flight, groupOf, move, outline, shuffle, SNAP, solved, start, type Look, type Offsets, type Play, type Puzzle } from "@/lib/jigsaw";
import { turnOver, type Pieces, type Stage } from "./stage";
import { tableOf, THICK, viewOf, wholeView, type V3, type View } from "./view";

/** A puzzle ready to be laid: its cuts, its colors and the pictures of both sides. */
export type Made = { p: Puzzle; look: Look; seed: number; front: HTMLCanvasElement; back: HTMLCanvasElement };
export type On = { begin: () => void; joined: (pieces: number) => void; done: () => void; cursor: (at: [number, number] | null) => void; say: (words: string) => void };

const c01 = (v: number) => Math.min(1, Math.max(0, v)), ease = (v: number) => { const k = c01(v); return k < 0.5 ? 4 * k ** 3 : 1 - 4 * (1 - k) ** 3; };
/** All pieces on their way from a shuffle to the finished puzzle, k from 0 to 1, one after the other and faster and faster. */
export function flyTogether(set: Pieces, order: number[], from: Offsets, k: number) {
  const n = order.length, take = Math.max(0.12, Math.min(0.3, 3 / n));
  order.forEach((i, j) => { const land = take + (1 - take) * (j / Math.max(1, n - 1)) ** 0.72, q = flight((k - land + take) / take), dx = from[i * 2], dy = -from[i * 2 + 1], l = Math.hypot(dx, dy) || 1; set.put(i, dx * q.left, dy * q.left, q.up, (dy / l) * q.lean, -(dx / l) * q.lean); });
}

/** Less gloss than a film can take, so the picture stays easy to read while it is solved. */
export const SHINE = 2.6;
/** How far the table comes closer when it is zoomed in, and how near a finger has to drop a piece, in CSS pixels. */
const CLOSER = 2.2, FINGER = 11;
/** Passes of a picture at rest. */
const CLEAN = 24;

export function openBoard(canvas: HTMLCanvasElement, stage: Stage, made: Made, on: On, calm: boolean) {
  const { p } = made, set = stage.lay(p, made.front, made.back, undefined, SHINE), shapes = p.pieces.map((_, i) => outline(p, i, 6).map((q) => q.at)), tall = Math.max(p.cols, p.rows);
  let aspect = 1.5, table = { w: 1, h: 1 }, play: Play = start(new Float32Array(p.count * 2)), order = p.pieces.map((_, i) => i), level = new Float32Array(p.count), mode: "whole" | "busy" | "solve" | "done" = "whole", held = -1, cursor = -1, last: [number, number] = [0, 0], view: View = wholeView(p, aspect), raf = 0, due = 0, rest = 0, gone = false, begun = false, zoom = 1, look: [number, number] = [0, 0], panning = false, hand: [number, number] = [0.5, 0.5], edging = 0, finger = false, cssWidth = 800;
  stage.table(tableOf(made.look, p));

  const paint = (passes: number, part?: [number, number]) => stage.draw(passes, () => view, [0, 0, mode === "whole" || mode === "done" ? tall * 0.85 : Math.hypot(table.w, table.h) / 2 + 0.6], part);
  /** A quick picture while things move, at most one a frame, and a clean one once they rest: made a few passes at a time, then nothing more is drawn. */
  function show() { if (!due && !gone) due = requestAnimationFrame(() => { due = 0; now(); }); }
  function now() {
    if (gone) return;
    paint(2); on.cursor(cursor >= 0 && mode === "solve" ? stage.over(view, [center(cursor)[0], center(cursor)[1], THICK]) : null);
    clearTimeout(rest); rest = window.setTimeout(() => clean(0), 170);
  }
  function clean(from: number) {
    if (gone) return;
    paint(CLEAN, [from, from + 3]); if (from + 3 < CLEAN) rest = window.setTimeout(() => requestAnimationFrame(() => { if (!due) clean(from + 3); }), 0);
  }
  const center = (i: number): [number, number] => [p.pieces[i].col + 0.5 - p.cols / 2 + play.at[i * 2], p.rows / 2 - p.pieces[i].row - 0.5 - play.at[i * 2 + 1]];
  /** Pieces that lie over others rest on top of them; what is in the hand is held above all. */
  function settle() {
    const seen = new Set<number>(), below: number[] = [];
    for (const i of order) {
      if (seen.has(play.group[i])) continue;
      seen.add(play.group[i]);
      const own = groupOf(play, i); let z = 0;
      for (const a of own) for (const b of below) { const [x, y] = center(a), [u, v] = center(b); if (Math.abs(x - u) < 1.42 && Math.abs(y - v) < 1.42 && Math.hypot(x - u, y - v) < 1.62) z = Math.max(z, level[b] + THICK + 0.01); }
      for (const a of own) { level[a] = z; below.push(a); }
    }
    for (let i = 0; i < p.count; i++) { const up = held >= 0 && play.group[i] === play.group[held]; set.put(i, play.at[i * 2], -play.at[i * 2 + 1], up ? Math.max(level[i], 0.3) + 0.35 : level[i], 0, 0, 0); }
  }
  function animate(seconds: number, step: (k: number) => void): Promise<void> {
    cancelAnimationFrame(raf);
    if (calm) { step(1); show(); return Promise.resolve(); }
    return new Promise((ok) => { const from = performance.now(), draw = now, tick = (now: number) => { if (gone) return; const k = Math.min(1, Math.max(0, now - from) / 1000 / seconds); step(k); draw(); if (k < 1) raf = requestAnimationFrame(tick); else ok(); }; raf = requestAnimationFrame(tick); });
  }
  const between = (a: View, b: View, k: number): View => { const m = (u: V3, v: V3) => u.map((x, i) => x + (v[i] - x) * k) as V3; return { at: m(a.at, b.at), eye: m(a.eye, b.eye), fov: b.fov, up: m(a.up ?? [0, 1, 0], b.up ?? [0, 1, 0]) }; };
  /** The whole table, or closer on the part around `look`, which stays on the table. */
  function solveView(): View {
    const v = viewOf((table.w + 0.4) / zoom, (table.h + 0.4) / zoom, aspect, 9), side = 1 - 1 / zoom;
    look = [Math.min(1, Math.max(-1, look[0] / (table.w / 2 * side || 1))) * (table.w / 2) * side, Math.min(1, Math.max(-1, look[1] / (table.h / 2 * side || 1))) * (table.h / 2) * side];
    const to = (q: V3): V3 => [q[0] + look[0], q[1] + look[1], q[2]];
    return { ...v, at: to(v.at), eye: to(v.eye) };
  }
  /** Brings what the keyboard is on into the closer view. */
  const follow = (i: number) => { if (zoom === 1) return; const c = center(i), [x, y] = stage.over(view, [c[0], c[1], THICK]); if (x < 0.12 || y < 0.12 || x > 0.88 || y > 0.88) { look = c; view = solveView(); } };

  /** Scatters the pieces, the same way for everyone who has this puzzle. */
  async function begin() {
    mode = "busy"; held = cursor = -1; begun = false; zoom = 1; look = [0, 0]; set.group.rotation.set(0, 0, 0); set.group.position.set(0, 0, 0);
    // The table takes the stage's shape, with room round a finished puzzle however narrow the screen is.
    const room = p.count * 2.15, w = Math.max(p.cols * 1.14, Math.min(Math.sqrt(room * aspect), 26)); table = { w, h: Math.max(p.rows * 1.14, room / w) };
    const from = shuffle(p, made.seed, table), a = view, b = solveView();
    await animate(1.2, (k) => { view = between(a, b, ease(k)); for (let i = 0; i < p.count; i++) { const q = flight(1 - c01((k - 0.25 * ((i * 0.618) % 1)) / 0.75)), dx = from[i * 2], dy = -from[i * 2 + 1]; set.put(i, dx * q.left, dy * q.left, q.up); } });
    play = start(from); order = p.pieces.map((_, i) => i); mode = "solve"; settle(); show(); on.joined(0);
  }
  /** The finished puzzle in the middle of the picture, then its back. */
  async function finish() {
    mode = "busy"; cursor = held = -1;
    const [dx, dy] = play.at, a = view, b = wholeView(p, aspect), at = play.at.slice();
    await animate(0.8, (k) => { const e = ease(k); view = between(a, b, e); for (let i = 0; i < p.count; i++) set.put(i, dx * (1 - e), -dy * (1 - e), 0); });
    play.at.set(at.map(() => 0)); mode = "done"; await flip(true); on.done();
  }
  async function flip(back: boolean) { const was = mode; mode = "busy"; await animate(1.3, (k) => turnOver(set.group, ease(back ? k : 1 - k), p.rows * 0.62)); mode = was; show(); }

  function pick(x: number, y: number, touch: boolean): number {
    const at = stage.under(view, x, y, THICK), inside = (i: number) => { const u = at[0] + p.cols / 2 - play.at[i * 2], v = p.rows / 2 - at[1] - play.at[i * 2 + 1], l = shapes[i]; let c = false; for (let k = 0, j = l.length - 1; k < l.length; j = k++) { const [a, b] = l[k], [d, e] = l[j]; if (b > v !== e > v && u < ((d - a) * (v - b)) / (e - b) + a) c = !c; } return c; };
    const hit = p.pieces.map((_, i) => i).filter(inside).sort((a, b) => level[b] - level[a])[0] ?? -1;
    // A finger is wide: the nearest piece it almost touches will do. Closer up the pieces are large, and the table between them is there to pull on.
    if (hit >= 0 || !touch || zoom > 1) return hit;
    const near = p.pieces.map((_, i) => { const c = center(i); return { i, d: Math.hypot(c[0] - at[0], c[1] - at[1]) }; }).sort((a, b) => a.d - b.d)[0];
    return near.d < 0.95 ? near.i : -1;
  }
  function take(i: number) { held = i; if (!begun) { begun = true; on.begin(); } order = [...order.filter((k) => play.group[k] !== play.group[i]), ...groupOf(play, i)]; settle(); show(); }
  function shift(dx: number, dy: number) {
    const [x, y] = center(held), W = table.w / 2 - 0.3, H = table.h / 2 - 0.3;
    move(play, held, Math.min(W, Math.max(-W, x + dx)) - x, -(Math.min(H, Math.max(-H, y + dy)) - y)); settle(); show();
  }
  /** Zoomed in, a piece held at the edge of the picture takes the view along. */
  function edge() {
    const [x, y] = hand, side = (v: number) => (v < 0.1 ? -1 : v > 0.9 ? 1 : 0), was = look;
    edging = 0;
    if (gone || held < 0 || zoom === 1 || (!side(x) && !side(y))) return;
    look = [look[0] + side(x) * 0.07, look[1] - side(y) * 0.07]; view = solveView();
    if (Math.hypot(look[0] - was[0], look[1] - was[1]) < 1e-3) return;
    const at = stage.under(view, x, y, THICK); shift(at[0] - last[0], at[1] - last[1]); last = at;
    edging = requestAnimationFrame(edge);
  }
  function letGo() {
    if (held < 0) return;
    // A finger hides what it holds and a small screen makes small pieces, so there it need not be as exact.
    const cell = cssWidth * (stage.over(view, [look[0] + 1, look[1], THICK])[0] - stage.over(view, [look[0], look[1], THICK])[0]);
    const i = held, joined = drop(p, play, i, finger ? Math.min(0.38, Math.max(SNAP, FINGER / cell)) : SNAP); held = -1;
    const size = groupOf(play, i).length;
    if (joined.length) { order = [...groupOf(play, i), ...order.filter((k) => play.group[k] !== play.group[i])]; on.joined(p.count - new Set(play.group).size + 1); }
    settle(); show();
    if (solved(play)) { on.say("Solved. The puzzle turns over."); void finish(); } else on.say(joined.length ? `It clicks in. ${size} pieces together, ${new Set(play.group).size} parts left.` : "Put down. It does not touch a match here.");
  }

  return {
    fit(w: number, h: number, dpr: number) { aspect = w / h; cssWidth = w; stage.size(Math.round(w * dpr), Math.round(h * dpr)); view = mode === "solve" ? solveView() : wholeView(p, aspect); now(); },
    /** Prints new words on the back. */
    back(c: HTMLCanvasElement) { set.back(c); show(); },
    zoom(closer: boolean) { if (mode !== "solve") return; const a = view; zoom = closer ? CLOSER : 1; look = cursor >= 0 ? center(cursor) : closer ? look : [0, 0]; const b = solveView(); void animate(0.35, (k) => { view = between(a, b, ease(k)); }); },
    begin, flip, get mode() { return mode; },
    down(x: number, y: number, touch: boolean) { if (mode !== "solve" || held >= 0 || panning) return false; const i = pick(x, y, touch); cursor = -1; finger = touch; if (i < 0) { show(); if (zoom === 1) return false; panning = true; last = [x, y]; return true; } last = stage.under(view, x, y, THICK); take(i); return true; },
    drag(x: number, y: number) {
      if (panning) { const a = stage.under(view, last[0], last[1], THICK), b = stage.under(view, x, y, THICK); look = [look[0] + a[0] - b[0], look[1] + a[1] - b[1]]; view = solveView(); last = [x, y]; return show(); }
      if (held < 0) return; const at = stage.under(view, x, y, THICK); shift(at[0] - last[0], at[1] - last[1]); last = at; hand = [x, y]; if (!edging) edge();
    },
    up() { panning = false; letGo(); },
    hover: (x: number, y: number) => mode === "solve" && pick(x, y, false) >= 0,
    /** Arrow keys go from piece to piece; Space or Enter picks one up, arrows move it, Space or Enter places it. */
    key(name: string, far: boolean): boolean {
      if (mode !== "solve") return false;
      const way = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, [number, number]>)[name];
      if (way && held >= 0) { shift(way[0] * (far ? 1 : 0.2), way[1] * (far ? 1 : 0.2)); follow(held); show(); return true; }
      finger = false;
      if (way) {
        if (cursor < 0) cursor = p.pieces.map((_, i) => i).sort((a, b) => center(a)[0] - center(a)[1] - center(b)[0] + center(b)[1])[0];
        else { const [x, y] = center(cursor); let best = Infinity, to = cursor; for (let i = 0; i < p.count; i++) { const [u, v] = center(i), along = (u - x) * way[0] + (v - y) * way[1], off = Math.abs((u - x) * way[1]) + Math.abs((v - y) * way[0]); if (i !== cursor && along > 0.25 && along + off * 2 < best) { best = along + off * 2; to = i; } } cursor = to; }
        const { col, row } = p.pieces[cursor], n = groupOf(play, cursor).length; on.say(`Piece ${row * p.cols + col + 1}${n > 1 ? `, joined with ${n - 1} more` : ""}.`); follow(cursor); show(); return true;
      }
      if (name === " " || name === "Enter") { if (held >= 0) letGo(); else if (cursor >= 0) { take(cursor); on.say("Picked up. Move it with the arrow keys, Shift for bigger steps."); } else return false; return true; }
      if (name === "Escape" && held >= 0) { letGo(); return true; }
      return false;
    },
    close() { gone = true; cancelAnimationFrame(raf); cancelAnimationFrame(due); cancelAnimationFrame(edging); clearTimeout(rest); set.remove(); },
  };
}
export type Board = ReturnType<typeof openBoard>;
