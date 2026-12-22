/**
 * Logos as small pictures for the terminal (/t/<slug>), on the server, with no image library: a PNG is inflated by the
 * platform's own DecompressionStream and sampled down; an SVG is drawn by a small scanline rasterizer (paths, basic
 * shapes, strokes, solid and gradient paint, transforms, nested <svg>, class styles). Everything else (JPEG, WebP, ICO)
 * gives null, and the plate shows the name's first letter instead.
 */
import type { Img } from "./term.ts";

const SS = 4; // samples per pixel side
const MAX_CROSSINGS = 1_500_000; // edge-by-row crossings; past this the logo is too heavy to draw in a request: letter tile instead
const MAX_PNG_PX = 4_200_000; // about 2048 x 2048; a bigger PNG costs too much CPU to unpack in a request

/** A data: URL logo as a picture that fits a `box` x `box` square, keeping its shape; null when it cannot be read. */
export async function logoImage(src: string, box: number): Promise<Img | null> {
  const m = /^data:image\/([a-z0-9.+-]+);base64,(.+)$/i.exec(src);
  if (!m) return null;
  try {
    const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
    if (m[1] === "png") return await decodePng(bytes, box);
    if (m[1] === "svg+xml") return rasterSvg(new TextDecoder().decode(bytes), box);
  } catch { /* a broken file: letter tile */ }
  return null;
}

const fit = (w: number, h: number, box: number, up = true) => {
  const k = up ? box / Math.max(w, h) : Math.min(1, box / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
};

const inflate = async (z: Uint8Array) => new Uint8Array(await new Response(new Blob([z as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer());

// ---- PNG ------------------------------------------------------------------------------------------------------

/** A non-interlaced PNG of any color type and bit depth, sampled down (up to 4 x 4 samples a pixel) to fit `box`. */
export async function decodePng(b: Uint8Array, box: number): Promise<Img | null> {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (sig.some((v, i) => b[i] !== v)) return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let w = 0, h = 0, depth = 0, type = 0, interlace = 0, pal: Uint8Array | null = null, trns: Uint8Array | null = null;
  const idat: Uint8Array[] = [];
  for (let p = 8; p + 8 <= b.length;) {
    const len = dv.getUint32(p), kind = String.fromCharCode(...b.subarray(p + 4, p + 8)), data = b.subarray(p + 8, p + 8 + len);
    if (kind === "IHDR") { w = dv.getUint32(p + 8); h = dv.getUint32(p + 12); depth = b[p + 16]; type = b[p + 17]; interlace = b[p + 20]; }
    else if (kind === "PLTE") pal = data;
    else if (kind === "tRNS") trns = data;
    else if (kind === "IDAT") idat.push(data);
    else if (kind === "IEND") break;
    p += 12 + len;
  }
  // shortcut: interlaced (Adam7) PNGs get the letter tile; rare for logos, add the seven passes if one shows up.
  if (!w || !h || w * h > MAX_PNG_PX || interlace || !idat.length) return null;
  const ch = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[type];
  if (!ch || (type === 3 && !pal)) return null;
  const all = new Uint8Array(idat.reduce((n, d) => n + d.length, 0));
  idat.reduce((o, d) => (all.set(d, o), o + d.length), 0);
  const raw = await inflate(all), bpp = Math.max(1, (ch * depth) >> 3), stride = (w * ch * depth + 7) >> 3;
  if (raw.length < h * (stride + 1)) return null;
  // Undo the row filters, one tight loop per filter.
  const rows = new Uint8Array(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], s = y * (stride + 1) + 1, o = y * stride, u = o - stride;
    if (f === 0 || f > 4) rows.set(raw.subarray(s, s + stride), o);
    else if (f === 1) for (let x = 0; x < stride; x++) rows[o + x] = raw[s + x] + (x >= bpp ? rows[o + x - bpp] : 0);
    else if (f === 2) for (let x = 0; x < stride; x++) rows[o + x] = raw[s + x] + (y ? rows[u + x] : 0);
    else if (f === 3) for (let x = 0; x < stride; x++) rows[o + x] = raw[s + x] + (((x >= bpp ? rows[o + x - bpp] : 0) + (y ? rows[u + x] : 0)) >> 1);
    else for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? rows[o + x - bpp] : 0, up = y ? rows[u + x] : 0, c = x >= bpp && y ? rows[u + x - bpp] : 0;
      const p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c);
      rows[o + x] = raw[s + x] + (pa <= pb && pa <= pc ? a : pb <= pc ? up : c);
    }
  }
  const max = (1 << depth) - 1;
  const sample = (x: number, i: number, y: number) => {
    const o = y * stride;
    if (depth === 8) return rows[o + x * ch + i];
    if (depth === 16) return rows[o + (x * ch + i) * 2];
    const bit = (x * ch + i) * depth, v = (rows[o + (bit >> 3)] >> (8 - depth - (bit & 7))) & max;
    return type === 3 ? v : Math.round((v * 255) / max);
  };
  const out = fit(w, h, box, false), acc = new Float64Array(out.w * out.h * 4), cnt = new Float64Array(out.w * out.h);
  const nx = Math.min(4, Math.ceil(w / out.w)), ny = Math.min(4, Math.ceil(h / out.h));
  for (let ty = 0; ty < out.h; ty++) for (let tx = 0; tx < out.w; tx++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = Math.min(w - 1, Math.floor(((tx + (i + 0.5) / nx) * w) / out.w)), y = Math.min(h - 1, Math.floor(((ty + (j + 0.5) / ny) * h) / out.h));
    let r: number, g: number, bl: number, al = 255;
    if (type === 3) { const k = sample(x, 0, y); if (k * 3 + 2 >= pal!.length) continue; r = pal![k * 3]; g = pal![k * 3 + 1]; bl = pal![k * 3 + 2]; al = trns && k < trns.length ? trns[k] : 255; }
    else if (ch <= 2) { r = g = bl = sample(x, 0, y); if (ch === 2) al = sample(x, 1, y); }
    else { r = sample(x, 0, y); g = sample(x, 1, y); bl = sample(x, 2, y); if (ch === 4) al = sample(x, 3, y); }
    const t = (ty * out.w + tx) * 4, k = al / 255;
    cnt[t >> 2]++;
    acc[t] += r * k; acc[t + 1] += g * k; acc[t + 2] += bl * k; acc[t + 3] += k;
  }
  return grow(resolve(acc, out.w, out.h, cnt), box);
}

/** A small picture (a favicon) scaled up in whole pixels toward `box`. */
function grow(img: Img, box: number): Img {
  const k = Math.floor(box / Math.max(img.w, img.h));
  if (k < 2) return img;
  const out = { w: img.w * k, h: img.h * k, data: new Uint8ClampedArray(img.w * k * img.h * k * 4) };
  for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) { const i = (Math.floor(y / k) * img.w + Math.floor(x / k)) * 4; out.data.set(img.data.subarray(i, i + 4), (y * out.w + x) * 4); }
  return out;
}

