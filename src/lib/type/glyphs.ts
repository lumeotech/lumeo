import { cut, finish, flipX, join, meet, Pen, poly, rect, rotate, shift, slant, turn, whole, type Cmd, type Finish, type Item } from "./geometry.ts";
import type { TypeSpec } from "./spec.ts";

/**
 * The letters, drawn from the numbers in a TypeSpec. Nothing here is traced: every glyph is stems, bowls and
 * diagonals built from one set of measures, with the corrections a type designer makes by eye (round letters overshoot
 * the line, horizontals are lighter than stems, arches thin out where they leave the stem, stacked strokes share the
 * height they have).
 */

export const UPM = 1000, CAP = 700, DESC = -205;
/** Height of the line that Slice cuts through every letter. */
const SLICE = CAP * 0.265;

/** How far a corner reaches sideways and up. */
type Reach = [number, number];
type Turned = { tl?: boolean; tr?: boolean; br?: boolean; bl?: boolean };
const ALL: Turned = { tl: true, tr: true, br: true, bl: true };

function measures(s: TypeSpec) {
  const H = CAP, X = Math.round(H * s.xheight), A = Math.round(H * 1.055), curved = s.shape === "curve", o = curved ? 11 : 0;
  const V = s.weight, even = s.contrast < 0.3, thin = Math.max(20, V * (1 - s.contrast));
  const Vo = curved ? V * 1.05 : V, v = V * 0.94, vo = curved ? v * 1.05 : v;
  // Horizontals: lighter than the stems, and lighter again where several share one height.
  const bar = (height: number, share: number) => Math.min(thin * 0.88, height * share);
  const room = (w: number) => w * s.width * (1.08 - V / 1250);
  return { H, X, A, D: DESC, curved, o, thin: thin * (0.94 - 0.05 * s.contrast), even, V, Vo, v, vo, bar, room, k: 0.553 + 0.11 * s.square, hug: 1 - 0.52 * Math.max(0, (s.square - 0.15) / 0.85) };
}

export class Drawer {
  readonly m: ReturnType<typeof measures>;
  private readonly s: TypeSpec;
  private readonly f: Finish;
  private readonly shapes: Record<string, () => Item>;
  constructor(s: TypeSpec) {
    this.s = s;
    this.m = measures(s);
    const V = s.weight, has = (d: TypeSpec["detail"], k: number) => (s.detail === d ? V * k : 0);
    this.f = { round: s.soft * V * 0.52, inner: 0.3, trap: has("trap", 0.5 * (1 - s.contrast)), notch: has("notch", 0.24), blade: has("blade", 0.3), end: V * 1.35 };
    this.shapes = this.table();
  }

  // ---- parts ----
  private get slit() { return Math.max(14, this.s.weight * 0.15); }
  /** How far a corner reaches along each side of a w x h box. */
  private reach(w: number, h: number): Reach {
    if (this.m.curved) return [(w / 2) * this.m.hug, (h / 2) * this.m.hug];
    const c = Math.min(this.s.weight * 0.5 + 46 + 70 * (1 - this.s.square), h * 0.34, w / 2);
    return [c, c];
  }

  /** Where the inside of a straight-sided ring of height h turns, from its edge: the cleanest place to end its stroke. */
  private bend(w: number, h: number, tv: number, th: number) { return th + Math.max(0, this.reach(w, h)[0] - 0.586 * Math.max(tv, th)); }

  /** A box with its corners turned. `inset` is how far inside its outer twin it sits, so the stroke between keeps its weight. */
  private box(x0: number, y0: number, x1: number, y1: number, c: Turned, size: Reach, inset: [number, number, number?] = [0, 0]): Item {
    const cv = this.m.curved, w = x1 - x0, h = y1 - y0, least = cv ? 0.16 : 0, off = cv ? 1 : 0.586;
    const wide = c.tl === c.tr || c.bl === c.br ? w / 2 : w * 0.8, [il, ih, ir = il] = inset;
    let ry = Math.max(size[1] - off * ih, Math.min(h, w * 2) * least), [lx, rx] = [il, ir].map((d) => Math.max(size[0] - off * d, w * least));
    if (!cv) lx = rx = ry = Math.min(lx, rx, ry);
    lx = Math.min(lx, il === ir ? wide : w * 0.6); rx = Math.min(rx, il === ir ? wide : w * 0.6); ry = Math.min(ry, h / 2);
    if (lx + rx > w) { const k = w / (lx + rx); lx *= k; rx *= k; }
    const p = new Pen(this.m.k, !cv);
    if (c.bl) p.corner(x0, y0, [0, ry], [lx, 0]); else p.to(x0, y0);
    if (c.br) p.corner(x1, y0, [-rx, 0], [0, ry]); else p.to(x1, y0);
    if (c.tr) p.corner(x1, y1, [0, -ry], [-rx, 0]); else p.to(x1, y1);
    if (c.tl) p.corner(x0, y1, [lx, 0], [0, -ry]); else p.to(x0, y1);
    return p.close();
  }
  private ring(x0: number, y0: number, x1: number, y1: number, tv: number, th: number, c: Turned = ALL): Item {
    const size = this.reach(x1 - x0, y1 - y0);
    return cut(this.box(x0, y0, x1, y1, c, size), this.box(x0 + tv, y0 + th, x1 - tv, y1 - th, c, size, [tv, th]));
  }
  /** A straight stroke cut level at both ends. x is its left edge at the bottom and at the top. */
  private diag(xb: number, y0: number, xt: number, y1: number, wide: number): Item { return poly([xb, y0], [xb + wide, y0], [xt + wide, y1], [xt, y1]); }
  /** The level width of a stroke of thickness t that leans dx over dy. */
  private level(t: number, dx: number, dy: number) { return (t * Math.hypot(dx, dy)) / Math.abs(dy); }

