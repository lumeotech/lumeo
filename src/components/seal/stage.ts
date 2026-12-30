"use client";

import { BufferAttribute, BufferGeometry, CanvasTexture, Color, ColorManagement, CylinderGeometry, DataTexture, DataUtils, DepthTexture, DoubleSide, ExtrudeGeometry, FloatType, Group, HalfFloatType, LatheGeometry, LessEqualCompare, LinearFilter, Matrix4, Mesh, MeshBasicMaterial, NoToneMapping, OrthographicCamera, PerspectiveCamera, PlaneGeometry, Quaternion, RGBAFormat, Scene, ShaderMaterial, Shape, SRGBColorSpace, Vector2, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget, type IUniform } from "three";
import { crackMap, fly, PLATE, solid, SPAN, type Break, type Look, type Solid, type Wax } from "@/lib/seal";

/**
 * A desk in hard daylight: one low sun with a real shadow map, and above the camera a bright room (two tall windows, a
 * strip lamp) that only shows as reflections. Every surface on it (wax, card, satin, metal) is one shader with another
 * recipe. Lengths are seal radii; the seal's middle is the origin of its envelope.
 */
export type View = { eye: [number, number, number]; at: [number, number, number]; fov: number; up?: [number, number, number]; /** Slides the lamps over the desk. */ lamps?: [number, number]; /** Half the width of what must have shadows, around `at`. */ reach?: number };
/** The envelope's sheet, and where the seal lies over it. */
export const ENVELOPE = { w: 9.2, h: 6.3, top: 3.35, tip: -0.55 }, LETTER = { w: 7.3, h: 5.5 }, REST = 0.092;

