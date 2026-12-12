"use client";

import { BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, CylinderGeometry, DoubleSide, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, OrthographicCamera, PerspectiveCamera, PlaneGeometry, Quaternion, Scene, ShaderMaterial, SphereGeometry, TubeGeometry, Vector2, Vector3, Vector4, WebGLRenderer, type Camera } from "three";
import { packAtlas, type Calm, type Look, type MaterialColors } from "@/lib/brand-board";
import { random, untangle, type Form, type Recipe } from "@/lib/brand-material";

/**
 * Draws a generated material (lib/brand-material.ts) in three.js. One WebGL context draws every window of the board in
 * one pass onto an atlas, and the 2D canvas (draw.ts) copies the windows into place. Imported lazily, so three.js loads
 * on the board's page only. Motion is a loop: `phase` runs 0 to 1 and phase 1 is phase 0 again.
 */
export type Win = { w: number; h: number; look: Look; calm?: Calm };
export type Stage = {
  /** Draws the windows at `scale` pixels per board unit and says where each one is on `canvas`. */
  draw: (wins: Win[], phase: number, scale: number) => { x: number; y: number }[];
  canvas: HTMLCanvasElement;
  dispose: () => void;
};

const vec3 = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return new Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

const COMMON = /* glsl */ `
precision highp float;
uniform vec2 uSize, uOrigin, uShift; uniform float uScale, uAt, uZoom, uTurn, uPhase, uSeed, uLight;
uniform vec4 uCalm; uniform float uFeather;
uniform float uGloss, uMetal, uGrain, uSecond;
uniform vec3 uGround, uFloor, uDeep, uBase, uPale, uExtra;
const float TAU = 6.2831853;
// Window coordinates in board units, y down.
vec2 local() { vec2 q = (gl_FragCoord.xy - uOrigin) / uScale; return vec2(q.x, uSize.y - q.y); }
// 0 where words sit, 1 where the material is whole.
float live(vec2 q) {
  if (uFeather <= 0.0) return 1.0;
  vec2 d = max(max(uCalm.xy - q, q - uCalm.xy - uCalm.zw), 0.0);
  return smoothstep(0.0, uFeather, length(d));
}
// Into the calm area. On a light background it goes by way of the pale end, since a dark fold fading to white turns grey.
vec3 settle(vec3 c, float k) { return mix(uGround, mix(c, mix(uPale, c, smoothstep(0.25, 1.0, k)), uLight), uLight > 0.5 ? smoothstep(0.0, 0.6, k) : k); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= 0.5; }
  return s / 0.875;
}
vec3 ramp(float t) {
  t = clamp(t, 0.0, 1.0);
  vec3 c = mix(uFloor, uDeep, smoothstep(0.0, 0.26, t));
  c = mix(c, uBase, smoothstep(0.20, 0.60, t));
  return mix(c, uPale, smoothstep(0.62, 1.0, t));
}
vec2 orbit(float r) { return r * vec2(cos(TAU * uPhase), sin(TAU * uPhase)); }
`;

const QUAD = /* glsl */ `void main() { gl_Position = vec4(position.xy, 0.9999, 1.0); }`;

/**
 * The sheet's surface, one function per form: x height, y tone (what part of the color ramp this spot leans to),
 * z 0 in the seams between pieces, w the piece's own random number. Every form is made of pieces with a clear edge.
 */
