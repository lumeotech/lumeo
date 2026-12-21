"use client";

import {
  BufferAttribute, BufferGeometry, CanvasTexture, DataTexture, DoubleSide, FloatType, GLSL3, Group, HalfFloatType, DataUtils, LinearFilter, LinearMipmapLinearFilter,
  Matrix3, Matrix4, Mesh, MirroredRepeatWrapping, NoColorSpace, PerspectiveCamera, PlaneGeometry, RGFormat, Scene, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderer, type IUniform,
} from "three";
import { hexToRgb } from "@/lib/color";
import type { Look } from "@/lib/game/look";
import { BUMP, DASH, dice, newRun, shiftAt, SWING, swingAt, TICK, wallAt, type Run } from "@/lib/game/rules";
import { face, M, N, outline, RIGHT, type Piece, type Turn } from "@/lib/game/shape";
import { openShader } from "@/lib/shader-scene";

/**
 * The game's 3D world: the logo as a glossy solid, walls cut in its outline, a polished floor that mirrors both, and the
 * kit's own scene behind them. Six short shaders, so it starts fast on a phone. What moves is computed per tick from the
 * run alone (advance), so a run played again for a clip looks exactly as it did.
 */

const WIDE = 7.6, HIGH = 2.5, THICK = 0.36, GAP = 8, HOVER = 1.5, LOGO_Y = 1.24, UNIT = 1.5 / 0.8, ROOM = 0.04, AHEAD = 5, HP = 0.11, BACK = 9.5;

const COMMON = /* glsl */ `
precision highp float;
uniform sampler2D uSky; uniform vec3 uGround; uniform float uFlip;
vec3 lin(vec3 c) { return c * c; }
float panel(vec3 r, vec3 d, vec3 x, vec2 s, float soft) {
  float k = dot(r, d); if (k <= 0.0) return 0.0;
  vec3 y = cross(d, x); vec2 q = abs(vec2(dot(r, x), dot(r, y)) / k);
  return smoothstep(s.x + soft, s.x - soft, q.x) * smoothstep(s.y + soft, s.y - soft, q.y);
}
/** The lamps: a long softbox above and behind the camera, a tall strip on each side. */
float studio(vec3 r, float soft) {
  return 1.3 * panel(r, normalize(vec3(-0.1, 0.80, 0.60)), vec3(1, 0, 0), vec2(1.5, 0.30), 0.06 + soft)
    + 1.0 * panel(r, normalize(vec3(-0.78, 0.18, 0.60)), vec3(0, 1, 0), vec2(1.2, 0.13), 0.04 + soft)
    + 0.6 * panel(r, normalize(vec3(0.84, 0.05, 0.54)), vec3(0, 1, 0), vec2(1.2, 0.08), 0.03 + soft);
}
/** The kit's scene as a mirror sees it. */
vec3 around(vec3 r, float blur) { return lin(textureLod(uSky, vec2(0.5) + r.xy * 0.46 / (1.0 + abs(r.z) * 0.6), blur).rgb); }
vec3 show(vec3 c) { c = max(c, 0.0); return sqrt(clamp(c / (1.0 + max(max(c.r, c.g), c.b) * 0.18) * 1.12, 0.0, 1.0)); }
vec3 haze(vec3 c, vec3 w) { float d = max(cameraPosition.z - w.z - 11.5, 0.0); return mix(c, lin(uGround) * 0.9 + around(vec3(0.0, 0.15, -1.0), 6.0) * 0.18, 1.0 - exp(-d * 0.034)); }
`;

const SKY_VERT = `out vec2 at; void main() { at = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }`;
const SKY_FRAG = COMMON + /* glsl */ `
in vec2 at; out vec4 color; uniform mat4 uRay; uniform float uKick;
void main() {
  vec4 far = uRay * vec4(at, 1.0, 1.0); vec3 d = normalize(far.xyz / far.w - cameraPosition);
  // Below the horizon it is the same scene again, for the floor to mirror.
  float up = abs(d.y) / length(d.xz), side = atan(d.x, -d.z);
  vec2 uv = vec2(0.5 + side * 0.8, 0.12 + up * 1.25 - uKick * 0.015);
  vec3 c = lin(textureLod(uSky, uv, 0.0).rgb), g = lin(uGround);
  c = mix(c, g, smoothstep(0.30, 0.95, up) * 0.9);
  c = mix(c, g, (1.0 - smoothstep(0.0, 0.16, up)) * 0.55);
  color = vec4(show(c * (1.0 + uKick * 0.35)), 1.0);
}`;