/** Premultiplied sums to straight RGBA; `per` is how many samples fell in each pixel (one count, or one per pixel). */
function resolve(acc: Float64Array, w: number, h: number, per: number | Float64Array): Img {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < acc.length; i += 4) {
    const a = acc[i + 3];
    if (a <= 0) continue;
    data[i] = acc[i] / a; data[i + 1] = acc[i + 1] / a; data[i + 2] = acc[i + 2] / a; data[i + 3] = (a / (typeof per === "number" ? per : per[i >> 2])) * 255;
  }
  return { w, h, data };
}

// ---- SVG ------------------------------------------------------------------------------------------------------

type M = [number, number, number, number, number, number]; // a b c d e f
type Pt = [number, number];
type Stop = { at: number; c: [number, number, number, number] };
type Grad = { kind: "linear" | "radial"; units: string | null; a: Record<string, string>; stops: Stop[] };
type Paint = { kind: "none" } | { kind: "solid"; c: [number, number, number, number] } | { kind: "grad"; g: Grad };

const I: M = [1, 0, 0, 1, 0, 0];
const mul = (m: M, n: M): M => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const apply = (m: M, [x, y]: Pt): Pt => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const scaleOf = (m: M) => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
const nums = (s: string | undefined) => (s?.match(/[-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/gi) ?? []).map(Number);

function transform(s: string | undefined): M {
  let m = I;
  for (const [, fn, args] of (s ?? "").matchAll(/(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g)) {
    const v = nums(args), r = ((v[0] ?? 0) * Math.PI) / 180;
    const t: M = fn === "matrix" && v.length === 6 ? (v as M)
      : fn === "translate" ? [1, 0, 0, 1, v[0] ?? 0, v[1] ?? 0]
      : fn === "scale" ? [v[0] ?? 1, 0, 0, v[1] ?? v[0] ?? 1, 0, 0]
      : fn === "rotate" ? mul(mul([1, 0, 0, 1, v[1] ?? 0, v[2] ?? 0], [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]), [1, 0, 0, 1, -(v[1] ?? 0), -(v[2] ?? 0)])
      : fn === "skewX" ? [1, 0, Math.tan(r), 1, 0, 0]
      : fn === "skewY" ? [1, Math.tan(r), 0, 1, 0, 0] : I;
    m = mul(m, t);
  }
  return m;
}

const NAMED: Record<string, string> = { black: "#000000", white: "#ffffff", red: "#ff0000", green: "#008000", blue: "#0000ff", yellow: "#ffff00", orange: "#ffa500", purple: "#800080", gray: "#808080", grey: "#808080", silver: "#c0c0c0", navy: "#000080", teal: "#008080", lime: "#00ff00", aqua: "#00ffff", cyan: "#00ffff", magenta: "#ff00ff", fuchsia: "#ff00ff", maroon: "#800000", olive: "#808000", pink: "#ffc0cb", gold: "#ffd700" };
/** A CSS color as RGBA (alpha 0..1); currentColor is black, as in an <img>. Null for none or unknown. */
function parseColor(v: string): [number, number, number, number] | null {
  // A site's CSS variable: its fallback when it has one, else black (the page's own value is not in the file).
  const css = /^var\(\s*--[\w-]+\s*(?:,\s*(.+))?\)$/i.exec(v.trim());
  const s = (css ? css[1] ?? "currentcolor" : v).trim().toLowerCase();
  if (s === "none" || s === "transparent") return null;
  if (s === "currentcolor") return [0, 0, 0, 1];
  const hex = NAMED[s] ?? s, h = /^#([0-9a-f]{3,8})$/.exec(hex)?.[1];
  if (h && (h.length === 3 || h.length === 4)) return [...h].map((c, i) => (i < 3 ? parseInt(c + c, 16) : parseInt(c + c, 16) / 255)).concat(h.length === 3 ? [1] : []) as [number, number, number, number];
  if (h && (h.length === 6 || h.length === 8)) return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1];
  const f = /^rgba?\(([^)]*)\)$/.exec(s);
  if (f) { const p = f[1].split(/[\s,/]+/).filter(Boolean).map((x) => (x.endsWith("%") ? (parseFloat(x) * 2.55) : parseFloat(x))); return [p[0] || 0, p[1] || 0, p[2] || 0, p[3] === undefined ? 1 : f[1].includes("%") && p[3] > 1 ? p[3] / 255 : p[3]]; }
  return null;
}

