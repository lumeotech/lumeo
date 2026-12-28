"use client";

import { BufferAttribute, BufferGeometry, Color, DataTexture, DoubleSide, FrontSide, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, NoToneMapping, PerspectiveCamera, RGBAFormat, Scene, ShaderMaterial, SRGBColorSpace, WebGLRenderer, type IUniform } from "three";
import { finer, refine, skins, through, type Balloon, type Finer, type Scraps } from "@/lib/balloon";
import type { Img } from "@/lib/embroider";

/**
 * The photo studio the balloon hangs in: a colored paper wall with the balloon's hard shadow on it, and around the
 * camera a dark room with softboxes and strip lights. The foil is a mirror, so all of its look is that room bent by the
 * simulated surface: the shader follows each reflected ray to the wall it hits and reads the lamps there.
 */
export type Look = { back: string | null; satin: boolean };
export type View = { yaw?: number; pitch?: number; zoom?: number; x?: number; y?: number; /** Turns the lamps around the balloon. */ lamps?: number; /** How far behind the balloon the paper hangs. */ wall?: number };
export type Stage = {
  wear: (b: Balloon, print: Img) => void;
  /** Shows the scraps in place of the balloon. */
  tear: (s: Scraps | null) => void;
  look: (l: Look) => void;
  size: (w: number, h: number, dpr?: number) => void;
  view: (v: View) => void;
  draw: () => void;
  close: () => void;
};