const SURFACE: Record<Form, string> = {
  folds: `
vec4 surface(vec2 p) {
  // Knife pleats: each rises slowly and drops at a crisp edge, and the whole cloth sways.
  float u = p.x * 4.2 + (fbm(vec2(p.x * 0.35, p.y * 0.55) + orbit(0.12)) - 0.5) * 6.0, c = floor(u), k = fract(u);
  return vec4(k * 0.070, 0.10 + k * 0.50 + hash(vec2(c, 4.0)) * 0.22, smoothstep(0.0, 0.05, k), hash(vec2(c, 77.0)));
}`,
  engraving: `
vec4 surface(vec2 p) {
  // Banknote lines: they bend, swell and thin with the relief, but too little to close into islands. Color changes between lines.
  float f = field(p * 0.6), u = (p.y * 0.62 + f * 0.19) * 30.0, e = min(fwidth(u) * 1.5, 0.4), k = abs(fract(u) - 0.5) * 2.0;
  float line = 1.0 - smoothstep(mix(0.25, 0.80, f) - e, mix(0.25, 0.80, f) + e, k);
  return vec4(line * 0.010, 0.05 + line * (0.42 + 0.40 * f), 0.35 + 0.65 * line, hash(vec2(floor(u / 7.0), 77.0)));
}`,
  pebbles: `
vec4 surface(vec2 p) {
  vec2 g = p * 4.6 + uWarp * 0.7 * vec2(fbm(p * 1.4), fbm(p * 1.4 + 9.0)), i = floor(g), f = fract(g), at = i; float a = 9.0, b = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(x, y), c = i + o; float d = length(o + 0.5 + 0.36 * (vec2(hash(c), hash(c + 31.0)) * 2.0 - 1.0) - f);
    if (d < a) { b = a; a = d; at = c; } else if (d < b) b = d;
  }
  float e = smoothstep(0.02, 0.50, b - a);
  return vec4(sqrt(e) * 0.085, 0.20 + 0.45 * field(at / 4.6) + 0.3 * hash(at + 5.0), smoothstep(0.0, 0.10, b - a), hash(at + 77.0));
}`,
  terraces: `
vec4 surface(vec2 p) {
  // Strata: layers of cut card that run across and never close into islands.
  float f = p.y * 5.2 + (field(vec2(p.x * 0.8, p.y * 0.2)) - 0.5) * 2.4 + (fbm(vec2(p.x * 2.6, 3.0)) - 0.5) * 0.5, l = floor(f), k = fract(f);
  return vec4((l + smoothstep(0.0, 0.04, k)) * 0.034, 0.10 + 0.62 * hash(vec2(l, 9.0)) + 0.16 * k, 1.0, hash(vec2(l, 3.0)));
}`,
  blocks: `
vec4 surface(vec2 p) {
  // Bricks of mixed size: some squares of the grid split into four.
  vec2 g = p * 2.6, c = floor(g); float n = 1.0;
  if (hash(c + 13.0) > 0.45) { g *= 2.0; c = floor(g) + 0.37; n = 2.0; }
  vec2 f = abs(fract(g) - 0.5); float v = field(c / (2.6 * n));
  float edge = smoothstep(0.492, 0.492 - 0.035 * n, max(f.x, f.y));
  float h = floor(v * 5.0 + hash(c) * 0.9) / 5.0;
  return vec4(edge * (0.03 + h * 0.16), h * 0.85 + 0.08, edge, hash(c + 77.0));
}`,
  pins: `
vec4 surface(vec2 p) {
  vec2 g = p * 8.5, c = floor(g); float v = field((c + 0.5) / 8.5);
  float r = mix(0.10, 0.47, v), d = length(fract(g) - 0.5), k = 1.0 - smoothstep(r - 0.05, r, d);
  float dome = sqrt(max(0.0, 1.0 - (d * d) / (r * r)));
  return vec4(dome * r * 0.10, 0.16 + v * 0.74, k, hash(c + 77.0));
}`,
  weave: `
vec4 surface(vec2 p) {
  vec2 g = p * 7.0, c = floor(g), f = fract(g) - 0.5; float over = mod(c.x + c.y, 2.0);
  vec2 q = over > 0.5 ? f : f.yx;
  // Each strip rounds over across its width and dives under at its ends.
  float w = smoothstep(0.49, 0.40, abs(q.y)), h = sqrt(max(0.0, 1.0 - 4.0 * q.y * q.y)) * 0.5 + cos(q.x * 3.14159) * 0.5;
  float v = field((c + 0.5) / 7.0), lane = over > 0.5 ? hash(vec2(c.y, 1.0)) : hash(vec2(c.x, 2.0));
  return vec4(h * 0.055 + sin(q.y * 44.0) * 0.0006, 0.12 + v * 0.62 + over * 0.14, w, lane);
}`,
  facets: `
vec4 surface(vec2 p) {
  vec2 g = p * 2.3; vec2 s = g + (g.x + g.y) * 0.366, i = floor(s), f = fract(s);
  float up = step(f.y, f.x); vec2 c = i * 2.0 + vec2(up, 1.0 - up);
  float a = hash(c + 5.0) * TAU, v = field(c / 4.6);
  vec2 q = f - vec2(0.33 + 0.33 * up, 0.66 - 0.33 * up);
  float line = min(min(min(f.x, f.y), min(1.0 - f.x, 1.0 - f.y)), abs(f.x - f.y) * 0.7);
  return vec4(dot(q, vec2(cos(a), sin(a))) * 0.20, 0.08 + 0.60 * v + 0.30 * hash(c + 9.0), smoothstep(0.0, 0.012, line) * 0.4 + 0.6, hash(c + 77.0));
}`,
  reeds: `
vec4 surface(vec2 p) {
  float x = p.x * 6.5, c = floor(x), k = fract(x) - 0.5, bow = sqrt(max(0.0, 1.0 - 4.0 * k * k));
  // Each rod bends the crisp bands that lie behind it.
  float u = (c + 0.5) * 0.16 + k * 0.95 + p.y * 0.75 + orbit(0.10).x, b = fract(u);
  float band = smoothstep(0.0, 0.03, b) * (1.0 - smoothstep(0.52, 0.55, b));
  return vec4(bow * 0.055, 0.12 + band * 0.62, 1.0 - smoothstep(0.44, 0.5, abs(k)) * 0.7, hash(vec2(c, 77.0)));
}`,
  ripples: `
vec2 stone(vec2 c) { return c + 0.2 + 0.6 * vec2(hash(c + 3.0), hash(c + 8.0)); }
vec4 surface(vec2 p) {
  // Rings raked round stones; where two sets meet, one stops at the other.
  vec2 g = p * 1.15, i = floor(g), at = i; float near = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = i + vec2(x, y); float n = length(stone(c) - g);
    if (n < near) { near = n; at = c; }
  }
  // Measured again from the stone: read from the loop, the distance came out constant on Direct3D.
  float k = abs(fract(length(stone(at) - g) * 13.0 - uPhase) - 0.5) * 2.0;
  return vec4(k * 0.016, 0.14 + 0.44 * k + 0.26 * hash(at + 5.0), 0.45 + 0.55 * smoothstep(0.02, 0.30, k), hash(at + 77.0));
}`,
};