const FLOOR_VERT = `out vec3 w; void main() { w = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`;
const FLOOR_FRAG = COMMON + /* glsl */ `
in vec3 w; out vec4 color; uniform vec4 uLogo; uniform float uLight; uniform vec3 uLane;
void main() {
  vec3 v = normalize(cameraPosition - w); float f = pow(1.0 - v.y, 4.0);
  vec3 c = lin(uGround) * mix(0.75, 0.96, uLight) + studio(reflect(-v, vec3(0, 1, 0)), 0.1) * 0.05;
  float px = fwidth(w.x), lane = smoothstep(0.022 + px, 0.022, abs(abs(w.x) - ${(WIDE / 2 + 0.25).toFixed(2)}));
  c = mix(c, lin(uLane), lane * 0.9);
  // The logo floats: its shadow lies under it.
  vec2 s = (w.xz - uLogo.xy) / vec2(0.85, 0.42); float shade = exp(-dot(s, s) * 1.6) * uLogo.w;
  c *= 1.0 - shade * mix(0.75, 0.45, uLight);
  float clear = mix(0.30, 0.62, f) * mix(1.0, 0.72, uLight) * (1.0 - lane);
  // It thins out far away, where the sky below is the same scene, so it has no edge.
  color = vec4(show(haze(c, w)), (1.0 - clear) * smoothstep(62.0, 24.0, cameraPosition.z - w.z));
}`;

const WALL_VERT = /* glsl */ `
in vec3 center; in vec4 rnd; in float front;
uniform float uBurst, uBend, uPower; uniform vec2 uHit;
out vec3 vW, vN; out vec2 vP; out float vFront;
void main() {
  vec3 p = position, n = normal; vP = p.xy; vFront = front;
  vec2 to = p.xy - uHit; p.z -= uBend * exp(-dot(to, to) * 0.55);
  if (uBurst > 0.0) {
    float t = uBurst, l = length(center.xy - uHit) + 0.3; vec3 a = normalize(rnd.xyz - 0.5 + 0.001); float r = t * (3.0 + 9.0 * rnd.w) * uPower, c = cos(r), s = sin(r);
    vec3 q = (p - center) * (1.0 - smoothstep(0.14, 0.52, t));
    q = q * c + cross(a, q) * s + a * dot(a, q) * (1.0 - c); n = n * c + cross(a, n) * s + a * dot(a, n) * (1.0 - c);
    vec3 speed = vec3((center.xy - uHit) / l * (3.0 + 6.0 * rnd.x) / (0.7 + 0.35 * l), 2.5 * rnd.z - 7.0 * rnd.y / (0.5 + l)) * uPower; speed.y += 1.6;
    p = center + q + speed * t + vec3(0.0, -5.0 * t * t, 0.0);
  }
  vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const WALL_FRAG = COMMON + /* glsl */ `