type Node = { name: string; a: Record<string, string>; kids: Node[]; text: string };

/** Elements as a tree. Comments, CDATA markers and the prolog are dropped; text is kept for <style>. */
function parseXml(src: string): Node | null {
  const root: Node = { name: "#root", a: {}, kids: [], text: "" }, stack = [root];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<[?!][\s\S]*?>|<(\/?)([a-zA-Z][\w:.-]*)((?:\s+[^\s=/>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*(\/?)>|([^<]+)/g;
  for (const m of src.matchAll(re)) {
    const top = stack[stack.length - 1];
    if (m[1] !== undefined || m[6] !== undefined) { top.text += m[1] ?? m[6]; continue; }
    if (!m[3]) continue;
    if (m[2]) { if (stack.length > 1) stack.pop(); continue; }
    const a: Record<string, string> = {};
    for (const [, k, v1, v2] of (m[4] ?? "").matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) a[k.replace(/^xlink:/, "")] = v1 ?? v2;
    const n: Node = { name: m[3].replace(/^svg:/, ""), a, kids: [], text: "" };
    top.kids.push(n);
    if (!m[5]) stack.push(n);
  }
  const find = (n: Node): Node | null => (n.name === "svg" ? n : n.kids.reduce<Node | null>((f, k) => f ?? find(k), null));
  return find(root);
}

const len = (v: string | undefined, ref: number, d = 0) => {
  if (v === undefined) return d;
  const n = parseFloat(v);
  return Number.isNaN(n) ? d : v.trim().endsWith("%") ? (n / 100) * ref : n;
};

/** The map from an <svg>'s viewBox to its viewport, xMidYMid meet (the default) or none. */
function viewMap(a: Record<string, string>, x: number, y: number, w: number, h: number): M {
  const vb = nums(a.viewBox);
  if (vb.length !== 4 || vb[2] <= 0 || vb[3] <= 0) return [1, 0, 0, 1, x, y];
  const sx = w / vb[2], sy = h / vb[3];
  if (/^none/.test(a.preserveAspectRatio ?? "")) return [sx, 0, 0, sy, x - vb[0] * sx, y - vb[1] * sy];
  const s = Math.min(sx, sy);
  return [s, 0, 0, s, x + (w - vb[2] * s) / 2 - vb[0] * s, y + (h - vb[3] * s) / 2 - vb[1] * s];
}

/** Path data as subpaths of points (curves and arcs flattened into `steps(len)` segments). */
function pathPoints(d: string, steps: (len: number) => number): { pts: Pt[]; closed: boolean }[] {
  const out: { pts: Pt[]; closed: boolean }[] = [];
  const re = /\s*,?\s*([-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?)/y, flagRe = /\s*,?\s*([01])/y;
  let i = 0, cmd = "", cur: Pt = [0, 0], start: Pt = [0, 0], ctrl: Pt | null = null, sub: { pts: Pt[]; closed: boolean } | null = null;
  const num = () => { re.lastIndex = i; const m = re.exec(d); if (!m) throw new Error("path"); i = re.lastIndex; return parseFloat(m[1]); };
  const flag = () => { flagRe.lastIndex = i; const m = flagRe.exec(d); if (!m) throw new Error("path"); i = flagRe.lastIndex; return m[1] === "1"; };
  const line = (p: Pt) => { if (!sub) { sub = { pts: [cur], closed: false }; out.push(sub); } sub.pts.push(p); cur = p; };
  const cubic = (c1: Pt, c2: Pt, p: Pt) => {
    const n = steps(Math.hypot(c1[0] - cur[0], c1[1] - cur[1]) + Math.hypot(c2[0] - c1[0], c2[1] - c1[1]) + Math.hypot(p[0] - c2[0], p[1] - c2[1])), p0 = cur;
    for (let k = 1; k <= n; k++) { const t = k / n, u = 1 - t; line([u * u * u * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p[0], u * u * u * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p[1]]); }
  };
  const quad = (c: Pt, p: Pt) => cubic([cur[0] + (2 / 3) * (c[0] - cur[0]), cur[1] + (2 / 3) * (c[1] - cur[1])], [p[0] + (2 / 3) * (c[0] - p[0]), p[1] + (2 / 3) * (c[1] - p[1])], p);
  const arc = (rx: number, ry: number, rot: number, large: boolean, sweep: boolean, p: Pt) => {
    // SVG 1.1 appendix F.6.5: endpoints to center.
    rx = Math.abs(rx); ry = Math.abs(ry);
    if (!rx || !ry) return line(p);
    const phi = (rot * Math.PI) / 180, cs = Math.cos(phi), sn = Math.sin(phi);
    const dx = (cur[0] - p[0]) / 2, dy = (cur[1] - p[1]) / 2, x1 = cs * dx + sn * dy, y1 = -sn * dx + cs * dy;
    const l = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry);
    if (l > 1) { rx *= Math.sqrt(l); ry *= Math.sqrt(l); }
    const num2 = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1, den = rx * rx * y1 * y1 + ry * ry * x1 * x1;
    const co = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num2 / den)), cx1 = (co * rx * y1) / ry, cy1 = (-co * ry * x1) / rx;
    const cx = cs * cx1 - sn * cy1 + (cur[0] + p[0]) / 2, cy = sn * cx1 + cs * cy1 + (cur[1] + p[1]) / 2;
    const ang = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    const t1 = ang(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry);
    let dt = ang((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry);
    if (!sweep && dt > 0) dt -= 2 * Math.PI;
    if (sweep && dt < 0) dt += 2 * Math.PI;
    const n = steps(Math.abs(dt) * Math.max(rx, ry));
    for (let k = 1; k <= n; k++) { const t = t1 + (dt * k) / n; line(k === n ? p : [cx + rx * Math.cos(t) * cs - ry * Math.sin(t) * sn, cy + rx * Math.cos(t) * sn + ry * Math.sin(t) * cs]); }
  };
  while (i < d.length) {
    const c = /\s*([MmLlHhVvCcSsQqTtAaZz])/y; c.lastIndex = i;
    const m = c.exec(d);
    if (m) { cmd = m[1]; i = c.lastIndex; }
    else if (/^[\s,]*$/.test(d.slice(i))) break;
    else if (!cmd) throw new Error("path");
    const rel = cmd === cmd.toLowerCase() && cmd !== "z" ? cur : [0, 0] as Pt, at = (x: number, y: number): Pt => [rel[0] + x, rel[1] + y];
    switch (cmd.toUpperCase()) {
      case "M": { const p = at(num(), num()); sub = { pts: [p], closed: false }; out.push(sub); cur = start = p; ctrl = null; cmd = cmd === "m" ? "l" : "L"; break; }
      case "L": line(at(num(), num())); ctrl = null; break;
      case "H": line([cmd === "h" ? cur[0] + num() : num(), cur[1]]); ctrl = null; break;
      case "V": line([cur[0], cmd === "v" ? cur[1] + num() : num()]); ctrl = null; break;
      case "C": { const c1 = at(num(), num()), c2 = at(num(), num()), p = at(num(), num()); cubic(c1, c2, p); ctrl = c2; break; }
      case "S": { const c1: Pt = ctrl ? [2 * cur[0] - ctrl[0], 2 * cur[1] - ctrl[1]] : cur, c2 = at(num(), num()), p = at(num(), num()); cubic(c1, c2, p); ctrl = c2; break; }
      case "Q": { const q = at(num(), num()), p = at(num(), num()); quad(q, p); ctrl = q; break; }
      case "T": { const q: Pt = ctrl ? [2 * cur[0] - ctrl[0], 2 * cur[1] - ctrl[1]] : cur, p = at(num(), num()); quad(q, p); ctrl = q; break; }
      case "A": { const rx = num(), ry = num(), rot = num(), large = flag(), sweep = flag(); arc(rx, ry, rot, large, sweep, at(num(), num())); ctrl = null; break; }
      case "Z": if (sub) sub.closed = true; cur = start; sub = null; ctrl = null; cmd = ""; break;
    }
  }
  return out;
}

const ellipse = (cx: number, cy: number, rx: number, ry: number, n: number): Pt[] => Array.from({ length: n }, (_, k) => [cx + rx * Math.cos((2 * Math.PI * k) / n), cy + ry * Math.sin((2 * Math.PI * k) / n)] as Pt);

/** An outline as polygons: a quad per segment and a round disc at each joint and (for round or square caps) each end. */
function strokePolys(subs: { pts: Pt[]; closed: boolean }[], hw: number, cap: string): Pt[][] {
  const polys: Pt[][] = [];
  const disc = (p: Pt) => polys.push(ellipse(p[0], p[1], hw, hw, Math.max(8, Math.min(24, Math.ceil(hw * 2)))));
  for (const { pts, closed } of subs) {
    const ps = closed ? [...pts, pts[0]] : pts;
    for (let k = 1; k < ps.length; k++) {
      let [a, b] = [ps[k - 1], ps[k]];
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
      if (!l) continue;
      const nx = (-dy / l) * hw, ny = (dx / l) * hw;
      if (cap === "square" && !closed && k === 1) a = [a[0] - (dx / l) * hw, a[1] - (dy / l) * hw];
      if (cap === "square" && !closed && k === ps.length - 1) b = [b[0] + (dx / l) * hw, b[1] + (dy / l) * hw];
      // Wound the same way as the discs, so overlaps add up under the nonzero rule instead of cancelling.
      polys.push([[a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny], [b[0] + nx, b[1] + ny], [a[0] + nx, a[1] + ny]]);
      if (k < ps.length - 1 || closed || cap === "round") disc(b);
      if (k === 1 && !closed && cap === "round") disc(a);
    }
  }
  return polys;
}

/** An SVG logo drawn to fit `box` x `box`, or null when it has nothing drawable or is too heavy. */
export function rasterSvg(src: string, box: number): Img | null {
  const svg = parseXml(src);
  if (!svg) return null;
  const vb = nums(svg.a.viewBox);
  const vw = vb.length === 4 && vb[2] > 0 ? vb[2] : len(svg.a.width, 0, 0), vh = vb.length === 4 && vb[3] > 0 ? vb[3] : len(svg.a.height, 0, 0);
  if (!(vw > 0 && vh > 0)) return null;
  const { w, h } = fit(vw, vh, box), SW = w * SS, SH = h * SS;
  const acc = new Float64Array(SW * SH * 4);

  // Gradients and class styles first: they may be defined after their use.
  const grads = new Map<string, Grad & { href?: string }>(), classes = new Map<string, string>();
  const walk = (n: Node, f: (n: Node) => void) => { f(n); n.kids.forEach((k) => walk(k, f)); };
  walk(svg, (n) => {
    if (n.name === "style") for (const [, sel, body] of n.text.matchAll(/([^{}]+)\{([^}]*)\}/g)) for (const s of sel.split(",")) { const c = /^\s*\.([\w-]+)\s*$/.exec(s); if (c) classes.set(c[1], (classes.get(c[1]) ?? "") + ";" + body); }
    if ((n.name === "linearGradient" || n.name === "radialGradient") && n.a.id) {
      const stops = n.kids.filter((k) => k.name === "stop").map((k) => {
        const st = Object.fromEntries((k.a.style ?? "").split(";").map((d) => d.split(":").map((x) => x.trim())).filter((d) => d.length === 2));
        const c = parseColor(st["stop-color"] ?? k.a["stop-color"] ?? "#000") ?? [0, 0, 0, 0], o = parseFloat(st["stop-opacity"] ?? k.a["stop-opacity"] ?? "1");
        return { at: Math.min(1, Math.max(0, len(k.a.offset, 1, 0))), c: [c[0], c[1], c[2], c[3] * (Number.isNaN(o) ? 1 : o)] as Stop["c"] };
      });
      grads.set(n.a.id, { kind: n.name === "linearGradient" ? "linear" : "radial", units: n.a.gradientUnits ?? null, a: n.a, stops, href: n.a.href?.replace(/^#/, "") });
    }
  });
  // A gradient that only points at another one takes its stops (and units, when it has none of its own).
  for (const g of grads.values()) { const base = g.href ? grads.get(g.href) : undefined; if (base && !g.stops.length) g.stops = base.stops; if (base && !g.units) g.units = base.units; }

  const paintOf = (v: string | undefined): Paint => {
    if (!v) return { kind: "none" };
    const u = /^url\(\s*['"]?#([^'")]+)['"]?\s*\)/.exec(v.trim());
    if (u) { const g = grads.get(u[1]); return g && g.stops.length ? { kind: "grad", g } : { kind: "none" }; }
    const c = parseColor(v);
    return c ? { kind: "solid", c } : { kind: "none" };
  };

  type Style = { fill: string; stroke: string; sw: string; rule: string; cap: string; op: number; fop: number; sop: number };
  let crossings = 0;
  const fillPolys = (polys: Pt[][], paint: Paint, alpha: number, rule: string, bbox: [number, number, number, number], m: M) => {
    if (paint.kind === "none" || alpha <= 0) return;
    // Where each edge crosses each sample row's middle, with its direction: x0, dir, x1, dir, ...
    const rows = new Map<number, number[]>();
    for (const poly of polys) for (let k = 0; k < poly.length; k++) {
      const a = apply(m, poly[k]), b = apply(m, poly[(k + 1) % poly.length]);
      let ax = a[0] * SS, ay = a[1] * SS, bx = b[0] * SS, by = b[1] * SS, dir = 1;
      if (ay === by) continue;
      if (ay > by) { [ax, ay, bx, by] = [bx, by, ax, ay]; dir = -1; }
      for (let sy = Math.max(0, Math.ceil(ay - 0.5)); sy < Math.min(SH, Math.ceil(by - 0.5)); sy++) {
        if (++crossings > MAX_CROSSINGS) throw new Error("too heavy");
        const r = rows.get(sy) ?? (rows.set(sy, []), rows.get(sy)!);
        r.push(ax + ((sy + 0.5 - ay) / (by - ay)) * (bx - ax), dir);
      }
    }
    // Paint in sample space: a solid color, or a gradient's t from the shape's (or the user space's) coordinates.
    let at: (sx: number, sy: number) => Stop["c"];
    if (paint.kind === "solid") at = () => paint.c;
    else {
      const g = paint.g, bb = g.units !== "userSpaceOnUse";
      const u = (v: string | undefined, d: number, i: 0 | 1) => (bb ? bbox[i] + len(v, 1, d) * (bbox[i + 2] - bbox[i]) : len(v, i ? vh : vw, d * (i ? vh : vw)));
      const gm = mul(m, transform(g.a.gradientTransform));
      const stopsAt = (t: number) => {
        const s = g.stops;
        if (t <= s[0].at) return s[0].c;
        for (let k = 1; k < s.length; k++) if (t <= s[k].at) { const f = (t - s[k - 1].at) / (s[k].at - s[k - 1].at || 1); return s[k - 1].c.map((v, j) => v + (s[k].c[j] - v) * f) as Stop["c"]; }
        return s[s.length - 1].c;
      };
      if (g.kind === "linear") {
        const p1 = apply(gm, [u(g.a.x1, 0, 0), u(g.a.y1, 0, 1)]), p2 = apply(gm, [u(g.a.x2, 1, 0), u(g.a.y2, 0, 1)]);
        const dx = (p2[0] - p1[0]) * SS, dy = (p2[1] - p1[1]) * SS, l2 = dx * dx + dy * dy || 1;
        at = (sx, sy) => stopsAt(((sx - p1[0] * SS) * dx + (sy - p1[1] * SS) * dy) / l2);
      } else {
        const c = apply(gm, [u(g.a.cx, 0.5, 0), u(g.a.cy, 0.5, 1)]);
        const r = (bb ? len(g.a.r, 1, 0.5) * Math.max(bbox[2] - bbox[0], bbox[3] - bbox[1]) : len(g.a.r, Math.hypot(vw, vh) / Math.SQRT2, 0.5 * Math.hypot(vw, vh) / Math.SQRT2)) * scaleOf(gm) * SS || 1;
        at = (sx, sy) => stopsAt(Math.hypot(sx - c[0] * SS, sy - c[1] * SS) / r);
      }
    }
    const evenodd = rule === "evenodd";
    for (const [sy, flat] of rows) {
      const yc = sy + 0.5, xs: [number, number][] = [];
      for (let k = 0; k < flat.length; k += 2) xs.push([flat[k], flat[k + 1]]);
      xs.sort((p, q) => p[0] - q[0]);
      let wind = 0;
      for (let k = 0; k < xs.length - 1; k++) {
        wind += xs[k][1];
        if (evenodd ? !((k + 1) % 2) : !wind) continue;
        for (let sx = Math.max(0, Math.ceil(xs[k][0] - 0.5)); sx < Math.min(SW, Math.ceil(xs[k + 1][0] - 0.5)); sx++) {
          const c = at(sx + 0.5, yc), a = c[3] * alpha, i = (sy * SW + sx) * 4, keep = 1 - a;
          acc[i] = c[0] * a + acc[i] * keep; acc[i + 1] = c[1] * a + acc[i + 1] * keep; acc[i + 2] = c[2] * a + acc[i + 2] * keep; acc[i + 3] = a + acc[i + 3] * keep;
        }
      }
    }
  };

  const SKIP = new Set(["defs", "clipPath", "mask", "symbol", "title", "desc", "style", "text", "pattern", "marker", "metadata", "linearGradient", "radialGradient", "filter", "image", "use", "foreignObject"]);
  const draw = (n: Node, m: M, inh: Style, vw2: number, vh2: number) => {
    if (SKIP.has(n.name)) return; // shortcut: <use>, <text>, clip paths and masks are left out; logos mostly draw without them.
    const a = { ...n.a };
    for (const cl of (a.class ?? "").split(/\s+/)) if (classes.has(cl)) for (const d of classes.get(cl)!.split(";")) { const [k, v] = d.split(":").map((x) => x?.trim()); if (k && v) a[k] = v; }
    for (const d of (n.a.style ?? "").split(";")) { const [k, v] = d.split(":").map((x) => x?.trim()); if (k && v) a[k] = v; }
    if (a.display === "none" || a.visibility === "hidden") return;
    const st: Style = { fill: a.fill ?? inh.fill, stroke: a.stroke ?? inh.stroke, sw: a["stroke-width"] ?? inh.sw, rule: a["fill-rule"] ?? inh.rule, cap: a["stroke-linecap"] ?? inh.cap,
      op: inh.op * parseFloat(a.opacity ?? "1"), fop: parseFloat(a["fill-opacity"] ?? String(inh.fop)), sop: parseFloat(a["stroke-opacity"] ?? String(inh.sop)) };
    let mm = mul(m, transform(a.transform));
    if (n.name === "svg" && n !== svg) {
      const x = len(a.x, vw2), y = len(a.y, vh2), w2 = len(a.width, vw2, vw2), h2 = len(a.height, vh2, vh2);
      mm = mul(mm, viewMap(a, x, y, w2, h2));
      const v = nums(a.viewBox);
      for (const k of n.kids) draw(k, mm, st, v.length === 4 ? v[2] : w2, v.length === 4 ? v[3] : h2);
      return;
    }
    if (n.name === "g" || n === svg || n.name === "a" || n.name === "switch") { for (const k of n.kids) draw(k, mm, st, vw2, vh2); return; }
    const sc = scaleOf(mm) * SS, steps = (l: number) => Math.max(2, Math.min(64, Math.ceil((l * sc) / 3)));
    const L = (v: string | undefined, ref: number, d = 0) => len(v, ref, d);
    let subs: { pts: Pt[]; closed: boolean }[] = [];
    switch (n.name) {
      case "path": subs = pathPoints(a.d ?? "", steps); break;
      case "rect": {
        const x = L(a.x, vw2), y = L(a.y, vh2), w2 = L(a.width, vw2), h2 = L(a.height, vh2);
        if (w2 <= 0 || h2 <= 0) return;
        let rx = a.rx !== undefined ? L(a.rx, vw2) : a.ry !== undefined ? L(a.ry, vh2) : 0, ry = a.ry !== undefined ? L(a.ry, vh2) : rx;
        rx = Math.min(rx, w2 / 2); ry = Math.min(ry, h2 / 2);
        if (!rx || !ry) { subs = [{ pts: [[x, y], [x + w2, y], [x + w2, y + h2], [x, y + h2]], closed: true }]; break; }
        const q = steps(Math.max(rx, ry)), pts: Pt[] = [];
        for (const [cx, cy, s] of [[x + w2 - rx, y + ry, -0.5], [x + w2 - rx, y + h2 - ry, 0], [x + rx, y + h2 - ry, 0.5], [x + rx, y + ry, 1]] as const)
          for (let k = 0; k <= q; k++) { const t = Math.PI * (s + k / (2 * q)); pts.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]); }
        subs = [{ pts, closed: true }]; break;
      }
      case "circle": case "ellipse": {
        const rx = n.name === "circle" ? L(a.r, Math.hypot(vw2, vh2) / Math.SQRT2) : L(a.rx, vw2), ry = n.name === "circle" ? rx : L(a.ry, vh2);
        if (rx <= 0 || ry <= 0) return;
        subs = [{ pts: ellipse(L(a.cx, vw2), L(a.cy, vh2), rx, ry, Math.max(12, steps(2 * Math.PI * Math.max(rx, ry)))), closed: true }]; break;
      }
      case "line": subs = [{ pts: [[L(a.x1, vw2), L(a.y1, vh2)], [L(a.x2, vw2), L(a.y2, vh2)]], closed: false }]; break;
      case "polygon": case "polyline": {
        const v = nums(a.points), pts: Pt[] = [];
        for (let k = 0; k + 1 < v.length; k += 2) pts.push([v[k], v[k + 1]]);
        subs = [{ pts, closed: n.name === "polygon" }]; break;
      }
      default: return;
    }
    if (!subs.length) return;
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (const s of subs) for (const [x, y] of s.pts) { bx0 = Math.min(bx0, x); by0 = Math.min(by0, y); bx1 = Math.max(bx1, x); by1 = Math.max(by1, y); }
    const bbox: [number, number, number, number] = [bx0, by0, bx1, by1];
    if (n.name !== "line" && n.name !== "polyline") fillPolys(subs.map((s) => s.pts), paintOf(st.fill), st.op * st.fop, st.rule, bbox, mm);
    else if (n.name === "polyline") fillPolys([subs[0].pts], paintOf(st.fill), st.op * st.fop, st.rule, bbox, mm);
    const hw = len(st.sw, Math.hypot(vw2, vh2) / Math.SQRT2, 1) / 2;
    if (hw > 0 && st.stroke && st.stroke !== "none") fillPolys(strokePolys(subs, hw, st.cap), paintOf(st.stroke), st.op * st.sop, "nonzero", bbox, mm);
  };

  try {
    draw(svg, vb.length === 4 && vb[2] > 0 && vb[3] > 0 ? viewMap(svg.a, 0, 0, w, h) : [w / vw, 0, 0, h / vh, 0, 0], { fill: "#000", stroke: "none", sw: "1", rule: "nonzero", cap: "butt", op: 1, fop: 1, sop: 1 }, vw, vh);
  } catch { return null; }
  // Samples down to pixels.
  const px = new Float64Array(w * h * 4);
  for (let sy = 0; sy < SH; sy++) for (let sx = 0; sx < SW; sx++) {
    const i = (sy * SW + sx) * 4, o = (Math.floor(sy / SS) * w + Math.floor(sx / SS)) * 4;
    for (let j = 0; j < 4; j++) px[o + j] += acc[i + j];
  }
  const img = resolve(px, w, h, SS * SS);
  return img.data.some((v, i) => i % 4 === 3 && v > 0) ? img : null;
}