const VERT = `
attribute float aKind; varying vec3 vPos, vNor; varying vec2 vUv, vFlat; varying float vKind;
void main() { vec4 w = modelMatrix * vec4(position, 1.); vPos = w.xyz; vNor = mat3(modelMatrix) * normal; vUv = uv; vFlat = position.xy; vKind = aKind; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRAG = `
#include <packing>
varying vec3 vPos, vNor; varying vec2 vUv, vFlat; varying float vKind;
uniform highp sampler2DShadow uShade; uniform sampler2D uRelief, uCrack, uInk; uniform mat4 uSun, uTurn; uniform vec3 uSunDir, uColor, uInside, uDesk; uniform vec2 uLamps, uTexel; uniform float uRun, uSeal, uBias; uniform vec4 uSpot[3];
const vec3 LO = vec3(-7., -6., -1.), HI = vec3(7., 6., 9.);
float box(vec2 p, vec2 c, vec2 h, float w) { vec2 d = abs(p - c) - h, s = smoothstep(vec2(w), vec2(-w), d); return s.x * s.y; }
/* What a mirror at p sees along d: windows with thin bars in the ceiling, walls that darken toward the desk. */
vec3 room(vec3 p, vec3 d, float blur) {
  vec3 t3 = mix((LO - p) / d, (HI - p) / d, step(0., d)); float t = min(t3.x, min(t3.y, t3.z)), w = max(.02, t * blur);
  vec3 q = p + d * t, seen; vec2 l = q.xy - uLamps;
  if (t == t3.z) {
    float a = box(l, vec2(-2.35, 2.1), vec2(1.5, 1.75), w) * (1. - box(l, vec2(-2.35, 2.1), vec2(.045, 2.), w)), b = box(l, vec2(2.5, -.2), vec2(.42, 3.4), w), e = box(l, vec2(-1.2, -3.3), vec2(2.6, .3), w);
    seen = d.z < 0. ? uDesk * .5 : vec3(.30, .32, .36) + vec3(.96, .98, 1.) * (9. * a + 6. * b + 4. * e);
  } else {
  float up = clamp((q.z - LO.z) / (HI.z - LO.z), 0., 1.); vec2 s = t == t3.x ? vec2(q.y, q.z) : vec2(q.x, q.z);
  vec3 wall = mix(uDesk * .35, vec3(.5, .53, .58), smoothstep(.0, .8, up));
  float side = t == t3.x ? (d.x < 0. ? 1. : .35) : (d.y > 0. ? .9 : .2);
  seen = mix(wall, vec3(1., .99, .97) * 7., side * box(s, vec2(.3, 5.2), vec2(3.2, 1.7), w) * (1. - box(s, vec2(.3, 5.2), vec2(.06, 2.), w)));
  }
  return seen;
}
/* Five by five texels in nine looks, weighted so that the edge moves smoothly between them (Castano, "Shadow mapping summary"). */
float sunny(vec3 p, vec3 n) {
  vec3 s = (uSun * vec4(p + n * uBias, 1.)).xyz * .5 + .5, a = dFdx(s), b = dFdy(s); float det = a.x * b.y - a.y * b.x, lit = 0.;
  /* Each look is compared with the surface's own slope, or a flat sheet shades itself in stripes. */
  vec2 slope = abs(det) < 1e-14 ? vec2(0.) : clamp(vec2(a.z * b.y - b.z * a.y, b.z * a.x - a.z * b.x) / det, -1., 1.), c = floor(s.xy / uTexel + .5), t = s.xy / uTexel + .5 - c;
  vec3 wx = vec3(4. - 3. * t.x, 7., 1. + 3. * t.x), wy = vec3(4. - 3. * t.y, 7., 1. + 3. * t.y), ox = vec3((3. - 2. * t.x) / wx.x - 2., (3. + t.x) / 7., t.x / wx.z + 2.), oy = vec3((3. - 2. * t.y) / wy.x - 2., (3. + t.y) / 7., t.y / wy.z + 2.);
  for (int i = 0; i < 9; i++) { int j = i / 3, k = i - j * 3; vec2 q = (c - .5 + vec2(ox[k], oy[j])) * uTexel; lit += wx[k] * wy[j] * texture(uShade, vec3(q, s.z + dot(slope, q - s.xy) - .0002)); }
  return max(max(s.x, s.y), s.z) > 1. || min(s.x, s.y) < 0. ? 1. : lit / 144.;
}
/* Things lying on the paper take a little of its light away close by. */
float near(vec3 p) { float k = 1.; for (int i = 0; i < 3; i++) k *= 1. - uSpot[i].w * exp(-6. * max(0., length(p.xy - uSpot[i].xy) - .93)); return k; }
void main() {
  vec3 V = normalize(vPos - cameraPosition), N = normalize(vNor), L = uSunDir, c = uColor, col; if (!gl_FrontFacing) N = -N;
  vec3 sun = vec3(1., .975, .93) * 1.62, sky = vec3(.42, .405, .43);
#if KIND == 0
  float ao = 1., thin = 0., line = 0., broken = step(.5, vKind) * step(vKind, 1.5);
  if (vKind < .5) {
    vec4 r = texture2D(uRelief, vFlat / ${(2 * SPAN).toFixed(2)} + .5); N = normalize(mat3(uTurn) * normalize(vec3(r.xy, 1.))); ao = r.w; thin = exp(-r.z * 15.);
    vec2 k = texture2D(uCrack, vFlat / ${(2 * SPAN).toFixed(2)} + .5).xy; float open = smoothstep(uRun, uRun - .12, k.y); line = (1. - smoothstep(.004, .011, k.x)) * open * uSeal;
  } else if (broken > .5) { vec3 q = vPos * 9.; N = normalize(N + .22 * vec3(sin(q.x * 2.1 + q.z * 6.), cos(q.y * 2.7 - q.z * 5.), sin((q.x + q.y) * 1.9 + q.z * 8.)) * .6); thin = .12; }
  float shade = sunny(vPos, N), nl = dot(N, L), f = .05 + .95 * pow(1. - max(0., -dot(N, V)), 5.);
  vec3 R = reflect(V, N), deep = c * c * 1.25 + c * .12, body = mix(deep, c, .62) * (vKind < .5 ? mix(.66, 1., smoothstep(.055, .14, texture2D(uRelief, vFlat / ${(2 * SPAN).toFixed(2)} + .5).z)) : 1.);
  /* Light goes a little way into wax: the lit side bleeds over, and thin edges glow. */
  col = body * 1.25 * (sun * (max(nl, 0.) * .86 + .14 * smoothstep(-.6, .5, nl)) * mix(.12, 1., shade) + sky * ao) + c * c * thin * (.25 + .7 * shade);
  col += room(vPos, R, .004 + broken * .06) * f * mix(.45, 1., ao) + vec3(1., .97, .92) * shade * (34. * pow(max(dot(R, L), 0.), 1500.) + 1.1 * pow(max(dot(R, L), 0.), 60.)) * mix(1., .3, broken);
  col = mix(col, c * c * .10, line);
#elif KIND == 1
  float shade = sunny(vPos, N); vec3 ink = c;
#ifdef INK
  ink = gl_FrontFacing ? texture2D(uInk, vUv).rgb : uInside;
#endif
  /* Full light on white paper stops just short of white, so a sheet on an envelope still has an edge. */
  col = ink * .8 * (sun * max(dot(N, L), 0.) * shade + sky * (.7 + .3 * N.z)) * near(vPos);
#elif KIND == 2
  /* Satin: a mirror that is blurred a lot along the band and little across it. */
  float shade = sunny(vPos, N), f = pow(1. - max(0., -dot(N, V)), 4.); vec3 R = reflect(V, N), g = vec3(0.);
  for (int i = -2; i <= 2; i++) g += room(vPos, normalize(R + vec3(float(i) * .16, 0., 0.)), .10); g /= 5.;
  col = c * (sun * max(dot(N, L), 0.) * shade * .5 + sky * .55) * near(vPos) + (c * .30 + .02 + f * .2) * g * mix(.35, 1., shade) * .8 + (c * .7 + .3) * shade * 1.4 * pow(max(dot(R, L), 0.), 14.);
#else
  /* Polished metal below, lacquer above. */
  float shade = sunny(vPos, N); vec3 R = reflect(V, N), g = room(vPos, R, .006);
  if (vKind > .5) col = g * mix(c, vec3(1.), pow(1. - max(0., -dot(N, V)), 5.)) * .95 + c * shade * 20. * pow(max(dot(R, L), 0.), 700.);
  else col = uInside * (sun * max(dot(N, L), 0.) * shade + sky) + g * (.05 + .95 * pow(1. - max(0., -dot(N, V)), 5.)) + shade * 26. * pow(max(dot(R, L), 0.), 1200.);
#endif
  col = col * (1. + col / 12.) / (1. + col * .28); col = clamp(col * 1.02, 0., 1.);
  gl_FragColor = vec4(mix(col * 12.92, 1.055 * pow(col, vec3(1. / 2.4)) - .055, step(.0031308, col)), 1.);
}`;

/** The round top of the stamp's handle. */
const smoothEnd = (s: number) => 1 - Math.sqrt(1 - Math.max(0, (s - 0.86) / 0.14) ** 2);
const linear = (hex: string) => new Color().setStyle(hex, SRGBColorSpace);
const SUN = new Vector3(-0.62, 0.5, 0.66).normalize();

/** Slopes, height and how open each point is to the sky, for the wax shader. The slopes come off a slightly smoothed copy, or a surface this glossy shows the grid. */
function reliefOf({ n, h }: Wax) {
  const blur = (from: Float32Array, r: number) => { let a: Float32Array = from; for (const step of [1, n]) { const o = new Float32Array(n * n), across = step === 1 ? n : 1; for (let l = 0; l < n; l++) { let sum = 0; for (let i = -r; i < n; i++) { if (i + r < n) sum += a[l * across + (i + r) * step]; if (i - r - 1 >= 0) sum -= a[l * across + (i - r - 1) * step]; if (i >= 0) o[l * across + i * step] = sum / (2 * r + 1); } } a = o; } return a; };
  const cell = (2 * SPAN) / n, soft = Math.round(0.006 / cell), sharp = h; if (soft) h = blur(blur(h, soft), soft);
  const wide = blur(blur(h, Math.round(0.05 / cell)), Math.round(0.05 / cell)), out = new Uint16Array(n * n * 4), half = DataUtils.toHalfFloat, one = half(1);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, z = h[i], l = x ? h[i - 1] : z, r = x < n - 1 ? h[i + 1] : z, d = y ? h[i - n] : z, u = y < n - 1 ? h[i + n] : z;
    // The very rim stands on the paper: its slope is kept finite.
    out[i * 4] = half(Math.max(-9, Math.min(9, (l - r) / (2 * cell)))); out[i * 4 + 1] = half(Math.max(-9, Math.min(9, (d - u) / (2 * cell)))); out[i * 4 + 2] = half(sharp[i]);
    out[i * 4 + 3] = sharp[i] ? half(Math.max(0.35, Math.min(1, 1 - 7 * (wide[i] - z)))) : one;
  }
  const t = new DataTexture(out, n, n, RGBAFormat, HalfFloatType); t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true; return t;
}
function crackTexture(b: Break | null, n: number) {
  const m = b ? crackMap(b, n) : null, out = new Uint16Array(n * n * 4).fill(DataUtils.toHalfFloat(1));
  if (m) for (let i = 0; i < n * n; i++) { out[i * 4] = DataUtils.toHalfFloat(m.near[i]); out[i * 4 + 1] = DataUtils.toHalfFloat(m.along[i]); }
  const t = new DataTexture(out, n, n, RGBAFormat, HalfFloatType); t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true; return { t, m };
}
const geometryOf = (s: Solid) => { const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(s.pos, 3)); g.setAttribute("normal", new BufferAttribute(s.nor, 3)); g.setAttribute("aKind", new BufferAttribute(s.kind, 1)); g.setIndex(new BufferAttribute(s.tri, 1)); return g; };

/** A sheet of heavy card: an outline with a thin rounded edge, its top at z = thick. */
function card(points: [number, number, number][], thick: number) {
  // Each corner is x, y and how far it is rounded.
  const s = new Shape(), n = points.length, way = (a: number[], b: number[], d: number) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.min(0.49, d / l); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
  points.forEach((p, i) => { const from = way(p, points[(i + n - 1) % n], p[2]), to = way(p, points[(i + 1) % n], p[2]); if (i) s.lineTo(from[0], from[1]); else s.moveTo(from[0], from[1]); s.quadraticCurveTo(p[0], p[1], to[0], to[1]); });
  s.closePath();
  const b = Math.min(0.012, thick / 3), g = new ExtrudeGeometry(s, { depth: thick - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 3, curveSegments: 40 }); g.translate(0, 0, b); return g;
}
/** A satin band along x that is gathered where the seal holds it. `to`: how far it runs, to one side only. */
function band(to: number, width: number, seed: number) {
  const g = new PlaneGeometry(Math.abs(to), width, 260, 48), p = g.attributes.position as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + to / 2 + Math.sign(to) * 0.45, v = p.getY(i) / width, d = Math.abs(x), hold = Math.exp(-Math.max(0, d - 0.7) * 1.1), w = width * (1 - 0.34 * hold);
    const fold = 0.05 * hold * Math.sin(v * 19 + seed) * Math.cos(v * Math.PI) + 0.02 * Math.sin(x * 1.7 + seed * 2 + v * 1.4) + 0.012 * Math.sin(x * 3.1 - v * 4 + seed);
    // Under the seal it is pressed flat, or its folds would come up through the grooves.
    p.setXYZ(i, x, v * w + 0.05 * Math.sin(x * 0.9 + seed), Math.min(0.035 + fold * Math.min(1, 0.35 + d * 0.6), 0.045 + 0.6 * Math.max(0, d - 0.74)));
  }
  g.computeVertexNormals(); return g;
}

export type Envelope = ReturnType<Stage["add"]>;
export type Stage = ReturnType<typeof openStage>;

/** `shade`: the shadow map's side. A shadow's edge is five of its points wide. */
export function openStage(canvas: HTMLCanvasElement, shade = 2048) {
  ColorManagement.enabled = true;
  const gl = new WebGLRenderer({ canvas, antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
  gl.outputColorSpace = SRGBColorSpace; gl.toneMapping = NoToneMapping; gl.setPixelRatio(1);
  const scene = new Scene(), camera = new PerspectiveCamera(24, 1, 0.1, 80), sun = new OrthographicCamera(-1, 1, 1, -1, 0.1, 40), dark = new MeshBasicMaterial({ colorWrite: false, side: DoubleSide });
  const depth = new WebGLRenderTarget(shade, shade, { depthTexture: new DepthTexture(shade, shade, FloatType) }); depth.depthTexture!.minFilter = depth.depthTexture!.magFilter = LinearFilter; depth.depthTexture!.compareFunction = LessEqualCompare;
  const spots = Array.from({ length: 3 }, () => new Vector4());
  const shared: Record<string, IUniform> = { uShade: { value: depth.depthTexture }, uSun: { value: new Matrix4() }, uSunDir: { value: SUN }, uLamps: { value: new Vector2() }, uTexel: { value: new Vector2(1 / shade, 1 / shade) }, uBias: { value: 0.01 }, uDesk: { value: linear("#ffffff") }, uSpot: { value: spots } };
  const skin = (kind: number, color: string, own: Record<string, IUniform> = {}, defines: Record<string, unknown> = {}) => new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: DoubleSide, defines: { KIND: kind, ...defines }, uniforms: { ...shared, uColor: { value: linear(color) }, uInside: { value: linear(color) }, uRelief: { value: null }, uCrack: { value: null }, uInk: { value: null }, uTurn: { value: new Matrix4() }, uRun: { value: -1 }, uSeal: { value: 1 }, ...own } });
  const desk = new Mesh(new PlaneGeometry(200, 200), skin(1, "#ffffff")); desk.position.z = -0.09; scene.add(desk);
  const envelopes: { root: Group; spot: () => number }[] = [];

  return {
    gl, scene, camera, skin,
    desk(color: string) { (desk.material.uniforms.uColor.value as Color).copy(linear(color)); (shared.uDesk.value as Color).copy(linear(color)); },
    size(w: number, h: number) { gl.setSize(w, h, false); camera.aspect = w / h; },
    add(look: Look) {
      const root = new Group(), { w, h, top, tip } = ENVELOPE, low = top - h, paper = skin(1, look.paper), lining = skin(1, look.inside), satin = skin(2, look.ribbon), wax = skin(0, look.wax);
      scene.add(root);
      const pool = { mesh: null as Mesh | null, skin: skin(0, look.wax, { uSeal: { value: 0 } }) };
      const put = (g: BufferGeometry, m: ShaderMaterial, z = 0, to: Group = root) => { const o = new Mesh(g, m); o.position.z = z; o.frustumCulled = false; to.add(o); return o; };
      put(card([[-w / 2, low, 0.16], [w / 2, low, 0.16], [w / 2, top, 0.16], [-w / 2, top, 0.16]], 0.05), lining, -0.06);
      for (const s of [-1, 1]) put(card([[s * w / 2, low, 0.16], [s * w / 2, top, 0.16], [-s * 0.7, 0.25, 0.5]], 0.02), paper, -0.005);
      put(card([[-w / 2, low, 0.16], [w / 2, low, 0.16], [0, 0.35, 0.7]], 0.026), paper, 0.012);
      const flap = new Group(); flap.position.set(0, top, 0.052); root.add(flap);
      put(card([[-w / 2, 0, 0.12], [w / 2, 0, 0.12], [0, tip - top - 0.35, 0.9]], 0.034), paper, 0, flap);
      const ribbons = [-1, 1].map((s) => { const m = put(band(s * 9, 0.86, s + 2), satin, 0.09); return m; });

      let shards: Mesh[] = [], b: Break | null = null, relief: DataTexture | null = null, crack = crackTexture(null, 8), whole: Mesh | null = null, now: Wax | null = null, seed = 0;
      wax.uniforms.uCrack.value = pool.skin.uniforms.uCrack.value = crack.t;
      const around = [...root.children];
      /** A piece of wax scaled about its foot; its normals come from the relief, so the turn matrix carries the scale. */
      const scale = (m: Mesh, xy: number, z: number) => { m.scale.set(xy, xy, z); (m.material as ShaderMaterial).uniforms.uTurn.value = new Matrix4().makeScale(1 / xy, 1 / xy, 1 / z); };
      const clear = () => { for (const s of shards) { root.remove(s); s.geometry.dispose(); (s.material as ShaderMaterial).dispose(); } shards = []; };
      const envelope = {
        root, flap, ribbons,
        /** Other colors on the same envelope. */
        paint(to: Look) {
          for (const m of [wax, pool.skin, ...shards.map((s) => s.material as ShaderMaterial)]) (m.uniforms.uColor.value as Color).copy(linear(to.wax));
          for (const [m, c] of [[paper, to.paper], [lining, to.inside], [satin, to.ribbon]] as const) (m.uniforms.uColor.value as Color).copy(linear(c));
        },
        /** Only the wax, with nothing around it, for a picture with a see-through background. */
        alone(on: boolean) { for (const o of around) o.visible = !on; desk.visible = !on; },
        /** The poured pool at its full size; `run` shows it on its way there. */
        pool(next: Wax, of: number) {
          (pool.skin.uniforms.uRelief.value as DataTexture | null)?.dispose(); pool.skin.uniforms.uRelief.value = reliefOf(next);
          const g = geometryOf(solid(next, of, null, null));
          if (pool.mesh) { pool.mesh.geometry.dispose(); pool.mesh.geometry = g; } else pool.mesh = put(g, pool.skin, REST);
          pool.mesh.visible = false;
        },
        /** How much of the wax has been poured, 0 to 1; null takes the pool away. */
        run(amount: number | null) { if (!pool.mesh) return; pool.mesh.visible = amount !== null; if (amount !== null) scale(pool.mesh, Math.max(1e-3, amount) ** 0.4, Math.max(1e-3, amount) ** 0.2); },
        /** The whole seal, squeezed out by the stamp: 1, 1 is how it ends up; null hides it. */
        squeeze(size: [number, number] | null) { if (!whole) return; whole.visible = !!size; if (size) scale(whole, ...size); },
        /** Shows this wax, whole. */
        wax(next: Wax, of: number) {
          clear(); relief?.dispose(); now = next; seed = of; b = null; relief = reliefOf(next); wax.uniforms.uRelief.value = relief; wax.uniforms.uRun.value = -1;
          const g = geometryOf(solid(next, of, null, null));
          if (whole) { whole.geometry.dispose(); whole.geometry = g; } else whole = put(g, wax, REST);
          scale(whole, 1, 1); whole.visible = true;
        },
        /** Gets a break ready; `crack` and `pose` show it. Gives back what is still to be cut, one piece a call, so a live page can spread it over a few pictures. */
        snap(next: Break): (() => void)[] {
          clear(); b = next; crack.t.dispose(); crack = crackTexture(next, now!.n); wax.uniforms.uCrack.value = crack.t;
          return next.pieces.map((p) => () => { const m = wax.clone(); for (const k of Object.keys(shared)) m.uniforms[k] = shared[k]; m.uniforms.uRelief.value = relief; m.uniforms.uCrack.value = crack.t; m.uniforms.uSeal.value = 0; const g = geometryOf(solid(now!, seed, p, crack.m)), s = put(g, m, REST); s.visible = false; shards.push(s); });
        },
        /** The cracks have run this far from the press point. */
        crack(run: number) { wax.uniforms.uRun.value = run; },
        /** Where the pieces are `t` seconds after the snap; null puts the whole seal back. */
        pose(t: number | null, drop = 0, gap = 0.012) {
          if (!whole) return; whole.visible = t === null;
          shards.forEach((s, i) => {
            s.visible = t !== null; if (t === null || !b) return;
            const p = b.pieces[i], f = fly(b, i, t), mid = new Vector3(p.mid[0], p.mid[1], 0.1), turn = new Quaternion().setFromAxisAngle(new Vector3(f.axis[0], f.axis[1], 0), f.turn).premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), f.spin));
            // `drop`: how far down the envelope the jump also carries them, off the flap.
            const down = Math.min(1, (t ?? 0) / 0.62);
            s.quaternion.copy(turn); s.position.copy(mid).sub(mid.clone().applyQuaternion(turn)).add(new Vector3(f.move[0] + p.mid[0] * gap, f.move[1] + p.mid[1] * gap - drop * down * (2 - down), f.move[2] + REST));
            s.updateMatrixWorld(); (s.material as ShaderMaterial).uniforms.uTurn.value = new Matrix4().extractRotation(s.matrixWorld);
          });
        },
        /** Half ribbons slide this far out; the flap opens by `open`, 0 to 1. */
        open(slide: number, open: number) { ribbons.forEach((r, i) => { r.position.x = (i ? 1 : -1) * slide; r.visible = slide < 9; }); flap.rotation.x = Math.PI * open * 0.98; },
        spot: () => (whole?.visible ? 0.42 : 0),
      };
      envelopes.push(envelope);
      return envelope;
    },
    /** The stamp: `z` is where its face is. */
    stamp(handle: string) {
      const g = new Group(), metal = skin(3, "#f4e3c4", { uInside: { value: linear(handle) } }), P = PLATE + 0.015;
      const turn = (points: [number, number][], kind: number) => { const o = new Mesh(new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), 128).rotateX(Math.PI / 2), metal), n = o.geometry.attributes.position.count; o.geometry.setAttribute("aKind", new BufferAttribute(new Float32Array(n).fill(kind), 1)); o.frustumCulled = false; g.add(o); };
      const round = (x: number, y: number, r: number, from: number, to: number): [number, number][] => Array.from({ length: 13 }, (_, i) => { const a = from + ((to - from) * i) / 12; return [x + r * Math.cos(a), y + r * Math.sin(a)]; });
      turn([[0, 0], ...round(P - 0.03, 0.03, 0.03, -Math.PI / 2, 0), ...round(P - 0.05, 0.27, 0.05, 0, Math.PI / 2), [0.34, 0.33], ...round(0.34, 0.41, 0.08, -Math.PI / 2, -Math.PI).map(([x, y]): [number, number] => [x, y]), [0.25, 0.62]], 1);
      turn(Array.from({ length: 65 }, (_, i): [number, number] => { const s = i / 64; return [i === 64 ? 0 : 0.25 + 0.17 * Math.sin(Math.PI * s ** 1.5) - 0.25 * smoothEnd(s), 0.61 + 1.9 * s]; }), 0);
      scene.add(g); return g;
    },
    /** Wax falling from above into the pool at height z. */
    stream(color: string, fine = 160) {
      const g = new CylinderGeometry(1, 1, 1, Math.min(48, fine / 2), fine, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), m = new Mesh(g, skin(0, color)), rest = (g.attributes.position.array as Float32Array).slice();
      g.setAttribute("aKind", new BufferAttribute(new Float32Array(g.attributes.position.count).fill(2), 1)); m.frustumCulled = false; scene.add(m);
      return { mesh: m, flow(z: number, tall: number, t: number, thick = 1) { const p = g.attributes.position as BufferAttribute; for (let i = 0; i < p.count; i++) { const v = rest[i * 3 + 2] * tall, r = thick * (0.052 + 0.2 * Math.exp(-v * 9) + 0.03 * Math.exp(-v * 1.4) + 0.006 * Math.sin(v * 5 + t * 22)); p.setXYZ(i, rest[i * 3] * r + 0.02 * Math.sin(v * 1.3 + t * 5) * Math.min(1, v), rest[i * 3 + 1] * r, z + v); } p.needsUpdate = true; g.computeVertexNormals(); } };
    },
    /** A sheet folded in three, its text side up when open. `open` runs 0 to 1 for the lower and the upper third. */
    letter(ink: HTMLCanvasElement, back: string) {
      const g = new Group(), { w, h } = LETTER, third = h / 3, t = new CanvasTexture(ink); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true;
      const m = skin(1, "#ffffff", { uInk: { value: t }, uInside: { value: linear(back) } }, { INK: 1 });
      const [low, mid, high] = [0, 1, 2].map((i) => { const q = new PlaneGeometry(w, third, 1, 1), uv = q.attributes.uv as BufferAttribute; for (let k = 0; k < uv.count; k++) uv.setY(k, (uv.getY(k) + i) / 3); if (i !== 1) q.translate(0, i ? third / 2 : -third / 2, 0); const o = new Mesh(q, m), hinge = new Group(); hinge.position.y = i === 1 ? 0 : i ? third / 2 : -third / 2; hinge.add(o); o.frustumCulled = false; g.add(hinge); return hinge; });
      void mid; scene.add(g);
      return { root: g, paint: () => { t.needsUpdate = true; }, back(color: string) { (m.uniforms.uInside.value as Color).copy(linear(color)); }, wear(next: HTMLCanvasElement) { if (t.image !== next) { t.dispose(); t.image = next; } t.needsUpdate = true; }, open(a: number, b: number) { low.rotation.x = -Math.PI * 0.99 * (1 - a) - 0.05 * a; high.rotation.x = Math.PI * 0.975 * (1 - b) + 0.05 * b; low.position.z = 0.01 * (1 - a); high.position.z = 0.03 * (1 - b); } };
    },
    draw(v: View) {
      const at = new Vector3(...v.at), reach = v.reach ?? 5, s = shared.uLamps.value as Vector2; s.set(...(v.lamps ?? [0, 0]));
      camera.fov = v.fov; camera.position.set(...v.eye); camera.up.set(...(v.up ?? [0, 1, 0])); camera.lookAt(at); camera.near = camera.position.distanceTo(at) / 12; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      sun.left = sun.bottom = -reach; sun.right = sun.top = reach; sun.position.copy(at).addScaledVector(SUN, 18); sun.up.set(0, 0, 1); sun.lookAt(at); sun.updateProjectionMatrix(); sun.updateMatrixWorld();
      (shared.uSun.value as Matrix4).multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse);
      shared.uBias.value = 0.003 + (reach / shade) * 2.2;
      spots.forEach((p, i) => { const e = envelopes[i]; p.w = e && e.root.visible ? e.spot() : 0; if (e) { p.x = e.root.position.x; p.y = e.root.position.y; } });
      scene.overrideMaterial = dark; gl.setRenderTarget(depth); gl.clear(); gl.render(scene, sun); gl.setRenderTarget(null); scene.overrideMaterial = null;
      gl.render(scene, camera);
    },
    /** Builds every shader now, so nothing stutters when it first comes into the picture. */
    ready() { gl.compile(scene, camera); },
    close() { depth.dispose(); scene.traverse((o) => { if (o instanceof Mesh) o.geometry.dispose(); }); gl.dispose(); },
  };
}
