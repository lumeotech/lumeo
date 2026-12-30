"use client";

import { BufferAttribute, BufferGeometry, Color, DataTexture, DataUtils, DoubleSide, FrontSide, Group, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, LatheGeometry, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, NoToneMapping, PerspectiveCamera, PlaneGeometry, Quaternion, RedFormat, RGBAFormat, Scene, ShaderMaterial, ShapeUtils, SphereGeometry, SRGBColorSpace, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget, type IUniform, type Material, type Texture } from "three";
import { blur } from "@/lib/cast";
import type { Img } from "@/lib/embroider";
import { FLOOR, type Globe, type Pose, type V3 } from "@/lib/globe";
import type { Mark } from "@/lib/logo-mark";
import { area, holes, trace } from "@/lib/morph";

/**
 * The shop window the globe stands in: a painted wall, a lacquered shelf, sun through a paned window on the left and
 * another pane on the right. What is in the water is drawn first, into a picture of its own; the glass then bends every
 * ray into the ball, looks the ray up in that picture, and follows what misses out of the back into the room.
 */
export type Dress = { globe: Globe; mark: Mark; img: Img; base: string; trim: string; floor: string; plate: HTMLCanvasElement | null };
export type Shot = {
  /** Where each globe stands on the shelf, and how it is held. */
  at: V3[]; pose: Pose[];
  eye: V3; look: V3; fov: number; roll?: number;
  /** Seconds past the last step, for a shutter that stays open. */
  ahead?: number;
  /** The eye is in the water of the first globe. */
  within?: boolean;
  /** The patch of sun: its middle and half size, square to the light. */
  sun?: [number, number, number, number];
  /** Where the shelf ends towards the viewer. */
  edge?: number;
};
export type Stage = { dress: (d: Dress[]) => void; paint: (wall: string, shelf: string) => void; size: (w: number, h: number, dpr?: number) => void; draw: (s: Shot) => void; close: () => void };

export const SHELF = -1.36;
const BACK = -1.9, MOST = 3;

const COMMON = `
uniform vec3 uWall, uShelf, uEye; uniform float uFlip, uLinear;
const float SHELF = ${SHELF}, BACK = ${BACK};
const vec3 SUN = vec3(-.6667, .4445, .5983);
vec3 flip(vec3 p) { return uFlip > .5 ? vec3(p.x, 2. * SHELF - p.y, p.z) : p; }
/* A pane or a lamp: a rectangle with hard edges, w wide where they blur into the pixel. */
float box(vec2 p, vec2 c, vec2 h, float w) { vec2 d = abs(p - c) - h, s = smoothstep(vec2(w), vec2(-w), d); return s.x * s.y; }
/* Everything a ray that leaves the globe can meet. */
vec3 room(vec3 p, vec3 d, float soft) {
  const vec3 LO = vec3(-4.2, SHELF, BACK), HI = vec3(4.2, 3.6, 8.);
  vec3 t3 = mix((LO - p) / d, (HI - p) / d, step(0., d));
  float t = min(t3.x, min(t3.y, t3.z)), w = max(.012, t * soft);
  vec3 q = p + d * t, pale = mix(uWall, vec3(.8), .45);
  if (t == t3.z) return d.z < 0. ? uWall * .92 : mix(uWall, vec3(.12), .55) * mix(.25, .55, clamp((q.y - SHELF) / 5., 0., 1.));
  if (t == t3.y) return d.y < 0. ? uShelf * mix(.95, .5, clamp((q.z - BACK) / 8., 0., 1.)) : pale * .85 + 13. * box(q.xz, vec2(.2, 2.2), vec2(1.9, .24), w);
  vec2 s = q.zy;
  if (d.x < 0.) {
    float pane = box(s, vec2(2.7, 1.25), vec2(1.55, 1.5), w) * (1. - box(s, vec2(2.7, 1.25), vec2(.075, 9.), w)) * (1. - box(s, vec2(2.7, 1.45), vec2(9., .075), w));
    return mix(pale * .5, vec3(17., 17.4, 18.), pane);
  }
  float pane = box(s, vec2(1.9, .7), vec2(.62, 1.55), w) * (1. - box(s, vec2(1.9, .7), vec2(9., .07), w));
  return mix(pale * .42, vec3(12.5, 12.2, 11.6), pane);
}
vec4 show(vec3 col) {
  if (uLinear > .5) return vec4(col, 1.);
  /* The film's shoulder: lamps go white, colors stay full. */
  col = clamp(col * (1. + col / 12.) / (1. + col * .22), 0., 1.);
  return vec4(mix(col * 12.92, 1.055 * pow(col, vec3(1. / 2.4)) - .055, step(.0031308, col)), 1.);
}
float edgeOf(float c) { return .045 + .85 * pow(clamp(1. - c, 0., 1.), 5.); }
vec3 lacquer(vec3 ink, vec3 P, vec3 V, vec3 N, float soft) {
  float c = max(0., -dot(N, V));
  return ink * (.56 + .74 * max(dot(N, SUN), 0.) + .12 * N.y) + edgeOf(c) * room(P, reflect(V, N), soft + length(fwidth(N)) * .7);
}
vec3 metal(vec3 tint, vec3 P, vec3 V, vec3 N, float soft) {
  vec3 l = room(P, reflect(V, N), soft + length(fwidth(N)) * .7), k = vec3(dot(l, vec3(.3, .5, .2)));
  return tint * mix(l, k, .8) * 1.05 + max(l - 4., 0.) * .12 + tint * .24;
}`;

