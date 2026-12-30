"use client";

import { BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DepthTexture, DoubleSide, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, NearestFilter, NoColorSpace, NoToneMapping, OrthographicCamera, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace, UnsignedIntType, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget, type IUniform } from "three";
import { POLE, type Cloth } from "@/lib/flag";

/**
 * Flags in full sun: satin that shines across its folds and lets the light through from behind, its own hard shadow on
 * itself, on a wall or on the ground, a polished pole, one flat color of sky.
 */
export type Flag = { cloth: Cloth; sheet: HTMLCanvasElement; /** Foot of the hoist. */ at: [number, number, number]; /** The way the flag lay when the cloth was cut, as in `clothOf`. */ turn?: number; /** How far the pole goes above and below the hoist when the flag is up. */ above?: number; below?: number; ball?: boolean };
export type View = {
  eye: [number, number, number]; look: [number, number, number]; fov: number; roll?: number;
  /** Where the sun stands, any length. */
  sun: [number, number, number];
  /** The part of the world whose shadows are drawn: its middle and how far it goes. */
  reach?: { at: [number, number, number]; r: number };
  /** Moves the picture by a part of a pixel, for the mean of several. */
  nudge?: [number, number];
};
export type Ground = { sky: string; wall?: { z: number; color: string } | null; floor?: { y: number; color: string } | null };
export type Stage = {
  flags: (list: Flag[]) => void; paint: (g: Ground) => void; size: (w: number, h: number, dpr?: number) => void;
  /** Takes the cloth's shape as it is now. */
  update: () => void;
  draw: (v: View) => void;
  /** Where a point of the world is in the last picture, from 0 to 1. */
  spot: (p: [number, number, number]) => [number, number];
  close: () => void;
};

