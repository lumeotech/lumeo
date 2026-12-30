"use client";

import {
  AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, Color, DirectionalLight, DynamicDrawUsage, HalfFloatType, InstancedBufferAttribute, InstancedMesh, LinearSRGBColorSpace, Mesh, MeshBasicMaterial, MeshPhysicalMaterial,
  NoBlending, NoToneMapping, OrthographicCamera, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, SRGBColorSpace, Vector3, WebGLRenderer, WebGLRenderTarget,
} from "three";
import { SHAPES, type Brick } from "@/lib/bricks";

/**
 * The table the set is built on: glossy molded plastic under one hard lamp and a ceiling of softboxes. A picture is the
 * mean of several passes, each with the camera a hair to the side, the lamp a hair to the side and a second, weak lamp
 * somewhere else in the sky, so edges are smooth, shadows are crisp and little light gets in between the bricks.
 * One stud is 1; x right, y up, z towards the viewer. The base plate's top is y = 0.
 */
export const COURSE = 1.2;
const STUD = { r: 0.3, h: 0.21 }, GAP = 0.012;
/** Where a brick is: its middle at the bottom, then a quaternion. Seven numbers a brick; x = NaN leaves it out. */
export type Poses = Float32Array;
export type View = { eye: [number, number, number]; at: [number, number, number]; fov: number; /** Lens radius, for a shallow focus on `at`. */ lens?: number; roll?: number };
export type Look = { floor: string; wall?: string | null; /** Where the floor meets the wall. */ back?: number };
export type Set3 = { plate: number; plateHex: string; bricks: Brick[]; hexes: string[] };
export type Stage = {
  show: (s: Set3, l: Look) => void;
  size: (w: number, h: number) => void;
  /** Shows `n` passes; `at(k)` gives pass k (0 to 1 through the exposure) its poses and its view. */
  draw: (n: number, at: (k: number) => { poses: Poses; view: View }, sharp?: [number, number, number]) => void;
  close: () => void;
};

/** The place of brick `b` in the finished set. */
export function home(b: Brick, plate: number, out: Poses, i: number) {
  out.set([b.x + b.w / 2 - plate / 2, b.z * COURSE, b.y + b.d / 2 - plate / 2, 0, 0, 0, 1], i * 7);
}