const VERT = `
attribute vec2 aFlat; varying vec3 vPos, vNor; varying vec2 vFlat;
void main() { vec4 w = modelMatrix * vec4(position, 1.); vPos = w.xyz; vNor = mat3(modelMatrix) * normal; vFlat = aFlat; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRAG = `
varying vec3 vPos, vNor; varying vec2 vFlat;
uniform sampler2D uInk; uniform vec3 uBack; uniform float uSatin, uLamps;
const vec3 LO = vec3(-2.7, -1.7, -1.1), HI = vec3(2.7, 2.3, 4.6);
/* A lamp or a flag: a rectangle with hard edges, w wide where they blur into the pixel. */
float box(vec2 p, vec2 c, vec2 h, float w) { vec2 d = abs(p - c) - h; vec2 s = smoothstep(vec2(w), vec2(-w), d); return s.x * s.y * min(1., min(h.x, h.y) / w); }
vec3 room(vec3 p, vec3 d, float blur) {
  vec3 t3 = mix((LO - p) / d, (HI - p) / d, step(0., d));
  float t = min(t3.x, min(t3.y, t3.z)), w = max(.012, t * blur), up = clamp((p.y + d.y * t - LO.y) / (HI.y - LO.y), 0., 1.);
  vec3 q = p + d * t, k = vec3(.94, .97, 1.);
  /* Light spills from the lamps onto the walls near them; the paper colors everything low. */
  vec3 wall = mix(mix(uBack, vec3(.7), .6) * .7, vec3(.72, .75, .8), smoothstep(.0, .6, up)) * mix(.75, 1.7, up);
  if (t == t3.y) {
    if (d.y < 0.) return mix(uBack, vec3(.8), .66) * mix(1.15, .6, clamp((q.z - LO.z) / 5.7, 0., 1.)) + k * 1.1 * box(q.xz, vec2(-.3, 2.4), vec2(1.5, .5), w);
    float fall = 1. / (1. + 1.4 * dot(q.xz - vec2(-.4, 1.6), q.xz - vec2(-.4, 1.6)));
    return mix(vec3(.42) + .9 * fall, k * 6.5, clamp(box(q.xz, vec2(-.5, 1.5), vec2(1.35, .40), w) + box(q.xz, vec2(.3, 3.2), vec2(2.0, .13), w), 0., 1.));
  }
  if (t == t3.x) {
    if (d.x > 0.) return mix(mix(wall, vec3(.03), box(q.zy, vec2(1.75, .3), vec2(1.25, 1.75), w)), k * 6., clamp(box(q.zy, vec2(1.2, .2), vec2(.26, 1.5), w) + box(q.zy, vec2(2.5, .3), vec2(.07, 1.5), w), 0., 1.));
    return mix(mix(wall, vec3(.03), box(q.zy, vec2(1.5, .35), vec2(.95, 1.55), w)), k * (3.5 + 3. * up), box(q.zy, vec2(1.5, .35), vec2(.60, 1.2), w));
  }
  if (d.z < 0.) return uBack * mix(.32, .75, up);
  vec3 c = wall * .95;
  c = mix(c, vec3(.02), box(q.xy, vec2(1.35, .3), vec2(.52, 1.6), w));
  c = mix(c, k * 6., box(q.xy, vec2(1.28, .45), vec2(.15, 1.25), w));
  c = mix(c, vec3(.02), box(q.xy, vec2(-1.25, .95), vec2(1.0, .76), w));
  /* The big softbox is hotter in its middle, and has a frame. */
  vec2 m = (q.xy - vec2(-1.25, .95)) / vec2(.82, .58);
  c = mix(c, k * (7.5 - 2.6 * dot(m, m)), box(q.xy, vec2(-1.66, .95), vec2(.39, .58), w) + box(q.xy, vec2(-.84, .95), vec2(.39, .58), w));
  return mix(c, k * 1.6, box(q.xy, vec2(-.3, -1.3), vec2(1.5, .22), w));
}
void main() {
  vec3 V = normalize(vPos - cameraPosition), N = normalize(vNor), ink = texture2D(uInk, vFlat).rgb;
  /* The inside of the foil is bare metal. */
  if (dot(N, V) > 0.) { N = -N; ink = vec3(.78); }
  vec3 R = reflect(V, N);
  float s = sin(uLamps), c = cos(uLamps); vec3 P = vPos; R.xz = mat2(c, s, -s, c) * R.xz; P.xz = mat2(c, s, -s, c) * P.xz;
  float blur = length(fwidth(R)) * .6 + uSatin, f = pow(1. - max(0., -dot(N, V)), 5.);
  vec3 L = room(P, R, blur), tint = max(pow(ink, vec3(.85)), vec3(.012));
  vec3 col = L * mix(tint, vec3(1.), f * .7) + max(L - 1.2, 0.) * (.17 + .2 * f) + L * .02;
  /* The film's shoulder: lamps go white, colors stay full. */
  col = col * (1. + col / 9.) / (1. + col * .3);
  col = clamp(col, 0., 1.);
  gl_FragColor = vec4(mix(col * 12.92, 1.055 * pow(col, vec3(1. / 2.4)) - .055, step(.0031308, col)), 1.);
}`;
/** The hard shadow of one lamp on the paper: the balloon's own mesh, laid flat on the wall. */
const SHADE_VERT = `uniform vec3 uFrom; uniform float uWall;
void main() { vec4 w = modelMatrix * vec4(position, 1.); w.xyz += uFrom * ((uWall - w.z) / uFrom.z); gl_Position = projectionMatrix * viewMatrix * w; }`;
const SHADE_FRAG = `uniform vec3 uShade; void main() { gl_FragColor = vec4(uShade, 1.); }`;

const linear = (hex: string) => new Color().setStyle(hex, SRGBColorSpace);
/** The logo itself printed on the flat foil, its colors run out past the outline so the weld never shows an empty edge. */
function printOf({ w, h, rgba }: Img) {
  const n = 512, long = Math.max(w, h), k = long / (n * 0.8), data = new Uint8Array(n * n * 4);
  let edge: number[] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = Math.floor((x + 0.5 - n / 2) * k + w / 2), v = Math.floor((y + 0.5 - n / 2) * k + h / 2);
    if (u < 0 || v < 0 || u >= w || v >= h || !rgba[(v * w + u) * 4 + 3]) continue;
    // Rows run up in a texture.
    const i = (n - 1 - y) * n + x;
    for (let c = 0; c < 4; c++) data[i * 4 + c] = rgba[(v * w + u) * 4 + c];
    edge.push(i);
  }
  for (let r = 0; r < 40 && edge.length; r++) { const more: number[] = []; for (const i of edge) for (const j of [i - 1, i + 1, i - n, i + n]) if (j >= 0 && j < n * n && !data[j * 4 + 3]) { data.copyWithin(j * 4, i * 4, i * 4 + 4); more.push(j); } edge = more; }
  const t = new DataTexture(data, n, n, RGBAFormat);
  t.colorSpace = SRGBColorSpace; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

/** Normals of a mesh that is new every frame, weighted by the size of each triangle. */
function normals(pos: Float32Array, tri: ArrayLike<number>, out: Float32Array) {
  out.fill(0);
  for (let t = 0; t < tri.length; t += 3) {
    const a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3, ax = pos[a], ay = pos[a + 1], az = pos[a + 2], ux = pos[b] - ax, uy = pos[b + 1] - ay, uz = pos[b + 2] - az, vx = pos[c] - ax, vy = pos[c + 1] - ay, vz = pos[c + 2] - az;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    out[a] += x; out[a + 1] += y; out[a + 2] += z; out[b] += x; out[b + 1] += y; out[b + 2] += z; out[c] += x; out[c + 1] += y; out[c + 2] += z;
  }
  for (let i = 0; i < out.length; i += 3) { const l = 1 / (Math.sqrt(out[i] ** 2 + out[i + 1] ** 2 + out[i + 2] ** 2) || 1); out[i] *= l; out[i + 1] *= l; out[i + 2] *= l; }
}

/** `fine`: twice subdivided, for files; the live view does with once. */
export function openStage(canvas: HTMLCanvasElement, fine = false): Stage {
  const gl = new WebGLRenderer({ canvas, antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
  gl.outputColorSpace = SRGBColorSpace; gl.toneMapping = NoToneMapping;
  const scene = new Scene(), root = new Group(), camera = new PerspectiveCamera(22, 1, 0.1, 60), uniforms: Record<string, IUniform> = { uInk: { value: null }, uBack: { value: new Color() }, uSatin: { value: 0 }, uLamps: { value: 0 } };
  const foil = new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, side: FrontSide }), shreds = new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, side: DoubleSide }), shade = new ShaderMaterial({ vertexShader: SHADE_VERT, fragmentShader: SHADE_FRAG, side: DoubleSide, depthWrite: false, depthTest: false, uniforms: { uShade: { value: new Color() }, uFrom: { value: { x: 0.42, y: -0.5, z: -1 } }, uWall: { value: -0.62 } } });
  scene.add(root);

  type Cover = { from: Int32Array; source: Float32Array; raw: Float32Array; sharp: Float32Array; steps: Finer[]; mesh: Mesh; dark: Mesh };
  let whole: Cover | null = null, worn: Balloon["pattern"] | null = null, inked: Img | null = null, torn: Cover | null = null, ink: DataTexture | null = null, flat: Float32Array | null = null, now: View = {}, w = 1, h = 1, clear = false;
  const drop = (c: Cover | null) => { if (c) { root.remove(c.mesh, c.dark); c.mesh.geometry.dispose(); } };
  /** Puts a mesh on stage whose vertex i is vertex from[i] of `source`. */
  const cover = (from: Int32Array, tri: Int32Array, source: Float32Array, uv: Int32Array, levels: number, skin = foil): Cover => {
    const steps: Finer[] = [];
    let t: ArrayLike<number> = tri, count = from.length, at: Float32Array = Float32Array.from({ length: count * 2 }, (_, i) => flat![uv[i >> 1] * 2 + (i & 1)]);
    for (let k = 0; k < levels; k++) { const f = finer(t, count); steps.push(f); t = f.tri; count = f.count; at = refine(f, at, 2); }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(count * 3), 3)); g.setAttribute("normal", new BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute("aFlat", new BufferAttribute(at.map((v) => v * 0.8 + 0.5), 2)); g.setIndex(new BufferAttribute(Uint32Array.from(t), 1));
    const mesh = new Mesh(g, skin), dark = new Mesh(g, shade);
    mesh.frustumCulled = dark.frustumCulled = false; dark.renderOrder = -1;
    root.add(dark, mesh);
    return { from, source, raw: new Float32Array(from.length * 3), sharp: new Float32Array(from.length * 3), steps, mesh, dark };
  };
  const update = ({ from, source, raw, sharp, steps, mesh }: Cover) => {
    for (let i = 0; i < from.length; i++) { const v = from[i] * 3; raw[i * 3] = source[v]; raw[i * 3 + 1] = source[v + 1]; raw[i * 3 + 2] = source[v + 2]; }
    const p = mesh.geometry.getAttribute("position") as BufferAttribute, out = p.array as Float32Array;
    if (!steps.length) out.set(raw); else steps.reduce((a, f, i) => refine(f, a, 3, i === steps.length - 1 ? out : undefined), through(steps[0], raw, sharp));
    p.needsUpdate = true;
    const q = mesh.geometry.getAttribute("normal") as BufferAttribute;
    normals(out, mesh.geometry.index!.array, q.array as Float32Array);
    q.needsUpdate = true;
  };

  return {
    wear(b, print) {
      drop(torn); torn = null;
      // A new balloon of the same logo only moves the vertices.
      if (whole && worn === b.pattern && inked === print) { whole.source = b.pos; whole.mesh.visible = true; return; }
      drop(whole); ink?.dispose(); worn = b.pattern; inked = print;
      uniforms.uInk.value = ink = printOf(print); flat = b.pattern.flat;
      const s = skins(b.pattern);
      whole = cover(s.from, s.tri, b.pos, s.from, fine ? 2 : 1);
    },
    tear(s) {
      drop(torn); torn = null;
      if (s) torn = cover(Int32Array.from(s.from, (_, i) => i), s.tri, s.pos, s.from, fine ? 1 : 0, shreds);
      if (whole) whole.mesh.visible = whole.dark.visible = !s;
    },
    look(l) {
      clear = !l.back;
      const c = linear(l.back ?? "#8a8f98");
      uniforms.uBack.value = c; uniforms.uSatin.value = l.satin ? 0.085 : 0;
      gl.setClearColor(new Color().setStyle(l.back ?? "#000000", SRGBColorSpace), l.back ? 1 : 0);
      (shade.uniforms.uShade.value as Color).copy(c).multiplyScalar(0.42).convertLinearToSRGB();
    },
    size(a, b, dpr = 1) { w = a; h = b; gl.setPixelRatio(dpr); gl.setSize(a, b, false); },
    view(v) { now = v; },
    draw() {
      const { yaw = 0, pitch = 0, zoom = 1, x = 0, y = 0, lamps = 0, wall = 0.62 } = now, aspect = w / h, tan = Math.tan((camera.fov * Math.PI) / 360);
      // The balloon's longer side takes four fifths of whichever side of the picture is short.
      camera.aspect = aspect; camera.position.set(x, y, (0.57 / (tan * Math.min(1, aspect))) / zoom); camera.lookAt(x, y, 0); camera.updateProjectionMatrix();
      root.rotation.set(pitch, yaw, 0, "XYZ"); uniforms.uLamps.value = lamps; shade.uniforms.uWall.value = -wall;
      for (const c of [whole, torn]) if (c?.mesh.visible) { c.dark.visible = !clear; update(c); }
      gl.render(scene, camera);
    },
    close() { drop(whole); drop(torn); ink?.dispose(); foil.dispose(); shreds.dispose(); shade.dispose(); gl.dispose(); },
  };
}