const PLAIN = `varying vec3 vPos, vNor;
void main() { vec4 w = modelMatrix * vec4(position, 1.); vPos = w.xyz; vNor = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`;

const WALL = `${COMMON}
varying vec3 vPos, vNor; uniform vec4 uSun; uniform vec3 uAt[${MOST}]; uniform int uMany;
/* How much of the sun a standing cylinder lets by. */
float post(vec3 p, vec3 c, float r, float y0, float y1) {
  vec2 l = normalize(SUN.xz), q = p.xz - c.xz; float along = -dot(q, l), off = abs(q.x * l.y - q.y * l.x);
  if (along < 0.) return 1.;
  float k = SUN.y / length(SUN.xz), hit = p.y + (along - sqrt(max(0., r * r - off * off))) * k - c.y, w = .012;
  return 1. - smoothstep(r + w, r - w, off) * smoothstep(y1 + w, y1 - w, hit) * smoothstep(y0 - w, y0 + w, p.y + (along + r) * k - c.y);
}
void main() {
  vec3 P = vPos, u = normalize(cross(vec3(0., 1., 0.), SUN)), v = cross(SUN, u);
  vec2 s = vec2(dot(P, u), dot(P, v)) - uSun.xy;
  float w = .012 + length(fwidth(s)) * .5, sun = box(s, vec2(0.), uSun.zw, w) * (1. - box(s, vec2(0.), vec2(.06, 99.), w)) * (1. - box(s, vec2(0., uSun.w * .1), vec2(99., .06), w)), near = 1.;
  bool top = vNor.y > .5;
  for (int i = 0; i < ${MOST}; i++) {
    if (i >= uMany) break;
    vec3 q = P - uAt[i]; float t = -dot(q, SUN), off = length(q + SUN * t);
    float body = min(post(P, uAt[i], 1.03, ${SHELF + 0.02}, -.86), post(P, uAt[i], .86, -.9, -.6));
    if (t > 0. && off < 1.03) {
      /* A ball of water is a lens: its shadow has a bright heart where the sun is gathered. */
      float ring = smoothstep(1.012, .988, off), f = max(.16, abs(1. - t / 2.05)) * .94, heart = smoothstep(f + .015, f - .015, off);
      sun *= mix(1., mix(.12, min(4.2, .8 / (f * f)), heart), ring * body);
    }
    sun *= body;
    if (top) { float d = length(q.xz) - 1.12, lift = clamp(uAt[i].y * 4., 0., 1.); near *= mix(1. - .62 * exp(-max(d, 0.) * 9.), 1., lift); }
  }
  vec3 ink = top || vNor.z > .5 && P.z > 0. ? uShelf : uWall;
  vec3 c = ink * (.82 + .3 * sun) * near;
  if (!top && P.z > 0.) c = ink * mix(.86, 1.5, smoothstep(SHELF - .022, SHELF - .018, P.y));
  vec3 k = clamp(c, 0., 1.);
  k = mix(k, vec3(1.), clamp((c - 1.) * .6, 0., .85));
  gl_FragColor = vec4(mix(k * 12.92, 1.055 * pow(k, vec3(1. / 2.4)) - .055, step(.0031308, k)), 1.);
}`;