  /**
   * Ends the stroke of a round letter in one quarter of its bowl: `at` is the middle of the bowl, `half` its half size to
   * the middle of the stroke, `to` where the opening stops on the other side of the middle. Level ends stop at height y;
   * ends across the stroke stop `deg` degrees up the curve.
   */
  private stop(i: Item, at: [number, number], half: [number, number], sx: 1 | -1, sy: 1 | -1, y: number, deg: number, to = at[1]): Item {
    const [x, y0] = at, far = 3000 * sx, rest = Math.abs(to - y0) > 1 ? rect(x, y0 + sy, x + far, to) : null;
    let gone: Item;
    if (this.s.ends === "flat" || !this.m.curved) gone = rect(x + half[0] * 0.12 * sx, y0 - sy, x + far, y);
    else {
      const f = (deg * Math.PI) / 180, c = Math.cos(f), s = Math.sin(f), px = x + half[0] * c * sx, py = y0 + half[1] * s * sy, l = Math.hypot(c / half[0], s / half[1]);
      const nx = (c / half[0] / l) * sx, ny = (s / half[1] / l) * sy, tx = Math.abs(ny) * sx * 2000, ty = -Math.abs(nx) * sy * 2000, r = 260;
      gone = meet(poly([px - nx * r, py - ny * r], [px + nx * r, py + ny * r], [px + nx * r + tx, py + ny * r + ty], [px - nx * r + tx, py - ny * r + ty]), rect(x, y0 - sy, x + far, y0 + 3000 * sy));
    }
    return rest ? cut(i, gone, rest) : cut(i, gone);
  }

  /** The bowl that hangs on a stem whose right edge is at v: b d p q g whole, n h m r without its bottom. */
  private bowl(v: number, w: number, y0: number, y1: number, tv: number, th: number, bottom = true, leave = (y1 - y0) * 0.3, level = false): Item {
    const { curved, k, hug } = this.m, h = y1 - y0;
    if (!curved) {
      const size = this.reach(w, h), c = { tr: true, br: bottom }, down = bottom ? y0 : y0 - 400;
      return meet(cut(this.box(v * 0.3, down, w, y1, c, size), this.box(v, down + th, w - tv, y1 - th, c, size, [tv, th])), rect(0, y0, w, y1));
    }
    const xs = v * (0.42 + 0.3 * this.s.soft), xt = v + (w - v) * 0.52, xi = v + (w - tv - v) * 0.53, tight = 0.4 + 0.6 * hug;
    const rx = (w - xt) * tight, ry = (h / 2) * hug, ix = (w - tv - xi) * tight, iy = Math.max(ry - th, h * 0.1);
    const lx = xt - xs, ly = h * 0.44, jx = xi - v, jy = Math.min(h * 0.3, h / 2 - th), jt = Math.min(leave, h / 2 - th);
    const outer = new Pen(k), inner = new Pen(k), wi = w - tv, t0 = y0 + th, t1 = y1 - th;
    if (bottom) { outer.to(xs, y0 + ly).arc(xs, y0, xs + lx, y0).to(w - rx, y0).arc(w, y0, w, y0 + ry); inner.to(v, t0 + jy).arc(v, t0, v + jx, t0).to(wi - ix, t0).arc(wi, t0, wi, t0 + iy); }
    else { outer.to(xs, y0).to(w, y0); inner.to(v, y0 - 50).to(wi, y0 - 50); }
    outer.to(w, y1 - ry).arc(w, y1, w - rx, y1);
    inner.to(wi, t1 - iy).arc(wi, t1, wi - ix, t1);
    if (level) { outer.to(xs, y1); inner.to(v, t1); }
    else { outer.to(xs + lx, y1).arc(xs, y1, xs, y1 - ly); inner.to(v + jx, t1).arc(v, t1, v, t1 - jt); }
    return cut(outer.close(), inner.close());
  }

  /** The S: two bowls of one stroke, and a spine that carries the weight between them. lo and hi are its two ends. */
  private ess(w: number, H: number, tv: number, th: number, spine: number, lo: number, hi: number): Item {
    if (!this.m.curved || this.s.square > 0.6) {
      const y = H * 0.515, h = Math.min(th, spine), y0 = y - h / 2, y1 = y + h / 2;
      if (!this.m.curved) { hi = H - this.bend(w, H - y0, tv, h); lo = this.bend(w, y1, tv, h); }
      const up = cut(this.ring(0, y0, w, H + this.m.o, tv, h, { tl: true, tr: true, bl: true }), rect(w - tv - 1, y1, w + 9, hi), rect(w * 0.6, y - h, w + 9, y1));
      const down = cut(this.ring(0, -this.m.o, w, y1, tv, h, { tr: true, br: true, bl: true }), rect(-9, lo, tv + 1, y0), rect(-9, y0, w * 0.4, y + h));
      return join(up, down, rect(w * 0.34, y0, w * 0.66, y1));
    }
    const o = this.m.o, k = this.m.k + 0.02, x0 = w * 0.03, xr = w * 0.965, cx = w * 0.5, yU = H * 0.735, yL = H * 0.262, cy = H * 0.505;
    // the spine slopes through the middle, flatter as the stroke gets heavier
    const slope = -(0.4 - Math.min(0.17, (spine / H) * 0.55)) * Math.min(1.25, (H / w) * 0.78), n = Math.hypot(1, slope), dx = ((-slope / n) * spine) / 2, dy = spine / n / 2;
    const low = (x: number) => cy - dy + slope * (x - cx + dx), high = (x: number) => cy + dy + slope * (x - cx - dx);
    const p = new Pen(k).to(xr, yU).arc(xr, H + o, cx, H + o).arc(x0, H + o, x0, yU);
    p.arc(x0, low(x0), cx - dx, cy - dy, 0.62).arc(w - tv, low(w - tv), w - tv, yL, 0.62).arc(w - tv, th - o, cx, th - o).arc(tv, th - o, tv, yL);
    p.to(0, yL).arc(0, -o, cx, -o).arc(w, -o, w, yL).arc(w, high(w), cx + dx, cy + dy, 0.62).arc(x0 + tv, high(x0 + tv), x0 + tv, yU, 0.62);
    const s = p.arc(x0 + tv, H + o - th, cx, H + o - th).arc(xr - tv, H + o - th, xr - tv, yU).close();
    const half = [w * 0.465 - tv / 2, H - yU - th / 2] as [number, number];
    return this.stop(this.stop(s, [cx, yU], half, 1, 1, hi, 30), [cx, yL], half, -1, -1, lo, 30);
  }

