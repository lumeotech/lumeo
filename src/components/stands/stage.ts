"use client";

import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, LatheGeometry, Mesh, NoToneMapping, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial,
  SRGBColorSpace, Vector2, Vector3, WebGLRenderer,
} from "three";
import { hexToRgb } from "@/lib/color";
import { AISLE, back, CARD, FLIP, halfAngle, seen, SIZES, spotOf, top, WALL, type Plan, type SizeId, type Stand } from "@/lib/stands";

/**
 * The stand at night: concrete steps, one dark figure and one glossy card to a seat, a roof with floodlights along its
 * edge, and the pitch in front. Meters, z up. Cards bend, tremble and turn in the vertex shader; nothing moves by itself:
 * `draw` makes one frame.
 */
export type Look = { az: number; el: number };
export type Shot = { eye: [number, number, number]; at: [number, number, number]; tan: number };
export type Moment = {
  /** Seconds, for the trembling. */
  t: number;
  /** The side that was up before the call (0 or 1), and seconds since the call. */
  side: number; call: number;
  /** Where the moving spotlight stands on the stand, in half widths from its middle; without it, far off. */
  beam?: number;
};
export type Stage = {
  show: (s: Stand, p: Plan) => void; wave: (at: Float32Array) => void; size: (w: number, h: number) => void;
  draw: (m: Moment, look?: Look | Shot, jitter?: [number, number]) => void;
  /** The seat under a point of the picture (0 to 1 from its top left corner), or -1. */
  pick: (x: number, y: number) => number;
  close: () => void;
};
/** The stand goes on to both sides, past the seats with cards, this many times as wide. */
const NIGHT = "#060B18", LIGHTS = 54, WING = 2.05;
const NOISE = `float h1(float n){return fract(sin(n*12.9898)*43758.5453);}`;
/** The sky, the pitch and the lamps on the roof edge as a card's gloss sees them, with hard edges. */
const LIT = `
uniform vec3 uEye; uniform vec4 uRoof; uniform float uFloor, uBeam;
const vec3 NIGHT = vec3(.004,.008,.024);
float box(float d, float w){ float a = fwidth(d) + 1e-4; return smoothstep(w + a, w - a, abs(d)); }
vec3 mirror(vec3 p, vec3 r){
  vec3 c = mix(mix(vec3(.02,.12,.03), vec3(.2,.1,.04), uFloor), NIGHT * 2., smoothstep(-.02, .02, r.z));
  // two banks of lamps high over the pitch, one to each side
  for (int i = 0; i < 2; i++) {
    vec3 l = normalize(vec3(i == 0 ? -uRoof.x : uRoof.x, -uRoof.y, uRoof.z) - p), e = normalize(cross(l, vec3(0,0,1))), f = cross(e, l);
    float d = max(dot(r, l), .001), a = dot(r, e) / d, b = dot(r, f) / d;
    c += step(.2, dot(r, l)) * box(a, .2) * box(b, .12) * mix(.55, 1., box(fract(a * 15.) - .5, .36) * box(fract(b * 15.) - .5, .36)) * vec3(8., 8.4, 9.);
  }
  return c;
}
/** Hard-edged light: the roof lamps' fan, and one bright slanted band that walks over the crowd. */
float pools(vec3 p){
  float x = p.x / uRoof.w, d = x + p.y * .006 - uBeam, fan = abs(fract(x * 2.5 + p.y * .012) - .5), g = abs(fract(x * 2.5 - p.y * .012 + .37) - .5);
  return .86 + .07 * step(.2, fan) + .07 * step(.2, g) + .34 * step(abs(d), .13) + .12 * step(abs(d - .19), .02);
}
float lobe(vec3 p, vec3 r){ float a = max(dot(r, normalize(vec3(-uRoof.x, -uRoof.y, uRoof.z) - p)), 0.), b = max(dot(r, normalize(vec3(uRoof.x, -uRoof.y, uRoof.z) - p)), 0.); return pow(a, 22.) + pow(b, 22.); }
float flood(vec3 p, vec3 n){ vec3 a = normalize(vec3(-uRoof.x, -uRoof.y, uRoof.z) - p), b = normalize(vec3(uRoof.x, -uRoof.y, uRoof.z) - p); return max(dot(n, a), 0.) * .62 + max(dot(n, b), 0.) * .62; }
`;
const CARDS_V = `
attribute vec3 aAt; attribute float aTurn, aId, aWave; attribute vec3 aA, aB;
uniform float uT, uSide, uCall; varying vec3 vP, vN, vA, vB; varying vec2 vUv; varying float vTone;
${NOISE}
void main(){
  float r1 = h1(aId), r2 = h1(aId + 7.3), r3 = h1(aId + 19.1), k = clamp((uCall - aWave) / ${FLIP.toFixed(2)}, 0., 1.);
  // a turn that starts quick, goes a little too far and settles
  float go = k >= 1. ? 1. : 1. - pow(1. - k, 2.2) * cos(k * 5.2);
  float w = position.x, h = position.y, amp = .5 + r1;
  float bend = (.05 + .05 * r2) * (r3 > .5 ? 1. : -1.);
  vec3 p = vec3(w, 0., h);
  // the card is not flat: a slight curl, and a ripple that runs over it
  float rip = .008 * amp * sin(w * 13. + uT * (5. + 3. * r1) + r2 * 6.28);
  p.y += bend * (w * w * 16. - .4) * .5 + rip + .02 * sin(3.14159 * k) * (h * 4.);
  float slope = bend * w * 16. + .008 * amp * 13. * cos(w * 13. + uT * (5. + 3. * r1) + r2 * 6.28);
  vec3 n = normalize(vec3(slope, -1., 0.));
  float turn = 3.14159265 * (uSide + go) , lean = (r2 - .5) * .3 - .1 + .045 * amp * sin(uT * (2.1 + r3 * 2.4) + r1 * 6.28);
  float a = turn + lean, c = cos(a), s = sin(a);
  p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); n = vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c);
  float roll = (r3 - .5) * .13 + .02 * amp * sin(uT * (1.7 + r1 * 2.) + r3 * 6.28); c = cos(roll); s = sin(roll);
  p = vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c); n = vec3(n.x * c - n.z * s, n.y, n.x * s + n.z * c);
  float yaw = -aTurn + (r1 - .5) * .22 + .03 * amp * sin(uT * (1.3 + r2 * 1.8)); c = cos(yaw); s = sin(yaw);
  p = vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z); n = vec3(n.x * c - n.y * s, n.x * s + n.y * c, n.z);
  p += aAt + vec3((r2 - .5) * .035, -.2, (r1 - .5) * .07 + .012 * amp * sin(uT * 2.3 + r2 * 6.28));
  vP = p; vN = n; vA = aA; vB = aB; vUv = vec2(w / ${CARD.w.toFixed(2)}, h / ${CARD.h.toFixed(2)}) + .5; vTone = .88 + .14 * r3;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
const CARDS_F = `
varying vec3 vP, vN, vA, vB; varying vec2 vUv; varying float vTone; ${LIT}
void main(){
  vec3 v = normalize(uEye - vP), n = normalize(vN); bool back = dot(n, v) < 0.; if (back) n = -n;
  vec3 ink = back ? vB : vA, r = reflect(-v, n);
  float f = .035 + .75 * pow(1. - max(dot(n, v), 0.), 5.);
  float light = pools(vP), shine = lobe(vP, r);
  vec3 c = ink * vTone * light * (.26 + .68 * flood(vP, n) + .3 * shine) + .05 * shine * light;
  // the row in front keeps some light off the lower half
  c *= mix(.7, 1., smoothstep(-.1, .62, back ? 1. - vUv.y : vUv.y));
  c = c * (1. - f) + mirror(vP, r) * f * light;
  // the cut edge of the board catches the light
  float d = fwidth(vUv.y); c += .22 * smoothstep(1. - .03 - d, 1. - .03 + d, vUv.y) * step(d, .06);
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`;
const BODY_V = `
attribute vec3 aAt; attribute float aTurn, aId; uniform float uT; varying vec3 vP, vN; varying float vTone;
${NOISE}
void main(){
  float r1 = h1(aId + 3.), r2 = h1(aId + 11.), c = cos(-aTurn), s = sin(-aTurn);
  vec3 p = vec3(position.x, -position.z * .72, position.y * (.86 + .06 * r1)), n = vec3(normal.x, -normal.z, normal.y);
  p.x += .012 * position.y * sin(uT * (1.4 + r1) + r2 * 6.28);
  p = vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z); n = normalize(vec3(n.x * c - n.y * s, n.x * s + n.y * c, n.z));
  p += aAt + vec3((r2 - .5) * .05, .06, -${CARD.z.toFixed(2)}); vP = p; vN = n; vTone = .6 + .8 * r2;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
const BODY_F = `
varying vec3 vP, vN; varying float vTone; ${LIT}
void main(){
  vec3 v = normalize(uEye - vP), n = normalize(vN); float rim = pow(1. - max(dot(n, v), 0.), 3.);
  gl_FragColor = vec4(vec3(.010,.014,.026) * vTone * (.5 + 1.6 * flood(vP, n)) + vec3(.05,.07,.12) * rim * max(n.z, 0.), 1.);
  #include <colorspace_fragment>
}`;
/** Steps, walls and roof: flat faces with their own color; \`aGlow\` 1 is a lamp. */
const SOLID_V = `attribute vec3 aCol; attribute float aGlow; varying vec3 vP, vC; varying float vG; void main(){ vP = position; vC = aCol; vG = aGlow; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
const SOLID_F = `
varying vec3 vP, vC; varying float vG; ${LIT}
void main(){ vec3 n = normalize(cross(dFdx(vP), dFdy(vP))); if (dot(n, uEye - vP) < 0.) n = -n; gl_FragColor = vec4(mix(vC * (.25 + flood(vP, n)), vC, vG), 1.);
  #include <colorspace_fragment>
}`;
const GROUND_V = `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
const GROUND_F = `
varying vec3 vP; ${LIT}
float line(float d, float w){ float a = fwidth(d); return smoothstep(w + a, w - a, abs(d)); }
void main(){
  float d = -vP.y; vec3 c;
  if (uFloor > .5) {
    float b = vP.x / .11, id = floor(b), e = fwidth(b), plank = fract(sin(id * 91.7) * 4375.5), across = floor(d / 2.4 + plank * 5.);
    c = mix(vec3(.33,.165,.06), vec3(.42,.23,.09), fract(plank * 7. + across * .37)) * mix(1., .72, (1. - smoothstep(0., .05 + e, fract(b))) * (1. - smoothstep(.2, .6, e)));
    c = mix(c, vec3(.75), line(d - 3.2, .04));
    vec3 v = normalize(uEye - vP); c = c * .8 + mirror(vP, reflect(-v, vec3(0,0,1))) * (.03 + .4 * pow(1. - v.z, 5.)) * .35;
  } else {
    float s = d / 5.5, e = fwidth(s), m = smoothstep(.5 - e, .5 + e, abs(fract(s * .5) * 2. - 1.));
    c = mix(vec3(.020,.155,.028), vec3(.032,.225,.040), m);
    float g = vP.x * 9., fg = fwidth(g); c *= 1. + .1 * sin(g * 6.28 + sin(d * 7.) * 1.5) * (1. - smoothstep(.15, .5, fg));
    c = mix(c, vec3(.82,.86,.84), line(d - 5., .07));
    c = mix(c, vec3(.045,.05,.065), smoothstep(3.6 + fwidth(d), 3.6 - fwidth(d), d));
  }
  float far = length(vP.xy - vec2(0., -6.)); c *= mix(1.15, .35, smoothstep(uRoof.x * .5, uRoof.x * 2.4, far));
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`;

const SHAFT_V = `attribute float aK; varying float vK; void main(){ vK = aK; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
const SHAFT_F = `varying float vK; void main(){ gl_FragColor = vec4(vec3(.62, .74, 1.), .15 * vK * vK + .012); }`;

const linear = (hex: string) => new Color(hex).toArray() as [number, number, number];

/** A card with its corners cut round, in enough columns to bend. */
function cardShape(): BufferGeometry {
  const { w, h } = CARD, r = 0.035, xs = [0, 0.1, 0.4, 1].map((k) => -w / 2 + r * k), all = [...xs, -w / 6, 0, w / 6, ...[...xs].reverse().map((x) => -x)], pos: number[] = [], idx: number[] = [];
  for (const x of all) { const e = Math.max(0, Math.abs(x) - (w / 2 - r)), y = h / 2 - r + Math.sqrt(Math.max(0, r * r - e * e)); pos.push(x, -y, 0, x, y, 0); }
  for (let i = 0; i + 1 < all.length; i++) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(Float32Array.from(pos), 3)); g.setIndex(idx);
  return g;
}
/** Somebody, seen from far away: a body and a head, turned on a lathe. */
const figure = (round: number) => new LatheGeometry([[0, 0], [0.19, 0], [0.2, 0.75], [0.25, 1.22], [0.2, 1.37], [0.075, 1.43], [0.07, 1.48], [0.115, 1.55], [0.125, 1.64], [0.085, 1.74], [0, 1.77]].map(([x, y]) => new Vector2(x, y)), round);

/** Steps, front wall, back wall, roof and its lamps as one mesh, bent like the rows. */
function building(size: SizeId, accent: string): BufferGeometry {
  const s = SIZES[size], half = halfAngle(s) * WING, cuts = size === "gym" ? 1 : 64, pos: number[] = [], col: number[] = [], glow: number[] = [];
  const at = (a: number, y: number, z: number): [number, number, number] => { const r = s.bend + y; return [Math.sin(a) * r, y - 2 * r * Math.sin(a / 2) ** 2, z]; };
  const quad = (p: [number, number, number][], c: [number, number, number], g = 0) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...p[i]); col.push(...c); glow.push(g); } };
  /** A band from (y0, z0) to (y1, z1) between two angles. */
  const band = (a0: number, a1: number, y0: number, z0: number, y1: number, z1: number, c: [number, number, number], g = 0, n = cuts) => { for (let i = 0; i < n; i++) { const a = a0 + ((a1 - a0) * i) / n, b = a0 + ((a1 - a0) * (i + 1)) / n; quad([at(a, y0, z0), at(b, y0, z0), at(b, y1, z1), at(a, y1, z1)], c, g); } };
  const tread = linear("#3A4150"), riser = linear("#20252F"), wall = linear("#141823"), roof = linear("#1C2230"), deep = back(s), high = top(s), paint = linear(accent), step = (2 * halfAngle(s)) / s.blocks;
  for (let r = 0; r < s.rows; r++) {
    const y = r * s.depth, z = WALL + r * s.rise;
    band(-half, half, y, z, y + s.depth, z, tread);
    if (r) band(-half, half, y, z - s.rise, y, z, riser);
    // the aisles: two small steps to a row, with a light nosing
    for (let b = -Math.floor(s.blocks / 2); b <= s.blocks * 1.5; b++) { const a = -halfAngle(s) + b * step; if (Math.abs(a) > half) continue; const w = (AISLE / 2 - 0.12) / (s.bend + y); band(a - w, a + w, y, z + s.rise / 2, y + s.depth / 2, z + s.rise / 2, linear("#59627A"), 0, 1); band(a - w, a + w, y, z, y, z + s.rise / 2, riser, 0, 1); band(a - w, a + w, y - 0.005, z + s.rise / 2 - 0.05, y - 0.005, z + s.rise / 2, linear("#C9D2E4"), 0, 1); }
  }
  // the front wall is a lit board in the brand's color
  band(-half, half, -0.02, 0, -0.02, WALL + 0.55, wall); band(-half, half, -0.05, 0.16, -0.05, WALL - 0.1, paint, 1);
  for (const e of [-1, 1]) for (let r = 0; r < s.rows; r++) { const a = e * half, y = r * s.depth; quad([at(a, y, 0), at(a, y + s.depth, 0), at(a, y + s.depth, WALL + (r + 1) * s.rise + 1), at(a, y, WALL + r * s.rise + 1)], wall); }
  const over = high + (size === "gym" ? 2.6 : 4.6), lip = deep * (size === "gym" ? 0.55 : 0.62);
  band(-half, half, deep, high, deep, over + 1.2, wall);
  if (size === "gym") { band(-half, half, deep, over, deep, over + 16, linear("#232C40")); for (let i = -9; i < 10; i++) { const w = 0.16 / s.bend, a = (i * 5) / s.bend; band(a - w, a + w, deep - 0.05, high, deep - 0.05, over + 16, linear("#303B54"), 0, 1); } }
  band(-half, half, lip, over, deep, over - 0.6, roof); band(-half, half, lip, over, lip, over + (size === "gym" ? 0.7 : 1.5), linear("#2A3142"));
  const n = size === "gym" ? 20 : LIGHTS, lamp = size === "gym" ? 0.42 : 0.62, long = (2 * half * (s.bend + lip)) / n;
  for (let i = 0; i < n; i++) { const a = -half + ((i + 0.5) * 2 * half) / n, w = (long * 0.36) / (s.bend + lip); band(a - w, a + w, lip - 0.04, over + 0.12, lip - 0.04, over + 0.12 + lamp, [1, 1, 1], 1, 1); }
  // two floodlight masts behind the roof
  if (size !== "gym") for (const e of [-1, 1]) {
    const { x, y, z, w, h } = mast(size), cx = e * x, t = 0.02 * w;
    quad([[cx - t * 2, y + 1, 0], [cx + t * 2, y + 1, 0], [cx + t * 2, y + 1, z], [cx - t * 2, y + 1, z]], roof);
    quad([[cx - w / 2 - t, y, z - h / 2 - t], [cx + w / 2 + t, y, z - h / 2 - t], [cx + w / 2 + t, y, z + h / 2 + t], [cx - w / 2 - t, y, z + h / 2 + t]], linear("#2A3142"));
    for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) { const a = cx - w / 2 + ((i + 0.14) * w) / 7, b = z - h / 2 + ((j + 0.14) * h) / 4, c = (w / 7) * 0.72, d = (h / 4) * 0.72; quad([[a, y - 0.1, b], [a + c, y - 0.1, b], [a + c, y - 0.1, b + d], [a, y - 0.1, b + d]], [1, 1, 1], 1); }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(Float32Array.from(pos), 3)); g.setAttribute("aCol", new BufferAttribute(Float32Array.from(col), 3)); g.setAttribute("aGlow", new BufferAttribute(Float32Array.from(glow), 1));
  return g;
}

const mast = (size: SizeId) => { const s = SIZES[size], h = top(s); return { x: s.width * 0.86, y: back(s) * 0.9, z: h * 1.6 + 2, w: h * 0.3, h: h * 0.19 }; };

/** From each mast a shaft of light with straight edges, down to the cards. */
function shafts(size: SizeId): BufferGeometry {
  const s = SIZES[size], pos: number[] = [], k: number[] = [], { x, y, z, w } = mast(size);
  if (size !== "gym") for (const e of [-1, 1]) for (const [a, b] of [[-0.72, -0.2], [0.02, 0.4]]) {
    const from = [[e * x - w / 2, y - 0.3, z], [e * x + w / 2, y - 0.3, z]], to = [[e * -a * s.width * 0.5, 2, WALL + 3], [e * -b * s.width * 0.5, 2, WALL + 3]].sort((p, q) => p[0] - q[0]);
    for (const [p, f] of [[from[0], 1], [from[1], 1], [to[1], 0], [from[0], 1], [to[1], 0], [to[0], 0]] as const) { pos.push(...p); k.push(f); }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(Float32Array.from(pos), 3)); g.setAttribute("aK", new BufferAttribute(Float32Array.from(k), 1));
  return g;
}
/** The people beyond the seats with cards, a little thinned out. */
function others(s: Stand): Float32Array {
  const z = SIZES[s.size], out: number[] = [], half = halfAngle(z);
  for (let r = 0; r < z.rows; r++) { const radius = z.bend + (r + 0.5) * z.depth; for (let i = 0, a = half + 1.2 / radius; a < half * WING - 0.6 / radius; a += 0.56 / radius, i++) for (const e of [-1, 1]) { const h = Math.sin(r * 91.7 + i * 47.3 + e) * 43758.5453; if (h - Math.floor(h) < 0.8) out.push(e * Math.sin(a) * radius, (r + 0.5) * z.depth - 2 * radius * Math.sin(a / 2) ** 2, WALL + r * z.rise + CARD.z); } }
  return Float32Array.from(out);
}

export function openStage(canvas: HTMLCanvasElement, round = 5): Stage {
  const renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = SRGBColorSpace; renderer.toneMapping = NoToneMapping; renderer.setClearColor(NIGHT);
  const scene = new Scene(), camera = new PerspectiveCamera(40, 1, 0.3, 900);
  camera.up.set(0, 0, 1);
  const uniforms = { uT: { value: 0 }, uSide: { value: 0 }, uCall: { value: -9 }, uEye: { value: new Vector3() }, uRoof: { value: [40, 40, 40, 0] }, uFloor: { value: 0 }, uBeam: { value: -9 } };
  const paint = (vertexShader: string, fragmentShader: string) => new ShaderMaterial({ vertexShader, fragmentShader, uniforms, side: DoubleSide });
  const mats = { cards: paint(CARDS_V, CARDS_F), body: paint(BODY_V, BODY_F), solid: paint(SOLID_V, SOLID_F), ground: paint(GROUND_V, GROUND_F), shaft: new ShaderMaterial({ vertexShader: SHAFT_V, fragmentShader: SHAFT_F, side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending }) };
  const shapes = { card: cardShape(), body: figure(round) };
  let live: BufferGeometry[] = [], stand: Stand | null = null, spot = spotOf("stadium"), reach = 1, tall = 0.3, w = 1, h = 1, waves: InstancedBufferAttribute | null = null;

  const instanced = (shape: BufferGeometry, n: number, attrs: Record<string, InstancedBufferAttribute>) => {
    const g = new InstancedBufferGeometry();
    g.index = shape.index;
    for (const k of ["position", "normal"]) if (shape.attributes[k]) g.setAttribute(k, shape.attributes[k]);
    for (const [k, a] of Object.entries(attrs)) g.setAttribute(k, a);
    g.instanceCount = n;
    return g;
  };
  const drop = () => { scene.clear(); live.forEach((g) => g.dispose()); live = []; };
  const place = (look: Look | Shot, jitter?: [number, number]) => {
    let eye: number[], at: number[], tan: number;
    if ("tan" in look) ({ eye, at, tan } = look);
    else {
      const d = spot.eye.map((v, i) => v - spot.at[i]), far = Math.hypot(...d), az = Math.atan2(d[0], -d[1]) + look.az, el = Math.asin(d[2] / far) + look.el;
      eye = [spot.at[0] + Math.sin(az) * Math.cos(el) * far, spot.at[1] - Math.cos(az) * Math.cos(el) * far, Math.max(1.2, spot.at[2] + Math.sin(el) * far)]; at = [...spot.at]; tan = Math.max(reach / (w / h), tall);
    }
    camera.fov = (Math.atan(tan) * 360) / Math.PI; camera.aspect = w / h;
    camera.position.set(eye[0], eye[1], eye[2]); camera.lookAt(at[0], at[1], at[2]);
    if (jitter) camera.setViewOffset(w, h, jitter[0], jitter[1], w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    uniforms.uEye.value.copy(camera.position);
  };
  const p3 = new Vector3();

  return {
    show(s, p) {
      drop();
      stand = s; spot = spotOf(s.size);
      const z = SIZES[s.size], at = new Float32Array(s.n * 3), id = new Float32Array(s.n), a = new Float32Array(s.n * 3), b = new Float32Array(s.n * 3), rgb = p.colors.map((c) => linear(c.hex));
      for (let i = 0; i < s.n; i++) { at.set([s.x[i], s.y[i], s.z[i]], i * 3); id[i] = i % 4093; a.set(rgb[p.a[i]], i * 3); b.set(rgb[p.b[i]], i * 3); }
      const aAt = new InstancedBufferAttribute(at, 3), aTurn = new InstancedBufferAttribute(s.turn, 1), aId = new InstancedBufferAttribute(id, 1);
      waves = new InstancedBufferAttribute(new Float32Array(s.n), 1);
      const main = p.colors[mode(p.b)].hex, far = 260, ground = new PlaneGeometry(far * 2, far);
      ground.translate(0, -far / 2, 0);
      const rest = others(s), more = rest.length / 3;
      live = [building(s.size, Math.min(...hexToRgb(main)) > 200 ? "#2A3142" : main), ground, instanced(shapes.body, s.n, { aAt, aTurn, aId }), instanced(shapes.card, s.n, { aAt, aTurn, aId, aWave: waves, aA: new InstancedBufferAttribute(a, 3), aB: new InstancedBufferAttribute(b, 3) }), instanced(shapes.body, more, { aAt: new InstancedBufferAttribute(rest, 3), aTurn: new InstancedBufferAttribute(new Float32Array(more).map((_, i) => Math.asin(rest[i * 3] / (z.bend + rest[i * 3 + 1]))), 1), aId: new InstancedBufferAttribute(new Float32Array(more).map((_, i) => i % 4093), 1) }), shafts(s.size)];
      [mats.solid, mats.ground, mats.body, mats.cards, mats.body, mats.shaft].forEach((m, i) => { const mesh = new Mesh(live[i], m); mesh.frustumCulled = false; scene.add(mesh); });
      uniforms.uRoof.value = [z.width * 0.75, Math.abs(z.eye.y) * 0.9, top(z) * 0.95 + 3, Math.max(...s.x)];
      uniforms.uFloor.value = s.size === "gym" ? 1 : 0;
      // The whole stand, a strip of the pitch under it and the lamps over it.
      const { u, v } = seen(s);
      reach = Math.max(...u) * 1.03; tall = Math.max(Math.max(...v) + 0.075, 0.095 - Math.min(...v));
    },
    wave(at) { if (waves) { waves.array.set(at); waves.needsUpdate = true; } },
    size(nw, nh) { w = nw; h = nh; renderer.setPixelRatio(1); renderer.setSize(nw, nh, false); },
    draw(m, look = { az: 0, el: 0 }, jitter) {
      uniforms.uT.value = m.t; uniforms.uSide.value = m.side; uniforms.uCall.value = m.call; uniforms.uBeam.value = m.beam ?? -9;
      place(look, jitter);
      renderer.render(scene, camera);
    },
    pick(x, y) {
      if (!stand) return -1;
      let best = -1, near = Infinity;
      for (let i = 0; i < stand.n; i++) { p3.set(stand.x[i], stand.y[i], stand.z[i]).project(camera); const d = ((p3.x + 1) / 2 - x) ** 2 * (w / h) ** 2 + ((1 - p3.y) / 2 - y) ** 2; if (d < near) { near = d; best = i; } }
      return Math.sqrt(near) < 0.05 ? best : -1;
    },
    close() { drop(); Object.values(shapes).forEach((g) => g.dispose()); Object.values(mats).forEach((m) => m.dispose()); renderer.dispose(); renderer.forceContextLoss(); },
  };
}
const mode = (of: Uint8Array) => { const n = new Uint32Array(16); for (const v of of) n[v]++; return n.indexOf(Math.max(...n)); };