type Ring = { x: number; z: number; r: number; y: number; n: [number, number] };
/** Skins rounded rectangles stacked on each other; each ring brings its own slope, so an edge is either round or sharp. */
class Mold {
  pos: number[] = []; nor: number[] = []; idx: number[] = [];
  private ring({ x, z, r, y, n }: Ring, seg: number) {
    const first = this.pos.length / 3;
    for (let c = 0; c < 4; c++) for (let s = 0; s <= seg; s++) {
      const a = ((c + s / seg) * Math.PI) / 2, u = Math.cos(a), v = Math.sin(a), cx = (c === 0 || c === 3 ? 1 : -1) * (x - r), cz = (c < 2 ? 1 : -1) * (z - r);
      this.pos.push(cx + u * r, y, cz + v * r); this.nor.push(u * n[0], n[1], v * n[0]);
    }
    return first;
  }
  loft(rings: Ring[], seg: number, cap = false) {
    const m = 4 * (seg + 1), at = rings.map((r) => this.ring(r, seg));
    for (let k = 1; k < at.length; k++) for (let i = 0; i < m; i++) { const a = at[k - 1] + i, b = at[k - 1] + ((i + 1) % m), c = at[k] + i, d = at[k] + ((i + 1) % m); this.idx.push(a, c, b, b, c, d); }
    if (cap) { const last = at.at(-1)!; for (let i = 1; i < m - 1; i++) this.idx.push(last, last + i + 1, last + i); }
    return this;
  }
  /** Turned round the y axis at (cx, cz). */
  round(cx: number, cz: number, rings: [number, number, [number, number]][], seg: number, cap = false) {
    const from = this.pos.length;
    this.loft(rings.map(([r, y, n]) => ({ x: r, z: r, r, y, n })), Math.ceil(seg / 4), cap);
    for (let i = from; i < this.pos.length; i += 3) { this.pos[i] += cx; this.pos[i + 2] += cz; }
    return this;
  }
  done() {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(Float32Array.from(this.pos), 3)); g.setAttribute("normal", new BufferAttribute(Float32Array.from(this.nor), 3)); g.setIndex(this.idx);
    return g;
  }
}
const arc = (n: number, f: (c: number, s: number) => Ring): Ring[] => Array.from({ length: n + 1 }, (_, i) => f(Math.cos((i / n) * Math.PI / 2), Math.sin((i / n) * Math.PI / 2)));
/** One brick without its studs: rounded edges, thin walls, and the tubes inside. */
function brickOf(w: number, d: number, tall: number, bevel: number, fine: boolean) {
  const m = new Mold(), x = w / 2 - GAP, z = d / 2 - GAP, t = 0.18, e = fine ? 4 : 2, h = tall - 0.004;
  m.loft([{ x: x - t, z: z - t, r: 0.02, y: 0, n: [0, -1] }, { x: x - bevel / 2, z: z - bevel / 2, r: bevel, y: 0, n: [0, -1] }], e);
  m.loft([{ x: x - bevel / 2, z: z - bevel / 2, r: bevel, y: 0, n: [0.7, -0.7] }, { x, z, r: bevel, y: bevel / 2, n: [1, 0] }, ...arc(e, (c, s) => ({ x: x - bevel * (1 - c), z: z - bevel * (1 - c), r: Math.max(0.004, bevel * c), y: h - bevel * (1 - s), n: [c, s] }))], e, true);
  const flip = m.idx.length;
  m.loft([{ x: x - t, z: z - t, r: 0.02, y: h - t, n: [0, -1] }], 1, true);
  for (let i = flip; i < m.idx.length; i += 3) [m.idx[i + 1], m.idx[i + 2]] = [m.idx[i + 2], m.idx[i + 1]];
  m.loft([{ x: x - t, z: z - t, r: 0.02, y: h - t, n: [-1, 0] }, { x: x - t, z: z - t, r: 0.02, y: 0, n: [-1, 0] }], 1);
  if (tall > 0.5) for (let i = 1; i < Math.max(w, d); i++) {
    const r = Math.min(w, d) === 1 ? 0.16 : 0.405, a = i - Math.max(w, d) / 2, [cx, cz] = w >= d ? [a, 0] : [0, a];
    m.round(cx, cz, [[r, 0.02, [1, 0]], [r, h - t, [1, 0]]], 20);
    if (r > 0.2) m.round(cx, cz, [[0.3, h - t, [-1, 0]], [0.3, 0.02, [-1, 0]], [r, 0.02, [0, -1]]], 20);
  }
  return m.done();
}
function studOf(fine: boolean) {
  const { r, h } = STUD, b = 0.035, n = fine ? 5 : 2;
  return new Mold().round(0, 0, [[r + 0.02, 0, [0.7, 0.7]], [r, 0.02, [1, 0]], ...arc(n, (c, s) => ({ x: 0, z: 0, r: r - b * (1 - c), y: h - b * (1 - s), n: [c, s] })).map((a) => [a.r, a.y, a.n] as [number, number, [number, number]])], fine ? 40 : 20, true).done();
}

/**
 * Long tubes of light under the ceiling, mirrored exactly: the stripes slide over the studs and the table when the
 * camera moves, and their edges stay sharp, which the blurred copy of the room below cannot do.
 */
const TUBES = `
  vec3 ray = normalize(-vViewPosition), spot = transpose(mat3(viewMatrix)) * -vViewPosition + cameraPosition, up3 = transpose(mat3(viewMatrix)) * reflect(ray, normal);
  if (up3.y > .05) {
    vec2 hit = spot.xz + up3.xz / up3.y * (62. - spot.y);
    float across = hit.x * .92 + hit.y * .39, tubes = 0.;
    tubes += smoothstep(.5, 0., abs(across + 47.) - 7.) + smoothstep(.5, 0., abs(across + 33.) - 2.) + smoothstep(.5, 0., abs(across - 8.) - 5.) + smoothstep(.5, 0., abs(across - 58.) - 9.) + smoothstep(.5, 0., abs(across - 74.) - 2.);
    outgoingLight += tubes * uTube * (.04 + .9 * pow(1. - max(0., dot(-ray, normal)), 5.));
  }`;
/** The rest of the room the plastic mirrors: dark, with softboxes at the sides and a long strip behind the camera. */
function room() {
  const s = new Scene(), box = new BoxGeometry(), lamp = (x: number, y: number, z: number, w: number, h: number, d: number, v: number) => { const m = new Mesh(box, new MeshBasicMaterial({ color: new Color(v, v, v) })); m.position.set(x, y, z); m.scale.set(w, h, d); s.add(m); };
  const walls = new Mesh(box, new MeshBasicMaterial({ color: new Color(0.16, 0.165, 0.18), side: BackSide })); walls.scale.set(40, 24, 40); s.add(walls);
  lamp(0, 11.5, 6, 16, 0.2, 2.2, 3.4);
  lamp(-19.5, 3, 2, 0.2, 9, 5, 4.4); lamp(19.5, 4, -3, 0.2, 7, 2, 3); lamp(-4, 7, 19.5, 14, 2.2, 0.2, 3);
  return s;
}

