"use client";

import { AddEquation, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, CustomBlending, CylinderGeometry, DoubleSide, FloatType, Group, HalfFloatType, LatheGeometry, LinearSRGBColorSpace, Matrix4, Mesh, NearestFilter, NoBlending, NoToneMapping, OneFactor, OrthographicCamera, PerspectiveCamera, PlaneGeometry, Quaternion, RepeatWrapping, Scene, ShaderMaterial, ShapeUtils, SphereGeometry, SRGBColorSpace, TubeGeometry, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget, type IUniform, type Texture } from "three";
import { CARD, CLIP, LINKS, SLOT, SWIVEL, type Pose } from "@/lib/lanyard";
import { STRAP } from "./art";

/**
 * A badge as a thing: a thick glossy card, a polished clip and a satin strap, hung in front of a flat painted wall under
 * one hard lamp. The gloss is a room the shader can see: a tall window with panes, a strip light and a softbox over it.
 */
export type Skin = { front: HTMLCanvasElement; rear: HTMLCanvasElement; /** Where the metal strip lies on both sides. */ foil: [HTMLCanvasElement, HTMLCanvasElement]; tile: HTMLCanvasElement; edge: string; metal: string };
export type Cam = { eye: [number, number, number]; at: [number, number, number]; fov: number; /** Turns the camera around its own line of sight. */ roll?: number };
export type Shot = { badges: { slot: number; pose: Pose }[]; cam: Cam };
export type Stage = {
  skin: (slot: number, s: Skin) => void;
  /** The wall's color, and what is painted on it, `w` inches wide around x, y. Null: no wall, a see-through picture. */
  wall: (color: string | null, paint?: { art: HTMLCanvasElement; w: number; x: number; y: number }, /** Everything right of this x (inches) has the second color. */ next?: { color: string; from: number; lean: number }) => void;
  size: (w: number, h: number) => void;
  /** Draws the mean of `n` moments: a shutter that is open for a while, and softer shadows. */
  draw: (shot: (k: number) => Shot, n?: number) => void;
  close: () => void;
};
/** The wall hangs this far behind the hook. The lamp's direction. */
const WALL = 3.4, LAMP = new Vector3(-0.42, 0.66, 0.82).normalize();