  private dot(x: number, y: number, d: number): Item {
    if (this.s.dots === "square" || !this.m.curved) return rect(x - d / 2, y - d / 2, x + d / 2, y + d / 2);
    const r = d * 0.54;
    return new Pen(0.5523).to(x + r, y).arc(x + r, y + r, x, y + r).arc(x - r, y + r, x - r, y).arc(x - r, y - r, x, y - r).arc(x + r, y - r, x + r, y).close();
  }

  /** A V and the hull it fills: `ta` is the thickness of its left stroke, `tb` of its right one, c the middle of its point. */
  private vee(w: number, h: number, ta: number, tb: number, c = w / 2) {
    const wa = this.level(ta, c - ta * 0.6, h), wb = this.level(tb, w - c - tb * 0.6, h), tip = Math.max(wa, wb) * (this.m.even ? 1.04 : 1);
    return { ink: join(this.diag(c - tip / 2, 0, 0, h, wa), this.diag(c + tip / 2 - wb, 0, w - wb, h, wb)), hull: poly([c - tip / 2, 0], [c + tip / 2, 0], [w, h], [0, h]), wa, wb, tip };
  }

  // ---- characters ----
  private table(): Record<string, () => Item> {
    const m = this.m, { H, X, A, D, o, V, Vo, v, vo, thin, bar, room, even } = m, mid = (a: number, b: number): [number, number] => [a, b];
    const stem = (x: number, t = V, y0 = 0, y1 = H) => rect(x, y0, x + t, y1);
    const h2 = bar(H, 0.24), h3 = bar(H, 0.185), x2 = bar(X, 0.26), x3 = bar(X, 0.192), sq = this.s.square;
    const O = room(430 + 40 * (1 - sq)) + 2 * Vo, wH = room(330) + 2 * V, wE = room(262) + V, wn = room(238) + 2 * v, wo = room(268) + 2 * vo;
    const dg = V * 0.97, dt = thin;
    const G: Record<string, () => Item> = {}, lean = even ? 0 : 1;

    // round capitals
    G.O = () => this.ring(0, -o, O, H + o, Vo, h2);
    G.Q = () => { const t = Math.max(thin, V * 0.84), wd = this.level(t, 190, 230), x = O - wd * 0.8, size = this.reach(O, H + 2 * o); return cut(join(this.box(0, -o, O, H + o, ALL, size), this.diag(x, -H * 0.1, x - 230, H * 0.3, wd)), this.box(Vo, h2 - o, O - Vo, H + o - h2, ALL, size, [Vo, h2])); };
    G.C = () => { const w = O * 0.955, half = mid((w - Vo) / 2, (H - h2) / 2), at = mid(w / 2, H / 2), e = m.curved ? H * 0.315 : this.bend(w, H, Vo, h2); return this.stop(this.stop(this.ring(0, -o, w, H + o, Vo, h2), at, half, 1, 1, H - e, 38), at, half, 1, -1, e, 38); };
    G.G = () => {
      const w = O * 0.98, top = H * 0.5 + (m.curved ? 0 : h3 * 0.15), open = this.stop(this.ring(0, -o, w, H + o, Vo, h2), [w / 2, top + 1], [(w - Vo) / 2, H - top - h2 / 2], 1, 1, m.curved ? H * 0.7 : H - this.bend(w, H, Vo, h2), 38);
      return join(open, rect(w * 0.54, top - h3, w - Vo * 0.6, top));
    };
    G.S = () => this.ess(room(372) + V * 1.25, H, Vo * 0.97, h3 * (even ? 1.04 : 1), even ? Math.min(V * 1.02, H * 0.215) : V * 1.04, H * 0.275, H * 0.725);
    G.D = () => { const w = O * 0.955, size = this.reach(O, H), c = { tr: true, br: true }; return cut(this.box(0, 0, w, H, c, size), this.box(V, h2, w - Vo, H - h2, c, size, [Vo, h2])); };
    G.U = () => { const size = this.reach(wH, H * 0.86), c = { bl: true, br: true }, r = thin * 1.06; return cut(this.box(0, -o, wH, H, c, size), this.box(V, h2 - o, wH - r, H * 2, c, size, [V, h2, r])); };
    G.J = () => { const w = room(232) + V * 1.5, size = this.reach(w, H * 0.72), c = { bl: true, br: true }, y = size[1]; return this.stop(cut(this.box(0, -o, w, H, c, size), this.box(V * 0.96, h2 - o, w - V, H * 2, c, size, [V, h2])), [w * 0.5, m.curved ? y : H * 0.6], [(w - V) / 2, y - h2 / 2], -1, -1, m.curved ? H * 0.3 : this.bend(w, H * 0.72, V, h2), 14, H * 3); };
    const lobe = (w: number, y0: number, y1: number, t: number, tv: number) => { const size = this.reach(w * 1.1, y1 - y0), c = { tr: true, br: true }; return cut(this.box(0, y0, w, y1, c, size), this.box(V, y0 + t, w - tv, y1 - t, c, size, [tv, t])); };
    G.P = () => join(lobe(room(300) + V * 1.8, H * 0.4 - h3 * 0.25, H, h3 * 1.04, Vo), stem(0));
    G.B = () => { const w = room(304) + V * 1.86, y = H * 0.525; return join(lobe(w, 0, y + h3 / 2, h3, Vo * 0.99), lobe(w * 0.945, y - h3 / 2, H, h3, Vo * 0.95)); };
    G.R = () => {
      const w = room(302) + V * 1.82, y0 = H * 0.42 - h3 * 0.25, t = h3 * 1.04, wd = this.level(V * 0.97, w * 0.34, y0), x0 = w * 1.035 - wd, up = 1.55, size = this.reach(w * 1.1, H - y0);
      const leg = cut(this.diag(x0, 0, x0 + (w * 0.86 - wd * 1.12 - x0) * up, y0 * up, wd), this.box(V, y0 + t, w - Vo, H - t, { tr: true, br: true }, size, [Vo, t]));
      return join(lobe(w, y0, H, t, Vo), stem(0), leg);
    };
    // straight capitals
    G.I = () => stem(0);
    G.H = () => join(stem(0), stem(wH - V), rect(V / 2, H * 0.515 - h2 / 2, wH - V / 2, H * 0.515 + h2 / 2));
    G.E = () => join(stem(0), rect(V / 2, 0, wE * 1.02, h3), rect(V / 2, H * 0.515 - h3 / 2, wE * 0.93, H * 0.515 + h3 / 2), rect(V / 2, H - h3, wE, H));
    G.F = () => join(stem(0), rect(V / 2, H * 0.475 - h3 / 2, wE * 0.9, H * 0.475 + h3 / 2), rect(V / 2, H - h3, wE * 0.985, H));
    G.L = () => join(stem(0), rect(V / 2, 0, wE * 0.965, h2));
    G.T = () => { const w = room(400) + V * 1.12; return join(rect(0, H - h2, w, H), stem((w - V) / 2)); };
    G.V = () => this.vee(room(415) + V * 1.62, H, dg, dt).ink;
    G.A = () => { const w = room(415) + V * 1.66, q = this.vee(w, H, dg, dt); return join(turn(q.ink, w, H), meet(rect(0, H * 0.215, w, H * 0.215 + h3 * 0.98), turn(q.hull, w, H))); };
    G.W = () => { const hw = room(292) + V * 1.36, q = this.vee(hw, H, dg * 0.93, dt * 0.93, hw * 0.51); return join(q.ink, shift(q.ink, hw - (even ? Math.min(q.wa, q.wb) * 0.98 : q.wb), 0)); };
    G.M = () => {
      const w = room(420) + V * 2.12, s = thin, S = V * (0.95 + 0.05 * this.s.contrast), c = (w + s - S) / 2, wa = Math.max(s, this.level(dg * 0.95, c - S * 0.7, H)), wb = Math.max(s, this.level(dt * 0.95, c - S * 0.7, H)), tip = Math.max(wa, wb);
      return join(stem(0, s), stem(w - S, S), this.diag(c - tip / 2, 0, 0, H, wa), this.diag(c + tip / 2 - wb, 0, w - wb, H, wb));
    };
    G.N = () => { const w = wH * 1.02, s = thin, wd = this.level(dg, w * 0.5, H); return join(stem(0, s), stem(w - s, s), this.diag(w - wd, 0, 0, H, wd)); };
    const cross = (w: number, h: number, a: number, b: number) => { const wa = this.level(a, w * 0.62, h), wb = this.level(b, w * 0.62, h), i = w * 0.02; return join(this.diag(w - wa, 0, i, h, wa), this.diag(0, 0, w - wb - i, h, wb)); };
    G.X = () => cross(room(395) + V * 1.55, H, dg, dt);
    G.Y = () => {
      const w = room(395) + V * 1.55, y = H * 0.39, l = (w - V) / 2, r = l + V, wa = this.level(dg, l, H - y), wb = this.level(dt, l, H - y);
      return join(stem(l, V, 0, y), meet(join(this.diag(l, y, 0, H, wa), this.diag(r - wb, y, w - wb, H, wb)), poly([l, y], [r, y], [w, H], [0, H])));
    };
    G.Z = () => { const w = room(330) + V * 1.35, wd = this.level(dg, w * 0.6, H); return join(rect(w * 0.03, H - h2, w * 0.985, H), rect(0, 0, w, h2), this.diag(0, 0, w * 0.985 - wd, H, wd)); };
    /** The arm and leg of K and k: the arm's lower edge leaves the stem at `low`, and the leg leaves the arm. */
    const limbs = (w: number, t: number, top: number, arm: number, leg: number, low: number) => {
      const wa = this.level(arm, w * 0.95 - t, top - low), k = (w * 0.975 - t) / (top - low), left = (y: number) => t - wa + k * (y - low), yk = low + (top - low) * 0.36, wl = this.level(leg, w - left(yk) - wa, yk);
      const up = 1.5, x1 = left(yk) + wa - wl, x0 = w - wl;
      return join(meet(this.diag(left(low), low, left(top), top, wa), rect(t / 2, 0, w * 2, top)), meet(this.diag(x0, 0, x0 + (x1 - x0) * up, yk * up, wl), poly([left(0), 0], [w * 2, 0], [w * 2, top], [left(top), top])));
    };
    G.K = () => join(stem(0), limbs(room(335) + V * 1.85, V, H, dt, dg, this.s.detail === "slice" ? SLICE + this.slit / 2 : H * 0.24));

    // round lowercase
    G.o = () => this.ring(0, -o, wo, X + o, vo, x2);
    G.c = () => { const w = wo * 0.93, half = mid((w - vo) / 2, (X - x2) / 2), at = mid(w / 2, X / 2); return this.stop(this.stop(this.ring(0, -o, w, X + o, vo, x2), at, half, 1, 1, X * 0.675, 38), at, half, 1, -1, X * 0.325, 38); };
    G.e = () => {
      const w = wo * 0.985, y = X * 0.5 - x3 * 0.62, body = this.ring(0, -o, w, X + o, vo, x3 * 1.03);
      return join(this.stop(body, [w / 2, y - 1], [(w - vo) / 2, y - x3 / 2], 1, -1, Math.min(Math.max(X * 0.27, x3 * 1.1), y - X * 0.09), 40), rect(vo * 0.5, y, w - vo * 0.5, y + x3));
    };
    const wb = room(252) + v + vo, half = (h = x2) => this.bowl(v, wb, -o, X + o, vo, h);
    G.b = () => join(stem(0, v, 0, A), half());
    G.d = () => flipX(G.b(), wb);
    G.p = () => join(stem(0, v, D, X), half());
    G.q = () => flipX(G.p(), wb);
    /** The tail of g and j, below the line. */
    const hook = (w: number, t: number, lo: number) => {
      const y0 = D - o, r = this.reach(w, (X - y0) * 0.7), size: Reach = [r[0], Math.min(r[1], -y0)], c = { bl: true, br: true };
      const whole = cut(this.box(0, y0, w, X, c, size), this.box(t, y0 + x3, w - v, X * 2, c, size, [vo, x3]));
      return meet(this.stop(whole, [w * 0.5, m.curved ? y0 + size[1] : lo + 1], [(w - v) / 2, size[1] - x3 / 2], -1, -1, lo, 24, X * 2), rect(-9, y0, w, X * 0.4));
    };
    G.g = () => join(flipX(join(stem(0, v, 0, X), half(x3 * 1.08)), wb), shift(hook(wb * 0.96, v, D + Math.max(x3 * 1.2, 66)), wb * 0.04, 0));
    G.a = () => {
      if (this.s.a === "single") return flipX(join(stem(0, v, 0, X), half()), wb);
      const w = room(236) + v + vo, hb = X * 0.565 + x3 * 0.22, size = this.reach(w * 0.97, X * 0.8), c = { tl: true, tr: true }, x = w * 0.045;
      const roof = cut(this.box(x, 0, w, X + o, c, size), this.box(x + vo, -99, w - v, X + o - x3 * 1.04, c, size, [v, x3 * 1.04])), ry = Math.min(size[1], X * 0.42);
      // The bowl meets the stem level at the top and as an arch at the bottom.
      return join(this.stop(roof, [(w + x) / 2, X - ry], [(w - x - v) / 2, ry - x3 / 2], -1, 1, X * 0.665, 26, -99), stem(w - v, v, 0, X * 0.6), flipX(this.bowl(v, w, -o, hb, vo * 0.98, x3, true, 0, true), w));
    };
    G.s = () => this.ess(room(248) + v * 1.22, X, vo * 0.95, x3 * (even ? 1.03 : 1), even ? Math.min(v * 0.98, X * 0.215) : v * 1.02, X * 0.285, X * 0.715);

    // arches
    const arch = (w: number) => this.bowl(v, w, 0, X + o, v, x2, false);
    G.n = () => join(stem(0, v, 0, X), arch(wn));
    G.h = () => join(stem(0, v, 0, A), arch(wn));
    G.u = () => turn(G.n(), wn, X);
    G.m = () => { const w = wn - room(26), a = arch(w), side = m.curved ? [] : [stem(w - v, v, 0, X), rect(w * 0.5, X - x2, w, X)]; return join(stem(0, v, 0, X), a, ...side, shift(a, w - v, 0)); };
    G.r = () => {
      const w = wn * 1.02, xt = v + (w - v) * 0.52, ry = ((X + o) / 2) * m.hug, a = arch(w);
      const flag = this.s.ends === "square" && m.curved ? this.stop(a, [xt, X + o - ry], [w - xt - v / 2, ry - x2 / 2], 1, 1, X, 50, -99) : meet(a, rect(0, 0, v + room(m.curved ? 128 : 120) + (m.curved ? v * 0.12 : 0), X + 99));
      return join(stem(0, v, 0, X), flag);
    };
    const over = (x: number) => this.dot(x, X + (A - X) * 0.36 + v * 0.5, v * 1.04);
    G.i = () => join(stem(0, v, 0, X), over(v / 2));
    G.l = () => stem(0, v, 0, A);
    G.j = () => {
      const w = room(m.curved ? 104 : 84) + v * 1.32, y0 = D - o, r = this.reach(w * 1.5, X * 0.9), size: Reach = [r[0], Math.min(r[1], -y0)], c = { br: true };
      return join(cut(this.box(0, y0, w, X, c, size), this.box(-99, y0 + x3, w - v, X * 2, c, size, [v, x3])), over(w - v / 2));
    };
    G.f = () => {
      const l = room(78), w = room(150) + v * 1.42 + l, size = this.reach((w - l) * 1.25, X * 0.8), c = { tl: true }, top = A + o * 0.6;
      return join(cut(this.box(l, 0, w, top, c, size), this.box(l + v, -99, w + 99, top - x2, c, size, [v, x2])), rect(0, X - x2, w * 0.95, X));
    };
    G.t = () => {
      const l = room(78), w = room(150) + v * 1.4 + l, size = this.reach((w - l) * 1.25, X * 0.8), c = { bl: true }, y = -o * 0.6;
      const foot = cut(this.box(l, y, w, X * 1.29, c, size), this.box(l + v, x2 + y, w + 99, X * 2, c, size, [v, x2]));
      return join(foot, rect(0, X - x2, w * 0.96, X));
    };

    // straight lowercase
    const d1 = v * 0.96, d2 = thin * 0.93, wv = room(312) + v * 1.5;
    G.v = () => this.vee(wv, X, d1, d2).ink;
    G.w = () => { const hw = room(226) + v * 1.28, q = this.vee(hw, X, d1 * 0.92, d2 * 0.92); return join(q.ink, shift(q.ink, hw - (even ? Math.min(q.wa, q.wb) * 0.98 : q.wb), 0)); };
    G.y = () => {
      // One long stroke, and a short one that runs into it.
      const q = this.vee(wv, X, d1, d2), x0 = wv / 2 + q.tip / 2 - q.wb, k = (wv - q.wb - x0) / X, xb = x0 + k * D, xl = wv / 2 - q.tip / 2, dn = (x0 - xl) / (k + xl / X) + 1;
      const short = meet(this.diag(xl * (1 + dn / X), -dn, 0, X, q.wa), poly([-9, -dn], [x0 + q.wb - k * dn, -dn], [wv, X], [-9, X]));
      return join(this.diag(xb, D, wv - q.wb, X, q.wb), short, ...(m.curved ? [] : [rect(xb - room(74), D, xb + q.wb * 0.5, D + x2)]));
    };
    G.x = () => cross(room(298) + v * 1.5, X, d1, d2);
    G.z = () => { const w = room(258) + v * 1.28, wd = this.level(d1, w * 0.6, X); return join(rect(w * 0.03, X - x2, w * 0.985, X), rect(0, 0, w, x2), this.diag(0, 0, w * 0.985 - wd, X, wd)); };
    G.k = () => join(stem(0, v, 0, A), limbs(room(262) + v * 1.8, v, X, d2, d1, X * 0.22));

    // figures
    const F = room(296) + 1.94 * V, fv = Vo * 0.98;
    G["0"] = () => this.ring(0, -o, F, H + o, fv, h2);
    G["1"] = () => { const x = room(128) + V * 0.35, y = H * 0.735; return join(stem(x), poly([x, H], [x + V * 0.5, H], [x + V * 0.5, y - h3 * 0.2], [0, y - h3 * 1.05], [0, y])); };
    G["2"] = () => {
      const w = F * 0.965, r = H * (m.curved ? 0.505 : 0.9), y = m.curved ? H - r / 2 + o / 2 : H * 0.6, t = h3 * 1.08, foot = h2, p = new Pen(m.k + 0.1, !m.curved);
      // The neck: both sides leave the bowl upright and reach the base on the same slope.
      let slope = 0.9, xb = V, wide = V;
      for (let i = 0; i < 6; i++) { wide = this.level(V * 0.97, 1, slope); xb = wide; slope = ((m.curved ? 0.8 : 0.86) * (y - foot)) / (w - xb); }
      const neck = p.to(0, 0).to(xb, 0).to(xb, foot).arc(w, foot + (w - xb) * slope, w, y).to(w, y + (m.curved ? 0 : 40)).to(w - fv, y + (m.curved ? 0 : 40)).to(w - fv, y).arc(w - fv, foot + (w - fv) * slope, 0, foot).close();
      return join(this.stop(cut(this.ring(0, H - r, w, H + o, fv, t), rect(-9, 0, w + 9, y)), [w / 2, y], [(w - fv) / 2, (r - t) / 2], -1, 1, m.curved ? H * 0.7 : H - this.bend(w, r, fv, t), 26, 0), neck, rect(0, 0, w * 1.01, h2));
    };
    G["3"] = () => {
      const w = F * 0.985, y = H * 0.52, h = y + h3 / 2, up = this.ring(w * 0.05, y - h3 / 2, w * 0.95, H + o, fv * 0.95, h3), low = this.ring(0, -o, w, h, fv, h3), yu = (y - h3 / 2 + H) / 2, yl = h / 2;
      const a = this.stop(up, [w / 2, yu], [(w * 0.9 - fv) / 2, yu - y], -1, 1, m.curved ? H * 0.715 : H - this.bend(w, H - y, fv, h3), 24, 0), b = this.stop(low, [w / 2, yl], [(w - fv) / 2, yl - h3 / 2], -1, -1, m.curved ? H * 0.285 : this.bend(w, h, fv, h3), 24, H);
      return join(a, b, rect(w * 0.3, y - h3 / 2, w * 0.62, y + h3 / 2));
    };
    G["4"] = () => { const w = F * 1.06, slit = this.s.detail === "slice" ? Math.max(H * 0.09, SLICE - this.slit / 2 - h3 * 1.04) : H, y = Math.min(H * 0.17, slit), x = w - V - room(64), wd = this.level(thin, x * 0.86, H - y); return join(stem(x), rect(0, y, w, y + h3 * 1.04), this.diag(0, y, x + V * 0.62 - wd, H, wd)); };
    G["5"] = () => {
      const w = F * 0.985, hb = H * 0.63, s = V * 0.92, t = h3 * 1.05, i = w * 0.055, yj = hb * 0.5, ys = H * 0.345, low = shift(this.bowl(s, w - i, -o, hb, fv, t, true, hb - t - ys), i, 0);
      const foot = this.stop(cut(this.ring(0, -o, w, hb, fv, t), rect(-9, yj, w + 9, H)), [w / 2, yj], [(w - fv) / 2, yj - t / 2], -1, -1, m.curved ? H * 0.25 : Math.min(this.bend(w, hb, fv, t), H * 0.27), 26);
      return join(foot, cut(low, rect(-9, -99, w + 9, yj - 0.5), rect(-9, -99, i + s + 0.5, ys)), rect(i, ys, i + s, H), rect(i, H - h2 * 0.98, w * 0.945, H));
    };
    G["6"] = () => {
      const w = F, hb = H * 0.6, t = h3 * 1.05, ring = this.ring(0, -o, w, hb, fv, t);
      if (!m.curved) return join(ring, cut(this.ring(0, 0, w, H, fv, t), rect(w * 0.5, 0, w + 9, H - this.bend(w, H, fv, t)), rect(fv, 0, w - fv, h2)), rect(0, hb - t * 0.9, this.reach(w, hb)[0] + 1, hb));
      const ym = hb / 2 - o / 2, xt = w * 0.56, xr = w * 0.93, top = H + o;
      const back = new Pen(m.k).to(0, ym).to(0, H * 0.4).arc(0, top, xt, top).arc(xr, top, xr, H * 0.76).to(xr - fv, H * 0.76).arc(xr - fv, top - t, xt, top - t).arc(fv, top - t, fv, H * 0.42).to(fv, ym).close();
      return join(ring, this.stop(back, [xt, H * 0.76], [xr - xt - fv / 2, top - H * 0.76 - t / 2], 1, 1, H * 0.785, 30, H * 0.3));
    };
    G["9"] = () => turn(G["6"](), F, H);
    G["7"] = () => { const w = F * 0.96, wd = this.level(V * 0.99, w * 0.46, H); const k = (w * 0.83 - wd) / H; return join(poly([0, H - h2], [w - k * h2 * lean, H - h2], [w, H], [0, H]), this.diag(w * 0.17, 0, w - wd, H, wd)); };
    G["8"] = () => { const w = F * 1.015, y = H * 0.525; return join(this.ring(0, -o, w, y + h3 / 2, fv, h3), this.ring(w * 0.045, y - h3 / 2, w * 0.955, H + o, fv * 0.95, h3)); };

    // points and quotes
    const p = Math.max(V * 1.04, 70), q = p * 0.86, comma = (y: number, s = 1) => poly([0, y + p * s], [p * s, y + p * s], [p * s, y + p * 0.3 * s], [p * 0.42 * s, y - p * 0.62 * s], [-p * 0.06 * s, y - p * 0.62 * s], [p * 0.26 * s, y], [0, y]);
    const pair = (i: Item, d: number) => join(i, shift(i, d, 0)), curl = (flip: boolean) => { const i = comma(H - q, 0.86); return flip ? turn(i, q, 2 * H - q * 1.62) : i; };
    const tick = () => poly([0, H], [q * 0.92, H], [q * 0.76, H * 0.62], [q * 0.16, H * 0.62]);
    G["."] = () => this.dot(p / 2, p / 2, p);
    G[","] = () => comma(0);
    G["‚"] = G[","];
    G[":"] = () => join(this.dot(p / 2, p / 2, p), this.dot(p / 2, X - p / 2, p));
    G[";"] = () => join(comma(0), this.dot(p / 2, X - p / 2, p));
    G["…"] = () => join(...[0.5, 2.3, 4.1].map((n) => this.dot(p * n, p / 2, p)));
    G["•"] = () => this.dot(p * 0.7, H * 0.36, p * 1.4);
    G["·"] = () => this.dot(p / 2, H * 0.36, p);
    G["!"] = () => join(this.dot(p / 2, p / 2, p), poly([p * 0.14, p * 1.5], [p * 0.86, p * 1.5], [p, H], [0, H]));
    G["?"] = () => {
      const w = F * 0.86, r = H * 0.47, x = w * 0.5 - V * 0.46, top = this.ring(0, H - r, w, H + o, fv * 0.97, h3 * 1.05);
      return join(this.stop(top, [w / 2, H - r / 2], [(w - fv) / 2, (r - h3) / 2], -1, 1, H - r * 0.42, 24, 0), rect(x, p * 1.5, x + V * 0.92, H - r + h3 * 1.05), this.dot(w * 0.5, p / 2, p));
    };
    G["¿"] = () => shift(turn(G["?"](), F * 0.86, H), 0, X - H);
    G["¡"] = () => shift(turn(G["!"](), p, H), 0, X - H);
    G["'"] = tick;
    G['"'] = () => pair(tick(), q * 1.45);
    G["’"] = () => curl(false);
    G["‘"] = () => curl(true);
    G["”"] = () => pair(curl(false), q * 1.42);
    G["“"] = () => pair(curl(true), q * 1.42);

    // lines and brackets
    const dash = (w: number, t: number) => rect(0, X * 0.47 - t / 2, w, X * 0.47 + t / 2), t = Math.max(26, Math.min(V * 0.78, thin, 122)), top = H + 60, foot = -130;
    G["-"] = () => dash(room(150) + V * 0.75, h2);
    G["–"] = () => dash(500, h3 * 0.9);
    G["—"] = () => dash(900, h3 * 0.9);
    G._ = () => rect(0, -120, 500, -120 + Math.min(t, 80));
    const ws = this.level(V * 0.8, 230, H + 120), xs = room(210) + 30;
    G["/"] = () => this.diag(0, -70, xs, H + 50, ws);
    G["\\"] = () => flipX(G["/"](), xs + ws);
    G["|"] = () => rect(0, D, V * 0.7, top);
    const wp = room(120) + V, wk = room(96) + V, lb = room(62) + V * 0.18, wc = lb + V * 0.86 + room(84);
    G["("] = () => {
      const e = V * 0.94, mid = (foot + top) / 2, size: Reach = m.curved ? [wp * 0.96, (top - foot) / 2] : [Math.min(wp * 0.7, 110), Math.min(wp * 0.7, 110)];
      const inside = m.curved ? new Pen(m.k).to(wp, foot).arc(e, foot + 140, e, mid).arc(e, top - 140, wp, top).to(wp * 3, top).to(wp * 3, foot).close() : this.box(e, foot + thin * 0.85, wp * 2, top - thin * 0.85, ALL, size, [V, V]);
      return cut(meet(this.box(0, foot, wp * 2, top, ALL, size), rect(0, foot, wp, top)), inside);
    };
    G[")"] = () => flipX(G["("](), wp);
    G["["] = () => join(rect(0, foot, V * 0.9, top), rect(0, foot, wk, foot + h3 * 0.92), rect(0, top - h3 * 0.92, wk, top));
    G["]"] = () => flipX(G["["](), wk);
    G["{"] = () => {
      const s = V * 0.86, l = lb, mid = (foot + top) / 2, b = h3 * 0.92, size: Reach = [Math.min(s, wc - l), Math.min(s, 160)];
      const up = cut(this.box(l, mid, wc, top, { tl: true }, size), this.box(l + s, mid - 9, wc + 99, top - b, { tl: true }, size, [s, b]));
      return join(up, turn(flipX(up, wc), wc, 2 * mid), poly([0, mid], [l + 1, mid - b * 0.72], [l + s, mid - b * 0.3], [l + s, mid + b * 0.3], [l + 1, mid + b * 0.72]));
    };
    G["}"] = () => flipX(G["{"](), wc);

    // sums
    const wm = room(300) + V * 0.6, ym = H * 0.36, plus = () => join(rect(0, ym - t / 2, wm, ym + t / 2), rect(wm / 2 - t / 2, ym - wm / 2, wm / 2 + t / 2, ym + wm / 2));
    G["+"] = plus;
    G["×"] = () => rotate(plus(), 45, wm / 2, ym);
    G["="] = () => { const g = Math.max(t * 0.42, 40); return join(rect(0, ym + g, wm, ym + g + t * 0.92), rect(0, ym - g - t * 0.92, wm, ym - g)); };
    G["<"] = () => { const h = wm * 0.49, a = t * 1.12; return poly([0, ym + a * 0.5], [0, ym - a * 0.5], [wm, ym - h - a * 0.1], [wm, ym - h + a * 0.98], [a * 0.98, ym], [wm, ym + h - a * 0.98], [wm, ym + h + a * 0.1]); };
    G[">"] = () => flipX(G["<"](), wm);
    G["*"] = () => { const r = H * 0.2, w = Math.min(V * 0.6, 78), n = 5; return join(...Array.from({ length: n }, (_, i) => shift(rotate(rect(-w / 2, 0, w / 2, r), (360 / n) * i, 0, 0), 0, H - r))); };
    G["^"] = () => { const w = wm * 0.86, h = H * 0.3; return shift(turn(this.vee(w, h, t, t).ink, w, h), 0, H - h); };
    G["~"] = () => {
      const w = wm * 1.08, a = t * 0.62, y = ym;
      if (!m.curved) { const line = (d: number) => [[0, -a], [w * 0.3, a], [w * 0.7, -a], [w, a]].map(([x, q]): [number, number] => [x, y + q + d]); return poly(...line(-t * 0.6), ...line(t * 0.6).reverse()); }
      return new Pen(0.6).to(0, y - a * 0.9).arc(0, y + a * 1.55, w * 0.27, y + a * 1.55).arc(w * 0.42, y + a * 1.55, w * 0.55, y + a * 0.75).arc(w * 0.67, y, w * 0.735, y).arc(w * 0.83, y, w * 0.83, y + a * 0.9).to(w, y + a * 0.9).arc(w, y - a * 1.55, w * 0.73, y - a * 1.55).arc(w * 0.58, y - a * 1.55, w * 0.45, y - a * 0.75).arc(w * 0.33, y, w * 0.265, y).arc(w * 0.17, y, w * 0.17, y - a * 0.9).close();
    };
    G["`"] = () => poly([0, H + 40], [p, H + 40], [p * 1.5, H - 60], [p * 0.8, H - 60]);
    G["°"] = () => { const d = H * 0.4, i = Math.min(V * 0.62, d * 0.27); return this.ring(0, H + o - d, d, H + o, i, Math.min(i, h3)); };

    // signs
    G["#"] = () => {
      const w = room(400) + V * 1.3, a = Math.min(V * 0.8, 122) / 2, b = Math.min(V * 0.66, thin, 96) / 2, l = w * 0.32, r = w * 0.68;
      return join(slant(join(rect(l - a, 0, l + a, H), rect(r - a, 0, r + a, H)), 0.11), rect(0, H * 0.27 - b, w * 0.97, H * 0.27 + b), rect(w * 0.06 + 8, H * 0.7 - b, w * 1.03 + 8, H * 0.7 + b));
    };
    G.$ = () => { const s = G.S(), c = s.bounds.x + s.bounds.width / 2, a = Math.max(Math.min(V * 0.62, 110), 40) / 2; return join(s, rect(c - a, H - h3 * 0.5, c + a, H + 92), rect(c - a, -92, c + a, h3 * 0.5)); };
    G["%"] = () => {
      const d = room(170) + V * 1.06, tv = Math.min(V * 0.72, d * 0.32), th = Math.min(tv * 0.88, thin, H * 0.1), h = H * 0.52, w = d * 2 + room(118) + 30, wd = this.level(Math.min(V * 0.6, thin, 96), w * 0.42, H);
      return join(this.ring(0, H + o - h, d, H + o, tv, th), this.ring(w - d, -o, w, h - o, tv, th), this.diag(w * 0.27 - wd / 2, 0, w * 0.73 - wd / 2, H, wd));
    };
    G["€"] = () => { const b = h3 * 0.35, l = room(58), g = Math.max(H * 0.085, b * 1.84), at = (y: number, w: number) => rect(0, y - b, l + w, y + b); return join(shift(G.C(), l, 0), at(H * 0.5 + g, O * 0.6), at(H * 0.5 - g, O * 0.57)); };
    G["£"] = () => {
      const l = room(50), w = room(230) + V * 1.5 + l, size = this.reach((w - l) * 1.1, H * 0.7), c = { tl: true, tr: true };
      const hood = cut(this.box(l, 0, w, H + o, c, size), this.box(l + V, -99, w - V * 0.95, H + o - h2, c, size, [V, h2]), rect(l + V, -99, w + 9, H * 0.7));
      return join(hood, rect(0, H * 0.4 - h3 / 2, w * 0.86, H * 0.4 + h3 / 2), rect(0, 0, w * 1.02, h2));
    };
    G["¥"] = () => { const w = room(395) + V * 1.55, b = h3 * 0.33; return join(G.Y(), ...[0.33, 0.14].map((y) => rect(w * 0.12, H * y - b, w * 0.88, H * y + b))); };
    G["@"] = () => {
      const w = room(560) + V * 1.9, y0 = -H * 0.17, y1 = H * 0.98, a = Math.min(V * 0.62, 96), b = Math.min(a * 0.86, thin, 84), i = Math.min(V * 0.68, 104), j = Math.min(i * 0.82, thin, 84);
      const cw = w * 0.5, cx = w * 0.24, lo = H * 0.15, hi = H * 0.66, sx = cx + cw - i, outer = this.box(0, y0, w, y1, ALL, this.reach(w, y1 - y0));
      return join(cut(this.ring(0, y0, w, y1, a, b), rect(sx + i, y0 - 9, w + 99, lo + b)), this.ring(cx, lo, cx + cw, hi, i, j), rect(sx, lo, sx + i, hi), meet(join(rect(sx, lo, w, lo + b), rect(w - a, lo, w, (y0 + y1) / 2)), outer));
    };
    G["&"] = () => {
      // An 8 whose lower bowl stops as an arm, crossed by a leg that starts where the two bowls meet.
      const w = F * 1.12, y = H * 0.545, W = w * 1.13, h = y + h3 / 2, wl = this.level(V * 0.96, w * 0.62, y), x = w * 0.17, k = (W - wl - x) / y, ya = Math.min(H * 0.4, m.curved ? H : h - this.bend(w, h, fv, h3)), up: [number, number, number, number] = [w * 0.09, y - h3 / 2, w * 0.79, H + o];
      const low = cut(this.ring(0, -o, w, h, fv, h3), poly([W - wl / 2 - k * ya, ya], [w * 2, ya], [w * 2, H], [x + wl / 2, h + 1], [x + wl / 2, y]));
      const hull = join(this.box(...up, ALL, this.reach(w * 0.7, H + o - up[1])), this.box(0, -o, w, h, ALL, this.reach(w, h + o)), rect(w * 0.5, 0, W, y));
      return join(this.ring(...up, fv * 0.93, h3), low, meet(this.diag(W - wl, 0, x, y, wl), hull));
    };
    return G;
  }

  /** The finished outline of one character, with its ink starting where the drawing starts. */
  glyph(ch: string): Cmd[] {
    let i = this.shapes[ch]?.();
    if (!i) return [];
    if (this.s.detail === "slice" && /[A-Za-z0-9$€£¥]/.test(ch)) { const g = this.slit / 2; i = whole(cut(i, rect(-999, SLICE - g, 3000, SLICE + g)), this.s.weight * 0.4); }
    return finish(i, /[A-Za-z0-9$%#!]/.test(ch) ? this.f : { ...this.f, blade: 0, trap: ch === "&" ? 0 : this.f.trap });
  }
}