const ADD = `uniform sampler2D tMap; uniform float uShare; varying vec2 vUv; void main() { gl_FragColor = vec4(min(texture2D(tMap, vUv).rgb, vec3(6.)) * uShare, 1.); }`;
/* The shoulder bends the strongest channel and takes the others with it, so yellow stays yellow; only the lamps go white. */
const LAST = `uniform sampler2D tMap; varying vec2 vUv; void main() { vec3 c = max(texture2D(tMap, vUv).rgb, 0.); float m = max(c.r, max(c.g, c.b)), k = m > .72 ? .72 + .28 * (1. - exp(-(m - .72) / .28)) : m; c = mix(vec3(k), c * k / max(m, 1e-4), 1. / (1. + .5 * max(m - 2., 0.))); gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)), 1.); }`;
const FLAT = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

/** `fine`: rounder edges and studs, for pictures from close by. */
export function openStage(canvas: HTMLCanvasElement, fine = false): Stage {
  const gl = new WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
  gl.outputColorSpace = LinearSRGBColorSpace; gl.toneMapping = NoToneMapping; gl.shadowMap.enabled = true; gl.shadowMap.type = PCFShadowMap;
  const scene = new Scene(), pm = new PMREMGenerator(gl), env = pm.fromScene(room(), 0).texture, camera = new PerspectiveCamera(30, 1, 0.5, 400);
  scene.environment = env; scene.environmentIntensity = 0.62;
  const key = new DirectionalLight("#ffffff", 2.35), sky = new DirectionalLight("#ffffff", 1.35), map = Math.min(fine ? 4096 : 2048, gl.capabilities.maxTextureSize);
  for (const [l, m] of [[key, map], [sky, map / 2]] as const) { l.castShadow = true; l.shadow.mapSize.set(m, m); l.shadow.bias = -0.0004; l.shadow.normalBias = 0.02; scene.add(l, l.target); }

  const plastic = { roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.03 }, abs = new MeshPhysicalMaterial(plastic), slab = new MeshPhysicalMaterial(plastic), ground = new MeshPhysicalMaterial({ roughness: 0.4, envMapIntensity: 0.6 }), upright = new MeshPhysicalMaterial({ roughness: 0.6, envMapIntensity: 0.5 });
  // Light goes a little way into the plastic and comes back in its own color, so a side in the shade stays full.
  for (const [m, tube] of [[abs, 3.8], [slab, 2.2], [ground, 3.6]] as const) m.onBeforeCompile = (s) => {
    s.uniforms.uTube = { value: tube };
    s.fragmentShader = s.fragmentShader.replace("void main() {", "uniform float uTube;\nvoid main() {").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += pow(diffuseColor.rgb, vec3(1.4)) * .2;").replace("#include <opaque_fragment>", `${TUBES}\n#include <opaque_fragment>`);
  };
  const shapes = SHAPES.map(([a, b]) => brickOf(b, a, COURSE, 0.045, fine)), stud = studOf(fine), plane = new PlaneGeometry(600, 600), floor = new Mesh(plane, ground), wall = new Mesh(plane, upright);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = wall.receiveShadow = true; floor.position.y = -0.4;
  scene.add(floor, wall);
  let now: Set3 | null = null, bodies: InstancedMesh[] = [], studs: InstancedMesh | null = null, base: Mesh | null = null, kind: Int32Array = new Int32Array(0), slot: Int32Array = new Int32Array(0), tone: Float32Array = new Float32Array(0), w = 1, h = 1;

  const target = (samples: number) => new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples }), one = target(4), sum = target(0), flat = new OrthographicCamera(), quad = new PlaneGeometry(2, 2);
  const add = new ShaderMaterial({ vertexShader: FLAT, fragmentShader: ADD, uniforms: { tMap: { value: one.texture }, uShare: { value: 1 } }, blending: AdditiveBlending, depthTest: false, depthWrite: false }), last = new ShaderMaterial({ vertexShader: FLAT, fragmentShader: LAST, uniforms: { tMap: { value: sum.texture } }, blending: NoBlending, depthTest: false });
  add.premultipliedAlpha = true; add.transparent = true;
  const sheet = new Mesh(quad, add), page = new Scene(); page.add(sheet); sheet.frustumCulled = false;

  const drop = () => { for (const m of [...bodies, studs]) if (m) { scene.remove(m); m.dispose(); } if (base) { scene.remove(base); base.geometry.dispose(); } bodies = []; studs = base = null; };
  const linear = (hex: string) => new Color().setStyle(hex, SRGBColorSpace);
  const many = (g: BufferGeometry, n: number, mat = abs) => { const m = new InstancedMesh(g, mat, Math.max(1, n)); m.instanceMatrix.setUsage(DynamicDrawUsage); m.instanceColor = new InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3), 3); m.instanceColor.setUsage(DynamicDrawUsage); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m; };
  /** A turn, a place and maybe a shift along the brick's own axes, as a matrix. */
  const put = (m: ArrayLike<number> & { [i: number]: number }, o: number, p: Poses, i: number, dx: number, dy: number, dz: number, turned: boolean) => {
    const j = i * 7, x = p[j], y = p[j + 1], z = p[j + 2], a = p[j + 3], b = p[j + 4], c = p[j + 5], d = p[j + 6], xx = 1 - 2 * (b * b + c * c), xy = 2 * (a * b + c * d), xz = 2 * (a * c - b * d), yx = 2 * (a * b - c * d), yy = 1 - 2 * (a * a + c * c), yz = 2 * (b * c + a * d), zx = 2 * (a * c + b * d), zy = 2 * (b * c - a * d), zz = 1 - 2 * (a * a + b * b);
    m[o] = turned ? zx : xx; m[o + 1] = turned ? zy : xy; m[o + 2] = turned ? zz : xz; m[o + 3] = 0; m[o + 4] = yx; m[o + 5] = yy; m[o + 6] = yz; m[o + 7] = 0; m[o + 8] = turned ? -xx : zx; m[o + 9] = turned ? -xy : zy; m[o + 10] = turned ? -xz : zz; m[o + 11] = 0;
    m[o + 12] = x + xx * dx + yx * dy + zx * dz; m[o + 13] = y + xy * dx + yy * dy + zy * dz; m[o + 14] = z + xz * dx + yz * dy + zz * dz; m[o + 15] = 1;
  };
  const place = (poses: Poses) => {
    if (!now || !studs) return;
    const { bricks, plate } = now, n = bricks.length, count = shapes.map(() => 0), sm = studs.instanceMatrix.array, sc = studs.instanceColor!.array;
    let k = 0;
    const plateStuds = plate * plate, half = plate / 2;
    // Studs that a brick in its place covers are not drawn.
    const hidden = new Uint8Array(plateStuds * 8);
    for (let i = 0; i < n; i++) { const b = bricks[i], y = poses[i * 7 + 1]; if (Math.abs(y - b.z * COURSE) < 0.02 && Math.abs(poses[i * 7] - (b.x + b.w / 2 - half)) < 0.01 && poses[i * 7 + 6] > 0.9999) for (let q = b.y; q < b.y + b.d; q++) for (let p = b.x; p < b.x + b.w; p++) hidden[b.z * plateStuds + q * plate + p] = 1; }
    const up = new Float32Array([0, 0, 0, 0, 0, 0, 1]), pc = linear(now.plateHex);
    for (let i = 0; i < plateStuds; i++) if (!hidden[i]) { put(sm, k * 16, up, 0, (i % plate) + 0.5 - half, 0, Math.floor(i / plate) + 0.5 - half, false); pc.toArray(sc, k * 3); k++; }
    for (let i = 0; i < n; i++) {
      if (Number.isNaN(poses[i * 7])) continue;
      const b = bricks[i], s = kind[i], at = count[s]++, body = bodies[s];
      put(body.instanceMatrix.array, at * 16, poses, i, 0, 0, 0, b.d > b.w);
      for (let c = 0; c < 3; c++) body.instanceColor!.array[at * 3 + c] = tone[i * 3 + c];
      const settled = hidden[b.z * plateStuds + b.y * plate + b.x] === 1;
      for (let q = 0; q < b.d; q++) for (let p = 0; p < b.w; p++) {
        if (settled && hidden[(b.z + 1) * plateStuds + (b.y + q) * plate + b.x + p]) continue;
        put(sm, k * 16, poses, i, p + 0.5 - b.w / 2, COURSE - 0.004, q + 0.5 - b.d / 2, false);
        for (let c = 0; c < 3; c++) sc[k * 3 + c] = tone[i * 3 + c];
        k++;
      }
    }
    bodies.forEach((m, s) => { m.count = count[s]; m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = true; });
    studs.count = k; studs.instanceMatrix.needsUpdate = studs.instanceColor!.needsUpdate = true;
  };

  return {
    show(s, look) {
      if (now !== s) {
        drop(); now = s;
        kind = Int32Array.from(s.bricks, (b) => SHAPES.findIndex(([p, q]) => p === Math.min(b.w, b.d) && q === Math.max(b.w, b.d))); slot = new Int32Array(SHAPES.length);
        kind.forEach((k) => slot[k]++);
        const tones = s.hexes.map(linear); tone = new Float32Array(s.bricks.length * 3);
        s.bricks.forEach((b, i) => tones[b.color].toArray(tone, i * 3));
        bodies = shapes.map((g, i) => many(g, slot[i]));
        studs = many(stud, s.plate * s.plate + s.bricks.reduce((n, b) => n + b.w * b.d, 0));
        slab.color.copy(linear(s.plateHex));
        base = new Mesh(brickOf(s.plate, s.plate, 0.4, 0.06, fine).translate(0, -0.396, 0), slab); base.castShadow = base.receiveShadow = true; scene.add(base);
      }
      ground.color.copy(linear(look.floor)); wall.visible = !!look.wall; wall.position.z = look.back ?? -60;
      if (look.wall) upright.color.copy(linear(look.wall));
      scene.background = linear(look.floor);
    },
    size(a, b) { w = a; h = b; gl.setPixelRatio(1); gl.setSize(a, b, false); one.setSize(a, b); sum.setSize(a, b); },
    draw(n, at, sharp) {
      if (!now) return;
      const [cx, cz, r] = sharp ?? [0, 0, now.plate * 0.95], v = new Vector3(), side = new Vector3(), up = new Vector3();
      gl.setRenderTarget(sum); gl.setClearColor(0x000000, 1); gl.clear();
      let had: Poses | null = null;
      for (let i = 0; i < n; i++) {
        const u = (k: number) => (0.5 + (i + 1) * k) % 1, { poses, view } = at(n > 1 ? i / n : 0);
        if (poses !== had) place(poses);
        had = poses;
        // The lamp is a disc; the weak one wanders over the sky, most of the time high up.
        const a = u(0.7548776662) * Math.PI * 2, q = Math.sqrt(u(0.569840291)) * 0.022, az = u(0.6180339887) * Math.PI * 2, el = Math.asin(Math.sqrt(0.06 + 0.94 * u(0.3819660113)));
        const from: [DirectionalLight, number, number, number, number][] = [[key, -0.5 + q * Math.cos(a), 1.12, 0.36 + q * Math.sin(a), r], [sky, Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el), r]];
        for (const [l, x, y, z, R] of from) {
          l.target.position.set(cx, 0, cz); v.set(x, y, z).normalize().multiplyScalar(R * 4 + 10); l.position.copy(v).add(l.target.position); l.target.updateMatrixWorld();
          const c = l.shadow.camera; c.left = c.bottom = -R; c.right = c.top = R; c.near = 1; c.far = R * 8 + 20; c.updateProjectionMatrix();
        }
        camera.fov = view.fov; camera.aspect = w / h; v.set(...view.at); camera.position.set(...view.eye); camera.up.set(Math.sin(view.roll ?? 0), Math.cos(view.roll ?? 0), 0);
        const lens = view.lens ?? 0;
        if (lens) { camera.lookAt(v); side.setFromMatrixColumn(camera.matrixWorld, 0); camera.updateMatrixWorld(); side.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1); const t = u(0.4142135624) * Math.PI * 2, m = lens * Math.sqrt(u(0.7320508076)); camera.position.addScaledVector(side, m * Math.cos(t)).addScaledVector(up, m * Math.sin(t)); }
        camera.lookAt(v);
        if (n > 1) camera.setViewOffset(w, h, u(0.7548776662) - 0.5, u(0.569840291) - 0.5, w, h); else camera.clearViewOffset();
        camera.near = Math.max(0.2, camera.position.distanceTo(v) * 0.08); camera.far = 700; camera.updateProjectionMatrix();
        gl.setRenderTarget(one); gl.render(scene, camera);
        sheet.material = add; add.uniforms.uShare.value = 1 / n; gl.autoClear = false; gl.setRenderTarget(sum); gl.render(page, flat); gl.autoClear = true;
      }
      sheet.material = last; gl.setRenderTarget(null); gl.render(page, flat);
    },
    close() { drop(); for (const g of [...shapes, stud, plane, quad]) g.dispose(); for (const m of [abs, slab, ground, upright, add, last]) m.dispose(); one.dispose(); sum.dispose(); key.dispose(); sky.dispose(); env.dispose(); pm.dispose(); gl.dispose(); },
  };
}