const sheetShader = (form: Form) => COMMON + /* glsl */ `
uniform float uWarp, uRelief, uPattern, uStretch, uAngle; uniform int uMicro;
// A smooth, slowly drifting number from 0 to 1 that the forms take their height and tone from.
float field(vec2 p) {
  vec2 m = orbit(0.13), w = vec2(fbm(p * 0.8 + m), fbm(p * 0.8 + vec2(5.2, 1.3) - m)) - 0.5;
  return smoothstep(0.24, 0.76, fbm(p * 0.9 + uWarp * 1.7 * w + m * 0.4));
}
${SURFACE[form]}
// The window's place on the one endless sheet.
vec2 sheet(vec2 q) {
  vec2 p = (q - uSize * (0.5 + uShift)) / (420.0 * uZoom * uPattern);
  float a = ${form === "folds" || form === "engraving" || form === "pebbles" || form === "ripples" || form === "terraces" ? "uTurn + uAngle" : "uAngle"}, c = cos(a), s = sin(a);
  return mat2(c, -s, s, c) * p * vec2(uStretch, 1.0 / uStretch) + vec2(uSeed * 17.0 + uAt * 9.0, uSeed * 5.0 - uAt * 7.0);
}
void main() {
  vec2 q = local(), p = sheet(q);
  float unit = 420.0 * uZoom * uPattern, e = max(1.0 / uScale, 0.8);
  vec4 s = surface(p); vec2 t = vec2(surface(sheet(q + vec2(e, 0.0))).x, surface(sheet(q + vec2(0.0, e))).x);
  vec2 g = (t - s.x) / (e / unit);
  g *= mix(0.7, 1.7, uRelief); g /= 1.0 + length(g) * 0.30;
  // A fine tooth on top: brushed lines, a crossed grid or paper fibre.
  if (uMicro == 1) g.y += sin(q.y * 0.9 + noise(q * vec2(0.01, 0.2)) * 5.0) * 0.05;
  else if (uMicro == 2) g += 0.035 * sin(q * 0.8);
  else if (uMicro == 3) g += 0.30 * (vec2(noise(q * vec2(0.5, 0.16)), noise(q * vec2(0.16, 0.5))) - 0.5);
  float grain = hash(floor(q * 1.25) + 3.0) - 0.5;
  vec3 n = normalize(vec3(-g.x, g.y, 1.0));
  vec3 l = normalize(vec3(-0.5 + orbit(0.22).x, 0.62 + orbit(0.22).y, 0.70));
  vec3 r = reflect(vec3(0.0, 0.0, -1.0), n);
  float lit = dot(n, l) - l.z;
  float spec = pow(max(dot(r, l), 0.0), mix(5.0, 40.0, uGloss));
  // Metal shows what it reflects, soft bands of the kit's colors; anything else shows its own tone, lit.
  float env = 0.5 + 0.5 * sin(r.x * 2.8 + r.y * 3.4 + s.y * 3.6 + orbit(0.5).x);
  // On a small dome the reflected band reads as a bite taken out of it, so domes are never metal.
  float tone = mix(0.04 + s.y * 0.72 + lit * 0.80, env * 0.62 + s.y * 0.22 + lit * 0.45, ${form === "pins" ? "0.0" : "uMetal"});
  vec2 drop = vec2(-7.0, -9.0);
  // Raised pieces cast a soft shadow on what lies lower.
  float shade = 0.0;
  for (int i = 1; i <= 3; i++) shade += smoothstep(0.004, 0.05, surface(sheet(q + drop * float(i) * uZoom)).x - s.x - 0.004 * float(i));
  tone -= shade / 3.0 * ${["terraces", "blocks", "pebbles", "weave", "pins", "folds"].includes(form) ? "0.34" : "0.0"};
  vec3 c = ramp(tone + grain * 0.22 * uGrain);
  // Whole pieces take the second color, so it never arrives as a soft cloud.
  float pick = step(1.0 - uSecond * 0.95, s.w) * smoothstep(0.3, 0.8, s.z);
  c = mix(c, mix(uExtra * mix(0.62, 1.0, clamp(tone * 1.3 + 0.25, 0.0, 1.0)), uPale, clamp(lit, 0.0, 1.0) * ${form === "folds" ? "0.08" : "0.5"}), pick);
  c = mix(uFloor, c, mix(1.0, s.z, 0.85));
  // A pleat is nearly flat, so its highlight would spread into a pale cloud.
  c = mix(c, uPale, clamp(spec * uGloss * ${form === "folds" ? "0.15" : "0.85"}, 0.0, 0.9) * s.z);
  gl_FragColor = vec4(settle(c + grain * 0.10 * uGrain, live(q)), 1.0);
}`;

