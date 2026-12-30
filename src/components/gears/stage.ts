"use client";

import { AddEquation, BufferAttribute, BufferGeometry, CircleGeometry, Color, CustomBlending, DataTexture, FloatType, Group, HalfFloatType, LatheGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, NoBlending, NoToneMapping, OneFactor, OrthographicCamera, PerspectiveCamera, PlaneGeometry, RGBAFormat, Scene, ShaderMaterial, SRGBColorSpace, Vector2, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget, type IUniform, type Object3D } from "three";
import type { Img } from "@/lib/embroider";
import { angleOf, face, outline, TOOTH, type Train } from "@/lib/gears";

/**
 * A wall of enamel gears under one hard lamp. The gears are real meshes; the shader reads their shapes again as formulas,
 * so the shadows on the wall have a tooth's true edge at any size, and follows each reflected ray into a small studio with
 * softboxes. The logo is printed once: every gear wears the part it lies over, and the wall shows what falls between.
 */
export type Look = { wall: string; enamel: string; knob: string };
type V3 = [number, number, number];
export type View = { eye: V3; at: V3; fov: number; /** Moves the picture, in heights of the frame. */ shift?: [number, number]; up?: V3 };
export type Pose = { turns: number; /** Where the crank's arm points at turn 0, radians. */ arm?: number; /** Turns the lamps, radians. */ lamps?: number; view: View };
export type Stage = {
  wear: (t: Train, logo: Img, look: Look, detail?: number) => void;
  size: (w: number, h: number, dpr?: number) => void;
  /** Draws the mean of `passes` moments; `pose` gets each one's place in the shutter, 0 to 1. */
  draw: (pose: (k: number) => Pose, passes?: number) => void;
  close: () => void;
};
/** Heights over the wall, in lengths of the logo's longer side; the crank turns above everything. */
export const FLOOR = 0.016, THICK = 0.034, TOP = FLOOR + THICK, ARM = TOP + 0.03;
const MOST = 14;