/** The back of the water seen from inside it: every ray leaves the ball, or at a flat angle meets a mirror. */
const WITHIN = `${COMMON}
varying vec3 vPos, vNor; uniform vec3 uMid;
void main() {
  vec3 d = normalize(vPos - uEye), n = normalize(vPos - uMid), e = refract(d, -n, 1.33);
  float c = dot(d, n), out1 = dot(e, e) > .5 ? 1. - (.02 + .98 * pow(1. - c, 5.)) : 0.;
  gl_FragColor = show(out1 > 0. ? mix(uShelf, room(vPos, e, .012), out1) : uShelf);
}`;

const GLASS = `${COMMON}
varying vec3 vPos, vNor; uniform vec3 uMid; uniform mat4 uView; uniform sampler2D uInside; uniform float uAlpha;
void main() {
  vec3 P = flip(vPos), V = normalize(P - uEye), N = normalize(P - uMid), A = normalize(uMid - uEye);
  float c = max(0., -dot(N, V)), F = .032 + .968 * pow(1. - c, 5.);
  vec3 d = refract(V, N, 1. / 1.33), Q = P + d * (dot(uMid - P, A) / dot(d, A));
  vec4 v = uView * vec4(Q, 1.), in1 = texture2D(uInside, v.xy / v.w * .5 + .5);
  float l = -2. * dot(d, N); vec3 E = P + d * l, n2 = normalize(E - uMid), d2 = refract(d, -n2, 1.33);
  vec3 col = in1.rgb + (1. - in1.a) * room(E, d2 + vec3(1e-4), .012);
  /* The far side of the glass gives back a second, upside down window. */
  vec3 d3 = reflect(d, -n2), P3 = E + d3 * l;
  col += .035 * max(room(P3, refract(d3, -normalize(P3 - uMid), 1.33) + vec3(1e-4), .02) - .6, 0.);
  col = mix(col, room(P, reflect(V, N), .004 + length(fwidth(N)) * .7), F);
  gl_FragColor = vec4(show(col).rgb, uAlpha);
}`;

const BASE = `${COMMON}
varying vec3 vPos, vNor; varying vec3 vOwn; uniform vec3 uInk, uTrim; uniform vec4 uPlate; uniform sampler2D uText; uniform float uAlpha; uniform mat3 uTurn;
float round4(vec2 p, vec2 h, float r) { vec2 d = abs(p) - h + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }
void main() {
  vec3 P = flip(vPos), V = normalize(P - uEye), N = normalize(uTurn * normalize(vNor));
  float y = vOwn.y, ring = smoothstep(-.734, -.73, y);
  vec3 col = mix(lacquer(uInk, P, V, N, .006), metal(uTrim, P, V, N, .01), ring);
  if (uPlate.z > 0. && vOwn.z > 0.) {
    /* The name plate is let into the front: a bright edge, and letters cut into the metal. */
    vec2 p = vec2(atan(vOwn.x, vOwn.z) * 1.02, y - uPlate.y); float d = round4(p, uPlate.zw, uPlate.w * .42), w = fwidth(d);
    float on = smoothstep(w, -w, d), rim = smoothstep(.022, .010, -d), h = .004;
    vec2 g = normalize(vec2(round4(p + vec2(h, 0.), uPlate.zw, uPlate.w * .42) - d, round4(p + vec2(0., h), uPlate.zw, uPlate.w * .42) - d) + 1e-5);
    vec3 side = normalize(vec3(vOwn.z, 0., -vOwn.x)), n = normalize(vec3(vOwn.x, 0., vOwn.z)), m = normalize(n + (side * g.x + vec3(0., g.y, 0.)) * rim * .9);
    vec2 uv = p / uPlate.zw * .5 + .5; float ink = texture2D(uText, uv).r, up = texture2D(uText, uv + vec2(0., .02)).r;
    vec3 plate = metal(uTrim, P, V, normalize(uTurn * m), .05) * .55 + uTrim * .42;
    plate = mix(plate, uTrim * 1.5, max(0., ink - up) * .8); plate = mix(plate, vec3(.012), ink * .96);
    col = mix(col, plate, on);
  }
  gl_FragColor = vec4(show(col).rgb, uAlpha);
}`;
const BASE_VERT = `varying vec3 vPos, vNor, vOwn;
void main() { vec4 w = modelMatrix * vec4(position, 1.); vPos = w.xyz; vOwn = position; vNor = normal; gl_Position = projectionMatrix * viewMatrix * w; }`;

