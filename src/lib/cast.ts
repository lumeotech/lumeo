import { hexToRgb } from "./color.ts";
import { lightField, stillOf, type Scene } from "./finish.ts";
import { picture } from "./picture.ts";
import { openShader } from "./shader-scene.ts";

/**
 * Cast: the kit's logo as a solid object, in a surface a GPU node rendered. The surface is a black and white picture that
 * knows nothing of the brand, so one render serves every kit. The logo is only read here, in the browser: its outline
 * becomes a distance field, a shader gives that depth, wraps the surface around it and lights it in the kit's colors.
 * Same logo, surface and kit: same picture.
 */

/** Samples a side of the outline's distance field, and how much of it the logo fills. */
export const FIELD = 512;
export const FILL = 0.72;

/** Squared distance from each cell to the nearest set cell (Felzenszwalb and Huttenlocher), in cells. */
function distances(set: Uint8Array, n: number): Float64Array {
  const far = 1e12, out = Float64Array.from(set, (v) => (v ? 0 : far)), v = new Int32Array(n), z = new Float64Array(n + 1), f = new Float64Array(n);
  const line = (at: number, step: number) => {
    for (let i = 0; i < n; i++) f[i] = out[at + i * step];
    let k = 0;
    v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < n; q++) {
      let s = 0;
      do { const p = v[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * q - 2 * p); } while (s <= z[k] && --k >= 0);
      v[++k] = q; z[k] = s; z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; out[at + q * step] = (q - v[k]) ** 2 + f[v[k]]; }
  };
  for (let x = 0; x < n; x++) line(x, n);
  for (let y = 0; y < n; y++) line(y * n, 1);
  return out;
}

/** Distance to the outline in field widths: below zero inside. `mask` is n × n, 1 inside. */
export function outlineField(mask: Uint8Array, n: number): Float32Array {
  const out = distances(mask, n), into = distances(mask.map((v) => 1 - v), n);
  return Float32Array.from(mask, (m, i) => (m ? 0.5 - Math.sqrt(into[i]) : Math.sqrt(out[i]) - 0.5) / n);
}

/**
 * How far the shape puffs up at each point when it is filled like a balloon, squared, in field widths. The film over the
 * outline solves Poisson's equation (a straight bar gets a half circle), from a coarse grid to the full one. `field` is
 * the distance to the outline, n × n, n a power of two.
 */
export function puffField(field: Float32Array, n: number): Float32Array {
  let film = new Float32Array(0);
  for (let m = Math.min(64, n); m <= n; m *= 2) {
    const k = n / m, next = new Float32Array(m * m), inside = new Uint8Array(m * m);
    for (let y = 1; y < m - 1; y++) for (let x = 1; x < m - 1; x++) {
      const i = y * m + x;
      inside[i] = field[(y * k + (k >> 1)) * n + x * k + (k >> 1)] < 0 ? 1 : 0;
      if (inside[i] && film.length) next[i] = film[(y >> 1) * (m / 2) + (x >> 1)];
    }
    const load = 2 / (m * m), over = 2 / (1 + Math.PI / (m * 0.4));
    for (let pass = film.length ? 60 : 200; pass--; ) for (let i = m; i < m * m - m; i++) if (inside[i]) next[i] += over * ((next[i - 1] + next[i + 1] + next[i - m] + next[i + m] + load) / 4 - next[i]);
    film = next;
  }
  return film;
}

const gap = (p: ArrayLike<number>, i: number, c: readonly number[]) => Math.abs(p[i] - c[0]) + Math.abs(p[i + 1] - c[1]) + Math.abs(p[i + 2] - c[2]);

/**
 * The logo's shape from its pixels (RGBA, n × n, with empty room around it), or null when there is none to cast. A
 * logo that comes on a solid plate is cut from the plate: what differs from the plate's color is the shape.
 */