const VERT = `
varying vec3 vPos, vNor, vAt; varying vec2 vUv; varying vec3 vRun; attribute vec3 aRun;
void main() { vec4 w = modelMatrix * vec4(position, 1.); vPos = w.xyz; vNor = mat3(modelMatrix) * normal; vRun = mat3(modelMatrix) * aRun; vAt = position; vUv = uv; gl_Position = projectionMatrix * viewMatrix * w; }`;
const COMMON = `
varying vec3 vPos, vNor, vAt; varying vec2 vUv; varying vec3 vRun;
uniform vec3 uWall, uLamp; uniform sampler2D uDark; uniform mat4 uSun; uniform float uTexel;
const vec3 LO = vec3(-30., -26., -4.), HI = vec3(30., 26., 36.);
float box(vec2 p, vec2 c, vec2 h, float w) { vec2 d = abs(p - c) - h; vec2 s = smoothstep(vec2(w), vec2(-w), d); return s.x * s.y; }
/* Two by three panes. */
float window(vec2 p, vec2 c, float w) { vec2 q = p - c; float s = 0.; for (int i = 0; i < 2; i++) for (int j = 0; j < 3; j++) s += box(q, vec2(float(i) * 7.4 - 3.7, float(j) * 6.4 - 6.4), vec2(3.35, 2.85), w); return s; }
vec3 room(vec3 p, vec3 d, float blur) {
  p = clamp(p, LO + .1, HI - .1);
  vec3 t3 = mix((LO - p) / d, (HI - p) / d, step(0., d));
  float t = min(t3.x, min(t3.y, t3.z)), w = max(.05, t * blur); vec3 q = p + d * t;
  float up = clamp((q.y - LO.y) / (HI.y - LO.y), 0., 1.);
  vec3 wall = mix(uWall * .55 + .03, vec3(.62, .64, .68), smoothstep(.15, .8, up)) * mix(.55, 1.25, up);
  if (t == t3.y) return d.y < 0. ? uWall * .32 : mix(vec3(.5), vec3(6.), box(q.xz, vec2(-4., 13.), vec2(13., 5.), w));
  if (t == t3.x) {
    wall = mix(wall, vec3(.02), box(q.zy, vec2(17., 2.), vec2(9., 19.), w));
    return mix(wall, vec3(5.5), d.x > 0. ? box(q.zy, vec2(13., 2.), vec2(1.6, 17.), w) : box(q.zy, vec2(15., 3.), vec2(4., 14.), w));
  }
  if (t == t3.z && d.z < 0.) return uWall * .9;
  vec3 c = mix(wall * .8, vec3(.02), box(q.xy, vec2(-13., 9.), vec2(10.5, 13.), w));
  c = mix(c, vec3(.02), box(q.xy, vec2(17., 0.), vec2(4., 20.), w));
  c = mix(c, vec3(7.), clamp(window(q.xy, vec2(-13., 9.), w), 0., 1.));
  return mix(c, vec3(5.), box(q.xy, vec2(16.4, 0.), vec2(.9, 17.), w));
}
/* 1 in the lamp's light, 0 behind something. */
float lit(vec3 p, vec3 n) {
  vec4 s = uSun * vec4(p + n * .012, 1.); vec3 q = s.xyz * .5 + .5; if (any(lessThan(q.xy, vec2(0.))) || any(greaterThan(q.xy, vec2(1.)))) return 1.;
  float sum = 0.; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) sum += step(q.z - .0004, texture2D(uDark, q.xy + vec2(float(i), float(j)) * uTexel * .9).r);
  return sum / 9.;
}
float schlick(float c) { return pow(1. - clamp(c, 0., 1.), 5.); }`;
const CARD_FRAG = `${COMMON}
uniform sampler2D uFront, uRear, uFoil, uFoilRear; uniform vec3 uEdge, uMetal;
void main() {
  vec3 V = normalize(vPos - cameraPosition), N = normalize(vNor); bool back = vAt.z < 0.;
  /* The card is very slightly domed, so the window bends as it slides over it. */
  vec2 at = vec2(vAt.x / ${CARD.w} + .5, vAt.y / ${CARD.h.toFixed(3)} + .5); if (back) at.x = 1. - at.x;
  vec3 base = back ? texture2D(uRear, at).rgb : texture2D(uFront, at).rgb; float metal = back ? texture2D(uFoilRear, at).r : texture2D(uFoil, at).r;
  float side = smoothstep(${(CARD.t / 2 - 0.004).toFixed(4)}, ${(CARD.t / 2 - 0.012).toFixed(4)}, abs(vAt.z)); base = mix(base, uEdge, side); metal *= 1. - side;
  vec3 R = reflect(V, N); float lamp = lit(vPos, N) * max(0., dot(N, uLamp)), F = .022 + .95 * schlick(-dot(N, V)), blur = length(fwidth(R)) * .7;
  vec3 col = base * (.40 + .80 * lamp);
  if (metal > .01) {
    /* Foil: fine lines pressed into it break the room into strokes. */
    float f = vAt.x * 38. + vAt.y * 38., near = clamp(1. - fwidth(f) * 1.6, 0., 1.); vec3 M = normalize(N + (back ? -1. : 1.) * .16 * near * sin(f * 6.283) * normalize(vRun + vec3(1e-4)));
    vec3 f1 = room(vPos, reflect(V, normalize(N + vec3(.02 * sin(vAt.x * 5.), .03 * sin(vAt.x * 3.1 + 1.), 0.))), .03), f2 = room(vPos, reflect(V, M), .06);
    col = mix(col, uMetal * (.24 + .30 * lamp + .42 * min(f1, 3.) + .34 * min(f2, 3.)), metal);
  }
  col += room(vPos, R, blur) * F * mix(1., .35, metal);
  gl_FragColor = vec4(col, 1.);
}`;
const METAL_FRAG = `${COMMON}
void main() {
  vec3 V = normalize(vPos - cameraPosition), N = normalize(vNor); if (dot(N, V) > 0.) N = -N;
  vec3 R = reflect(V, N); float s = lit(vPos, N);
  vec3 col = min(room(vPos, R, length(fwidth(R)) * .7), vec3(3.5)) * vec3(.86, .87, .90) * (.72 + .28 * s) + pow(max(0., dot(R, uLamp)), 220.) * 6. * s;
  gl_FragColor = vec4(col, 1.);
}`;
const STRAP_FRAG = `${COMMON}
uniform sampler2D uTile;
void main() {
  vec3 V = normalize(vPos - cameraPosition), N = normalize(vNor), T = normalize(vRun); if (dot(N, V) > 0.) N = -N;
  /* Satin: threads across the strap, so its shine is a band that runs over it as it bends. */
  float rib = vUv.y * 44. * ${STRAP.every.toFixed(2)}, near = clamp(1. - fwidth(rib) * 1.7, 0., 1.), ripple = sin(rib * 6.283) * near; N = normalize(N + T * ripple * .22);
  vec3 base = texture2D(uTile, vUv).rgb; float s = lit(vPos, N), lamp = max(0., dot(N, uLamp)) * s; vec3 H = normalize(uLamp - V); float th = dot(T, H), nh = max(0., dot(N, H));
  float band = pow(sqrt(max(0., 1. - th * th)), 90.) * smoothstep(.1, .8, nh) * s;
  vec3 col = base * (.36 + .84 * lamp) * (1. - .10 * near + .10 * ripple) + (base * .6 + .25) * band * .42 + room(vPos, reflect(V, N), .5) * (.012 + .16 * schlick(-dot(N, V)));
  gl_FragColor = vec4(col, 1.);
}`;
const WALL_FRAG = `${COMMON}
uniform sampler2D uPaint; uniform vec4 uAt; uniform vec3 uNext; uniform vec2 uFrom;
void main() {
  vec3 c = uWall; vec2 k = (vPos.xy - uAt.xy) / max(uAt.zw, vec2(1e-3)) + .5;
  if (uAt.z > 0. && all(greaterThan(k, vec2(0.))) && all(lessThan(k, vec2(1.)))) { vec4 p = texture2D(uPaint, k); c = mix(c, p.rgb / max(p.a, 1e-3), p.a); }
  float e = vPos.x + vPos.y * uFrom.y - uFrom.x; c = mix(c, uNext, smoothstep(-fwidth(e), fwidth(e), e));
  gl_FragColor = vec4(c * mix(c * .22 + .34, vec3(1.), lit(vPos, vec3(0.))), 1.);
}`;
const FLAT = `varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;
const SHARE = `uniform sampler2D uA; uniform float uShare; varying vec2 vUv; void main() { gl_FragColor = min(texture2D(uA, vUv), vec4(24.)) * uShare; }`;
/** Bright lights spill a little; then the sum is written in sRGB, its colors still multiplied by how solid they are. */
const LAST = `uniform sampler2D uA; varying vec2 vUv;
void main() { vec4 a = texture2D(uA, vUv); vec3 c = a.a > 0. ? a.rgb / a.a : vec3(0.); c = clamp(c, 0., 1.); c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); gl_FragColor = vec4(c * a.a, a.a); }`;

/** A plate with round corners and rolled edges, and a slot in it. Normals are exact, so a highlight runs clean around it. */
function plate(w: number, h: number, t: number, r: number, roll: number, slot?: { y: number; w: number; h: number }): BufferGeometry {
  const CORNER = 18, ROLL = 8, pos: number[] = [], nor: number[] = [], tri: number[] = [];
  const outline = (w: number, h: number, r: number, cy = 0) => [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].flatMap(([sx, sy, q]) => Array.from({ length: CORNER + 1 }, (_, i) => { const a = ((q + i / CORNER) * Math.PI) / 2; return { x: sx * (w / 2 - r) + r * Math.cos(a), y: cy + sy * (h / 2 - r) + r * Math.sin(a), nx: Math.cos(a), ny: Math.sin(a) }; }));
  const rings = [{ pts: outline(w, h, r), out: 1 }, ...(slot ? [{ pts: outline(slot.w, slot.h, slot.h / 2, slot.y), out: -1 }] : [])], caps: number[][] = [];
  for (const { pts, out } of rings) {
    const n = pts.length, first = pos.length / 3, rows = (ROLL + 1) * 2;
    for (let k = 0; k < rows; k++) {
      const front = k <= ROLL, a = ((front ? k : rows - 1 - k) / ROLL) * (Math.PI / 2), z = (t / 2 - roll * (1 - Math.cos(a))) * (front ? 1 : -1), inset = roll * (1 - Math.sin(a)) * out;
      for (const p of pts) { pos.push(p.x - p.nx * inset, p.y - p.ny * inset, z); nor.push(p.nx * Math.sin(a) * out, p.ny * Math.sin(a) * out, Math.cos(a) * (front ? 1 : -1)); }
    }
    for (let k = 0; k + 1 < rows; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = first + k * n + i, b = first + k * n + j; tri.push(a, a + n, b, b, a + n, b + n); }
    caps.push(Array.from({ length: n }, (_, i) => first + i), Array.from({ length: n }, (_, i) => first + (rows - 1) * n + i));
  }
  for (const side of [0, 1]) {
    const own = caps.filter((_, i) => i % 2 === side), flat = own.map((c) => c.map((i) => new Vector2(pos[i * 3], pos[i * 3 + 1]))), ids = own.flat(), base = pos.length / 3;
    for (const i of ids) { pos.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); nor.push(0, 0, side ? -1 : 1); }
    for (const f of ShapeUtils.triangulateShape(flat[0], flat.slice(1))) tri.push(...f.map((i) => base + i));
  }
  const g = new BufferGeometry(), n = pos.length / 3;
  g.setAttribute("position", new BufferAttribute(Float32Array.from(pos), 3)); g.setAttribute("normal", new BufferAttribute(Float32Array.from(nor), 3)); g.setAttribute("uv", new BufferAttribute(new Float32Array(n * 2), 2));
  g.setAttribute("aRun", new BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => (i % 3 < 2 ? 0.7071 : 0)), 3)); g.setIndex(tri);
  return g;
}

/** Rings along the strap; each has its two faces and its two edges. */
const RINGS = 130, THICK = 0.035;
function ribbon() {
  const g = new BufferGeometry(), n = (RINGS + 1) * 8, tri: number[] = [];
  for (const [k, s] of [["position", 3], ["normal", 3], ["aRun", 3], ["uv", 2]] as const) g.setAttribute(k, new BufferAttribute(new Float32Array(n * s), s));
  for (let i = 0; i < RINGS; i++) for (let f = 0; f < 4; f++) { const a = i * 8 + f * 2, b = a + 8; tri.push(a, b, a + 1, a + 1, b, b + 1); }
  g.setIndex(tri);
  return g;
}
const vec = (p: Float64Array, i: number, out: Vector3) => out.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
/** Lays the strap along the pose and gives back the frame at its end, for the metal that is pressed onto it. */
function lay(g: BufferGeometry, pose: Pose, end: Matrix4) {
  const at = (n: string) => g.getAttribute(n) as BufferAttribute, P = at("position"), N = at("normal"), T = at("aRun"), U = at("uv"), { p } = pose;
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), d = new Vector3(), pos = new Vector3(), run = new Vector3(), side = new Vector3(1, 0, 0), s = new Vector3(), n = new Vector3(), q = new Quaternion(), before = new Vector3(0, -1, 0);
  // The swivel takes most of the turning, the strap the rest.
  const turned = Math.max(-5, Math.min(5, pose.twist * 0.5)); let length = 0;
  for (let i = 0; i < LINKS; i++) length += vec(p, i, a).distanceTo(vec(p, i + 1, b));
  let from = length; const last = new Vector3().copy(vec(p, 0, a));
  for (let i = 0; i <= RINGS; i++) {
    const u = (i / RINGS) * LINKS, k = Math.min(LINKS - 1, Math.floor(u)), t = u - k, t2 = t * t, t3 = t2 * t;
    vec(p, Math.max(0, k - 1), a); vec(p, k, b); vec(p, k + 1, c); vec(p, Math.min(LINKS, k + 2), d);
    const mixed = (o: Vector3, w: [number, number, number, number]) => o.set(0, 0, 0).addScaledVector(a, w[0]).addScaledVector(b, w[1]).addScaledVector(c, w[2]).addScaledVector(d, w[3]);
    mixed(pos, [(-t3 + 2 * t2 - t) / 2, (3 * t3 - 5 * t2 + 2) / 2, (-3 * t3 + 4 * t2 + t) / 2, (t3 - t2) / 2]);
    mixed(run, [(-3 * t2 + 4 * t - 1) / 2, (9 * t2 - 10 * t) / 2, (-9 * t2 + 8 * t + 1) / 2, (3 * t2 - 2 * t) / 2]).normalize();
    side.applyQuaternion(q.setFromUnitVectors(before, run)); side.addScaledVector(run, -side.dot(run)).normalize(); before.copy(run);
    const e = i / RINGS, ease = e * e * (3 - 2 * e);
    s.copy(side).applyAxisAngle(run, -turned * ease); n.crossVectors(run, s);
    from -= last.distanceTo(pos); last.copy(pos);
    const o = i * 8, half = STRAP.w / 2, v = from / STRAP.every;
    const put = (j: number, x: number, z: number, nx: number, nz: number, u: number) => {
      P.setXYZ(o + j, pos.x + s.x * x + n.x * z, pos.y + s.y * x + n.y * z, pos.z + s.z * x + n.z * z);
      N.setXYZ(o + j, s.x * nx + n.x * nz, s.y * nx + n.y * nz, s.z * nx + n.z * nz); T.setXYZ(o + j, run.x, run.y, run.z); U.setXY(o + j, u, v);
    };
    put(0, -half, THICK, 0, 1, 0); put(1, half, THICK, 0, 1, 1); put(2, half, -THICK, 0, -1, 0); put(3, -half, -THICK, 0, -1, 1);
    put(4, half, THICK, 1, 0, 0.01); put(5, half, -THICK, 1, 0, 0.01); put(6, -half, -THICK, -1, 0, 0.01); put(7, -half, THICK, -1, 0, 0.01);
  }
  for (const x of [P, N, T, U]) x.needsUpdate = true;
  run.negate(); end.makeBasis(s, run, n).setPosition(pos.addScaledVector(run, 0.16));
}

const linear = (hex: string) => new Color().setStyle(hex, SRGBColorSpace);

export function openStage(canvas: HTMLCanvasElement, { samples = 4, dark = 2048 }: { samples?: number; dark?: number } = {}): Stage {
  const gl = new WebGLRenderer({ canvas, antialias: false, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
  gl.outputColorSpace = LinearSRGBColorSpace; gl.toneMapping = NoToneMapping; gl.autoClear = false; gl.setPixelRatio(1); gl.setClearColor(0x000000, 0);
  const scene = new Scene(), camera = new PerspectiveCamera(24, 1, 0.05, 400), sun = new OrthographicCamera(-1, 1, 1, -1, 1, 160), shadow = new WebGLRenderTarget(dark, dark, { type: FloatType, minFilter: NearestFilter, magFilter: NearestFilter });
  const shared: Record<string, IUniform> = { uWall: { value: new Color(0.5, 0.5, 0.5) }, uLamp: { value: LAMP.clone() }, uDark: { value: shadow.texture }, uSun: { value: new Matrix4() }, uTexel: { value: 1 / dark } };
  const depth = new ShaderMaterial({ vertexShader: "varying float vZ; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); vZ = gl_Position.z * .5 + .5; }", fragmentShader: "varying float vZ; void main() { gl_FragColor = vec4(vZ, 0., 0., 1.); }", side: DoubleSide });
  const make = (fragmentShader: string, own: Record<string, IUniform> = {}) => new ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms: { ...shared, ...own }, side: DoubleSide });
  const blank = new CanvasTexture(document.createElement("canvas")), wallMat = make(WALL_FRAG, { uPaint: { value: blank }, uAt: { value: [0, 0, 0, 0] }, uNext: { value: new Color() }, uFrom: { value: new Vector2(1e6, 0) } }), wall = new Mesh(new PlaneGeometry(400, 300), wallMat);
  wall.position.z = -WALL; scene.add(wall);
  const metal = make(METAL_FRAG);

  // The clip: a swivel, and a hook whose gate opens with the thumb. All of it hangs from the swivel's top.
  const card = plate(CARD.w, CARD.h, CARD.t, CARD.r, 0.055, { y: CARD.h / 2 - SLOT.y, w: SLOT.w, h: SLOT.h }), crimp = plate(STRAP.w + 0.14, 0.44, 0.19, 0.07, 0.05), WIRE = 0.062, low = -(CLIP + SLOT.y - SLOT.h / 2 + WIRE);
  const barrel = new LatheGeometry([[0, 0.03], [0.08, 0.02], [0.115, -0.03], [0.12, -0.08], [0.08, -0.14], [0.075, -0.17], [0.19, -0.185], [0.205, -0.21], [0.205, -0.25], [0.19, -0.275], [0.16, -0.285], [0.155, -0.4], [0.13, -0.45], [0.085, -0.49], [0, -0.5]].map(([x, y]) => new Vector2(x, y)), 48);
  const hoop = new TubeGeometry(new CatmullRomCurve3([[0, -0.46], [0.14, -0.52], [0.27, -0.68], [0.32, -0.9], [0.31, -1.2], [0.24, low + 0.13], [0.12, low + 0.02], [0, low], [-0.12, low + 0.02], [-0.24, low + 0.13], [-0.31, -1.2], [-0.32, -0.9], [-0.27, -0.68], [-0.14, -0.52]].map(([x, y]) => new Vector3(x, y, 0)), true, "centripetal"), 160, WIRE, 20, true);
  const gate = new CylinderGeometry(0.088, 0.088, 0.46, 32), knob = new SphereGeometry(0.1, 32, 20);
  const slots: { root: Group; body: Group; crimp: Mesh; strap: Mesh; cardMat: ShaderMaterial; strapMat: ShaderMaterial; owned: Texture[] }[] = [];
  const slotAt = (i: number) => {
    while (slots.length <= i) {
      const cardMat = make(CARD_FRAG, { uFront: { value: blank }, uRear: { value: blank }, uFoil: { value: blank }, uFoilRear: { value: blank }, uEdge: { value: new Color() }, uMetal: { value: new Color() } }), strapMat = make(STRAP_FRAG, { uTile: { value: blank } });
      const root = new Group(), body = new Group(), clip = new Group(), hook = new Group(), g1 = new Mesh(gate, metal), k1 = new Mesh(knob, metal), end = new Mesh(crimp, metal), strap = new Mesh(ribbon(), strapMat);
      g1.position.set(0.316, -1.02, 0); k1.position.set(0.4, -0.9, 0); k1.scale.set(1, 0.72, 0.8);
      hook.add(new Mesh(hoop, metal), g1, k1); hook.rotation.y = -0.72; clip.position.set(...SWIVEL); clip.add(new Mesh(barrel, metal), hook); body.add(new Mesh(card, cardMat), clip); end.matrixAutoUpdate = false; strap.frustumCulled = false;
      root.add(body, end, strap); root.visible = false; scene.add(root);
      slots.push({ root, body, crimp: end, strap, cardMat, strapMat, owned: [] });
    }
    return slots[i];
  };
  const picture = (c: HTMLCanvasElement, own: Texture[], turn = false) => { const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = gl.capabilities.getMaxAnisotropy(); if (turn) t.wrapT = RepeatWrapping; own.push(t); return t; };

  const quad = new Mesh(new PlaneGeometry(2, 2)), flat = new Scene().add(quad), still = new OrthographicCamera(), part = new ShaderMaterial({ vertexShader: FLAT, fragmentShader: SHARE, uniforms: { uA: { value: null }, uShare: { value: 1 } }, depthTest: false, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor }), last = new ShaderMaterial({ vertexShader: FLAT, fragmentShader: LAST, uniforms: { uA: { value: null } }, depthTest: false, depthWrite: false, blending: NoBlending });
  let w = 1, h = 1, one: WebGLRenderTarget | null = null, sum: WebGLRenderTarget | null = null, paint: Texture | null = null;
  const size = (a: number, b: number) => { if (a === w && b === h && one) return; w = a; h = b; gl.setSize(a, b, false); one?.dispose(); sum?.dispose(); one = new WebGLRenderTarget(a, b, { type: HalfFloatType, samples }); sum = new WebGLRenderTarget(a, b, { type: HalfFloatType, depthBuffer: false }); };

  return {
    skin(i, s) {
      const slot = slotAt(i), old = slot.owned.splice(0), u = slot.cardMat.uniforms;
      u.uFront.value = picture(s.front, slot.owned); u.uRear.value = picture(s.rear, slot.owned); u.uFoil.value = picture(s.foil[0], slot.owned); u.uFoilRear.value = picture(s.foil[1], slot.owned);
      u.uEdge.value = linear(s.edge); u.uMetal.value = linear(s.metal); slot.strapMat.uniforms.uTile.value = picture(s.tile, slot.owned, true);
      old.forEach((t) => t.dispose());
    },
    wall(color, p, next) {
      wall.visible = !!color; (shared.uWall.value as Color).copy(linear(color ?? "#9aa0a8")); paint?.dispose(); paint = null;
      const u = wallMat.uniforms;
      if (p) { paint = new CanvasTexture(p.art); paint.colorSpace = SRGBColorSpace; paint.premultiplyAlpha = true; paint.anisotropy = 8; u.uPaint.value = paint; }
      u.uAt.value = p ? [p.x, p.y, p.w, (p.w * p.art.height) / p.art.width] : [0, 0, 0, 0];
      (u.uNext.value as Color).copy(linear(next?.color ?? "#000000")); (u.uFrom.value as Vector2).set(next?.from ?? 1e6, next?.lean ?? 0);
    },
    size,
    draw(shot, n = 1) {
      if (!one || !sum) size(canvas.width, canvas.height);
      gl.setRenderTarget(sum); gl.setClearColor(0x000000, 0); gl.clear();
      for (let k = 0; k < n; k++) {
        const { badges, cam } = shot(k), j = (m: number) => (n > 1 ? ((k * m + 0.5) % 1) - 0.5 : 0);
        for (const s of slots) s.root.visible = false;
        for (const { slot, pose } of badges) {
          const s = slotAt(slot);
          s.root.visible = true; s.body.position.set(...pose.c); s.body.quaternion.set(...pose.q); lay(s.strap.geometry, pose, s.crimp.matrix); s.crimp.matrixWorldNeedsUpdate = true;
        }
        // The lamp is a hand wide: a shadow is sharp where it starts and softer further off.
        const far = Math.hypot(cam.eye[0] - cam.at[0], cam.eye[1] - cam.at[1], cam.eye[2] - cam.at[2]), reach = Math.min(26, Math.max(2, far * Math.tan((cam.fov * Math.PI) / 360) * Math.max(1, w / h) * 1.25 + 2.5)), lamp = shared.uLamp.value as Vector3;
        lamp.copy(LAMP); lamp.x += j(0.618034) * 0.014; lamp.y += j(0.414214) * 0.014; lamp.normalize();
        sun.left = sun.bottom = -reach; sun.right = sun.top = reach; sun.position.set(cam.at[0], cam.at[1], -WALL / 2).addScaledVector(lamp, 80); sun.lookAt(cam.at[0], cam.at[1], -WALL / 2); sun.updateProjectionMatrix(); sun.updateMatrixWorld();
        (shared.uSun.value as Matrix4).multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse);
        const seen = wall.visible; wall.visible = false; scene.overrideMaterial = depth; gl.setRenderTarget(shadow); gl.setClearColor(0xffffff, 1); gl.clear(); gl.render(scene, sun); scene.overrideMaterial = null; wall.visible = seen;
        camera.fov = cam.fov; camera.aspect = w / h; camera.up.set(Math.sin(cam.roll ?? 0), Math.cos(cam.roll ?? 0), 0); camera.position.set(...cam.eye); camera.lookAt(...cam.at);
        if (n > 1) camera.setViewOffset(w, h, j(0.754878), j(0.56984), w, h); else camera.clearViewOffset();
        camera.updateProjectionMatrix();
        gl.setRenderTarget(one); gl.setClearColor(0x000000, 0); gl.clear(); gl.render(scene, camera);
        quad.material = part; part.uniforms.uA.value = one!.texture; part.uniforms.uShare.value = 1 / n; gl.setRenderTarget(sum); gl.render(flat, still);
      }
      gl.setRenderTarget(null); gl.clear(); quad.material = last; last.uniforms.uA.value = sum!.texture; gl.render(flat, still);
    },
    close() {
      for (const s of slots) { s.owned.forEach((t) => t.dispose()); s.strap.geometry.dispose(); s.cardMat.dispose(); s.strapMat.dispose(); }
      for (const g of [card, crimp, barrel, hoop, gate, knob, wall.geometry, quad.geometry]) g.dispose();
      for (const m of [metal, wallMat, depth, part, last]) m.dispose();
      paint?.dispose(); blank.dispose(); shadow.dispose(); one?.dispose(); sum?.dispose(); gl.dispose();
    },
  };
}