const TURN = `
vec3 turned(vec3 v, vec4 q) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }`;
/** The logo itself, and with FLAKES every tiny copy of it. */
const LOGO_VERT = `varying vec3 vPos, vOwn, vX, vY, vZ; varying vec2 vUv; varying float vCap;
#ifdef FLAKES
attribute vec3 aPos, aVel; attribute vec4 aRot; attribute float aSize; uniform float uAhead;${TURN}
#endif
uniform float uSize;
void main() {
  vec3 p = position; vCap = normal.z; vUv = uv;
  mat3 m = mat3(modelMatrix);
#ifdef FLAKES
  p = turned(p * uSize * aSize, aRot) + aPos + aVel * uAhead;
  vX = m * turned(vec3(1., 0., 0.), aRot); vY = m * turned(vec3(0., 1., 0.), aRot); vZ = m * turned(vec3(0., 0., 1.), aRot);
#else
  vX = m[0]; vY = m[1]; vZ = m[2];
#endif
  vec4 w = modelMatrix * vec4(p, 1.); vPos = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
}`;
const LOGO = `${COMMON}
varying vec3 vPos, vOwn, vX, vY, vZ; varying vec2 vUv; varying float vCap; uniform sampler2D uField, uInk; uniform float uRound;
void main() {
  float e = (abs(vCap) > .5 ? 1.6 : 5.) / 512.;
  float d = -texture2D(uField, vUv).r;
  vec2 g = vec2(texture2D(uField, vUv + vec2(e, 0.)).r - texture2D(uField, vUv - vec2(e, 0.)).r, texture2D(uField, vUv + vec2(0., e)).r - texture2D(uField, vUv - vec2(0., e)).r);
  g = normalize(g + 1e-6);
  float t = clamp(1. - d / uRound, 0., 1.), a = t * 1.25;
  vec3 n = abs(vCap) > .5 ? vec3(g * sin(a), cos(a) * sign(vCap)) : vec3(g, 0.), V = normalize(vPos - uEye);
  vec3 N = normalize(vX * n.x + vY * n.y + vZ * n.z);
  gl_FragColor = show(lacquer(texture2D(uInk, vUv).rgb, vPos, V, N, .004));
}`;
const FLAKE_VERT = `attribute vec3 aPos, aVel; attribute vec4 aRot; attribute float aSize; uniform float uAhead, uSize; varying vec3 vPos, vNor; varying float vOdd;${TURN}
void main() { vec4 w = modelMatrix * vec4(turned(position * uSize * vec3(aSize, aSize, 1.), aRot) + aPos + aVel * uAhead, 1.); vPos = w.xyz; vOdd = fract(aSize * 37.); vNor = mat3(modelMatrix) * turned(normal, aRot); gl_Position = projectionMatrix * viewMatrix * w; }`;
const FLAKE = `${COMMON}
varying vec3 vPos, vNor; varying float vOdd; uniform float uGold;
void main() {
  vec3 V = normalize(vPos - uEye), N = normalize(vNor); if (dot(N, V) > 0.) N = -N;
  if (uGold > .5) { gl_FragColor = show(metal(mix(vec3(1., .5, .07), vec3(1., .66, .18), vOdd), vPos, V, N, .05) * 1.15 + vec3(1., .5, .08) * (.16 + .5 * max(dot(N, SUN), 0.))); return; }
  gl_FragColor = show(mix(uWall, vec3(1.), .78) * (.62 + .55 * max(dot(N, SUN), 0.) + .12 * N.y) + edgeOf(max(0., -dot(N, V))) * room(vPos, reflect(V, N), .05));
}`;
const DISH = `${COMMON}
varying vec3 vPos, vNor; uniform vec3 uInk;
void main() { gl_FragColor = show(lacquer(uInk, vPos, normalize(vPos - uEye), normalize(vNor), .01)); }`;