const AIR = COMMON + /* glsl */ `
void main() {
  vec2 q = local();
  // An even wash from top to bottom; a glow behind the pieces would be one more soft shape.
  vec3 c = mix(uGround, uBase, (uLight > 0.5 ? 0.13 : 0.15) * (0.35 + 0.65 * q.y / uSize.y));
  c += (hash(q * uScale) - 0.5) * 0.02;
  gl_FragColor = vec4(mix(uGround, c, live(q)), 1.0);
}`;

const SOLID_VERT = /* glsl */ `
attribute float aKind;
varying float vEnd, vKind; varying vec3 vN, vV; varying vec2 vUv;
void main() {
  mat4 m = modelViewMatrix; vec3 nn = normal;
  #ifdef USE_INSTANCING
  m = modelViewMatrix * instanceMatrix; vKind = aKind; vEnd = abs(position.y);
  // Undo the instance's own stretch, so a flat disc is lit as a flat disc.
  nn /= vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz));
  #else
  vKind = -1.0; vEnd = 0.0;
  #endif
  vec4 p = m * vec4(position, 1.0);
  vV = -p.xyz; vN = mat3(m) * nn; vUv = uv;
  gl_Position = projectionMatrix * p;
}`;

const SOLID_FRAG = COMMON + /* glsl */ `
uniform float uNear, uFar, uStrand;
varying float vEnd, vKind; varying vec3 vN, vV; varying vec2 vUv;
void main() {
  vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0), v = normalize(vV);
  bool strand = vKind < -0.5;
  if (strand && uStrand < 0.5) { float tw = sin((vUv.x * 2600.0 + vUv.y * 3.0) * 3.14159); n = normalize(n + 0.28 * tw * vec3(0.6, 0.5, 0.0)); }
  vec3 l = normalize(vec3(-0.5, 0.75, 0.6)), r = reflect(-v, n);
  float d = 0.5 + 0.5 * dot(n, l), rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  float spec = pow(max(dot(r, l), 0.0), mix(8.0, 70.0, uGloss));
  float env = 0.5 + 0.5 * sin(r.x * 3.0 + r.y * 4.2 + 0.6);
  float k = strand ? (uStrand < 0.5 ? 0.0 : uStrand - 1.0) : vKind;
  float tone = mix(d * d * 0.92, env * 0.78 + d * 0.30, uMetal);
  vec3 c = k < 0.5 ? ramp(tone) : k < 1.5 ? ramp(0.16 + tone * 1.05) : mix(uFloor, uExtra, smoothstep(0.0, 0.62, tone));
  // Fine lines along a ribbon, as in a woven band.
  if (uStrand > 9.0) { float u = vUv.y * 9.0, e = fwidth(u); float band = smoothstep(0.5 - e, 0.5 + e, abs(fract(u) - 0.5) * 2.0 * 0.62); k = step(0.66, vUv.y); c = mix(ramp(tone * 1.05), mix(mix(uFloor, uExtra, smoothstep(0.0, 0.55, tone)), uPale, spec * 0.3), k * step(0.12, uSecond)); c = mix(c, uFloor, band * 0.45); }
  if (!strand) c = mix(c, uFloor, smoothstep(0.78, 1.0, vEnd) * 0.55);
  c = mix(c, uPale, clamp(spec * mix(0.15, 0.95, uGloss), 0.0, 0.95));
  c = mix(c, mix(uBase, uPale, 0.3), rim * 0.5 * smoothstep(0.2, 0.7, d));
  vec2 q = local();
  c += (hash(q * uScale) - 0.5) * 0.09 * uGrain;
  float depth = smoothstep(uNear, uFar, length(vV));
  gl_FragColor = vec4(mix(uGround, c, live(q) * (1.0 - depth * 0.9)), 1.0);
}`;

