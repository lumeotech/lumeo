import type paper from "paper";
import core from "paper/dist/paper-core.js"; // the drawing part only, without its script loader

/**
 * Outline work for the letters: joining and cutting shapes (paper.js), then the finish that gives a font its hand:
 * soft corners, ink traps, notched or slanted stroke ends. Units are font units, y up.
 */

export type Item = paper.PathItem;
type XY = [number, number];
export type Finish = {
  /** Radius of outer corners; inner corners take `inner` of it. */
  round: number; inner: number;
  /** Depth of the slit in inner corners. */
  trap: number;
  /** Depth of the V in the middle of a stroke end, or of its slant. `end` is the longest edge that counts as an end. */
  notch: number; blade: number; end: number;
};

const scope = new (core as unknown as typeof paper).PaperScope();
scope.setup(new scope.Size(1, 1));
scope.settings.insertItems = false;
const quiet = { insert: false };

const pt = (x: number, y: number) => new scope.Point(x, y);
export const join = (...items: Item[]): Item => items.reduce((a, b) => a.unite(b, quiet));
export const cut = (a: Item, ...rest: Item[]): Item => rest.reduce((x, y) => x.subtract(y, quiet), a);
export const meet = (a: Item, b: Item): Item => a.intersect(b, quiet);
export const poly = (...p: XY[]): Item => new scope.Path({ segments: p, closed: true, insert: false });
export const rect = (x0: number, y0: number, x1: number, y1: number) => poly([x0, y0], [x1, y0], [x1, y1], [x0, y1]);

const copy = (i: Item, f: (c: Item) => void): Item => { const c = i.clone({ insert: false, deep: true }) as Item; f(c); return c; };
export const flipX = (i: Item, w: number) => copy(i, (c) => c.scale(-1, 1, pt(w / 2, 0)));
export const rotate = (i: Item, deg: number, x: number, y: number) => copy(i, (c) => c.rotate(deg, pt(x, y)));
export const turn = (i: Item, w: number, h: number) => rotate(i, 180, w / 2, h / 2);
export const shift = (i: Item, x: number, y: number) => copy(i, (c) => c.translate(pt(x, y)));
export const slant = (i: Item, k: number) => copy(i, (c) => c.transform(new scope.Matrix(1, 0, k, 1, 0, 0)));

/** A path written as moves: `to` is a line, `arc` a quarter turn whose tangents meet at a corner (handles k of the way there). */
export class Pen {
  private readonly path = new scope.Path({ insert: false });
  private readonly k: number;
  private readonly straight: boolean;
  constructor(k: number, straight = false) { this.k = k; this.straight = straight; }
  to(x: number, y: number) { this.path.add(new scope.Segment(pt(x, y))); return this; }
  arc(cx: number, cy: number, x: number, y: number, k = this.k) {
    if (this.straight) return this.to(x, y);
    const last = this.path.lastSegment, c = pt(cx, cy), end = pt(x, y);
    last.handleOut = c.subtract(last.point).multiply(k);
    this.path.add(new scope.Segment(end, c.subtract(end).multiply(k)));
    return this;
  }
  /** Goes straight to where the turn at (x, y) starts, then turns. */
  corner(x: number, y: number, from: XY, to: XY) { return this.to(x + from[0], y + from[1]).arc(x, y, x + to[0], y + to[1]); }
  close(): Item { this.path.closePath(); return this.path; }
}

const pathsOf = (i: Item): paper.Path[] => (i instanceof scope.CompoundPath ? (i.children as paper.Path[]).slice() : [i as paper.Path]).filter((p) => p.segments.length > 2 || p.hasHandles());

/** Leaves out the slivers a cut makes: pieces lower than `least`. */
export function whole(i: Item, least: number): Item {
  const kept = pathsOf(i).filter((p) => p.bounds.height > least);
  return new scope.CompoundPath({ children: kept, insert: false });
}

/** Drops the crumbs a union leaves: points on top of each other and points on a straight line. */
function tidy(p: paper.Path) {
  for (let i = p.segments.length - 1; i >= 0 && p.segments.length > 3; i--) {
    const s = p.segments[i], a = s.previous, b = s.next;
    if (s.point.getDistance(a.point) < 1.2) { a.handleOut = s.handleOut; s.remove(); continue; }
    if (!s.curve.isStraight() || !a.curve.isStraight()) continue;
    const u = s.point.subtract(a.point), v = b.point.subtract(s.point);
    if (Math.abs(u.cross(v)) / (u.length * v.length || 1) < 0.004 && u.dot(v) > 0) s.remove();
  }
}