in vec3 vW, vN; in vec2 vP; in float vFront; out vec4 color;
uniform sampler2D uField; uniform vec3 uColor, uLift; uniform float uMetal, uFlash; uniform int uCut, uCount; uniform vec4 uTurn[3]; uniform vec2 uSpot[3];
/** Distance to the nearest opening's edge, in world units: below zero is open. */
float opening(vec2 p) {
  float best = 9.0;
  for (int i = 0; i < 3; i++) {
    if (i >= uCount) break;
    vec2 q = (p - uSpot[i]) / ${UNIT.toFixed(4)}; vec4 m = uTurn[i]; q = vec2(dot(m.xy, q), dot(m.zw, q));
    vec2 o = max(abs(q) - 0.5, 0.0); float k = 1.0 / max(length(m.xz), length(m.yw));
    best = min(best, (texture(uField, vec2(q.x + 0.5, 0.5 - q.y)).r + length(o)) * k * ${UNIT.toFixed(4)});
  }
  return best - ${ROOM.toFixed(3)};
}
void main() {
  if (vW.y * uFlip < 0.0) discard;
  float d = opening(vP), px = fwidth(d) + 0.0001, solid = smoothstep(-px, px, d);
  if (solid < 0.02) discard;
  vec3 n = normalize(vN), v = normalize(cameraPosition - vW), base = lin(uColor);
  float collar = smoothstep(0.10, 0.16, d), ao = 1.0, soft = 0.0;
  if (vFront > 0.5) {
    // Cut into flutes, except for a flat collar round each opening and a flat border.
    vec2 g = uCut == 0 ? vec2(1.0, 0.0) : uCut == 1 ? vec2(0.0, 1.0) : uCut == 2 ? vec2(0.8, 0.6) : vec2(sign(fract(vP.x * 0.3289 + 0.5) - 0.5) * 0.6, 0.8);
    float f = uCut == 3 ? dot(vec2(abs(fract(vP.x * 0.3289 + 0.5) - 0.5) * 3.04, vP.y), vec2(0.6, 0.8)) : dot(vP, g), w = fwidth(f) * 3.6, k = fract(f * 3.6) * 2.0 - 1.0;
    k *= 1.0 - smoothstep(1.0 - 4.0 * w, 1.0, abs(k));
    vec2 e = vec2(${(WIDE / 2).toFixed(2)} - abs(vP.x), min(vP.y, ${HIGH.toFixed(2)} - vP.y)); collar *= smoothstep(0.08, 0.10, min(e.x, e.y));
    // Far away a flute is thinner than a pixel; it goes flat instead of flickering.
    float seen = collar * smoothstep(0.42, 0.10, w);
    soft = seen * (0.10 + w * 1.6); n = normalize(n + vec3(g * k * 0.62 * seen, 0.0)); ao = mix(1.0, 0.45 + 0.55 * sqrt(max(1.0 - k * k, 0.0)), seen);
  }
  vec3 r = reflect(-v, n); float lamp = studio(r, soft), edge = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 4.0), lit = clamp(dot(n, normalize(vec3(-0.35, 0.75, 0.56))), 0.0, 1.0);
  vec3 body = base * (0.30 + 0.85 * lit), mirror = base * (0.35 + 1.5 * lamp) + around(r, 5.0) * 0.35;
  vec3 c = mix(body, mirror, uMetal) * ao + lamp * mix(0.16, 0.30, uMetal) + around(r, 4.0) * (0.10 + edge * 0.5);
  // A polished lip where the wall is cut.
  c = mix(c, lin(uLift), smoothstep(0.030, 0.016, d) * 0.85);
  color = vec4(show(haze(c + lin(uLift) * uFlash * 0.5, vW)), solid);
}`;

const RIM_VERT = `out vec3 vW, vN; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
const RIM_FRAG = COMMON + /* glsl */ `
in vec3 vW, vN; out vec4 color; uniform vec3 uColor;
void main() {
  if (vW.y * uFlip < 0.0) discard;
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  color = vec4(show(haze(lin(uColor) * (0.16 + 0.75 * max(dot(n, normalize(vec3(-0.3, 0.8, 0.5))), 0.0)), vW)), 1.0);
}`;

const PIECE_VERT = `out vec3 vW; out vec2 vP; out float vSide; void main() { vP = position.xy; vSide = position.z; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const PIECE_FRAG = COMMON + /* glsl */ `
in vec3 vW; in vec2 vP; in float vSide; out vec4 color;
uniform sampler2D uFilm, uInk; uniform mat3 uSpin; uniform float uGlow, uHurt; uniform vec3 uEdge;
float film(vec2 p) { return texture(uFilm, vec2(p.x + 0.5, 0.5 - p.y)).r; }
void main() {
  if (vW.y * uFlip < 0.0) discard;
  const float e = ${(1.5 / M).toFixed(5)};
  // The height is the root of the film, so its slope over the height is the film's own slope, and stays smooth at the rim.
  float h = sqrt(max(film(vP), 0.0)); vec2 g = vec2(film(vP + vec2(e, 0)) - film(vP - vec2(e, 0)), film(vP + vec2(0, e)) - film(vP - vec2(0, e))) / (2.0 * e);
  vec3 n = normalize(vec3(-g * 0.5 * exp(-h / ${HP.toFixed(2)}), max(h, 0.004))); if (vSide < 0.0) n.z = -n.z;
  n = normalize(uSpin * n); n.y *= uFlip;
  vec4 ink = textureLod(uInk, vec2(vP.x + 0.5, 0.5 - vP.y), 0.6); vec3 base = lin(clamp(ink.rgb / max(ink.a, 0.05), 0.0, 1.0));
  vec3 v = normalize(cameraPosition - vW), r = reflect(-v, n); float nv = clamp(dot(n, v), 0.0, 1.0), edge = pow(1.0 - nv, 3.0), lamp = studio(r, 0.0), lit = dot(n, normalize(vec3(-0.35, 0.75, 0.56))) * 0.5 + 0.5;
  float dark = 1.0 - smoothstep(0.0, 0.25, dot(base, vec3(0.3, 0.6, 0.1)));
  vec3 c = base * (0.28 + 0.95 * lit * lit) + base * lamp * 0.9 + lamp * 0.34 + around(r, 3.0) * (0.06 + 0.55 * edge + 0.16 * dark) + lin(uEdge) * edge * (0.25 + 0.5 * dark);
  c = mix(c, vec3(1.0), uGlow * 0.55); c = mix(c, c * vec3(0.45), uHurt);
  color = vec4(show(c), 1.0);
}`;

const ECHO_VERT = `out vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const ECHO_FRAG = COMMON + /* glsl */ `
in vec2 vP; out vec4 color; uniform sampler2D uField; uniform float uAt, uMany; uniform vec3 uTint;
void main() {
  // The logo's outline running outward, like a ring in water.
  vec2 o = max(abs(vP) - 0.5, 0.0); float d = texture(uField, vec2(clamp(vP.x, -0.5, 0.5) + 0.5, 0.5 - clamp(vP.y, -0.5, 0.5))).r + length(o), a = 0.0;
  for (float i = 0.0; i < 3.0; i++) { if (i >= uMany) break; float t = uAt - i * 0.09; if (t > 0.0) a += smoothstep(0.016 + fwidth(d), 0.010, abs(d - 0.05 - t * 2.4 * (1.0 - t * 0.5))) * (1.0 - smoothstep(0.10, 0.36, t)) / (1.0 + i * 0.6); }
  color = vec4(uTint, a);
}`;