export function logoShape(rgba: ArrayLike<number>, n: number): Uint8Array | null {
  const ink = Uint8Array.from({ length: n * n }, (_, i) => (rgba[i * 4 + 3] > 127 ? 1 : 0)), solid = fillGlass(ink, rgba, n);
  let x0 = n, y0 = n, x1 = -1, y1 = -1, area = 0;
  solid.forEach((v, i) => { if (!v) return; const x = i % n, y = (i / n) | 0; area++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
  if (area < n * n * 0.004) return null;
  // A plate is a filled square, squircle or disc (a disc fills 79% of its box). On glass, the light is not a mark.
  if (solid !== ink || area / ((x1 - x0 + 1) * (y1 - y0 + 1)) < 0.75) return solid;
  const seen = new Map<number, number>();
  // The plate's color is the commonest one along the shape's own rim.
  const rim = outlineField(solid, n);
  for (let i = 0; i < n * n; i++) if (solid[i] && rim[i] > -0.02 && rim[i] < -0.004) { const k = ((rgba[i * 4] >> 4) << 8) | ((rgba[i * 4 + 1] >> 4) << 4) | (rgba[i * 4 + 2] >> 4); seen.set(k, (seen.get(k) ?? 0) + 1); }
  const top = [...seen].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (top === undefined) return solid;
  const plate = [((top >> 8) & 15) * 16 + 8, ((top >> 4) & 15) * 16 + 8, (top & 15) * 16 + 8];
  const mark = solid.map((v, i) => (v && rim[i] < -0.006 && gap(rgba, i * 4, plate) > 110 ? 1 : 0));
  const left = mark.reduce((a, b) => a + b, 0);
  if (left < area * 0.03 || left > area * 0.9) return solid;
  // A mark has an edge against its plate. A plate that only fades from color to color has none, and is its own shape.
  const d = Math.max(1, Math.round(n / 256));
  let sharp = 0, edges = 0;
  for (let i = d * (n + 1); i < n * (n - d) - d; i++) for (const s of [d, d * n]) if (mark[i] !== mark[i + 1] && s === d || mark[i] !== mark[i + n] && s !== d) {
    if (!solid[i - s] || !solid[i + s]) continue;
    edges++;
    if (gap(rgba, (i - s) * 4, [rgba[(i + s) * 4], rgba[(i + s) * 4 + 1], rgba[(i + s) * 4 + 2]]) > 80) sharp++;
  }
  return sharp > edges / 2 ? mark : solid;
}

/** A glass logo has see-through patches inside: those are part of the object. A hole is empty but for its soft rim. */
function fillGlass(solid: Uint8Array, rgba: ArrayLike<number>, n: number): Uint8Array {
  const done = solid.slice(), out = solid.slice(), area = solid.reduce((a, b) => a + b, 0);
  let glass = 0;
  for (let i = 0; i < n * n; i++) {
    if (done[i]) continue;
    const patch = [i];
    let tinted = 0, open = false;
    done[i] = 1;
    for (let k = 0; k < patch.length; k++) {
      const at = patch[k], x = at % n;
      if (rgba[at * 4 + 3] > 16) tinted++;
      if (x === 0 || x === n - 1 || at < n || at >= n * (n - 1)) open = true;
      for (const to of [x > 0 ? at - 1 : -1, x < n - 1 ? at + 1 : -1, at - n, at + n]) if (to >= 0 && to < n * n && !done[to]) { done[to] = 1; patch.push(to); }
    }
    if (open || tinted < patch.length * 0.3) continue;
    glass += tinted;
    for (const at of patch) out[at] = 1;
  }
  // The small counter of a letter in a small file is mostly soft rim too, but there is very little of it.
  return glass > area * 0.02 ? out : solid;
}

/** The box around a shape, squared off: its middle and its longer side, in cells. */
export function boxOf(mask: Uint8Array, n: number) {
  let x0 = n, y0 = n, x1 = -1, y1 = -1;
  mask.forEach((v, i) => { if (!v) return; const x = i % n, y = (i / n) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
  return { cx: (x0 + x1 + 1) / 2, cy: (y0 + y1 + 1) / 2, side: Math.max(x1 - x0, y1 - y0) + 1 };
}

/** Three box blurs of radius r, close to a Gaussian. */
export function blur(field: Float32Array, w: number, h: number, r: number): Float32Array {
  let from = Float32Array.from(field), to = new Float32Array(w * h);
  const pass = (count: number, along: number, lines: number, across: number) => {
    for (let l = 0; l < lines; l++) {
      const at = (i: number) => from[l * across + Math.min(count - 1, Math.max(0, i)) * along];
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += at(i);
      for (let i = 0; i < count; i++) { to[l * across + i * along] = sum / (2 * r + 1); sum += at(i + r + 1) - at(i - r); }
    }
    [from, to] = [to, from];
  };
  for (let k = 0; k < 3; k++) { pass(w, 1, h, w); pass(h, w, w, 1); }
  return from;
}

/**
 * A surface as heights from 0 to 1, without the grain of its picture: what is smaller than about 2% of its width goes. `steep` is its typical slope per picture width, so every surface can be given the same relief.
 */
export function relief(field: Float32Array, w: number, h: number): { height: Float32Array; steep: number } {
  const from = blur(field, w, h, Math.max(1, Math.round(w / 150)));
  const sorted = Float32Array.from(from).sort(), lo = sorted[Math.floor(sorted.length * 0.01)], hi = sorted[Math.floor(sorted.length * 0.99)], span = Math.max(hi - lo, 1e-4);
  const height = from.map((v) => Math.max(0, Math.min(1, (v - lo) / span)));
  let sum = 0;
  for (let i = 0; i < height.length - w - 1; i++) sum += (height[i + 1] - height[i]) ** 2 + (height[i + w] - height[i]) ** 2;
  return { height, steep: Math.sqrt(sum / height.length) * w };
}

/** How a surface takes light. Chrome and liquid are mirrors, liquid with deeper folds; their order is the shader's. */
export const LOOKS = ["chrome", "liquid", "satin", "holo"] as const;
/** `back`: the scene drawn by code (shader-scene.ts) that the object floats before and mirrors. */
export type CastSurface = { src: string; look: (typeof LOOKS)[number]; back: string };
const BUMP: Record<CastSurface["look"], number> = { chrome: 0.012, liquid: 0.09, satin: 0.2, holo: 0.06 };

const VERT = `#version 300 es
void main() { vec2 v = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(v * 2.0 - 1.0, 0.0, 1.0); }`;

const FRAG = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uShape, uSkin, uBack; uniform vec2 uSize; uniform vec3 uGround, uAccent, uExtra; uniform float uAt, uLight, uWide, uDeep, uRound, uBump, uFar; uniform int uLook; uniform bool uClear;
out vec4 color;
const int SATIN = 2, HOLO = 3;
const float PUFF = 0.11, SCALE = 0.62, WALL = -0.4;
mat3 turn;
/** 1 where the last look met the object, 0 where it passed by. */
float met;
/** At a point of the logo: the distance to its outline, and how far it puffs up there. */
vec2 shape(vec2 p) {
  vec2 q = vec2(p.x, -p.y) + 0.5, n = vec2(${FIELD}.0);
  // Cubic, so the edge has no steps when the light runs along it.
  vec2 u = q * n - 0.5, f = fract(u); u -= f;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, w3 = f * f * f / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0, w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3, a = (u - 0.5 + w1 / g0) / n, b = (u + 1.5 + w3 / g1) / n;
  vec2 d = g0.y * (g0.x * texture(uShape, a).rg + g1.x * texture(uShape, vec2(b.x, a.y)).rg) + g1.y * (g0.x * texture(uShape, vec2(a.x, b.y)).rg + g1.x * texture(uShape, b).rg);
  vec2 o = max(abs(p) - 0.5, 0.0);
  return vec2(d.x + length(o), sqrt(max(d.y, 0.0)));
}
float solid(vec3 p) {
  vec2 s = shape(p.xy), w = vec2(s.x + uRound, abs(p.z) - uDeep - PUFF * (1.0 - exp(-s.y / PUFF)) + uRound);
  return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)) - uRound;
}
float skin(vec2 q) { return texture(uSkin, q).r; }
float fold(vec2 q) { return texture(uSkin, q).g; }
/** The surface wrapped around the object: each side takes it from its own direction. */
float wrap(vec3 p, vec3 n) {
  vec3 w = pow(abs(n), vec3(8.0)); w /= w.x + w.y + w.z;
  return w.z * skin(p.xy * SCALE + 0.5) + w.x * skin(p.zy * SCALE + 0.31) + w.y * skin(p.xz * SCALE + 0.73);
}
vec3 normalAt(vec3 p) {
  vec2 e = vec2(0.004, -0.004);
  return normalize(e.xyy * solid(p + e.xyy) + e.yyx * solid(p + e.yyx) + e.yxy * solid(p + e.yxy) + e.xxx * solid(p + e.xxx));
}
float march(vec3 o, vec3 d, float from, float to) {
  float t = from;
  for (int i = 0; i < 150; i++) { float s = solid(o + d * t); if (s < 0.0005) return t; t += s * 0.6; if (t > to) break; }
  return -1.0;
}
/** A studio around the object: one long softbox above, a narrow one at the side, a dim floor. */
float studio(vec3 d, vec3 key) {
  float box = smoothstep(0.55, 0.97, dot(d, key)), side = smoothstep(0.2, 0.03, abs(d.x - 0.6)) * smoothstep(-0.6, 0.3, d.y);
  return box + side * 0.28 + 0.1 * smoothstep(-0.3, 1.0, d.y);
}
/** How much of the lamp reaches a point, with a soft edge. */
float reach(vec3 o, vec3 d, float to) {
  float lit = 1.0, t = 0.01;
  for (int i = 0; i < 48; i++) { float s = solid(o + d * t); if (s < 0.0006) return 0.0; lit = min(lit, 7.0 * s / t); t += clamp(s, 0.008, 0.12); if (t > to) break; }
  return smoothstep(0.0, 1.0, lit);
}
/** What a mirror sees: the GPU picture, bent around the object, with the studio's lamps in front of it. */
float world(vec3 d, vec3 lamp) {
  vec2 at = d.xy / (2.0 * sqrt(d.x * d.x + d.y * d.y + (d.z + 1.0) * (d.z + 1.0)) + 0.001);
  return smoothstep(0.15, 0.85, fold(at * 0.8 + vec2(0.5 + uLight * 0.14, 0.5))) * 0.75 + studio(d, lamp) * 0.75;
}
/** Dark to light through the kit: its ground, its accent (turning to the fourth color on one side), white. */
vec3 tone(float v, float side) {
  vec3 mid = mix(uAccent, uExtra, side);
  // The dark end is the kit's ground, or a deep shade of the color when the ground is light.
  vec3 deep = mix(uGround * 0.35 + mid * 0.05, mid * mid * 0.22, smoothstep(0.1, 0.5, dot(uGround, vec3(0.2126, 0.7152, 0.0722))));
  return v < 0.5 ? mix(deep, mid, smoothstep(0.0, 0.5, v)) : mix(mid, vec3(1.0), smoothstep(0.5, 1.15, v));
}
/** The scene behind, as a lens close to the object sees it: out of focus, dimmed, and darker where the object's shadow falls. */
vec3 backdrop(vec2 uv, float lit) {
  vec3 c = vec3(0.0);
  // Nine looks at a small version of it, in a ring, or the blur would show its pixels.
  for (int i = 0; i < 9; i++) { float a = float(i) * 0.698; c += pow(textureLod(uBack, uv + 0.5 + (i == 8 ? 0.0 : 0.007) * vec2(cos(a), sin(a)), 3.0).rgb, vec3(2.2)); }
  return c / 9.0 * mix(0.08, 0.42, lit) * mix(1.0, 0.7, smoothstep(0.2, 0.75, length(uv)));
}
vec3 look(vec2 px) {
  // The camera and the backdrop stand still; the object turns, so its side of the work is done in its own space.
  vec2 uv = (px - 0.5 * uSize) / uSize.y;
  mat3 back = transpose(turn);
  vec3 eye = vec3(0.0, 0.0, 3.4), ray = normalize(vec3(uv * mix(0.45, 0.36, uWide) * uFar, -1.0)), ro = back * eye, rd = back * ray;
  vec3 lamp = normalize(vec3(mix(1.7, -0.78, uLight), 0.62, 0.62)), key = back * lamp;
  const vec2 e = vec2(0.004, 0.0);
  float t = march(ro, rd, 2.4, 3.9);
  vec3 c;
  met = t < 0.0 ? 0.0 : 1.0;
  if (t < 0.0) {
    if (uClear) return vec3(0.0);
    vec3 q = eye + ray * ((WALL - eye.z) / ray.z);
    c = backdrop(uv, reach(back * q, key, 2.2));
  } else {
    vec3 p = ro + rd * t, n = normalAt(p);
    // The picture's light and dark are the surface's height.
    float h = wrap(p, n);
    vec3 g = (vec3(wrap(p + e.xyy, n), wrap(p + e.yxy, n), wrap(p + e.yyx, n)) - vec3(wrap(p - e.xyy, n), wrap(p - e.yxy, n), wrap(p - e.yyx, n))) / (2.0 * e.x);
    vec3 b = normalize(n - (g - n * dot(g, n)) * uBump * mix(0.5, 1.0, abs(n.z)));
    vec3 vb = turn * b, r = turn * reflect(rd, b);
    float lit = reach(p + n * 0.01, key, 0.8), near = clamp(0.35 + 0.65 * solid(p + n * 0.07) / 0.07, 0.0, 1.0);
    float diff = max(dot(b, key), 0.0) * lit, edge = pow(1.0 - max(dot(b, -rd), 0.0), 4.0), side = smoothstep(0.1, 0.9, vb.x);
    if (uLook == SATIN) {
      float soft = smoothstep(0.35, 1.0, dot(r, lamp));
      c = (mix(uAccent, uExtra, side * 0.85) * (0.14 + 0.85 * diff + side * 0.3) + mix(uAccent, vec3(1.0), 0.4) * soft * 0.35 * mix(0.3, 1.0, lit) + mix(uAccent, vec3(1.0), 0.5) * edge * 0.25) * near;
    } else if (uLook == HOLO) {
      float m = dot(b, -rd) * 1.7 + h * 0.5 + p.y * 0.9 - p.x * 0.5 + uLight * 0.6, x = 0.5 + 0.5 * cos(6.2832 * m), y = 0.5 + 0.5 * cos(6.2832 * (m + 0.36));
      vec3 film = mix(mix(uAccent, uExtra, x), vec3(1.0), y * y * 0.6);
      c = film * (0.22 + 0.5 * diff + 0.45 * world(r, lamp)) * near + studio(r, lamp) * 0.4 + film * edge * 0.6;
    } else {
      // Chrome and liquid: only what they reflect.
      float v = world(r, lamp);
      vec3 steel = tone(v * mix(0.75, 1.0, lit) * 0.95, side);
      // More silver than color, so it parts from the scene it stands before.
      c = mix(steel, vec3(dot(steel, vec3(0.2126, 0.7152, 0.0722))) * 1.35, 0.45) * 1.15 * mix(0.55, 1.0, near) + vec3(1.0) * edge * 0.35;
    }
  }
  return pow(c / (1.0 + 0.22 * c), vec3(1.0 / 2.2));
}
void main() {
  // It turns from its right side to its left and never shows its back, where a letter would read mirrored.
  float s = 1.0 - uAt; s = s * s * s;
  float y = mix(-0.5, -0.24, uWide) + s * mix(1.45, 0.95, uWide), x = mix(0.2, 0.12, uWide) + s * 0.25;
  // See-through (a sticker): it sways evenly about its front, uAt from -1 to 1.
  if (uClear) { y = uAt * mix(0.62, 0.45, uWide); x = 0.12; }
  turn = mat3(1.0, 0.0, 0.0, 0.0, cos(x), sin(x), 0.0, -sin(x), cos(x)) * mat3(cos(y), 0.0, -sin(y), 0.0, 1.0, 0.0, sin(y), 0.0, cos(y));
  vec3 c = vec3(0.0);
  float a = 0.0;
  for (int i = 0; i < 4; i++) { c += look(gl_FragCoord.xy + vec2(float(i & 1) - 0.5, float(i >> 1) - 0.5) * 0.5 + vec2(float(i >> 1) - 0.5, 0.5 - float(i & 1)) * 0.2); a += met; }
  color = vec4(c / 4.0, uClear ? a / 4.0 : 1.0);
}`;

/** A wordmark: more than twice and a half as wide as it is high. */
function wideOf(mask: Uint8Array, n: number) {
  let top = n, bottom = -1;
  mask.forEach((v, i) => { if (v) { const y = (i / n) | 0; top = Math.min(top, y); bottom = Math.max(bottom, y); } });
  return boxOf(mask, n).side > (bottom - top + 1) * 2.5;
}

type Outline = { field: Float32Array; wide: boolean; /** Where the logo sits in the pixels it was read from. */ cx: number; cy: number; zoom: number };

/** The slow part of reading a logo, from its pixels alone, so a worker can do it. `grain`: how wide one pixel of the logo's own file is here, 0 for an SVG. */
export function outlineOf(data: ArrayLike<number>, n: number, grain: number): Outline | null {
  const shape = logoShape(data, n);
  if (!shape) return null;
  const fine = outlineField(shape, n), box = boxOf(shape, n), zoom = box.side / (n * FILL);
  const read = (x: number, y: number) => fine[Math.min(n - 1, Math.max(0, y)) * n + Math.min(n - 1, Math.max(0, x))];
  const field = Float32Array.from({ length: FIELD * FIELD }, (_, i) => {
    const x = box.cx + ((i % FIELD) + 0.5 - FIELD / 2) * 2 * zoom - 0.5, y = box.cy + (((i / FIELD) | 0) + 0.5 - FIELD / 2) * 2 * zoom - 0.5, a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b;
    return ((read(a, b) * (1 - u) + read(a + 1, b) * u) * (1 - v) + (read(a, b + 1) * (1 - u) + read(a + 1, b + 1) * u) * v) / zoom;
  });
  // The outline was read pixel by pixel; without this its steps show as stripes down the sides.
  // A thin mark gets less of it, or its letters would melt together.
  const thick = -field.reduce((a, b) => Math.min(a, b), 0) * FIELD;
  // A small PNG has steps of its own, as wide as its pixels.
  const step = grain / zoom;
  return { field: blur(field, FIELD, FIELD, Math.max(1, Math.min(3, Math.round(thick / 8)), Math.min(6, Math.round(Math.min(step, thick / 3) * 0.6)))), wide: wideOf(shape, n), cx: box.cx, cy: box.cy, zoom };
}

/** A logo ready to be drawn at any size. Without a viewBox an SVG does not grow with the box it is drawn in, so it gets one. */
export async function logoPicture(src: string): Promise<HTMLImageElement> {
  const file = await picture(src), bare = /^data:image\/svg\+xml;base64,(.+)$/.exec(src), text = bare ? atob(bare[1]) : "";
  return bare && !/viewBox/i.test(text) ? picture(`data:image/svg+xml;base64,${btoa(text.replace(/<svg\b/, `<svg viewBox="0 0 ${file.naturalWidth || 300} ${file.naturalHeight || 150}"`))}`) : file;
}

/** The logo's distance field, read at twice its size so its edge is smooth, with its empty margins left out, and the logo itself in the same place (`ink`). Null when the logo has no shape to cast. */
export async function readLogo(src: string, outline: (data: Uint8ClampedArray, n: number, grain: number) => Outline | null | Promise<Outline | null> = outlineOf): Promise<{ field: Float32Array; wide: boolean; ink: HTMLCanvasElement } | null> {
  const img = await logoPicture(src), n = FIELD * 2;
  const cut = document.createElement("canvas"), long = Math.max(img.naturalWidth, img.naturalHeight) || n, k = (n * FILL) / long;
  cut.width = cut.height = n;
  const ctx = cut.getContext("2d", { willReadFrequently: true })!, w = (img.naturalWidth || n) * k, h = (img.naturalHeight || n) * k;
  ctx.imageSmoothingQuality = "high";
  const pixels = () => { ctx.drawImage(img, (n - w) / 2, (n - h) / 2, w, h); return ctx.getImageData(0, 0, n, n).data; };
  let data = pixels(), near = 1;
  const ink = Uint8Array.from({ length: n * n }, (_, i) => (data[i * 4 + 3] > 127 ? 1 : 0));
  if (!ink.includes(1)) return null;
  // A small mark in a large empty file is drawn again, closer, so it is neither missed nor coarse.
  const around = boxOf(ink, n);
  if (around.side < n * FILL * 0.8) {
    near = (n * FILL) / around.side;
    ctx.clearRect(0, 0, n, n);
    ctx.setTransform(near, 0, 0, near, n / 2 - around.cx * near, n / 2 - around.cy * near);
    data = pixels();
  }
  const read = await outline(data, n, /^data:image\/svg|\.svg$/.test(src) ? 0 : ((FIELD * FILL) / long) * near);
  if (!read) return null;
  const { cx, cy, zoom, field, wide } = read, own = document.createElement("canvas"), side = n * zoom;
  own.width = own.height = FIELD;
  own.getContext("2d")!.drawImage(cut, cx - side / 2, cy - side / 2, side, side, 0, 0, FIELD, FIELD);
  return { ink: own, field, wide };
}

/** The cast before a wall of the same surface, `size` pixels square, with the logo in the middle half, or smaller by `far` before the same wall. `draw(at)`: 0 turned the other way, 1 at rest. `clear`: no wall, the logo alone on a see-through ground, and `draw` takes its turn from -1 to 1. Throws when the logo has no shape or WebGL 2 is missing. */
export async function openCast(logo: string, surface: CastSurface, palette: string[], size = 1600, far = 1, clear = false): Promise<Scene> {
  const [read, skin] = await Promise.all([readLogo(logo), picture(surface.src)]);
  if (!read) throw new Error("This logo has no outline to cast");
  const { field: shape, wide } = read;
  const w = skin.naturalWidth, h = skin.naturalHeight, cut = document.createElement("canvas");
  cut.width = w; cut.height = h;
  const ctx = cut.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(skin, 0, 0);
  const { height, steep } = relief(lightField(ctx.getImageData(0, 0, w, h).data), w, h), folds = blur(height, w, h, Math.round(w / 90));
  // Two channels: the surface, and its widest folds for the backdrop.
  const skins = Float32Array.from({ length: w * h * 2 }, (_, i) => (i % 2 ? folds : height)[i >> 1]);

  const back = openShader(surface.back, palette, size);
  back.draw(1);
  const puff = blur(puffField(shape, FIELD), FIELD, FIELD, 2), shapes = Float32Array.from({ length: FIELD * FIELD * 2 }, (_, i) => (i % 2 ? puff : shape)[i >> 1]);

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const gl = canvas.getContext("webgl2", { antialias: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error("WebGL 2 is not available");
  const close = () => gl.getExtension("WEBGL_lose_context")?.loseContext();
  try {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.warn("[cast]", gl.getShaderInfoLog(shader));
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("The cast did not compile");
    gl.useProgram(program);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    const at = (name: string) => gl.getUniformLocation(program, name);
    for (const [unit, name, tw, th, values, edge, kind, parts] of [[0, "uShape", FIELD, FIELD, shapes, gl.CLAMP_TO_EDGE, gl.getExtension("OES_texture_float_linear") ? gl.RG32F : gl.RG16F, gl.RG], [1, "uSkin", w, h, skins, gl.MIRRORED_REPEAT, gl.RG16F, gl.RG]] as const) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, kind, tw, th, 0, parts, gl.FLOAT, values);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, edge], [gl.TEXTURE_WRAP_T, edge]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.uniform1i(at(name), unit);
    }
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, back.canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.uniform1i(at("uBack"), 2);
    back.close();
    gl.uniform2f(at("uSize"), size, size);
    const light = (hex: string) => hexToRgb(hex).map((v) => (v / 255) ** 2.2) as [number, number, number];
    gl.uniform3f(at("uGround"), ...light(palette[0]));
    gl.uniform3f(at("uAccent"), ...light(palette[1] ?? palette[0]));
    gl.uniform3f(at("uExtra"), ...light(palette[3] ?? palette[1] ?? palette[0]));
    // A thin mark gets less depth and a tighter edge, so a wordmark stays readable.
    const thick = -shape.reduce((a, b) => Math.min(a, b), 0);
    gl.uniform1f(at("uDeep"), Math.min(0.045, Math.max(0.01, thick * (wide ? 0.6 : 1))));
    gl.uniform1f(at("uWide"), wide ? 1 : 0);
    gl.uniform1f(at("uFar"), far);
    gl.uniform1f(at("uBump"), BUMP[surface.look] / Math.max(steep, 1));
    gl.uniform1i(at("uLook"), LOOKS.indexOf(surface.look));
    gl.uniform1i(at("uClear"), clear ? 1 : 0);
    gl.uniform1f(at("uRound"), Math.min(0.026, thick * 0.4));
    gl.viewport(0, 0, size, size);
    const uAt = at("uAt"), uLight = at("uLight");
    return { canvas, close, draw: (v) => { gl.uniform1f(uAt, v); gl.uniform1f(uLight, clear ? (v + 1) / 2 : v); gl.drawArrays(gl.TRIANGLES, 0, 3); } };
  } catch (e) {
    close();
    throw e;
  }
}

/** The cast at rest, as a file. */
export const castImage = (logo: string, surface: CastSurface, palette: string[]) => openCast(logo, surface, palette).then(stillOf);