const linear = (hex: string) => new Color().setStyle(hex, SRGBColorSpace);
/** The logo's own picture, its colors run out past the outline so no edge ever shows an empty pixel. */
function inkOf({ w, h, rgba }: Img) {
  const n = 512, long = Math.max(w, h), k = long / (n * 0.8), data = new Uint8Array(n * n * 4);
  let edge: number[] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = Math.floor((x + 0.5 - n / 2) * k + w / 2), v = Math.floor((y + 0.5 - n / 2) * k + h / 2);
    if (u < 0 || v < 0 || u >= w || v >= h || !rgba[(v * w + u) * 4 + 3]) continue;
    const i = (n - 1 - y) * n + x;
    for (let c = 0; c < 4; c++) data[i * 4 + c] = rgba[(v * w + u) * 4 + c];
    edge.push(i);
  }
  for (let r = 0; r < 24 && edge.length; r++) { const more: number[] = []; for (const i of edge) for (const j of [i - 1, i + 1, i - n, i + n]) if (j >= 0 && j < n * n && !data[j * 4 + 3]) { data.copyWithin(j * 4, i * 4, i * 4 + 4); more.push(j); } edge = more; }
  const t = new DataTexture(data, n, n, RGBAFormat);
  t.colorSpace = SRGBColorSpace; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
function fieldOf(field: Float32Array, n: number) {
  const data = new Uint16Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) data[(n - 1 - y) * n + x] = DataUtils.toHalfFloat(field[y * n + x]);
  const t = new DataTexture(data, n, n, RedFormat, HalfFloatType);
  t.magFilter = t.minFilter = LinearFilter; t.needsUpdate = true;
  return t;
}
/** The logo cut out of a slab, longer side 1, `half` thick each way. `loose` leaves out points that hardly bend the line. */
function slabOf(field: Float32Array, n: number, half: number, loose: number) {
  const at = ([x, y]: number[]) => [((x + 0.5) / n - 0.5) / 0.8, (0.5 - (y + 0.5) / n) / 0.8];
  const all = trace(field.map((d) => 0.5 - d), n, n), thin = (l: number[][]) => {
    const keep = [l[0]];
    for (let i = 1, from = 0; i < l.length; i++) {
      const a = l[from], b = l[(i + 1) % l.length], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
      if (l.slice(from + 1, i + 1).some(([x, y]) => Math.abs((x - a[0]) * dy - (y - a[1]) * dx) / len > loose)) { keep.push(l[i]); from = i; }
    }
    return keep;
  };
  const hole = holes(all), rings = all.map((l) => { const p = thin(l).map(at); return area(p as [number, number][]) > 0 ? p : p.reverse(); }).filter((l) => l.length > 2);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], put = (x: number, y: number, z: number, c: number) => { pos.push(x, y, z); nor.push(0, 0, c); uv.push(x * 0.8 + 0.5, y * 0.8 + 0.5); };
  const has = (l: number[][], [x, y]: number[]) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i][1] > y !== l[j][1] > y && x < ((l[j][0] - l[i][0]) * (y - l[i][1])) / (l[j][1] - l[i][1]) + l[i][0]) c = !c; return c; };
  rings.forEach((ring, r) => {
    for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length], q = hole[r] ? [b, a] : [a, b]; for (const [p, z] of [[q[0], -1], [q[1], -1], [q[1], 1], [q[0], -1], [q[1], 1], [q[0], 1]] as [number[], number][]) put(p[0], p[1], z * half, 0); }
    if (hole[r]) return;
    const cuts = rings.filter((l, k) => hole[k] && has(ring, l[0])), flat = [...ring, ...cuts.flat()], v = (l: number[][]) => l.map(([x, y]) => new Vector2(x, y));
    for (const t of ShapeUtils.triangulateShape(v(ring), cuts.map((c) => v([...c].reverse())))) {
      // Triangles index the outline and then each hole, whose points were turned round above.
      const pts = t.map((i) => { if (i < ring.length) return flat[i]; let k = i - ring.length; for (const c of cuts) { if (k < c.length) return c[c.length - 1 - k]; k -= c.length; } return flat[0]; });
      const up = (pts[1][0] - pts[0][0]) * (pts[2][1] - pts[0][1]) - (pts[1][1] - pts[0][1]) * (pts[2][0] - pts[0][0]) > 0, f = up ? pts : [...pts].reverse();
      for (const p of f) put(p[0], p[1], half, 1);
      for (const p of [...f].reverse()) put(p[0], p[1], -half, -1);
    }
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3)); g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  return g;
}
/** A leaf of gold, creased twice, or a cut crystal of snow: flat facets, no smooth normals. */
function facetOf(kind: "gold" | "snow") {
  const pos: number[] = [], tri = (a: number[], b: number[], c: number[]) => pos.push(...a, ...b, ...c);
  if (kind === "gold") { const m = [0.05, 0.02, 0.3], r = [[1, 0.1, 0], [0.15, 0.78, 0.12], [-0.95, 0.2, 0], [-0.2, -0.8, 0.14]]; r.forEach((p, i) => tri(m, p, r[(i + 1) % 4])); }
  else { const r = Array.from({ length: 6 }, (_, i) => [Math.cos((i * Math.PI) / 3), Math.sin((i * Math.PI) / 3), 0]); r.forEach((p, i) => { const q = r[(i + 1) % 6]; tri([0, 0, 0.42], p, q); tri([0, 0, -0.42], q, p); }); }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.computeVertexNormals();
  return g;
}
/** The turned foot: a metal ring for the glass to sit in, a hollow, a straight side for the plate, a bead. */
function foot() {
  const p: Vector2[] = [], line = (x: number, y: number) => p.push(new Vector2(x, y)), arc = (cx: number, cy: number, r: number, a: number, b: number, n = 14) => { for (let i = 0; i <= n; i++) { const t = ((a + ((b - a) * i) / n) * Math.PI) / 180; line(cx + r * Math.cos(t), cy + r * Math.sin(t)); } };
  arc(0.98, SHELF + 0.075, 0.075, -90, 60); line(1.025, SHELF + 0.146); line(1.02, SHELF + 0.15);
  for (let i = 0; i <= 8; i++) line(1.02, SHELF + 0.16 + (i / 8) * 0.31);
  arc(0.955, SHELF + 0.475, 0.065, 0, 90);
  for (let i = 1; i <= 12; i++) { const t = (i / 12) * Math.PI * 0.5; line(0.955 - 0.095 * Math.sin(t), SHELF + 0.54 + 0.085 * (1 - Math.cos(t))); }
  arc(0.815, -0.665, 0.058, -50, 150, 18); line(0.77, FLOOR - 0.03);
  return new LatheGeometry(p, 160);
}