const LIGHT = `
uniform vec3 uSun, uSky, uFloor; uniform sampler2D uDepth; uniform mat4 uToSun; uniform float uSoft, uSpan;
float lit(vec3 p, float bias) {
  vec4 q = uToSun * vec4(p, 1.); vec3 s = q.xyz / q.w * .5 + .5;
  if (min(s.x, s.y) < .002 || max(s.x, s.y) > .998) return 1.;
  float a = 0.;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
    vec2 at = s.xy * vec2(textureSize(uDepth, 0)) + vec2(i, j) * uSoft, f = fract(at - .5); ivec2 c = ivec2(floor(at - .5));
    vec4 d = vec4(texelFetch(uDepth, c, 0).r, texelFetch(uDepth, c + ivec2(1, 0), 0).r, texelFetch(uDepth, c + ivec2(0, 1), 0).r, texelFetch(uDepth, c + ivec2(1, 1), 0).r);
    vec4 k = step(vec4(s.z - bias / uSpan), d);
    a += mix(mix(k.x, k.y, f.x), mix(k.z, k.w, f.x), f.y);
  }
  return a / 9.;
}
/* The open sky, the ground below it and one long window of light: what satin and steel have to mirror. */
vec3 around(vec3 r, float blur) {
  float up = smoothstep(-.08 - blur, .08 + blur, r.y);
  vec3 c = mix(uFloor * .5, uSky * mix(.75, 1.1, clamp(r.y, 0., 1.)), up);
  float a = atan(r.x, r.z), band = smoothstep(.34 + blur, .2 - blur * .3, abs(a - .75)) + .7 * smoothstep(.2 + blur, .1 - blur * .3, abs(a + 1.15));
  return c + vec3(1.9) * band * smoothstep(-.35 - blur, .05 + blur, r.y) * smoothstep(1.05 + blur, .8 - blur, r.y) * mix(1., .55, min(1., blur * 2.));
}
vec3 develop(vec3 c) { c = c * (1. + c / 9.) / (1. + c * .16); c = clamp(c, 0., 1.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
`;
const CLOTH_VERT = `attribute vec3 along; varying vec3 vPos, vNor, vAlong; varying vec2 vUv;
void main() { vec4 w = modelMatrix * vec4(position, 1.); vPos = w.xyz; vNor = mat3(modelMatrix) * normal; vAlong = mat3(modelMatrix) * along; vUv = uv; gl_Position = projectionMatrix * viewMatrix * w; }`;
const CLOTH_FRAG = `${LIGHT}
uniform sampler2D uInk; varying vec3 vPos, vNor, vAlong; varying vec2 vUv;
void main() {
  vec3 V = normalize(cameraPosition - vPos), N = normalize(vNor), T = normalize(vAlong), L = uSun;
  if (dot(N, V) < 0.) N = -N;
  vec3 ink = texture2D(uInk, vUv).rgb; ink = pow(ink, vec3(2.2));
  vec3 B = normalize(cross(N, T)); T = cross(B, N);
  float nl = dot(N, L), front = max(0., nl), back = max(0., -nl);
  float sun = lit(vPos, .004 + .003 / max(.18, abs(nl)));
  vec3 H = normalize(L + V);
  /* Satin's long threads lie one way: its light runs across them in a clean streak. */
  float ht = dot(H, T) / .34, hb = dot(H, B) / .13, hn = max(.001, dot(H, N)), gloss = exp(-(ht * ht + hb * hb) / (hn * hn)) * smoothstep(0., .2, nl);
  float edge = pow(1. - max(0., dot(N, V)), 5.);
  vec3 sheen = mix(vec3(.75), ink / max(.05, max(ink.r, max(ink.g, ink.b))), .55);
  vec3 c = ink * (sun * (front * 2.05 + back * .85) + mix(.2, .42, N.y * .5 + .5) * mix(vec3(1.), uSky * 1.5, .3));
  c += pow(ink, vec3(1.5)) * back * sun * .5;
  /* Full sun rounds off before it burns out, so white cloth keeps its folds and a color stays that color. */
  float m = max(c.r, max(c.g, c.b)); if (m > .62) c *= (.62 + .37 * tanh((m - .62) / .75)) / m;
  c += sheen * gloss * sun * .6;
  c += around(reflect(-V, N), .32) * sheen * (.05 + .4 * edge) * mix(.55, 1., sun);
  c = clamp(c, 0., 1.); gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)), 1.);
}`;
const SOLID_VERT = `varying vec3 vPos, vNor; void main() { vec4 w = modelMatrix * vec4(position, 1.); vPos = w.xyz; vNor = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`;
const STEEL_FRAG = `${LIGHT}
uniform vec3 uTint; varying vec3 vPos, vNor;
void main() {
  vec3 V = normalize(cameraPosition - vPos), N = normalize(vNor), R = reflect(-V, N); float sun = lit(vPos, .01), f = pow(1. - max(0., dot(N, V)), 5.);
  vec3 c = around(R, .03) * mix(uTint, vec3(1.), f) + uTint * max(0., dot(N, uSun)) * sun * .28 + pow(max(0., dot(R, uSun)), 420.) * 9. * sun;
  gl_FragColor = vec4(develop(c), 1.);
}`;
/** A painted wall or floor: exactly its color in the sun, and that color darkened in the shade. */
const PLANE_FRAG = `${LIGHT}
uniform vec3 uTint, uDark; varying vec3 vPos, vNor;
void main() { gl_FragColor = vec4(mix(uDark, uTint, lit(vPos, .004)), 1.); }`;
const DEPTH_VERT = `void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const DEPTH_FRAG = `void main() { gl_FragColor = vec4(1.); }`;

export type Room = { w: number; h: number; /** The part of the picture that is free for the flag. */ free: { x: number; y: number; w: number; h: number } };
/** The flag as large as the room allows, the ball on its pole included, seen from a little below. Also says how far down it has to start to come up from out of sight. */
export function viewFor(cloth: { w: number; h: number }, { w, h, free }: Room, force: number): { view: View; at: [number, number, number]; low: number } {
  // With no wind to hold it out, the free end hangs far below the rest: a step back shows all of it.
  const hangs = Math.min(1, Math.max(0, (0.5 - force) / 0.28)), drop = cloth.w * 0.4 * hangs * hangs * (3 - 2 * hangs);
  const k = Math.min(free.w / (cloth.w * 1.1), free.h / (cloth.h + 0.36 + drop)), tall = h / k, fov = 19, far = tall / 2 / Math.tan((fov * Math.PI) / 360), x = w / 2 - free.x - free.w / 2, y = h / 2 - free.y - free.h / 2 + (drop / 2) * k;
  return { view: { eye: [0.1, -0.16 * far, far], look: [0, 0, 0], fov, sun: SUN, nudge: [x, y], reach: { at: [x / k, -y / k, -0.3], r: Math.hypot(w, h) / k / 2 + 0.5 } }, at: [-cloth.w / 2, -cloth.h / 2 - 0.08, 0], low: -(tall / 2 + y / k + cloth.h / 2) * 1.08 };
}
const SUN: View["sun"] = [-1.35, 1.5, 2.3];
export const WALL = -0.62;

const linear = (hex: string) => new Color().setStyle(hex, SRGBColorSpace);
const asIs = (hex: string) => { const c = linear(hex).convertLinearToSRGB(); return new Vector3(c.r, c.g, c.b); };

/** `fine`: how many times finer than the cloth's own points its drawn surface is. `shade`: pixels across the picture of the shadows. */
export function openStage(canvas: HTMLCanvasElement, fine = 3, shade = 4096): Stage {
  const gl = new WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
  gl.outputColorSpace = SRGBColorSpace; gl.toneMapping = NoToneMapping; gl.autoClear = true;
  const scene = new Scene(), root = new Group(), camera = new PerspectiveCamera(20, 1, 0.05, 200), lamp = new OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  const depth = new WebGLRenderTarget(shade, shade, { minFilter: NearestFilter, magFilter: NearestFilter, depthTexture: new DepthTexture(shade, shade, UnsignedIntType) });
  const shared: Record<string, IUniform> = { uSun: { value: new Vector3(0, 1, 0) }, uSky: { value: new Color() }, uFloor: { value: new Color() }, uDepth: { value: depth.depthTexture }, uToSun: { value: null }, uSoft: { value: 0.9 }, uSpan: { value: 1 } };
  const flat = new ShaderMaterial({ vertexShader: DEPTH_VERT, fragmentShader: DEPTH_FRAG, side: DoubleSide });
  const steel = new ShaderMaterial({ vertexShader: SOLID_VERT, fragmentShader: STEEL_FRAG, uniforms: { ...shared, uTint: { value: new Color(0.86, 0.87, 0.9) } } });
  const brass = new ShaderMaterial({ vertexShader: SOLID_VERT, fragmentShader: STEEL_FRAG, uniforms: { ...shared, uTint: { value: linear("#E2B04A") } } });
  const paint = () => new ShaderMaterial({ vertexShader: SOLID_VERT, fragmentShader: PLANE_FRAG, side: DoubleSide, uniforms: { ...shared, uTint: { value: new Vector3() }, uDark: { value: new Vector3() } } });
  const sheetOf = new PlaneGeometry(400, 400), wall = new Mesh(sheetOf, paint()), floor = new Mesh(sheetOf, paint());
  floor.rotation.x = -Math.PI / 2; wall.visible = floor.visible = false;
  scene.add(root, wall, floor);

  type Worn = { flag: Flag; geo: BufferGeometry; mesh: Mesh; ink: CanvasTexture; m: number; n: number; rows: Float32Array };
  let worn: Worn[] = [];
  /** The points between four in a row, on a curve that goes through the middle two. */
  const weights = Array.from({ length: fine }, (_, i) => { const t = i / fine, a = t * t, b = a * t; return [(-b + 2 * a - t) / 2, (3 * b - 5 * a + 2) / 2, (-3 * b + 4 * a + t) / 2, (b - a) / 2]; });
  const shape = ({ flag: { cloth }, geo, m, n, rows }: Worn) => {
    const { nx, ny, pos: from } = cloth, row = nx + 1, to = geo.getAttribute("position").array as Float32Array, nor = geo.getAttribute("normal").array as Float32Array, dir = geo.getAttribute("along").array as Float32Array;
    // Past the edge the cloth goes on the way it was going.
    for (let j = 0; j <= ny; j++) for (let i = 0; i < m; i++) {
      const c = Math.min(nx - 1, Math.floor(i / fine)), w = i === m - 1 ? null : weights[i % fine], a = (j * row + c) * 3, o = (j * m + i) * 3;
      for (let k = 0; k < 3; k++) {
        if (!w) { rows[o + k] = from[a + 3 + k]; continue; }
        const p1 = from[a + k], p2 = from[a + 3 + k], p0 = c ? from[a - 3 + k] : 2 * p1 - p2, p3 = c < nx - 1 ? from[a + 6 + k] : 2 * p2 - p1;
        rows[o + k] = p0 * w[0] + p1 * w[1] + p2 * w[2] + p3 * w[3];
      }
    }
    const R = m * 3;
    for (let j = 0; j < n; j++) {
      const c = Math.min(ny - 1, Math.floor(j / fine)), w = j === n - 1 ? null : weights[j % fine], a = c * R, o = j * R;
      for (let k = 0; k < R; k++) {
        if (!w) { to[o + k] = rows[a + R + k]; continue; }
        const p1 = rows[a + k], p2 = rows[a + R + k], p0 = c ? rows[a - R + k] : 2 * p1 - p2, p3 = c < ny - 1 ? rows[a + 2 * R + k] : 2 * p2 - p1;
        to[o + k] = p0 * w[0] + p1 * w[1] + p2 * w[2] + p3 * w[3];
      }
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) {
      const o = (j * m + i) * 3, l = i ? o - 3 : o, r = i < m - 1 ? o + 3 : o, u = j ? o - R : o, d = j < n - 1 ? o + R : o;
      const ax = to[r] - to[l], ay = to[r + 1] - to[l + 1], az = to[r + 2] - to[l + 2], bx = to[u] - to[d], by = to[u + 1] - to[d + 1], bz = to[u + 2] - to[d + 2];
      nor[o] = ay * bz - az * by; nor[o + 1] = az * bx - ax * bz; nor[o + 2] = ax * by - ay * bx; dir[o] = ax; dir[o + 1] = ay; dir[o + 2] = az;
      const nl = 1 / (Math.sqrt(nor[o] * nor[o] + nor[o + 1] * nor[o + 1] + nor[o + 2] * nor[o + 2]) || 1), al = 1 / (Math.sqrt(ax * ax + ay * ay + az * az) || 1);
      for (let k = 0; k < 3; k++) { nor[o + k] *= nl; dir[o + k] *= al; }
    }
    for (const k of ["position", "normal", "along"]) geo.getAttribute(k).needsUpdate = true;
  };
  const drop = () => { for (const w of worn) { w.geo.dispose(); w.ink.dispose(); (w.mesh.material as ShaderMaterial).dispose(); } for (const o of [...root.children]) { root.remove(o); o.traverse((c) => { if (c instanceof Mesh && !worn.some((w) => w.mesh === c)) c.geometry.dispose(); }); } worn = []; };

  return {
    flags(list) {
      drop();
      for (const flag of list) {
        const { cloth, sheet, at, turn = 0, above = 0.09, below = 6, ball = true } = flag, m = cloth.nx * fine + 1, n = cloth.ny * fine + 1, geo = new BufferGeometry(), uv = new Float32Array(m * n * 2), index = new Uint32Array((m - 1) * (n - 1) * 6);
        for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) uv.set([i / (m - 1), 1 - j / (n - 1)], (j * m + i) * 2);
        for (let j = 0, k = 0; j < n - 1; j++) for (let i = 0; i < m - 1; i++, k += 6) { const a = j * m + i; index.set([a, a + m, a + 1, a + 1, a + m, a + m + 1], k); }
        for (const name of ["position", "normal", "along"]) geo.setAttribute(name, new BufferAttribute(new Float32Array(m * n * 3), 3));
        geo.setAttribute("uv", new BufferAttribute(uv, 2)); geo.setIndex(new BufferAttribute(index, 1));
        const ink = new CanvasTexture(sheet); ink.colorSpace = NoColorSpace; ink.minFilter = LinearMipmapLinearFilter; ink.magFilter = LinearFilter; ink.anisotropy = gl.capabilities.getMaxAnisotropy();
        const mesh = new Mesh(geo, new ShaderMaterial({ vertexShader: CLOTH_VERT, fragmentShader: CLOTH_FRAG, side: DoubleSide, uniforms: { ...shared, uInk: { value: ink } } }));
        mesh.frustumCulled = false; mesh.position.set(...at);
        const mast = new Group(), high = cloth.h + above + below, x = at[0] - POLE.gap * Math.cos(turn), z = at[2] - POLE.gap * Math.sin(turn);
        const pole = new Mesh(new CylinderGeometry(POLE.r, POLE.r * 1.25, high, 64, 1), steel); pole.position.set(x, at[1] + cloth.h + above - high / 2, z);
        const cap = new Mesh(new CylinderGeometry(POLE.r * 1.7, POLE.r * 1.7, 0.02, 64), steel); cap.position.set(x, at[1] + cloth.h + above, z);
        mast.add(pole, cap);
        if (ball) { const b = new Mesh(new SphereGeometry(POLE.r * 2.6, 64, 48), brass); b.position.set(x, at[1] + cloth.h + above + POLE.r * 3, z); mast.add(b); }
        root.add(mast, mesh);
        worn.push({ flag, geo, mesh, ink, m, n, rows: new Float32Array(m * (cloth.ny + 1) * 3) });
      }
      worn.forEach(shape);
    },
    paint({ sky, wall: w, floor: f }) {
      gl.setClearColor(linear(sky), 1); (shared.uSky.value as Color).copy(linear(sky)); (shared.uFloor.value as Color).copy(linear(f?.color ?? sky)).multiplyScalar(f ? 1 : 0.6);
      wall.visible = !!w; floor.visible = !!f;
      for (const [mesh, c] of [[wall, w?.color], [floor, f?.color]] as const) if (c) { const u = (mesh.material as ShaderMaterial).uniforms; u.uTint.value = asIs(c); u.uDark.value = asIs("#" + linear(c).multiplyScalar(0.4).getHexString(SRGBColorSpace)); }
      if (w) wall.position.set(0, 0, w.z); if (f) floor.position.set(0, f.y, 0);
    },
    size(w, h, dpr = 1) { gl.setPixelRatio(dpr); gl.setSize(w, h, false); camera.aspect = w / h; },
    update() { worn.forEach(shape); },
    draw({ eye, look, fov, roll = 0, sun, reach = { at: look, r: 3 }, nudge = [0, 0] }) {
      camera.fov = fov; camera.position.set(...eye); camera.up.set(Math.sin(roll), Math.cos(roll), 0); camera.lookAt(...look);
      const size = gl.getDrawingBufferSize(new Vector2());
      camera.setViewOffset(size.width, size.height, nudge[0], nudge[1], size.width, size.height);
      camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      const s = new Vector3(...sun).normalize(), r = reach.r; (shared.uSun.value as Vector3).copy(s);
      lamp.left = lamp.bottom = -r; lamp.right = lamp.top = r; lamp.near = 0.1; lamp.far = r * 8; shared.uSpan.value = r * 8 - 0.1; lamp.position.set(...reach.at).addScaledVector(s, r * 4); lamp.up.set(0, 1, 0.01); lamp.lookAt(...reach.at); lamp.updateProjectionMatrix(); lamp.updateMatrixWorld();
      shared.uToSun.value = lamp.projectionMatrix.clone().multiply(lamp.matrixWorldInverse);
      const seen = [wall.visible, floor.visible]; wall.visible = floor.visible = false; scene.overrideMaterial = flat;
      const clear = gl.getClearColor(new Color()); gl.setClearColor(0xffffff, 1); gl.setRenderTarget(depth); gl.render(scene, lamp); gl.setRenderTarget(null); gl.setClearColor(clear, 1);
      scene.overrideMaterial = null; [wall.visible, floor.visible] = seen;
      gl.render(scene, camera);
    },
    spot(p) { const v = new Vector3(...p).project(camera); return [v.x / 2 + 0.5, 0.5 - v.y / 2]; },
    close() { drop(); depth.dispose(); steel.dispose(); brass.dispose(); flat.dispose(); sheetOf.dispose(); for (const o of [wall, floor]) (o.material as ShaderMaterial).dispose(); gl.dispose(); },
  };
}