/** A flat band along the path, turning over slowly. */
function ribbonGeometry(pts: Vector3[], N: Vector3[], B: Vector3[], width: number, turns: number) {
  const n = pts.length - 1, across = 2, pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2 * turns, side = N[i % n].clone().multiplyScalar(Math.cos(a)).addScaledVector(B[i % n], Math.sin(a)), face = N[i % n].clone().multiplyScalar(-Math.sin(a)).addScaledVector(B[i % n], Math.cos(a));
    for (let j = 0; j < across; j++) {
      const p = pts[i % n].clone().addScaledVector(side, (j - 0.5) * width);
      pos.push(p.x, p.y, p.z); nor.push(face.x, face.y, face.z); uv.push(i / n, j);
    }
    if (i < n) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  return g;
}

/** How far apart two passes of the path must stay, for pieces of size 1. */
const CLEARANCE = { beads: 0.54, ribbon: 0.98, discs: 0.96, tubes: 0.64, cubes: 0.76 };

export function createStage(colors: MaterialColors, recipe: Recipe, seed: number): Stage {
  const canvas = document.createElement("canvas");
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(1);
  renderer.autoClear = false;
  renderer.setScissorTest(true);

  const num = (value: number) => ({ value }), sh = recipe.sheet;
  const U = {
    uSize: { value: new Vector2() }, uOrigin: { value: new Vector2() }, uShift: { value: new Vector2() }, uScale: num(1), uAt: num(0), uZoom: num(1), uTurn: num(0), uPhase: num(0),
    uSeed: num(random(seed)() * 4), uLight: num(colors.isLight ? 1 : 0), uCalm: { value: new Vector4() }, uFeather: num(0), uNear: num(1), uFar: num(2),
    uGloss: num(recipe.gloss), uMetal: num(recipe.metal), uGrain: num(recipe.grain), uSecond: num(recipe.second),
    uWarp: num(sh?.warp ?? 0), uRelief: num(sh?.relief ?? 0), uPattern: num(sh?.scale ?? 1), uStretch: num(sh?.stretch ?? 1), uAngle: num(sh?.angle ?? 0), uMicro: num(sh?.micro ?? 0),
    uGround: { value: vec3(colors.ground) }, uFloor: { value: vec3(colors.floor) }, uDeep: { value: vec3(colors.deep) }, uBase: { value: vec3(colors.base) }, uPale: { value: vec3(colors.light) }, uExtra: { value: vec3(colors.extra) },
  };
  const trash: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(x: T) => (trash.push(x), x);
  const scene = new Scene(), flat = new OrthographicCamera();
  const back = new Mesh(keep(new PlaneGeometry(2, 2)), keep(new ShaderMaterial({ vertexShader: QUAD, fragmentShader: sh ? sheetShader(sh.form) : AIR, uniforms: U, depthWrite: false, depthTest: false })));
  back.frustumCulled = false;
  back.renderOrder = -1;
  scene.add(back);
  let camera: (w: Win) => Camera = () => flat, move = (_: number) => {};

  const so = recipe.solid;
  if (so) {
    const rnd = random(seed * 7919 + 13), POINTS = so.turns * 4 - 1, SEG = 3200;
    const rough = new CatmullRomCurve3(Array.from({ length: POINTS }, (_, i) => {
      // Several turns round the centre, so the path crosses itself in depth.
      const a = (i / POINTS) * Math.PI * 2 * so.turns, r = 1.4 + rnd() * 2.6 * so.spread;
      return new Vector3(Math.cos(a) * r * 1.2, Math.sin(a) * r, (rnd() - 0.5) * so.depth);
    }), true, "centripetal");
    // Where the path ran through itself, one piece looked cut off by the other.
    const curve = new CatmullRomCurve3(untangle(rough.getSpacedPoints(400).slice(0, 400).map((p) => p.toArray()), CLEARANCE[so.form] * so.size).map((p) => new Vector3(...p)), true);
    curve.arcLengthDivisions = 4000;
    const pts = curve.getSpacedPoints(SEG), frames = curve.computeFrenetFrames(SEG, true), len = curve.getLength();
    const strandMat = (strand: number) => keep(new ShaderMaterial({ vertexShader: SOLID_VERT, fragmentShader: SOLID_FRAG, uniforms: { ...U, uStrand: num(strand) }, side: DoubleSide }));
    // `count` strands wound round the path.
    const wind = (count: number, off: number, radius: number, turns: number, mat: (i: number) => ShaderMaterial, sides: number) => {
      for (let s = 0; s < count; s++) {
        const strand = new CatmullRomCurve3(pts.slice(0, SEG).map((p, i) => {
          const a = (i / SEG) * Math.PI * 2 * turns + (s * Math.PI * 2) / count;
          return p.clone().addScaledVector(frames.normals[i], Math.cos(a) * off).addScaledVector(frames.binormals[i], Math.sin(a) * off);
        }), true);
        // Skips the arc-length versions: the points are already even, and it is faster. Both, or the rings of the tube tilt.
        strand.getPointAt = strand.getPoint;
        strand.getTangentAt = strand.getTangent;
        scene.add(new Mesh(keep(new TubeGeometry(strand, SEG, radius, sides, true)), mat(s)));
      }
    };
    if (so.form === "beads") { const m = strandMat(0); wind(3, 0.027, 0.026, 200, () => m, 5); }
    if (so.form === "tubes") wind(3, 0.17 * so.size, 0.135 * so.size, Math.round(6 * so.twist) + 2, (s) => strandMat(s + 1), 20);
    if (so.form === "ribbon") scene.add(new Mesh(keep(ribbonGeometry(pts, frames.normals, frames.binormals, 0.95 * so.size, Math.round(4 * so.twist) + 1)), strandMat(10)));
    if (so.form === "beads" || so.form === "discs" || so.form === "cubes") {
      // Pieces in a repeating run; over one loop they travel exactly one run along the path.
      const thick = so.form === "discs" ? 0.16 : so.form === "cubes" ? 0.9 : 1, gap = so.form === "discs" ? 0.055 : so.form === "cubes" ? 0.03 : 0;
      const top = (so.form === "discs" ? 0.46 : so.form === "cubes" ? 0.25 : 0.25) * so.size;
      const repeat = so.form === "discs" ? 4 : 1, run = Array.from({ length: repeat }, () => so.run).flat().map((x, i, all) => ({ kind: x.kind, size: so.form === "discs" ? top * (0.62 + 0.38 * Math.sin((i / all.length) * Math.PI * 2)) : top * x.size }));
      const widths = run.map((x) => (so.form === "discs" ? 0.07 * so.size : x.size * thick * (so.form === "cubes" ? 1.6 : 2)) + gap), total = widths.reduce((a, b) => a + b, 0);
      const starts = widths.map((w, i) => widths.slice(0, i).reduce((a, b) => a + b, 0) + w / 2), runs = Math.max(1, Math.round(len / (total * (so.form === "beads" ? 1.3 : 1)))), n = runs * run.length;
      const g = keep(so.form === "discs" ? new CylinderGeometry(1, 1, 2, 64, 1) : so.form === "cubes" ? new BoxGeometry(1.6, 1.6, 1.6) : new SphereGeometry(1, 40, 24));
      g.setAttribute("aKind", new InstancedBufferAttribute(Float32Array.from({ length: n }, (_, i) => run[i % run.length].kind), 1));
      const items = keep(new InstancedMesh(g, strandMat(0), n));
      items.frustumCulled = false;
      scene.add(items);
      const m = new Matrix4(), quat = new Quaternion(), spin = new Quaternion(), size = new Vector3(), tangent = new Vector3(), up = new Vector3(0, 1, 0), pos = new Vector3();
      move = (phase) => {
        for (let i = 0; i < n; i++) {
          const k = i % run.length, u = ((Math.floor(i / run.length) + phase) / runs + (starts[k] - total / 2) / len + 1) % 1, f = u * SEG, a = Math.floor(f);
          pos.lerpVectors(pts[a % SEG], pts[(a + 1) % SEG], f - a);
          quat.setFromUnitVectors(up, tangent.lerpVectors(frames.tangents[a % SEG], frames.tangents[(a + 1) % SEG], f - a).normalize());
          const s = run[k].size;
          // Cubes turn about the path one after another, like a stair.
          if (so.form === "cubes") quat.multiply(spin.setFromAxisAngle(up, u * Math.PI * 2 * Math.round(6 * so.twist)));
          items.setMatrixAt(i, m.compose(pos, quat, so.form === "discs" ? size.set(s, 0.022 * so.size, s) : size.set(s, s * thick, s)));
        }
        items.instanceMatrix.needsUpdate = true;
      };
    }
    const cam = new PerspectiveCamera(32, 1, 0.1, 60);
    camera = ({ w, h, look }) => {
      const p = pts[Math.floor(((look.at % 1) + 1) % 1 * SEG)], d = 7.2 / look.zoom, [sx, sy] = look.shift ?? [0, 0];
      cam.aspect = w / h;
      cam.setViewOffset(w, h, -sx * w, -sy * h, w, h);
      cam.position.set(p.x * 0.75 + Math.sin(look.turn) * d * 0.35, p.y * 0.75, d);
      cam.up.set(Math.sin(look.turn), Math.cos(look.turn), 0);
      cam.lookAt(p.x * 0.75, p.y * 0.75, 0);
      cam.updateMatrixWorld();
      U.uNear.value = d;
      U.uFar.value = d + 5.5;
      return cam;
    };
  }

  return {
    canvas,
    draw(wins, phase, scale) {
      const sizes = wins.map((w) => ({ w: Math.ceil(w.w * scale), h: Math.ceil(w.h * scale) }));
      const atlas = packAtlas(sizes, Math.min(4096, Math.ceil(2400 * scale)));
      if (canvas.width < atlas.width || canvas.height < atlas.height) renderer.setSize(Math.max(canvas.width, atlas.width), Math.max(canvas.height, atlas.height), false);
      U.uPhase.value = phase;
      U.uScale.value = scale;
      move(phase);
      wins.forEach((w, i) => {
        const { x, y } = atlas.at[i], bottom = canvas.height - y - sizes[i].h;
        U.uSize.value.set(w.w, w.h);
        U.uOrigin.value.set(x, bottom);
        U.uShift.value.set(...(w.look.shift ?? [0, 0]));
        U.uAt.value = w.look.at; U.uZoom.value = w.look.zoom; U.uTurn.value = w.look.turn;
        U.uFeather.value = w.calm?.feather ?? 0;
        if (w.calm) U.uCalm.value.set(w.calm.rect.x, w.calm.rect.y, w.calm.rect.w, w.calm.rect.h);
        renderer.setViewport(x, bottom, sizes[i].w, sizes[i].h);
        renderer.setScissor(x, bottom, sizes[i].w, sizes[i].h);
        renderer.clear();
        renderer.render(scene, camera(w));
      });
      return atlas.at;
    },
    dispose() {
      for (const t of trash) t.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