/** `fine`: more room for the picture behind the glass, for files. */
export function openStage(canvas: HTMLCanvasElement, fine = false): Stage {
  const gl = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  gl.outputColorSpace = SRGBColorSpace; gl.toneMapping = NoToneMapping; gl.setClearColor(0, 0);
  const scene = new Scene(), camera = new PerspectiveCamera(20, 1, 0.02, 60), peep = new PerspectiveCamera(20, 1, 0.1, 60);
  const shared: Record<string, IUniform> = { uWall: { value: new Color() }, uShelf: { value: new Color() }, uEye: { value: new Vector3() }, uAhead: { value: 0 }, uLinear: { value: 0 } };
  const make = (vertexShader: string, fragmentShader: string, own: Record<string, IUniform> = {}, more: object = {}) => new ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...shared, uFlip: { value: 0 }, ...own }, side: FrontSide, ...more });
  const wallMat = make(PLAIN, WALL, { uSun: { value: [0, 0, 9, 9] }, uAt: { value: Array.from({ length: MOST }, () => new Vector3()) }, uMany: { value: 0 } });
  const wall = new Mesh(new PlaneGeometry(60, 40), wallMat), top = new Mesh(new PlaneGeometry(60, 1).rotateX(-Math.PI / 2), wallMat.clone()), front = new Mesh(new PlaneGeometry(60, 20), wallMat);
  Object.assign((top.material as ShaderMaterial).uniforms, wallMat.uniforms); (top.material as ShaderMaterial).transparent = true; (top.material as ShaderMaterial).depthWrite = false;
  wall.position.z = BACK; top.renderOrder = 1; scene.add(wall, top, front);
  const ball = new SphereGeometry(1, 192, 128), turnedFoot = foot(), dish = new LatheGeometry(Array.from({ length: 9 }, (_, i) => new Vector2((i / 8) * 0.81, 0)).reverse(), 96), hull = new SphereGeometry(1, 96, 64), side = fine ? 3072 : 1024;

  type One = { d: Dress; out: Group; mirror: Group; water: Scene; tank: Group; back: Mesh; target: WebGLRenderTarget; glass: ShaderMaterial[]; feet: ShaderMaterial[]; live: InstancedBufferAttribute[]; flakes: InstancedBufferGeometry; waste: (() => void)[] };
  let ones: One[] = [], w = 1, h = 1;
  const strip = (o: One) => { scene.remove(o.out, o.mirror); o.target.dispose(); o.waste.forEach((f) => f()); };

  function build(d: Dress): One {
    const n = d.mark.n, soft = blur(d.mark.field, n, n, 2), field = fieldOf(soft, n), ink = inkOf(d.img), waste: (() => void)[] = [() => field.dispose(), () => ink.dispose()];
    const target = new WebGLRenderTarget(side, side, { type: HalfFloatType, samples: 4 }), text: Texture | null = d.plate && new DataTexture(d.plate.getContext("2d")!.getImageData(0, 0, d.plate.width, d.plate.height).data, d.plate.width, d.plate.height, RGBAFormat);
    if (text) { text.flipY = true; text.minFilter = LinearMipmapLinearFilter; text.magFilter = LinearFilter; text.generateMipmaps = true; text.anisotropy = 8; text.needsUpdate = true; waste.push(() => text.dispose()); }
    const keep = <M extends Material>(m: M) => { waste.push(() => m.dispose()); return m; };
    const out = new Group(), mirror = new Group(), tank = new Group(), water = new Scene();
    const glass = [0, 1].map((f) => keep(make(PLAIN, GLASS, { uFlip: { value: f }, uMid: { value: new Vector3() }, uView: { value: new Matrix4() }, uInside: { value: target.texture }, uAlpha: { value: f ? 0.3 : 1 } }, { transparent: !!f })));
    // The plate is as long as its words need.
    const wide = d.plate ? Math.min(0.92, (d.plate.width / d.plate.height) * 0.118) : 0;
    const feet = [0, 1].map((f) => keep(make(BASE_VERT, BASE, { uFlip: { value: f }, uInk: { value: linear(d.base) }, uTrim: { value: linear(d.trim) }, uPlate: { value: [0, SHELF + 0.315, wide, 0.118] }, uText: { value: text }, uAlpha: { value: f ? 0.34 : 1 }, uTurn: { value: null } }, { transparent: !!f })));
    [out, mirror].forEach((g, f) => { const a = new Mesh(ball, glass[f]), b = new Mesh(turnedFoot, feet[f]); a.renderOrder = b.renderOrder = f ? 2 : 0; a.frustumCulled = b.frustumCulled = false; g.add(b, a); g.matrixAutoUpdate = false; });
    scene.add(out, mirror);

    const back = new Mesh(hull, keep(make(PLAIN, WITHIN, { uMid: { value: new Vector3() } }, { side: DoubleSide, depthWrite: false })));
    back.renderOrder = -1; back.visible = false; tank.matrixAutoUpdate = false;
    const floor = new Mesh(dish, keep(make(PLAIN, DISH, { uInk: { value: linear(d.floor) } }, { side: DoubleSide })));
    floor.position.y = FLOOR - 0.004; tank.add(back, floor);
    const { stand, n: many, kind, size, pos, vel, rot } = d.globe;
    if (stand) {
      const g = slabOf(soft, n, stand.half / stand.s, 0.12), m = new Mesh(g, keep(make(LOGO_VERT, LOGO, { uField: { value: field }, uInk: { value: ink }, uRound: { value: Math.min(0.045, d.mark.stroke * 0.3) }, uSize: { value: 1 } })));
      m.scale.setScalar(stand.s); m.position.y = stand.y; m.frustumCulled = false; tank.add(m); waste.push(() => g.dispose());
    }
    const shape = kind === "logos" ? slabOf(soft, n, 0.075, fine ? 0.3 : 0.9) : facetOf(kind), g = new InstancedBufferGeometry();
    for (const k of Object.keys(shape.attributes)) g.setAttribute(k, shape.getAttribute(k));
    const live = ([["aPos", pos, 3], ["aVel", vel, 3], ["aRot", rot, 4]] as const).map(([k, a, c]) => { const b = new InstancedBufferAttribute(a, c); g.setAttribute(k, b); return b; });
    g.setAttribute("aSize", new InstancedBufferAttribute(Float32Array.from({ length: many }, (_, i) => 0.75 + ((i * 0.618034) % 1) * 0.55), 1)); g.instanceCount = many;
    const flakes = new Mesh(g, keep(kind === "logos" ? make(LOGO_VERT, LOGO, { uField: { value: field }, uInk: { value: ink }, uRound: { value: Math.min(0.05, d.mark.stroke * 0.3) }, uSize: { value: size * 2.1 } }, { defines: { FLAKES: 1 } }) : make(FLAKE_VERT, FLAKE, { uSize: { value: size }, uGold: { value: kind === "gold" ? 1 : 0 } }, { side: DoubleSide })));
    flakes.frustumCulled = false; tank.add(flakes); water.add(tank); waste.push(() => g.dispose());
    return { d, out, mirror, water, tank, back, target, glass, feet, live, flakes: g, waste };
  }

  const M = new Matrix4(), FLIP = new Matrix4().makeScale(1, -1, 1).setPosition(0, 2 * SHELF, 0), mid = new Vector3(), held = new Quaternion();
  return {
    dress(d) { ones.forEach(strip); ones = d.map(build); },
    paint(a, b) { (shared.uWall.value as Color).copy(linear(a)); (shared.uShelf.value as Color).copy(linear(b)); },
    size(a, b, dpr = 1) { w = a; h = b; gl.setPixelRatio(dpr); gl.setSize(a, b, false); },
    draw({ at, pose, eye, look, fov, roll = 0, ahead = 0, within = false, sun = [0, 0, 9, 9], edge = 1.35 }) {
      camera.fov = fov; camera.aspect = w / h; camera.position.set(...eye); camera.up.set(Math.sin(roll), Math.cos(roll), 0); camera.lookAt(...look); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      (shared.uEye.value as Vector3).set(...eye); shared.uAhead.value = ahead; wallMat.uniforms.uSun.value = sun; wallMat.uniforms.uMany.value = ones.length;
      top.scale.z = edge - BACK; top.position.set(0, SHELF, (edge + BACK) / 2); front.position.set(0, SHELF - 10, edge);
      ones.forEach((o, i) => {
        const { p, q } = pose[i];
        mid.set(at[i][0] + p[0], at[i][1] + p[1], at[i][2] + p[2]);
        M.makeRotationFromQuaternion(held.set(...q)).setPosition(mid);
        o.out.matrix.copy(M); o.mirror.matrix.multiplyMatrices(FLIP, M); o.tank.matrix.copy(M);
        o.out.matrixWorldNeedsUpdate = o.mirror.matrixWorldNeedsUpdate = o.tank.matrixWorldNeedsUpdate = true;
        for (const b of o.live) b.needsUpdate = true;
        o.flakes.instanceCount = o.d.globe.n;
        const e = M.elements, turn = [e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10]];
        for (const m of o.feet) m.uniforms.uTurn.value = turn;
        (wallMat.uniforms.uAt.value as Vector3[])[i].copy(mid);
        ((o.back.material as ShaderMaterial).uniforms.uMid.value as Vector3).copy(mid); o.back.visible = within && !i;
        if (within) return;
        const far = mid.distanceTo(camera.position);
        peep.position.copy(camera.position); peep.up.copy(camera.up); peep.lookAt(mid); peep.fov = ((2 * Math.asin(1 / far) * 180) / Math.PI) * 1.02; peep.near = far - 1.15; peep.far = far + 1.15; peep.updateProjectionMatrix(); peep.updateMatrixWorld();
        for (const m of o.glass) { (m.uniforms.uMid.value as Vector3).copy(mid); (m.uniforms.uView.value as Matrix4).multiplyMatrices(peep.projectionMatrix, peep.matrixWorldInverse); }
        shared.uLinear.value = 1; gl.setRenderTarget(o.target); gl.render(o.water, peep); gl.setRenderTarget(null); shared.uLinear.value = 0;
      });
      gl.render(within ? ones[0].water : scene, camera);
    },
    close() { ones.forEach(strip); [ball, turnedFoot, dish, hull, wall.geometry, top.geometry, front.geometry].forEach((g) => g.dispose()); wallMat.dispose(); (top.material as ShaderMaterial).dispose(); gl.dispose(); },
  };
}