const VERT = `varying vec3 vPos, vNor;
void main() { vec4 w = modelMatrix * vec4(position, 1.); vPos = w.xyz; vNor = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRAG = `
varying vec3 vPos, vNor;
uniform int uKind, uCount; uniform vec4 uGear[${MOST}], uArm, uHub; uniform float uM, uLamps, uAngle, uFace; uniform vec2 uAt; uniform vec3 uWall, uEnamel, uInk; uniform sampler2D uLogo;
const vec3 SUN = normalize(vec3(-.62, .82, 1.35));
const float PI = 3.14159265;
float inv(float a) { return tan(a) - a; }
/* The same tooth as lib/gears outside(): below zero inside. */
float gear(vec4 g, vec2 p) {
  vec2 q = p - g.xy; float r = uM * g.z * .5, at = length(q), lo = r - ${TOOTH.under.toFixed(3)} * uM;
  if (at > r + 1.6 * uM) return at - r - uM;
  float pitch = 2. * PI / g.z, a = atan(q.y, q.x) - g.w, off = abs(a - round(a / pitch) * pitch), rr = max(at, lo), base = r * .9396926;
  float wide = PI / (2. * g.z) - ${(TOOTH.play / 2).toFixed(4)} * uM / r + .0149044 - (rr > base ? inv(acos(base / rr)) : 0.);
  return min(at - lo, max(at - r - uM, (off - wide) * at));
}
float bar(vec2 p, vec2 a, vec2 b) { vec2 d = b - a, q = p - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)); }
/* What the crank leaves of the lamp at height z. */
float crank(vec3 p, float soft) {
  vec2 s = p.xy + SUN.xy / SUN.z * (${ARM.toFixed(4)} - p.z), k = p.xy + SUN.xy / SUN.z * (${(ARM + 0.05).toFixed(4)} - p.z);
  float d = min(min(bar(s, uArm.xy, uArm.zw) - uHub.y, length(s - uArm.xy) - uHub.x), min(length(k - uArm.zw), length(s - uArm.zw)) - uHub.z);
  return smoothstep(-soft, soft, d);
}
float box(vec2 p, vec2 c, vec2 h, float w) { vec2 d = abs(p - c) - h; vec2 s = smoothstep(vec2(w), vec2(-w), d); return s.x * s.y * min(1., min(h.x, h.y) / w); }
const vec3 LO = vec3(-3.2, -2.6, -.6), HI = vec3(3.2, 2.8, 4.2);
vec3 room(vec3 p, vec3 d, float blur) {
  float s = sin(uLamps), c = cos(uLamps); d.xy = mat2(c, s, -s, c) * d.xy; p.xy = mat2(c, s, -s, c) * p.xy;
  vec3 t3 = mix((LO - p) / d, (HI - p) / d, step(0., d)); float t = min(t3.x, min(t3.y, t3.z)), w = max(.02, t * blur);
  vec3 q = p + d * t, k = vec3(1., .985, .96); float up = clamp((q.y - LO.y) / (HI.y - LO.y), 0., 1.);
  vec3 wall = mix(vec3(.10, .11, .14), vec3(.62, .66, .74), up * up);
  if (t == t3.z && d.z > 0.) {
    vec3 a = mix(vec3(.09, .10, .13), vec3(.42, .45, .52), smoothstep(-.2, 1.6, q.y - q.x * .35));
    a = mix(a, k * 14., box(q.xy, vec2(-2.0, 1.95), vec2(.85, .5), w));
    a = mix(a, vec3(.02), box(q.xy, vec2(2.3, -.3), vec2(.62, 1.9), w));
    return mix(a, vec3(.9, .95, 1.) * 7., box(q.xy, vec2(2.55, -.5), vec2(.12, 1.3), w));
  }
  if (t == t3.y) return d.y > 0. ? mix(wall * 1.2, k * 6., box(q.xz, vec2(-.4, 1.9), vec2(1.9, .5), w)) : mix(uWall * .5, vec3(.03), smoothstep(.6, 2.4, q.z));
  if (t == t3.x) return d.x < 0. ? mix(mix(wall, vec3(.02), box(q.zy, vec2(1.5, .2), vec2(1.2, 1.5), w)), k * 8., box(q.zy, vec2(1.4, .5), vec2(.5, 1.1), w)) : mix(wall * .5, vec3(.9, .95, 1.) * 5., box(q.zy, vec2(1.6, .2), vec2(.16, 1.7), w));
  return uWall * .5;
}
void main() {
  vec3 V = normalize(vPos - cameraPosition), N = normalize(vNor); if (dot(N, V) > 0.) N = -N;
  vec2 to = vPos.xy - uAt; float at = length(to), px = length(fwidth(vPos)) * .7; vec2 out2 = at > 1e-5 ? to / at : vec2(0.);
  float c = cos(uAngle), s = sin(uAngle); vec2 rest = mat2(c, -s, s, c) * to;
  vec3 col; float lit = crank(vPos, .0015 + px);
  if (uKind == 0) {
    float sun = 1., near = 1.;
    for (int i = 0; i < uCount; i++) {
      float d = 1.; for (int h = 0; h < 4; h++) d = min(d, gear(uGear[i], vPos.xy + SUN.xy / SUN.z * mix(${FLOOR.toFixed(4)}, ${TOP.toFixed(4)}, float(h) / 3.)));
      sun = min(sun, smoothstep(-.0006 - px, .0006 + px, d)); near = min(near, gear(uGear[i], vPos.xy));
    }
    vec4 ink = texture2D(uLogo, vPos.xy * .8 + .5); float w = max(fwidth(ink.a) * .7, .02);
    vec2 in2 = step(abs(vPos.xy), vec2(.6));
    col = mix(uWall, ink.rgb, smoothstep(.5 - w, .5 + w, ink.a) * in2.x * in2.y);
    col *= mix(.34, 1., min(sun, lit)) * mix(.72, 1., smoothstep(-.012, .03, near));
  } else if (uKind == 2) {
    /* Enamel stands a little proud of its rim: a dome that rounds off at the edge. */
    float k = at / uFace, tilt = .33 * k + .7 * smoothstep(1. - .022 / uFace, 1., k);
    N = normalize(vec3(out2 * tilt, 1.));
    vec2 uv = (uAt + rest) * .8 + .5; vec4 ink = texture2D(uLogo, uv); float w = max(fwidth(ink.a) * .7, .02);
    float on = uCount == 0 ? 0. : smoothstep(.5 - w, .5 + w, ink.a), wire = uCount == 0 ? 0. : smoothstep(.33 + w, .33 - w, abs(ink.a - .5));
    vec3 base = mix(uEnamel, ink.rgb, on), R = reflect(V, N); float f = .042 + .958 * pow(1. - max(0., -dot(N, V)), 5.), blur = length(fwidth(R)) * .6 + .004;
    float sun = max(0., dot(N, SUN)) * lit;
    col = base * (.30 + .86 * sun) * mix(.72, 1., smoothstep(1., 1. - .03 / uFace, k)) + room(vPos, R, blur) * f;
    vec3 m = room(vPos, reflect(V, normalize(vec3(out2 * (tilt + .1) + (ink.a - .5) * .5, 1.))), .1);
    col = mix(col, vec3(.90, .92, .95) * min(m, 1.6) * .75 + .22 * lit, wire * .92);
  } else if (uKind == 1) {
    /* Turned steel: the flat side carries fine rings, so its glare runs out along the radius. */
    vec3 sum = vec3(0.); bool flat_ = N.z > .98 && uFace > 0.;
    if (flat_) for (int i = -3; i <= 3; i++) sum += min(room(vPos, reflect(V, normalize(vec3(out2 * (.06 + float(i) * .085), 1.))), .07), 2.) / 7.;
    else { vec3 R = reflect(V, N); sum = room(vPos, R, length(fwidth(R)) * .5 + .012); }
    float deep = mix(.30, 1., smoothstep(${(FLOOR - 0.006).toFixed(4)}, ${(TOP - 0.004).toFixed(4)}, vPos.z));
    /* Two bright wedges, the way turned steel shines, that stay put while the gear runs. */
    float shine = flat_ ? .62 + 1.5 * pow(abs(dot(out2, normalize(vec2(-.62, .82)))), 7.) : 1.;
    col = vec3(.88, .905, .94) * (sum * .9 * shine + .10 * max(0., dot(N, SUN))) * deep * mix(.42, 1., lit);
    /* The groove the enamel sits in, and the slot of the axle's screw. */
    if (flat_) col *= mix(.45, 1., smoothstep(0., .0022, abs(at - uFace)));
    if (uFace == 0.) col *= mix(.12, 1., max(smoothstep(.26 * uM, .26 * uM + px, abs(rest.y)), smoothstep(1.45 * uM - px, 1.45 * uM, at)));
  } else {
    vec3 R = reflect(V, N); float f = .05 + .95 * pow(1. - max(0., -dot(N, V)), 5.);
    col = uInk * (.26 + .9 * max(0., dot(N, SUN))) + room(vPos, R, length(fwidth(R)) * .5 + .004) * f;
  }
  /* Colors stay as they are, only what is brighter than white bends over. */
  col = mix(col, 1. - .14 * exp(-(col - .86) / .14), step(.86, col));
  gl_FragColor = vec4(col, 1.);
}`;
const FLAT = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
const ADD = `varying vec2 vUv; uniform sampler2D uFrom; uniform float uShare; void main() { gl_FragColor = texture2D(uFrom, vUv) * uShare; }`;
const SHOW = `varying vec2 vUv; uniform sampler2D uFrom; void main() { vec3 c = clamp(texture2D(uFrom, vUv).rgb, 0., 1.); gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)), 1.); }`;

const linear = (hex: string) => { const c = new Color().setStyle(hex, SRGBColorSpace); return new Vector3(c.r, c.g, c.b); };
/** Half as wide as the metal line around the logo, in lengths of its longer side. */
const WIRE = 0.0021;
/** The logo in linear light, its colors run out past the outline; alpha is its shape, blurred so that it tells how far the outline is. */
function printOf({ w, h, rgba }: Img, n: number) {
  const k = Math.max(w, h) / (n * 0.8), data = new Float32Array(n * n * 4), lin = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }), seen = new Uint8Array(n * n);
  let a: Float32Array = new Float32Array(n * n), b: Float32Array = new Float32Array(n * n), edge: number[] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = Math.floor((x + 0.5 - n / 2) * k + w / 2), v = Math.floor((y + 0.5 - n / 2) * k + h / 2);
    if (u < 0 || v < 0 || u >= w || v >= h || rgba[(v * w + u) * 4 + 3] < 128) continue;
    const i = (n - 1 - y) * n + x, j = (v * w + u) * 4;
    for (let c = 0; c < 3; c++) data[i * 4 + c] = lin[rgba[j + c]];
    a[i] = seen[i] = 1; edge.push(i);
  }
  edge = edge.filter((i) => [1, -1, n, -n].some((d) => !seen[i + d]));
  for (let r = 0; r < n / 60 && edge.length; r++) { const more: number[] = []; for (const i of edge) for (const j of [i - 1, i + 1, i - n, i + n]) if (j >= 0 && j < n * n && !seen[j]) { data.copyWithin(j * 4, i * 4, i * 4 + 3); seen[j] = 1; more.push(j); } edge = more; }
  // Three box blurs, each way, are a bell curve.
  const R = Math.max(1, Math.round(WIRE * 0.8 * n * 0.95));
  for (let pass = 0; pass < 3; pass++) for (const [near, far] of [[1, n], [n, 1]]) {
    for (let line = 0; line < n; line++) { let sum = 0; const at = line * far; for (let i = 0; i < R; i++) sum += a[at + i * near]; for (let i = 0; i < n; i++) { if (i + R < n) sum += a[at + (i + R) * near]; if (i - R - 1 >= 0) sum -= a[at + (i - R - 1) * near]; b[at + i * near] = sum / (2 * R + 1); } }
    [a, b] = [b, a];
  }
  for (let i = 0; i < n * n; i++) data[i * 4 + 3] = a[i];
  const t = new DataTexture(data, n, n, RGBAFormat, FloatType);
  t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

/** A solid with `shape` as its outline between two heights, its upper edge beveled, its top open inside `hole`. */
function solid(shape: [number, number][], lo: number, hi: number, bevel: number, hole = 0): BufferGeometry {
  const n = shape.length, pos: number[] = [], nor: number[] = [], sub = (a: number[], b: number[]) => [a[0] - b[0], a[1] - b[1]], unit = ([x, y]: number[]) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  const side = shape.map((p, i) => { const [x, y] = unit(sub(shape[(i + 1) % n], p)); return [y, -x]; });
  // Smooth along a flank, hard where the outline turns a corner.
  const at = (i: number, j: number) => { const a = side[i], b = side[(j + n) % n]; return a[0] * b[0] + a[1] * b[1] > 0.8 ? unit([a[0] + b[0], a[1] + b[1]]) : a; };
  const miter = shape.map((_, i) => { const a = side[(i - 1 + n) % n], b = side[i], m = unit([a[0] + b[0], a[1] + b[1]]), k = Math.max(0.5, m[0] * b[0] + m[1] * b[1]); return [m[0] / k, m[1] / k]; });
  const rows = [[0, lo, 0], [0, hi - bevel, 0], [bevel * 0.3, hi - bevel * 0.3, 1], [bevel, hi, 2]], lift = [0, 0, 1, 2.4];
  const push = (p: number[], z: number, q: number[], up: number) => { pos.push(p[0], p[1], z); const l = Math.hypot(1, up); nor.push(q[0] / l, q[1] / l, up / l); };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, na = at(i, i - 1), nb = at(i, i + 1), inset = (k: number, d: number) => [shape[k][0] - miter[k][0] * d, shape[k][1] - miter[k][1] * d];
    for (let r = 0; r < 3; r++) {
      const [d0, z0] = rows[r], [d1, z1] = rows[r + 1], a = inset(i, d0), b = inset(j, d0), c = inset(j, d1), d = inset(i, d1);
      push(a, z0, na, lift[r]); push(b, z0, nb, lift[r]); push(c, z1, nb, lift[r + 1]); push(a, z0, na, lift[r]); push(c, z1, nb, lift[r + 1]); push(d, z1, na, lift[r + 1]);
    }
    const a = inset(i, bevel), b = inset(j, bevel), ra = Math.atan2(a[1], a[0]), rb = Math.atan2(b[1], b[0]), c = [hole * Math.cos(rb), hole * Math.sin(rb)], d = [hole * Math.cos(ra), hole * Math.sin(ra)];
    for (const p of hole ? [a, b, c, a, c, d] : [a, b, [0, 0]]) { pos.push(p[0], p[1], hi); nor.push(0, 0, 1); }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3));
  return g;
}
/** A turned part standing on z = 0: [radius, height] from the axle outward. */
const turned = (line: [number, number][]) => new LatheGeometry([...line].reverse().map(([r, z]) => new Vector2(r, z)), 96).rotateX(Math.PI / 2);
const round = (r: number, h: number, soft: number): [number, number][] => [[0, h], [(r - soft) * 0.6, h - soft * 0.04], ...Array.from({ length: 13 }, (_, i): [number, number] => { const a = (i / 12) * (Math.PI / 2); return [r - soft + soft * Math.sin(a), h - soft * 0.12 - soft * (1 - Math.cos(a)) * 0.95]; }), [r, 0]];

/** The crank for a train: how long its arm is, and how large its hub (`hub`: in parts of its gear) and knob. */
export const crankOf = (t: Train, hub = 0.31) => { const r = t.gears[0].r; return { arm: r * 1.62, hub: r * hub, knob: r * 0.27, wide: r * 0.115 }; };

/** `hub`: the size of a hub somebody else draws on the picture, in parts of the crank's gear; the stage only casts its shadow. */
export function openStage(canvas: HTMLCanvasElement, hub?: number): Stage {
  const gl = new WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: true });
  gl.outputColorSpace = SRGBColorSpace; gl.toneMapping = NoToneMapping; gl.autoClear = false;
  const scene = new Scene(), root_ = new Group(), camera = new PerspectiveCamera(24, 1, 0.05, 40), flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  scene.add(root_);
  const shared: Record<string, IUniform> = { uGear: { value: Array.from({ length: MOST }, () => new Vector4()) }, uM: { value: 0.01 }, uLamps: { value: 0 }, uWall: { value: new Vector3() }, uEnamel: { value: new Vector3() }, uInk: { value: new Vector3() }, uLogo: { value: null }, uArm: { value: new Vector4() }, uHub: { value: new Vector4() } };
  const paint = (kind: number, x = 0, y = 0, disc = 0, count = 1) => new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...shared, uKind: { value: kind }, uAt: { value: new Vector2(x, y) }, uAngle: { value: 0 }, uFace: { value: disc }, uCount: { value: count } } });
  const target = (samples: number) => new WebGLRenderTarget(1, 1, { type: HalfFloatType, format: RGBAFormat, samples, depthBuffer: samples > 0, minFilter: LinearFilter, magFilter: LinearFilter });
  const once = target(4), sum = target(0), add = new ShaderMaterial({ vertexShader: FLAT, fragmentShader: ADD, uniforms: { uFrom: { value: once.texture }, uShare: { value: 1 } }, depthTest: false, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor }), show = new ShaderMaterial({ vertexShader: FLAT, fragmentShader: SHOW, uniforms: { uFrom: { value: sum.texture } }, depthTest: false, depthWrite: false, blending: NoBlending }), sheet = new Mesh(new PlaneGeometry(2, 2), add);
  sheet.frustumCulled = false;

  let train: Train | null = null, print: DataTexture | null = null, inked: Img | null = null, bodies: Mesh[] = [], still: ShaderMaterial[][] = [], crank: Group | null = null, arm = 0, W = 1, H = 1;
  const clear = () => { root_.traverse((o: Object3D) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as ShaderMaterial).dispose(); } }); root_.clear(); bodies = []; still = []; };

  return {
    wear(t, logo, look, detail = 1024) {
      clear(); train = t;
      if (inked !== logo) { print?.dispose(); print = printOf(logo, detail); inked = logo; shared.uLogo.value = print; }
      const m = t.module, cuts = new Map<number, BufferGeometry>();
      shared.uM.value = m; shared.uWall.value = linear(look.wall); shared.uEnamel.value = linear(look.enamel); shared.uInk.value = linear(look.knob);
      const wall = new Mesh(new PlaneGeometry(40, 40), paint(0, 0, 0, 0, t.gears.length)); root_.add(wall);
      t.gears.forEach((g, i) => {
        const disc = face(g, m), cut = cuts.get(g.teeth) ?? solid(outline(g.teeth, m, 7), FLOOR, TOP, 0.16 * m, disc); cuts.set(g.teeth, cut);
        const body = new Mesh(cut, paint(1, g.x, g.y, disc)), top = new Mesh(new CircleGeometry(disc, 128), paint(2, g.x, g.y, disc, i ? 1 : 0)), pin = new Mesh(turned(round(2.3 * m, 0.011, 0.9 * m)), paint(1, g.x, g.y, 0));
        body.position.set(g.x, g.y, 0); top.position.set(g.x, g.y, TOP - 0.0006); pin.position.set(g.x, g.y, TOP - 0.001);
        root_.add(body, top); if (i) root_.add(pin);
        bodies.push(body); still.push([body, top, pin].map((o) => o.material as ShaderMaterial));
      });
      const c = crankOf(t, hub), [g] = t.gears, bar: [number, number][] = [];
      // The arm narrows toward the knob.
      for (const [x, r, from] of [[c.arm, c.wide * 0.86, -1], [0, c.wide * 1.2, 1]] as const) for (let k = 0; k <= 24; k++) { const a = (from * Math.PI) / 2 + (k / 24) * Math.PI; bar.push([x + r * Math.cos(a), r * Math.sin(a)]); }
      // Around its own middle, or the top would not close.
      const beam = new Mesh(solid(bar.map(([x, y]) => [x - c.arm / 2, y]), 0, 0.017, 0.004), paint(1, g.x, g.y, -1)), stem = new Mesh(turned(round(g.r * 0.26, ARM - TOP + 0.004, 0.003)), paint(1, g.x, g.y, -1)), knob = new Mesh(turned(round(c.knob, 0.085, c.knob * 0.72)), paint(3));
      crank = new Group(); crank.position.set(g.x, g.y, 0); beam.position.set(c.arm / 2, 0, ARM); stem.position.z = TOP - 0.002; knob.position.set(c.arm, 0, ARM + 0.015); crank.add(beam, stem, knob);
      if (!hub) { const cap = new Mesh(turned(round(c.hub, 0.032, c.hub * 0.4)), paint(3)); cap.position.z = ARM + 0.012; crank.add(cap); }
      arm = c.arm; shared.uHub.value.set(c.hub, c.wide, c.knob, 0); root_.add(crank);
    },
    size(w, h, dpr = 1) { W = Math.round(w * dpr); H = Math.round(h * dpr); gl.setPixelRatio(1); gl.setSize(W, H, false); once.setSize(W, H); sum.setSize(W, H); },
    draw(pose, passes = 1) {
      if (!train || !crank) return;
      gl.setRenderTarget(sum); gl.setClearColor(0, 0); gl.clear();
      for (let i = 0; i < passes; i++) {
        const p = pose(i / passes), { eye, at, fov, shift = [0, 0], up = [0, 1, 0] } = p.view, t = train;
        t.gears.forEach((g, k) => { const a = angleOf(g, p.turns), turn = g.phase + a; bodies[k].rotation.z = turn; (shared.uGear.value as Vector4[])[k].set(g.x, g.y, g.teeth, turn % (2 * Math.PI)); for (const s of still[k]) s.uniforms.uAngle.value = a % (2 * Math.PI); });
        const a = (p.arm ?? 0) + p.turns * 2 * Math.PI, [g] = t.gears;
        crank.rotation.z = a; shared.uArm.value.set(g.x, g.y, g.x + arm * Math.cos(a), g.y + arm * Math.sin(a)); shared.uLamps.value = p.lamps ?? 0;
        camera.fov = fov; camera.aspect = W / H; camera.position.set(...eye); camera.up.set(...up); camera.lookAt(...at);
        const jitter = passes > 1 ? [((i * 0.754878) % 1) - 0.5, ((i * 0.56984) % 1) - 0.5] : [0, 0];
        camera.setViewOffset(W, H, shift[0] * H + jitter[0], -shift[1] * H + jitter[1], W, H); camera.updateProjectionMatrix();
        gl.setRenderTarget(once); gl.clear(); gl.render(scene, camera);
        sheet.material = add; add.uniforms.uShare.value = 1 / passes; gl.setRenderTarget(sum); gl.render(sheet, flat);
      }
      sheet.material = show; gl.setRenderTarget(null); gl.render(sheet, flat);
    },
    close() { clear(); print?.dispose(); once.dispose(); sum.dispose(); add.dispose(); show.dispose(); sheet.geometry.dispose(); gl.dispose(); },
  };
}