/** Outer contours counter-clockwise, holes clockwise, as the CFF format wants (area is positive counter-clockwise, y up). */
function wind(paths: paper.Path[]) {
  for (const p of paths) {
    const inside = paths.filter((q) => q !== p && Math.abs(q.area) > Math.abs(p.area) && q.contains(p.getPointAt(0))).length;
    if (p.area > 0 !== (inside % 2 === 0)) p.reverse();
  }
}

/** Ink fills corners sharper than a right angle, so those are the ones that get a trap. */
const ACUTE = 1.95;

type Corner = { p: paper.Point; before: number; after: number; turn: number };
/** The corners of a path, by segment; null where it runs smoothly. A positive turn is an outer corner of the ink. */
function corners(p: paper.Path): (Corner | null)[] {
  return p.segments.map((s) => {
    const a = s.previous.curve, b = s.curve, tin = a.getTangentAtTime(1), tout = b.getTangentAtTime(0), t = Math.atan2(tin.cross(tout), tin.dot(tout));
    return Math.abs(t) < 0.24 ? null : { p: s.point, before: a.length, after: b.length, turn: t };
  });
}

/** Notched or slanted stroke ends. An end is a straight edge about as long as a stroke is wide, between two outer corners. */
function ends(p: paper.Path, f: Finish) {
  if (Math.max(p.bounds.width, p.bounds.height) < f.end) return; // a dot has no stroke ends
  const all = corners(p), notches: [number, paper.Point][] = [], slants: [number, paper.Point][] = [];
  p.curves.forEach((c, i) => {
    const j = (i + 1) % all.length, a = all[i], b = all[j];
    if (!a || !b || a.turn < 1 || b.turn < 1 || !c.isStraight() || c.length > f.end || c.length < f.end * 0.3 || Math.min(a.before, b.after) < f.end * 0.5) return;
    const dir = b.p.subtract(a.p), into = pt(-dir.y, dir.x).normalize(), level = Math.abs(dir.y) < 1;
    if (f.notch && (level || Math.abs(dir.x) < 1)) notches.push([i, a.p.add(dir.divide(2)).add(into.multiply(Math.min(f.notch, c.length * 0.42)))]);
    // Only ends that look up are slanted, so a line of text still stands flat on its baseline.
    if (f.blade && level && dir.x < 0) slants.push([j, into.multiply(Math.min(f.blade, c.length * 0.5))]);
  });
  for (const [i, d] of slants) p.segments[i].point = p.segments[i].point.add(d);
  for (const [i, q] of notches.reverse()) p.insert(i + 1, new scope.Segment(q));
}

/** Where a round cap leaves the two sides of a stroke end (curve i): distances back from its corners, or null when it is no such end. */
function cap(p: paper.Path, i: number, f: Finish): [number, number] | null {
  const n = p.curves.length, a = p.curves[(i + n - 1) % n], c = p.curves[i], b = p.curves[(i + 1) % n];
  if (!c.isStraight() || c.length > f.end * 1.5) return null;
  let da = c.length / 2, db = da;
  for (let k = 0; k < 60; k++) {
    da = Math.min(Math.max(da, 1), a.length * 0.8); db = Math.min(Math.max(db, 1), b.length * 0.8);
    const pa = a.getPointAt(a.length - da), pb = b.getPointAt(db), ta = a.getTangentAt(a.length - da), tb = b.getTangentAt(db), u = ta.subtract(tb);
    if (ta.dot(tb) > (a.isStraight() && b.isStraight() ? -0.97 : -0.5)) return null;
    const dir = u.normalize(), chord = pb.subtract(pa), r = chord.length / 2, lead = chord.dot(dir) / 2;
    // The round end must touch the line the stroke was cut on.
    const nrm = c.point2.subtract(c.point1).normalize().rotate(-90, pt(0, 0)), out = c.point1.subtract(pa.add(pb).divide(2)).dot(nrm) - r, on = Math.max(0.5, dir.dot(nrm));
    da -= (lead + out / on) * 0.7; db += (lead - out / on) * 0.7;
    if (Math.abs(lead) + Math.abs(out) < 0.05) return r > f.round * 1.2 ? null : [da, db];
  }
  return null;
}

