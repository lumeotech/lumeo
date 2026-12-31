import { CRUMB, halve, pieces, step, whole, wipe, type Body, type Plan } from "../../lib/heal.ts";
import type { Actor } from "./stage.ts";

/** The most logos the stage has room for. */
export const ROOM = 8;
const DRIFT = 0.75, FALL = 0.8, SLICE = 0.24;
type Piece = { body: Body; x: number; y: number; size: number; fx: number; fy: number; fs: number; since: number };
type Cut = { body: Body; line: [number, number, number, number]; from: number };
const ease = (v: number) => { const k = Math.min(1, Math.max(0, v)); return 1 - (1 - k) ** 3; };

/**
 * The stage as a place: which bodies are on it, where they drift to so that each has room for a whole logo, and what a brush
 * or a cut takes away. It moves bodies as wholes and never tells a cell anything; the cells go by lib/heal alone.
 */
export function dishOf(plan: Plan, w: number, h: number, foot = 0, head = 0) {
  let list: Piece[] = [], falling: { piece: Piece; until: number }[] = [], cuts: Cut[] = [], now = 0, due = 0, wide = w, high = h, turn = 0;
  let long = 0, tall = 0;
  for (let k = 0; k < plan.mid.length; k += 2) { long = Math.max(long, Math.abs(plan.mid[k])); tall = Math.max(tall, Math.abs(plan.mid[k + 1])); }
  long *= 2; tall *= 2;

  const at = (p: Piece) => { const k = ease((now - p.since) / DRIFT); return { x: p.fx + (p.x - p.fx) * k, y: p.fy + (p.y - p.fy) * k, size: p.fs + (p.size - p.fs) * k }; };
  /** The grid that lets every logo be as large as it can. */
  function spread(jump = false) {
    const n = list.length, room = high - foot - head, pad = Math.min(wide, high) * 0.05; let best = { size: 0, cols: 1 };
    for (let cols = 1; cols <= n; cols++) { const rows = Math.ceil(n / cols), size = Math.min(((wide - pad) / cols - pad) / long, ((room - pad) / rows - pad) / tall); if (size > best.size) best = { size, cols }; }
    const rows = Math.ceil(n / best.cols);
    list.forEach((p, i) => {
      const r = Math.floor(i / best.cols), inRow = r === rows - 1 ? n - r * best.cols : best.cols, a = at(p);
      const x = wide / 2 + ((i % best.cols) - (inRow - 1) / 2) * ((wide - pad) / best.cols), y = head + room / 2 + (r - (rows - 1) / 2) * ((room - pad) / rows);
      Object.assign(p, { fx: jump ? x : a.x, fy: jump ? y : a.y, fs: jump ? best.size : a.size, x, y, size: best.size, since: jump ? now - 9 : now });
    });
  }
  function drop(p: Piece) { for (const i of plan.places) if (p.body.cells[i]) { p.body.cells[i] = 0; p.body.died[i] = now; } p.body.live = 0; p.body.rev++; p.body.awake = false; const a = at(p); falling.push({ piece: { ...p, ...a, fx: a.x, fy: a.y, fs: a.size }, until: now + FALL }); }
  /** What has come apart drifts apart. */
  function part() {
    let changed = false;
    list = list.flatMap((p) => {
      const all = pieces(p.body, plan.W);
      if (all.length < 2) { if (!p.body.live) { changed = true; falling.push({ piece: p, until: now + FALL }); return []; } return [p]; }
      changed = true;
      // What was just cut away still flies off with the largest piece.
      const [first] = all; first.died.set(p.body.died); first.rev = p.body.rev + 1;
      return all.map((body, k) => { const a = at(p); return { body, ...a, fx: a.x, fy: a.y, fs: a.size, since: k ? now : p.since }; });
    });
    const sizes = list.map((p) => p.body.live).sort((a, b) => b - a), least = Math.max(Math.min(CRUMB, sizes[0] ?? 0), sizes[ROOM - 1] ?? 0);
    let left = ROOM;
    list = list.filter((p) => { if (p.body.live >= least && left-- > 0) return true; drop(p); return false; });
    if (changed && list.length) spread();
  }
  const restart = () => { list = [{ body: whole(plan), x: 0, y: 0, size: 1, fx: 0, fy: 0, fs: 1, since: -9 }]; falling = []; cuts = []; turn = 0; spread(true); };
  restart();
  return {
    restart, part,
    fit(nw: number, nh: number) { wide = nw; high = nh; spread(true); },
    get count() { return list.length; },
    get cells() { return list.reduce((n, p) => n + p.body.live, 0); },
    get whole() { return list.filter((p) => p.body.live === plan.places.length).length; },
    get moving() { return cuts.length > 0 || falling.length > 0 || list.some((p) => p.body.awake || now - p.since < DRIFT + 0.1); },
    /** A brush of `r` pixels from one point of the stage to the next. */
    brush(x0: number, y0: number, x1: number, y1: number, r: number) {
      let gone = 0;
      for (const p of list) { const a = at(p); gone += wipe(p.body, plan, (x0 - a.x) / a.size, (y0 - a.y) / a.size, (x1 - a.x) / a.size, (y1 - a.y) / a.size, Math.max(0.8 * plan.pitch, r / a.size), now); }
      return gone;
    },
    /** Cuts through the middle, one body or all of them; each time along another line. */
    slash(all = false) {
      if (cuts.length) return;
      const free = ROOM - list.length, targets = [...list].sort((a, b) => b.body.live - a.body.live).slice(0, all ? free : Math.min(1, free));
      for (const p of targets) { const line = halve(p.body, plan, turn); if (line) cuts.push({ body: p.body, line, from: now }); }
      turn++;
    },
    /** The blades on the stage right now, each from where it started to where it is. */
    blades() { return cuts.map((c) => { const p = list.find((q) => q.body === c.body)!, a = at(p), k = Math.min(1, (now - c.from) / SLICE), [x0, y0, x1, y1] = c.line, on = (t: number): [number, number] => [a.x + (x0 + (x1 - x0) * t) * a.size, a.y + (y0 + (y1 - y0) * t) * a.size]; return [on(Math.max(0, k - 0.55)), on(k)]; }); },
    /** Moves time on. `pace` is how many steps a second the cells take; nothing grows while `held`. */
    tick(dt: number, pace: number, held: boolean) {
      now += dt;
      falling = falling.filter((f) => f.until > now);
      for (const c of cuts) { const k0 = Math.min(1, Math.max(0, (now - dt - c.from) / SLICE)), k1 = Math.min(1, (now - c.from) / SLICE), [a, b, x, y] = c.line; wipe(c.body, plan, a + (x - a) * k0, b + (y - b) * k0, a + (x - a) * k1, b + (y - b) * k1, 0.8 * plan.pitch, now); }
      if (cuts.length && now - cuts[0].from >= SLICE) { cuts = []; part(); }
      if (held || cuts.length) { due = 0; return; }
      // A slow frame gets fewer steps, not a longer frame.
      due = Math.min(due + dt * pace, 6);
      for (; due >= 1; due--) list.forEach((p, i) => { if (p.body.awake && now - p.since > (list.length > 1 ? 0.3 : 0)) step(p.body, plan, now, i); });
    },
    /** Straight to the end, for people who asked for less motion. */
    settle() { now += 1; for (const c of cuts) wipe(c.body, plan, ...c.line, 0.8 * plan.pitch, now - 9); if (cuts.length) { cuts = []; part(); } falling = []; for (const p of list) { for (let i = 0; i < 4000 && p.body.awake; i++) step(p.body, plan, now - 9, i); } spread(true); },
    actors(): Actor[] { return [...falling.map((f) => f.piece), ...list].map((p) => ({ body: p.body, turn: 0, ...at(p) })); },
    get now() { return now; },
  };
}
export type Dish = ReturnType<typeof dishOf>;