const STREAK_VERT = /* glsl */ `
in vec3 seed; uniform float uCam, uSpeed; out float vA;
void main() {
  float z = uCam + 4.0 - mod(seed.z * 64.0 + uCam, 64.0), side = seed.x < 0.5 ? -1.0 : 1.0;
  vec3 p = vec3(side * (4.6 + 7.0 * fract(seed.x * 7.13)), 0.25 + 5.0 * seed.y * seed.y, z) + vec3(0.0, position.y * 0.014, position.z * (0.6 + uSpeed * 5.0));
  vA = uSpeed * smoothstep(-52.0, -20.0, z - uCam); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const STREAK_FRAG = `precision highp float; in float vA; out vec4 color; uniform vec3 uTint; void main() { color = vec4(uTint, vA * 0.7); }`;

const rgb = (hex: string) => { const c = hexToRgb(hex); return new Vector3(c[0] / 255, c[1] / 255, c[2] / 255); };
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** The wall as small slabs that fit together, so it can break. */
function wallGeometry() {
  const nx = 15, ny = 5, roll = dice(11), pts: [number, number][][] = [];
  for (let j = 0; j <= ny; j++) { pts.push([]); for (let i = 0; i <= nx; i++) pts[j].push([(i / nx - 0.5) * WIDE + (i % nx ? (roll() - 0.5) * 0.36 : 0), (j / ny) * HIGH + (j % ny ? (roll() - 0.5) * 0.36 : 0)]); }
  const pos: number[] = [], nor: number[] = [], cen: number[] = [], rnd: number[] = [], front: number[] = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = [pts[j][i], pts[j][i + 1], pts[j + 1][i + 1], pts[j + 1][i]], c = [(q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4, -THICK / 2], r = [roll(), roll(), roll(), roll()];
    const quad = (v: number[][], n: number[], f: number) => { for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...v[k]); nor.push(...n); cen.push(...c); rnd.push(...r); front.push(f); } };
    quad(q.map((p) => [...p, 0]), [0, 0, 1], 1);
    quad([q[1], q[0], q[3], q[2]].map((p) => [...p, -THICK]), [0, 0, -1], 0);
    for (let k = 0; k < 4; k++) { const a = q[k], b = q[(k + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]); quad([[...a, 0], [...a, -THICK], [...b, -THICK], [...b, 0]], [(b[1] - a[1]) / l, (a[0] - b[0]) / l, 0], 0); }
  }
  const g = new BufferGeometry();
  for (const [name, v, s] of [["position", pos, 3], ["normal", nor, 3], ["center", cen, 3], ["rnd", rnd, 4], ["front", front, 1]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(v), s));
  return g;
}

/** The inside of an opening: its outline, as deep as the wall is thick. */
function rimGeometry(field: Float32Array) {
  const line = outline(field, ROOM / UNIT), pos: number[] = [], nor: number[] = [];
  for (let i = 0; i < line.length; i += 4) {
    const [ax, ay, bx, by] = line.subarray(i, i + 4), l = Math.hypot(bx - ax, by - ay) || 1, n = [(ay - by) / l, (bx - ax) / l, 0];
    for (const p of [[ax, ay, 0], [bx, by, 0], [bx, by, -THICK], [ax, ay, 0], [bx, by, -THICK], [ax, ay, -THICK]]) { pos.push(...p); nor.push(...n); }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3));
  return g;
}

/** The logo as a solid: its face puffed up on both sides. */
function pieceGeometry({ field, film }: Piece) {
  const tri = face(field, 256), n = tri.length / 2, pos = new Float32Array(n * 6);
  const read = (f: Float32Array, s: number, x: number, y: number) => { const u = Math.max(0, Math.min(s - 1.001, (x + 0.5) * s - 0.5)), v = Math.max(0, Math.min(s - 1.001, (0.5 - y) * s - 0.5)), a = Math.floor(u), b = Math.floor(v), i = b * s + a; return (f[i] * (1 - u + a) + f[i + 1] * (u - a)) * (1 - v + b) + (f[i + s] * (1 - u + a) + f[i + s + 1] * (u - a)) * (v - b); };
  for (let i = 0; i < n; i++) {
    const x = tri[i * 2], y = tri[i * 2 + 1], h = Math.sqrt(Math.max(0, read(film, M, x, y))), z = HP * (1 - Math.exp(-h / HP)) * smooth(0, 0.006, -read(field, N, x, y)) + 1e-4;
    pos.set([x, y, z], i * 3);
    // The back is the same face, turned round.
    pos.set([x, y, -z], (n + (i - (i % 3)) + (2 - (i % 3))) * 3);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(pos, 3));
  return g;
}

export type StageKit = { look: Look; piece: Piece; ink: HTMLCanvasElement; wrong: Turn[] };
export type Stage = {
  resize: (w: number, h: number, ratio: number) => void;
  /** One tick of the camera, the logo and the walls, for the run as it is after that tick. */
  advance: (r: Run) => void;
  /** Puts everything where it belongs at once: a new run. */
  reset: (r: Run) => void;
  draw: (r: Run) => void;
  /** The picture behind a score card: the logo in front of the wall it broke. On a wide picture the words go on the left, on a tall one below. */
  hero: () => void;
  dispose: () => void;
};

export async function createStage(canvas: HTMLCanvasElement, { look, piece, ink, wrong }: StageKit, opts: { calm?: boolean; keep?: boolean } = {}): Promise<Stage> {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: !!opts.keep, powerPreference: "high-performance" });
  renderer.autoClear = false;
  const calm = opts.calm ? 0.25 : 1, cam = new PerspectiveCamera(40, 1, 0.1, 120);

  const back = openShader(look.scene, look.palette, 1536, true);
  back.draw(1);
  const still = document.createElement("canvas");
  still.width = still.height = 1536;
  still.getContext("2d")!.drawImage(back.canvas, 0, 0);
  back.close();
  const sky = new CanvasTexture(still), inkMap = new CanvasTexture(ink);
  for (const t of [sky, inkMap]) { t.colorSpace = NoColorSpace; t.generateMipmaps = true; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; }
  sky.wrapS = sky.wrapT = MirroredRepeatWrapping; // the scene has no end
  inkMap.flipY = false; inkMap.premultiplyAlpha = true;
  const floats = !!renderer.getContext().getExtension("OES_texture_float_linear");
  const data = (f: Float32Array, side: number) => {
    const two = Float32Array.from({ length: side * side * 2 }, (_, i) => (i % 2 ? 0 : f[i >> 1])), t = new DataTexture(floats ? two : Uint16Array.from(two, (v) => DataUtils.toHalfFloat(v)), side, side, RGFormat, floats ? FloatType : HalfFloatType);
    t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true;
    return t;
  };
  const field = data(piece.field, N), film = data(piece.film, M);

  const flip = { value: 1 }, common = { uSky: { value: sky }, uGround: { value: rgb(look.ground) }, uFlip: flip };
  const light = { value: look.light ? 1 : 0 }, kick = { value: 0 };
  const material = (vertexShader: string, fragmentShader: string, uniforms: Record<string, IUniform>, more: object = {}) => new ShaderMaterial({ glslVersion: GLSL3, vertexShader, fragmentShader, uniforms: { ...common, ...uniforms }, ...more });

  const skyScene = new Scene(), floorScene = new Scene(), world = new Scene(), over = new Scene(), mirror = new Group();
  world.add(mirror);
  const ray = { value: new Matrix4() };
  const skyMesh = new Mesh(new PlaneGeometry(2, 2), material(SKY_VERT, SKY_FRAG, { uRay: ray, uKick: kick }, { depthTest: false, depthWrite: false }));
  skyMesh.frustumCulled = false;
  skyScene.add(skyMesh);
  const shadow = { value: new Vector4(0, 0, 0, 1) };
  const floor = new Mesh(new PlaneGeometry(200, 160), material(FLOOR_VERT, FLOOR_FRAG, { uLogo: shadow, uLight: light, uLane: { value: rgb(look.walls[0]) } }, { transparent: true, depthWrite: false }));
  floor.rotation.x = -Math.PI / 2;
  floorScene.add(floor);

  const wallGeo = wallGeometry(), rimGeo = rimGeometry(piece.field), turns = [RIGHT, ...wrong];
  const walls = Array.from({ length: AHEAD + 1 }, () => {
    const u = { uField: { value: field }, uColor: { value: new Vector3() }, uLift: { value: new Vector3() }, uMetal: { value: look.metal }, uCut: { value: look.cut }, uCount: { value: 1 }, uFlash: { value: 0 },
      uTurn: { value: [0, 1, 2].map(() => new Vector4()) }, uSpot: { value: [0, 1, 2].map(() => new Vector2()) }, uBurst: { value: 0 }, uBend: { value: 0 }, uPower: { value: 1 }, uHit: { value: new Vector2() } };
    const at = new Group(), slab = new Mesh(wallGeo, material(WALL_VERT, WALL_FRAG, u, { alphaToCoverage: true })), rimMat = material(RIM_VERT, RIM_FRAG, { uColor: u.uColor }, { side: DoubleSide });
    slab.frustumCulled = false;
    const rims = [0, 1, 2].map(() => { const m = new Mesh(rimGeo, rimMat); m.matrixAutoUpdate = false; m.frustumCulled = false; at.add(m); return m; });
    at.add(slab);
    mirror.add(at);
    return { at, u, slab, rims, k: -1 };
  });

  const hurt = { value: 0 }, glow = { value: 0 }, spin = { value: new Matrix3() };
  const logo = new Mesh(pieceGeometry(piece), material(PIECE_VERT, PIECE_FRAG, { uFilm: { value: film }, uInk: { value: inkMap }, uSpin: spin, uGlow: glow, uHurt: hurt, uEdge: { value: rgb(look.text) } }));
  logo.frustumCulled = false;
  mirror.add(logo);

  const echoAt = { value: 1 }, echoMany = { value: 1 };
  const echo = new Mesh(new PlaneGeometry(6, 6), material(ECHO_VERT, ECHO_FRAG, { uField: { value: field }, uAt: echoAt, uMany: echoMany, uTint: { value: rgb(look.text) } }, { transparent: true, depthWrite: false }));
  echo.scale.setScalar(UNIT);
  const roll = dice(look.seed), dashGeo = new BufferGeometry(), lines: number[] = [], seeds: number[] = [];
  for (let i = 0; i < 70; i++) { const s = [roll(), roll(), roll()]; for (const [y, z] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { lines.push(0, y, z); seeds.push(...s); } }
  dashGeo.setAttribute("position", new BufferAttribute(new Float32Array(lines), 3));
  dashGeo.setAttribute("seed", new BufferAttribute(new Float32Array(seeds), 3));
  const speed = { value: 0 }, camZ = { value: 0 }, streaks = new Mesh(dashGeo, material(STREAK_VERT, STREAK_FRAG, { uCam: camZ, uSpeed: speed, uTint: { value: rgb(look.walls[0]) } }, { transparent: true, depthWrite: false, side: DoubleSide }));
  streaks.frustumCulled = false;
  over.add(streaks, echo);

  /** What the eye follows, moved on by one tick at a time. */
  const v = { x: 0, vx: 0, camX: 0, camZ: 0, camV: 0, kick: 0, shake: 0, roll: 0, spin: 0 };
  let aspect = 16 / 9;

  /** Where the logo is, by the rules: x across, z along the course, and how far it is through its dash or crash. */
  function place(r: Run) {
    const t = r.tick - r.since, x = swingAt(r.phase), wait = -r.wall * GAP + HOVER;
    if (r.mode === "dash" && r.hit) {
      const p = clamp01(t / DASH), go = 1 - (1 - p) ** 2.4, from = wait + GAP, inHole = 1 - Math.abs(clamp01(go / 0.19) - 1) - smooth(0.35, 1, go);
      return { x: mix(x, r.hit.hole, clamp01(inHole)), z: mix(from, wait, go), close: go < 0.19 ? 1 : smooth(0.4, 1, go), wall: go < 0.19 ? r.wall - 1 : r.wall, squash: 1 + 0.9 * Math.sin(Math.PI * clamp01(p * 1.4)) };
    }
    if (r.mode === "bump") {
      // Forward into the wall in 40 ms, then thrown back and settling.
      const p = t / BUMP, s = t / TICK - 0.04, z = s < 0 ? mix(0.28, HOVER, -s / 0.04) : HOVER + 1.1 * Math.sin(Math.PI * clamp01(s / (BUMP / TICK - 0.04)) ** 0.6) * (1 - p) - (HOVER - 0.28) * Math.exp(-s * 20);
      return { x, z: -r.wall * GAP + z, close: 1, wall: r.wall, squash: 1 - 0.55 * Math.exp(-((s * 24) ** 2)) };
    }
    return { x, z: wait, close: 1, wall: r.wall, squash: 1 };
  }

  function advance(r: Run) {
    const p = place(r), dt = 1 / TICK, before = v.x, follow = p.z + BACK, ease = (rate: number) => 1 - Math.exp(-rate * dt);
    v.x = p.x; v.vx += ((v.x - before) / dt - v.vx) * ease(15);
    v.camX += (p.x * 0.3 - v.camX) * ease(6);
    // A stiff spring: the logo shoots off and the camera catches up.
    v.camV += ((follow - v.camZ) * 190 - v.camV * 25) * dt; v.camZ += v.camV * dt;
    v.kick -= v.kick * ease(4.3); v.shake -= v.shake * ease(7.4);
    const h = r.hit;
    if (h && h.tick === r.tick - 1) {
      if (h.fit === "perfect") { v.kick = 1; v.spin += Math.PI * 2; } else if (h.fit === "clean") v.kick = 0.55; else { v.shake = 1; v.roll = (h.dx > 0 ? 1 : -1) * 0.5; }
    }
    v.spin -= v.spin * ease(13); if (v.spin < 0.004) v.spin = 0;
    v.roll -= v.roll * ease(5.5);
  }
  const reset = (r: Run) => { for (const w of walls) w.k = -1; const p = place(r); Object.assign(v, { x: p.x, vx: 0, camX: 0, camZ: p.z + BACK, camV: 0, kick: 0, shake: 0, roll: 0, spin: 0 }); };

  function dress(w: (typeof walls)[number], k: number, r: Run) {
    const wall = wallAt(r.seed, k, r.wrong), stage = Math.floor(k / 5), color = look.walls[stage % look.walls.length];
    w.k = k;
    w.u.uColor.value.copy(rgb(color));
    w.u.uLift.value.copy(rgb(color)).lerp(new Vector3(1, 1, 1), 0.62);
    w.u.uCount.value = wall.spots.length;
    wall.spots.forEach((s, i) => { w.u.uTurn.value[i].set(...turns[s.shape]); w.u.uSpot.value[i].set(s.x, LOGO_Y); });
    w.rims.forEach((m, i) => {
      const s = wall.spots[i];
      m.visible = !!s;
      if (!s) return;
      const [a, b, c, d] = turns[s.shape], det = a * d - b * c;
      m.matrix.set((d / det) * UNIT, (-b / det) * UNIT, 0, s.x, (-c / det) * UNIT, (a / det) * UNIT, 0, LOGO_Y, 0, 0, 1, 0, 0, 0, 0, 1);
      m.matrixWorldNeedsUpdate = true;
    });
  }

  function set(r: Run, away = 0) {
    const p = place(r), h = r.hit, since = h ? (r.tick - h.tick) / TICK : 9;
    // A tall screen looks down more, so the walls ahead stack up it.
    const tall = clamp01((1.35 - aspect) / 0.85), shakeX = Math.sin(r.tick * 0.45) * v.shake * 0.16 * calm, shakeY = Math.cos(r.tick * 0.565) * v.shake * 0.10 * calm;
    cam.aspect = aspect;
    cam.fov = (Math.atan(Math.max(0.315, 0.335 / aspect)) * 2 * 180) / Math.PI + v.kick * 5 * calm;
    cam.position.set(v.camX + shakeX, mix(4.9, 6.4, tall) + shakeY, v.camZ + away);
    cam.lookAt(v.camX * 0.8 + shakeX, mix(0.9, 0.3, tall), v.camZ - mix(12.5, 11.5, tall));
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    ray.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
    floor.position.z = v.camZ - 40;
    kick.value = v.kick * calm; camZ.value = v.camZ; speed.value = clamp01((-v.camV - 4) / 26) * calm;

    // Drawn where it looks as if it touched the wall, so what lines up on the screen lines up in the rules.
    const wallZ = -p.wall * GAP, near = mix(1, (cam.position.z - p.z) / (cam.position.z - wallZ), p.close), x = cam.position.x + (p.x - cam.position.x) * near, y = cam.position.y + (LOGO_Y - cam.position.y) * near;
    logo.position.set(x, y, p.z);
    logo.rotation.set(0, Math.max(-0.5, Math.min(0.5, v.vx * 0.055)), v.spin + v.roll * Math.cos(r.tick * 0.06));
    const wide = UNIT * near * (1 + (1 - p.squash) * 0.35);
    logo.scale.set(wide, wide, UNIT * near * p.squash);
    logo.updateMatrixWorld();
    spin.value.setFromMatrix4(new Matrix4().makeRotationFromEuler(logo.rotation));
    glow.value = h?.fit === "perfect" ? Math.exp(-since * 9) : 0;
    hurt.value = r.mode === "bump" ? 1 - smooth(0.45, 1, (r.tick - r.since) / BUMP) : 0;
    shadow.value.set(x, p.z, 0, 1);

    const first = Math.max(0, r.wall - 1);
    for (let k = first; k < first + walls.length; k++) {
      const w = walls[k % walls.length], broken = k < r.wall, gone = broken && (since > 0.55 || h?.wall !== k);
      w.at.visible = !gone;
      if (gone) continue;
      if (w.k !== k) dress(w, k, r);
      const wall = wallAt(r.seed, k, r.wrong), rise = smooth(5.2 * GAP, 3.6 * GAP, v.camZ - BACK + k * GAP);
      w.at.position.set(broken && h ? h.shift : shiftAt(wall, r.tick), (rise - 1) * (HIGH + 0.2), -k * GAP);
      const hitHere = h && h.wall === k;
      w.u.uBurst.value = broken ? Math.max(0.0001, since - 0.02) : 0;
      w.u.uPower.value = (h?.fit === "perfect" ? 1.25 : 0.85) * mix(0.6, 1, calm);
      w.u.uFlash.value = broken ? Math.exp(-since * 10) * (h?.fit === "perfect" ? 1 : 0.4) : 0;
      w.u.uBend.value = hitHere && !broken ? 0.55 * Math.exp(-since * 5) * Math.cos(since * 26) * smooth(0.02, 0.05, since) : 0;
      if (hitHere) w.u.uHit.value.set(broken ? h.hole - h.shift : h.x - h.shift, LOGO_Y);
      if (broken) w.rims.forEach((m) => { m.visible = false; });
      mirror.updateMatrixWorld();
    }
    const good = h && (h.fit === "perfect" || h.fit === "clean") && since < 0.5;
    echo.visible = !!good;
    if (good) { echo.position.set(h.hole, LOGO_Y, -h.wall * GAP - 0.2); echoAt.value = since; echoMany.value = h.fit === "perfect" ? 3 : 1; }
    streaks.visible = speed.value > 0.02;
  }

  function paint() {
    renderer.clear();
    renderer.render(skyScene, cam);
    // The floor's mirror: everything once more, upside down, under a floor you can half see through.
    flip.value = -1; mirror.scale.y = -1;
    renderer.render(world, cam);
    renderer.render(floorScene, cam);
    renderer.clearDepth();
    flip.value = 1; mirror.scale.y = 1;
    renderer.render(world, cam);
    renderer.render(over, cam);
  }

  const start = newRun(look.seed, wrong.length);
  reset(start);
  set(start);
  // Compiled in the background where the browser can, so the page keeps moving meanwhile.
  await Promise.all([skyScene, floorScene, world, over].map((s) => renderer.compileAsync(s, cam)));

  return {
    advance, reset,
    resize(w, h, ratio) { renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); aspect = w / h; },
    draw(r) { set(r); paint(); },
    hero() {
      // Wall 3 is the first with a wrong opening beside the right one.
      const k = 3, wall = wallAt(look.seed, k, wrong.length), hole = wall.spots.find((s) => !s.shape)!.x;
      const r: Run = { ...newRun(look.seed, wrong.length), wall: k + 1, tick: 100 + 0.17 * TICK, phase: Math.asin(hole / SWING), hit: { fit: "perfect", dx: 0, points: 0, wall: k, tick: 100, x: hole, hole, shift: 0 } };
      reset(r); set(r);
      const wide = aspect > 1, size = renderer.getDrawingBufferSize(new Vector2());
      logo.position.set(hole, LOGO_Y + 0.12, -k * GAP + 1.5);
      logo.rotation.set(0.06, -0.42, 0.05); logo.scale.setScalar(UNIT * 1.12); logo.updateMatrixWorld();
      spin.value.setFromMatrix4(new Matrix4().makeRotationFromEuler(logo.rotation));
      glow.value = 0; streaks.visible = false; shadow.value.set(hole, logo.position.z, 0, 1); kick.value = 0.3;
      cam.fov = wide ? 38 : 58;
      cam.position.set(hole - 1.0, 2.0, logo.position.z + 5.4);
      cam.lookAt(hole, 1.42, logo.position.z);
      cam.setViewOffset(size.x, size.y, wide ? -size.x * 0.21 : 0, wide ? 0 : size.y * 0.17, size.x, size.y);
      cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      ray.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
      paint();
      cam.clearViewOffset();
      for (const w of walls) w.k = -1;
    },
    dispose() {
      for (const s of [skyScene, floorScene, world, over]) s.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as ShaderMaterial).dispose(); } });
      for (const t of [sky, inkMap, field, film]) t.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