/** Rebuilds a path with its stroke ends capped, its corners rounded (outer and inner) or slit (inner only). */
function shapeCorners(p: paper.Path, f: Finish): paper.Path {
  const all = corners(p), out = new scope.Path({ insert: false }), n = all.length;
  const caps = p.curves.map((_, i) => (f.round && (all[i]?.turn ?? 0) > 0.8 && (all[(i + 1) % n]?.turn ?? 0) > 0.8 ? cap(p, i, f) : null));
  // How far each corner reaches back along the edge before it and ahead along the edge after it.
  const reach = all.map((c, i): [number, number] => {
    if (!c) return [0, 0];
    if (caps[i]) return [caps[i]![0], 0];
    if (caps[(i + n - 1) % n]) return [0, caps[(i + n - 1) % n]![1]];
    const t = Math.abs(c.turn), inner = c.turn < 0;
    if (inner && f.trap) return t > ACUTE ? [0, 1].map(() => Math.min(f.trap * 0.42, c.before * 0.3, c.after * 0.3)) as [number, number] : [0, 0];
    const r = f.round * (inner ? f.inner : 1);
    if (r < 1) return [0, 0];
    const before = all[(i + n - 1) % n], after = all[(i + 1) % n], room = (len: number, other: number, busy: boolean) => (other ? len - other - 1 : len * (busy ? 0.5 : 0.7));
    const d = Math.min(r * Math.tan(Math.min(t, 2.6) / 2), room(c.before, caps[(i + n - 2) % n]?.[1] ?? 0, !!before), room(c.after, caps[(i + 1) % n]?.[0] ?? 0, !!after));
    return d > 0.5 ? [d, d] : [0, 0];
  });
  const add = (q: paper.Point, hin?: paper.Point, hout?: paper.Point) => {
    const last = out.lastSegment;
    if (last && last.point.getDistance(q) < 0.01) { if (hout) last.handleOut = hout; } else out.add(new scope.Segment(q, hin, hout));
  };
  p.curves.forEach((c, i) => {
    const j = (i + 1) % n, len = c.length, a = reach[i][1], b = reach[j][0];
    if (caps[i]) {
      const prev = p.curves[(i + n - 1) % n], next = p.curves[j], da = prev.length - caps[i]![0], pa = prev.getPointAt(da), pb = next.getPointAt(caps[i]![1]);
      const ta = prev.getTangentAt(da), tb = next.getTangentAt(caps[i]![1]), dir = ta.subtract(tb).normalize(), r = pa.getDistance(pb) / 2, side = pb.subtract(pa).normalize(), h = r * 0.5523;
      add(pa, undefined, ta.multiply(h));
      add(pa.add(pb).divide(2).add(dir.multiply(r)), side.multiply(-h), side.multiply(h));
      add(pb, tb.multiply(-h));
      return;
    }
    if (len - a - b > 0.02) {
      const v = c.getPart(a ? c.getTimeAt(a) : 0, b ? c.getTimeAt(len - b) : 1), line = c.isStraight();
      add(v.point1, undefined, line ? undefined : v.handle1);
      add(v.point2, line ? undefined : v.handle2);
    }
    const k = all[j];
    if (!k || !b || caps[j]) return;
    const next = p.curves[j], e = reach[j][1], end = c.getPointAt(len - b), q = next.getPointAt(e), tq = next.getTangentAt(e), te = c.getTangentAt(len - b);
    if (k.turn < 0 && f.trap) return add(k.p.add(te.subtract(tq).normalize().multiply(f.trap)));
    const th = Math.acos(Math.max(-1, Math.min(1, te.dot(tq)))), h = th > 0.02 ? ((4 / 3) * Math.tan(th / 4) * (end.getDistance(q) / 2)) / Math.sin(th / 2) : 0;
    add(end, undefined, te.multiply(h));
    add(q, tq.multiply(-h));
  });
  if (out.lastSegment.point.getDistance(out.firstSegment.point) < 0.01) { out.firstSegment.handleIn = out.lastSegment.handleIn; out.lastSegment.remove(); }
  out.closePath();
  return out;
}

export type Cmd = ["M", number, number] | ["L", number, number] | ["C", number, number, number, number, number, number];

/** The finished outline of a drawing, on whole units. */
export function finish(shape: Item, f: Finish): Cmd[] {
  let paths = pathsOf(shape);
  paths.forEach(tidy);
  wind(paths);
  if (f.notch || f.blade) paths.forEach((p) => ends(p, f));
  if (f.round || f.trap) paths = paths.map((p) => shapeCorners(p, f));
  const cmds: Cmd[] = [], r = Math.round;
  for (const p of paths) {
    if (Math.abs(p.area) < 30) continue;
    let x = r(p.firstSegment.point.x), y = r(p.firstSegment.point.y);
    const x0 = x, y0 = y, last = p.curves.length - 1;
    cmds.push(["M", x, y]);
    p.curves.forEach((c, i) => {
      const ex = i === last ? x0 : r(c.point2.x), ey = i === last ? y0 : r(c.point2.y);
      if (ex === x && ey === y) return;
      if (!c.isStraight()) cmds.push(["C", r(c.point1.x + c.handle1.x), r(c.point1.y + c.handle1.y), r(c.point2.x + c.handle2.x), r(c.point2.y + c.handle2.y), ex, ey]);
      else if (i !== last) cmds.push(["L", ex, ey]);
      x = ex; y = ey;
    });
  }
  return cmds;
}
