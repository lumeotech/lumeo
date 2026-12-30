"use client";

import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, Color, CubeUVReflectionMapping, CylinderGeometry, DirectionalLight, FloatType, Group, HalfFloatType, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, NoBlending, NoToneMapping,
  OrthographicCamera, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Quaternion, RingGeometry, Scene, ShaderMaterial, ShapeUtils, SphereGeometry, SRGBColorSpace, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget, type Material, type Object3D,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BALL, BOX, CHUTE, FINGER, fingerPoint, RAIL, THICK, type LogoToy, type Machine } from "@/lib/claw";
import { area, type Loop } from "@/lib/morph";
import { bulbsAt, castsOf, inkOn } from "./flat";

/**
 * The machine, drawn: a lacquered cabinet with clear panes, plastic toys, a chrome claw. One picture is the mean of a few,
 * each lit from another spot of the lamp above and of the room, which gives soft shadows between the toys where a single
 * light gives a hard one. Centimeters, as in lib/claw.
 */
export type Dress = { /** The cabinet, the edges of the window and the pins, the wall behind the toys, the room. */ body: string; trim: string; wall: string; room: string; tile?: string; /** What the toys are cast in; logo toys take turns. */ shells: string[]; /** The color of a logo on a shell it would not show on. */ light: string; ink: string };
export type Paint = (x: CanvasRenderingContext2D, w: number, h: number) => void;
export type View = { eye: [number, number, number]; at: [number, number, number]; fov: number; up?: [number, number, number]; /** Half the width of the lens and what it is sharp at, for a shallow picture. */ lens?: number; sharp?: number; /** The shadow only has to cover the box, or the whole machine. */ near?: boolean };
/** Where everything is at one moment: enough to draw it again. */
export type Pose = { p: Float64Array; q: Float64Array; out: Uint8Array; claw: { x: number; z: number; p: ArrayLike<number>; a: ArrayLike<number> } };
export const poseOf = (m: Machine): Pose => ({ p: m.p.slice(), q: m.q.slice(), out: m.out.slice(), claw: { x: m.claw.x, z: m.claw.z, p: m.claw.p.slice(), a: m.claw.a.slice() } });

const HIGH = { head: 17, base: 62 }, PANE = BOX.z + 0.5;
const c01 = (v: number) => Math.min(1, Math.max(0, v));

/** One half of a cast toy: its flat face, rounded over to the seam. The loops are the core's outline; `lift` raises it. */
function castHalf(loops: Loop[], r: number, lift: number, rings: number, end = Math.PI / 2): BufferGeometry {
  const big = loops.filter((l) => area(l) > 0), holes = loops.filter((l) => area(l) <= 0), pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const inside = ([x, y]: readonly [number, number], l: Loop) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i][1] > y !== l[j][1] > y && x < ((l[j][0] - l[i][0]) * (y - l[i][1])) / (l[j][1] - l[i][1]) + l[i][0]) c = !c; return c; };
  for (const l of big) {
    const own = holes.filter((h) => inside(h[0], l)), all = [l, ...own].flat(), from = pos.length / 3;
    for (const [x, y] of all) { pos.push(x, y, lift + r); nor.push(0, 0, 1); }
    for (const t of ShapeUtils.triangulateShape(l.map(([x, y]) => new Vector2(x, y)), own.map((h) => h.map(([x, y]) => new Vector2(x, y))))) idx.push(from + t[0], from + t[1], from + t[2]);
  }
  for (const l of loops) {
    const n = l.length, from = pos.length / 3;
    for (let s = 0; s <= rings; s++) {
      const a = (s / rings) * end, si = Math.sin(a), co = Math.cos(a);
      for (let i = 0; i < n; i++) { const p = l[(i + n - 2) % n], q = l[(i + 2) % n], dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy) || 1, nx = dy / d, ny = -dx / d; pos.push(l[i][0] + nx * r * si, l[i][1] + ny * r * si, lift + r * co); nor.push(nx * si, ny * si, co); }
    }
    for (let s = 0; s < rings; s++) for (let i = 0; i < n; i++) { const a = from + s * n + i, b = from + s * n + ((i + 1) % n); idx.push(a, a + n, b, b, a + n, b + n); }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3)); g.setIndex(idx);
  return g;
}

/** White in every point: the plastic takes the color of its points, so that one program does for all of it. */
function white<G extends BufferGeometry>(g: G): G { if (!g.attributes.color) g.setAttribute("color", new BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return g; }

/** Everything of one kind in a group as a single shape, with the color of each part in its points: one thing to draw in place of many. */
function bake(of: Object3D, pick: (o: Mesh) => boolean): BufferGeometry | null {
  const parts: BufferGeometry[] = []; of.updateMatrixWorld(true);
  of.traverse((o) => {
    if (!(o instanceof Mesh) || !pick(o)) return;
    const g = (o.geometry as BufferGeometry).clone(), n = g.attributes.position.count, c = (o.material as MeshPhysicalMaterial).color, i = g.index!.array;
    for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal") g.deleteAttribute(k);
    g.applyMatrix4(o.matrixWorld);
    // A mirrored part has its triangles the wrong way round.
    if (o.matrixWorld.determinant() < 0) for (let t = 0; t < i.length; t += 3) { const v = i[t]; i[t] = i[t + 1]; i[t + 1] = v; }
    g.setAttribute("color", new BufferAttribute(new Float32Array(n * 3).map((_, k) => (k % 3 ? (k % 3 > 1 ? c.b : c.g) : c.r)), 3)); parts.push(g);
  });
  const all = parts.length ? mergeGeometries(parts) : null; for (const g of parts) g.dispose(); return all;
}

export type Stage = ReturnType<typeof openStage>;
export function openStage(canvas: HTMLCanvasElement, fine = false) {
  const renderer = new WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
  renderer.outputColorSpace = SRGBColorSpace; renderer.toneMapping = NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap; renderer.autoClear = true;
  const scene = new Scene(), camera = new PerspectiveCamera(30, 1, 0.5, 1500), pmrem = new PMREMGenerator(renderer);
  let made: { dispose: () => void }[] = [], env: WebGLRenderTarget | null = null;
  const keep = <T extends { dispose: () => void }>(x: T): T => { made.push(x); return x; };

  // Two lamps that wander: the light box above the toys, and any part of the room.
  const map = fine ? 4096 : 1024, lamps = [new DirectionalLight("#ffffff", 1), new DirectionalLight("#ffffff", 1)];
  for (const l of lamps) { l.castShadow = true; l.shadow.mapSize.set(map, map); l.shadow.normalBias = 0.05; l.shadow.bias = -0.0006; l.shadow.radius = fine ? 1.4 : 2; l.shadow.camera.near = 10; l.shadow.camera.far = 520; scene.add(l, l.target); }

  // A program takes the graphics driver a third of a second, so there are three for all that shines: plastic, printed plastic and clear plastic. Whatever would ask for another is the same in all of a kind: both sides drawn, colored points, some lacquer.
  const plastic = (color: string, more: object = {}) => {
    const m = keep(new MeshPhysicalMaterial({ color, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.025, envMapIntensity: 1, side: 2, vertexColors: true, ...more }));
    // The mirrored room is only for the shine; what lights the plastic are the lamps, which cast shadows.
    m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <lights_fragment_maps>", "#include <lights_fragment_maps>\n#if defined( RE_IndirectDiffuse )\n iblIrradiance *= .16;\n#endif"); };
    return m;
  };
  /** `glow`: how much a lamp behind it lights the print. */
  const printed = (map: CanvasTexture, glow: number, more: object = {}) => plastic("#ffffff", { map, emissive: new Color("#ffffff"), emissiveMap: map, emissiveIntensity: glow, ...more });
  /** Only what it mirrors is added to what is behind it, and `rim` at its edge, where you look along it. */
  const clearOf = (color: string, rim: number, more: object) => {
    const m = keep(new MeshPhysicalMaterial({ color, emissive: new Color(rim, rim, rim), transparent: true, blending: AdditiveBlending, clearcoat: 1, clearcoatRoughness: 0, depthWrite: false, ...more }));
    m.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace("vec3 totalEmissiveRadiance = emissive;", "vec3 totalEmissiveRadiance = vec3(0.);").replace("#include <opaque_fragment>", "outgoingLight += emissive * pow(1. - abs(dot(normal, normalize(vViewPosition))), 3.);\n#include <opaque_fragment>"); };
    return m;
  };
  const world = new Group(), toys: { all: Group; /** Shut, it is one piece; open, two halves. */ shut: Group; halves: [Group, Group] }[] = [], bulbs: Mesh[] = [], fingers: Group[] = [], claw = new Group(), carriage = new Group(), bridge = new Group();
  scene.add(world);
  let cable: Mesh | null = null, paper: Mesh | null = null, opened = -1, ring: Group | null = null, beam: Mesh | null = null, disc: Mesh | null = null, bulbOn: Material | null = null, bulbOff: Material | null = null, dress: Dress | null = null;
  const put = (g: BufferGeometry, m: Material | Material[], to: Object3D = world, shadow = true) => { const o = new Mesh(keep(white(g)), m); o.castShadow = shadow; o.receiveShadow = true; to.add(o); return o; };
  const sheet = (w: number, h: number, draw: Paint) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")!, w, h); const t = keep(new CanvasTexture(c)); t.colorSpace = SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t; };

  /** The room the plastic and the chrome mirror: a white light box, two tall windows, dark gaps, and the toys' colors from below. */
  function room(d: Dress) {
    const r = new Scene(), lit = (v: number) => new MeshBasicMaterial({ color: new Color(v, v, v) }), box = (w: number, h: number, z: number, x: number, y: number, at: number, m: Material) => { const o = new Mesh(new BoxGeometry(w, h, z), m); o.position.set(x, y, at); r.add(o); };
    r.background = new Color(d.room).lerp(new Color("#ffffff"), 0.35).multiplyScalar(0.62);
    box(46, 1, 70, -26, 90, 10, lit(6.5)); box(14, 1, 70, 32, 90, 10, lit(5)); box(400, 1, 400, 0, 110, 0, lit(0.25));
    for (const [x, w] of [[-120, 38], [-66, 12], [104, 26]]) box(w, 120, 2, x, 40, 150, lit(3.6));
    box(2, 90, 60, -150, 40, 10, lit(3)); box(2, 90, 24, 150, 40, 30, lit(3)); box(320, 14, 2, 0, -24, 150, lit(0.05)); box(2, 16, 300, -150, -22, 0, lit(0.05)); box(2, 16, 300, 150, -22, 0, lit(0.05));
    box(260, 120, 2, 0, 30, -120, new MeshBasicMaterial({ color: new Color(d.wall) }));
    for (let i = 0; i < 60; i++) { const a = i * 2.39996, q = 14 + 11 * Math.sqrt(i), o = new Mesh(new SphereGeometry(11, 20, 14), new MeshBasicMaterial({ color: new Color(d.shells[i % d.shells.length]).multiplyScalar(0.75) })); o.position.set(Math.cos(a) * q, -52 + (i % 3) * 4, Math.sin(a) * q); r.add(o); }
    env?.dispose(); env = pmrem.fromScene(r, 0.012, 0.5, 1000, { size: 512 }); scene.environment = env.texture;
    r.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as Material).dispose(); } });
  }

  function drop() { world.clear(); if (paper) scene.remove(paper); paper = null; for (const m of made) m.dispose(); made = []; toys.length = bulbs.length = fingers.length = 0; for (const g of [claw, carriage, bridge]) g.clear(); }

  // ---- the sum of the passes
  const flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new Mesh(new PlaneGeometry(2, 2)), post = new Scene(), VERT = "varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }";
  const addMat = new ShaderMaterial({ vertexShader: VERT, fragmentShader: "varying vec2 v; uniform sampler2D t; uniform float k; void main() { gl_FragColor = vec4(min(texture2D(t, v).rgb, vec3(4.)) * k, 1.); }", uniforms: { t: { value: null }, k: { value: 1 } }, blending: AdditiveBlending, depthTest: false, depthWrite: false });
  const endMat = new ShaderMaterial({ vertexShader: VERT, fragmentShader: "varying vec2 v; uniform sampler2D t; void main() { vec3 c = texture2D(t, v).rgb; c = mix(c, 1. - .2 * exp(-(c - .8) / .2), step(.8, c)); gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(max(c, 1e-6), vec3(1. / 2.4)) - .055, step(.0031308, c)), 1.); }", uniforms: { t: { value: null } }, blending: NoBlending, depthTest: false, depthWrite: false });
  quad.frustumCulled = false; post.add(quad);
  let one = new WebGLRenderTarget(4, 4), sum = new WebGLRenderTarget(4, 4), W = 4, HH = 4;
  const UP = new Vector3(0, 1, 0), v3 = new Vector3(), side = new Vector3(), upv = new Vector3(), dir = new Vector3(), quat = new Quaternion();
  /** Even over a square, however many are taken. */
  const spread = (i: number, a: number, b: number): [number, number] => [(0.5 + i * a) % 1, (0.5 + i * b) % 1];

  function pose(s: Pose) {
    toys.forEach((t, i) => { t.all.visible = !s.out[i]; t.all.position.set(s.p[i * 3], s.p[i * 3 + 1], s.p[i * 3 + 2]); t.all.quaternion.set(s.q[i * 4], s.q[i * 4 + 1], s.q[i * 4 + 2], s.q[i * 4 + 3]); });
    const c = s.claw; carriage.position.set(c.x, RAIL.y, c.z); bridge.position.set(0, RAIL.y, c.z); claw.position.set(c.p[0], c.p[1], c.p[2]);
    fingers.forEach((f, k) => { f.rotation.z = c.a[k]; });
    if (cable) { v3.set(c.p[0] - c.x, c.p[1] - RAIL.y + 1, c.p[2] - c.z); const l = v3.length(); cable.scale.y = l; cable.position.set(c.x, RAIL.y, c.z).addScaledVector(v3, 0.5); cable.quaternion.copy(quat.setFromUnitVectors(upv.set(0, -1, 0), v3.divideScalar(l))); }
  }

  /** What the room's blurred reflection is made with: three only makes these once it draws, so a stand-in for the renderer takes them down. */
  function blurs(): Material[] {
    const got = new Set<Material>(), none = () => null, mute = { autoClear: true, toneMapping: NoToneMapping, xr: { enabled: false }, state: { buffers: { depth: { getReversed: () => false } } }, getRenderTarget: none, getActiveCubeFace: none, getActiveMipmapLevel: none, getClearColor: none, setRenderTarget: none, clearDepth: none, render: (o: Object3D) => o.traverse((v) => { if (v instanceof Mesh) got.add(v.material as Material); }) };
    try { new PMREMGenerator(mute as unknown as WebGLRenderer).fromScene(new Scene().add(new Mesh(new BufferGeometry(), new MeshBasicMaterial())), 0.012, 0.5, 1000, { size: 512 }); } catch { /* Then the first picture takes a second longer. */ }
    return [...got];
  }
  /** Has the driver build every program there is, all at the same time and beside the page; made one by one as things are drawn, they stop it for five seconds. */
  async function prepare() {
    const dot = document.createElement("canvas"); dot.width = dot.height = 1; const tex = new CanvasTexture(dot), like = new WebGLRenderTarget(3 * 512, 4 * 512).texture, body = white(new PlaneGeometry()), kinds = new Group(), marks = new Group(), before = made; made = [];
    like.mapping = CubeUVReflectionMapping; scene.environment ??= like;
    for (const m of [plastic("#ffffff"), printed(tex, 0), clearOf("#000000", 0, {}), new MeshBasicMaterial(), new MeshBasicMaterial({ side: 2 }), new MeshBasicMaterial({ transparent: true })]) kinds.add(new Mesh(body, m));
    for (const m of blurs()) marks.add(new Mesh(body, m));
    made = before; renderer.setRenderTarget(one); const all = [renderer.compileAsync(marks, camera), renderer.compileAsync(kinds, camera, scene)]; renderer.setRenderTarget(null);
    // A driver that never says so is not waited for: the picture then comes with a stop, but it comes.
    await Promise.race([Promise.all(all), new Promise((ok) => setTimeout(ok, 6000))]); if (scene.environment === like) scene.environment = null;
    // They stay: a program goes with the last material that uses it.
  }
  const prepared = prepare();

  const stage = {
    /** All programs are there: before that, `show` and `draw` stop the page until they are. */ prepared,
    scene, world, toys, put, plastic, sheet, pose, poseOf,
    /** Builds the machine around a full heap. `wall`, `panel` and `head` paint the wall behind the toys, the front below the window and the sign above it. */
    show(m: Machine, logo: LogoToy, d: Dress, art: { wall?: Paint; panel?: Paint; head?: Paint; /** The front without the door, for a picture of the name. */ plain?: boolean }) {
      drop(); dress = d; room(d); scene.background = new Color(d.room);
      const px = fine ? 80 : 36, body = plastic(d.body, { roughness: 0.4, clearcoatRoughness: 0.14 }), trim = plastic(d.trim), chrome = plastic("#EEF1F5", { metalness: 1, roughness: 0.07, envMapIntensity: 1.15, clearcoat: 1e-5 });
      const clear = clearOf("#000000", 0, { roughness: 0.08, envMapIntensity: 0.9, clearcoat: 0.6 }), X = BOX.x + 2.6, Z = BOX.z + 2.6;
      /** Painted panels have lamps behind them. */
      const lit = (map: CanvasTexture, glow: number) => printed(map, glow, { roughness: 0.5, clearcoat: 0.5, clearcoatRoughness: 0.14 });
      const rounded = (w: number, h: number, z: number, r: number) => new RoundedBoxGeometry(w, h, z, 6, r);

      // The toys. A half is the shell with the logo on its face; two halves meet at the seam.
      const seam = Math.PI / 2 - 0.035, shell = keep(white(castHalf(logo.core, THICK, 0, fine ? 16 : 7, seam))), lining = keep(castHalf(logo.core, THICK * 0.985, 0, 2)), dark = keep(new MeshBasicMaterial({ color: new Color(d.ink).multiplyScalar(0.5), side: 2 })), inks = logo.inks.map((v) => ({ color: v.color, g: keep(white(castHalf(v.loops, 0.13, THICK, 3))) })), cast = new Map<string, Material>();
      const mat = (c: string) => { let v = cast.get(c); if (!v) cast.set(c, (v = plastic(c))); return v; };
      const dome = keep(new SphereGeometry(BALL, fine ? 64 : 36, fine ? 32 : 18, 0, Math.PI * 2, 0, Math.PI / 2)), bowl = keep(white(new SphereGeometry(BALL, fine ? 64 : 36, fine ? 32 : 18, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2))), belt = keep(white(new CylinderGeometry(BALL + 0.09, BALL + 0.09, 0.8, fine ? 72 : 40)));
      const pane = clearOf("#0b0b0d", 0.6, { roughness: 0.03, envMapIntensity: 2.2 });
      const mini = 0.62, many = plastic("#ffffff"), baked = new Map<string, [BufferGeometry | null, BufferGeometry | null]>();
      const casts = castsOf(m, d);
      for (let i = 0; i < m.n; i++) {
        const all = new Group(), halves: [Group, Group] = [new Group(), new Group()], { color, small: other } = casts[i];
        const half = (to: Group, c: string, flip: boolean) => {
          const s = new Mesh(shell, mat(c)); s.castShadow = s.receiveShadow = true; to.add(s, new Mesh(lining, dark));
          for (const v of inks) { const o = new Mesh(v.g, mat(inkOn(v.color, c, d))); o.receiveShadow = true; to.add(o); }
          // The back is the front in a mirror, so that the two edges meet for a logo that is not symmetric.
          if (flip) to.scale.z = -1;
        };
        if (!m.kind[i]) { half(halves[0], color, false); half(halves[1], color, true); all.add(...halves); }
        else {
          const top = new Mesh(dome, pane), low = new Mesh(bowl, mat(color)), ring = new Mesh(belt, mat(color)), small = new Group(); top.renderOrder = 4; low.castShadow = low.receiveShadow = ring.castShadow = ring.receiveShadow = true;
          // Its shadow is the whole ball's, though half of it is clear.
          half(small, other, false); const back = new Group(); half(back, other, true); small.add(back); small.scale.setScalar(mini * (BALL / Math.max(4.6, logo.shape.wide))); small.rotation.set(-0.3, 0.2, 0.15); small.position.y = 0.6;
          halves[0].add(top); halves[1].add(low, ring, small); all.add(...halves);
        }
        const key = `${m.kind[i]} ${color} ${m.kind[i] ? other : ""}`, own = baked.get(key) ?? [bake(all, (o) => o.material !== pane && o.material !== dark), bake(all, (o) => o.material === dark)] as [BufferGeometry | null, BufferGeometry | null], shut = new Group();
        if (!baked.has(key)) { baked.set(key, own); for (const g of own) if (g) keep(g); }
        if (own[0]) { const o = new Mesh(own[0], many); o.castShadow = o.receiveShadow = true; shut.add(o); } if (own[1]) shut.add(new Mesh(own[1], dark));
        if (m.kind[i]) { const o = new Mesh(dome, pane); o.renderOrder = 4; shut.add(o); }
        for (const h of halves) h.visible = false; all.add(shut); world.add(all); toys.push({ all, shut, halves });
      }

      // The box: floor, back wall, panes, the chute.
      const inner = plastic(d.wall, { roughness: 0.5 });
      put(new BoxGeometry(BOX.x - CHUTE.x + 0.01, 1, BOX.z * 2).translate((BOX.x + CHUTE.x) / 2, -0.5, 0), inner, world, false); put(new BoxGeometry(CHUTE.x + BOX.x, 1, CHUTE.z + BOX.z).translate((CHUTE.x - BOX.x) / 2, -0.5, (CHUTE.z - BOX.z) / 2), inner, world, false);
      // The bottom of the chute is out of the light.
      put(new PlaneGeometry(CHUTE.x + BOX.x + 1, BOX.z - CHUTE.z + 1).rotateX(-Math.PI / 2).translate((CHUTE.x - BOX.x) / 2, -0.4, (BOX.z + CHUTE.z) / 2), keep(new MeshBasicMaterial({ color: new Color(d.ink).multiplyScalar(0.7) })), world, false);
      const art0 = art.wall ?? ((x, w, h) => { x.fillStyle = d.wall; x.fillRect(0, 0, w, h); });
      put(new PlaneGeometry(BOX.x * 2 + 2, BOX.h).translate(0, BOX.h / 2, -BOX.z - 0.1), lit(sheet(Math.round((BOX.x * 2 + 2) * px), BOX.h * px, art0), 0.34), world, false);
      for (const [w, h, z, x, y, at] of [[0.5, BOX.h, BOX.z * 2, -BOX.x - 0.5, BOX.h / 2, 0], [0.5, BOX.h, BOX.z * 2, BOX.x + 0.5, BOX.h / 2, 0], [BOX.x * 2, BOX.h, 0.4, 0, BOX.h / 2, PANE]]) { const o = put(new BoxGeometry(w, h, z), clear, world, false); o.position.set(x, y, at); o.renderOrder = 8; o.receiveShadow = false; }
      const guide = pane, T = CHUTE.thick;
      for (const [w, z, x, at] of [[T, BOX.z - CHUTE.z, CHUTE.x, (BOX.z + CHUTE.z) / 2], [CHUTE.x + BOX.x, T, (CHUTE.x - BOX.x) / 2, CHUTE.z]]) { const o = put(new BoxGeometry(w, CHUTE.tall, z), guide, world, false); o.position.set(x, CHUTE.tall / 2, at); o.renderOrder = 6; const rim = put(new CapsuleGeometry(0.55, Math.max(w, z), 8, 20), chrome); if (w > z) rim.rotation.z = Math.PI / 2; else rim.rotation.x = Math.PI / 2; rim.position.set(x, CHUTE.tall, at); }
      put(new CylinderGeometry(0.62, 0.62, CHUTE.tall, 24).translate(CHUTE.x, CHUTE.tall / 2, CHUTE.z), chrome);

      // The cabinet: posts, the sign, the front with its opening, feet.
      for (const x of [-1, 1]) for (const z of [-1, 1]) put(rounded(4.2, BOX.h + 4, 4.2, 1.5), body, world, false).position.set(x * X, BOX.h / 2, z * Z);
      for (const y of [-1.6, BOX.h + 1.2]) { put(rounded(X * 2 + 4.4, 4.2, 4.4, 1.6), trim, world, false).position.set(0, y, Z); for (const x of [-1, 1]) put(rounded(4.4, 4.2, Z * 2, 1.6), trim, world, false).position.set(x * X, y, 0); }
      put(rounded(X * 2 + 6, HIGH.head, Z * 2 + 6, 3), body, world, false).position.set(0, BOX.h + 3 + HIGH.head / 2, 0);
      const sign: [number, number] = [X * 2 - 3, HIGH.head - 5];
      if (art.head) put(new PlaneGeometry(...sign).translate(0, BOX.h + 3 + HIGH.head / 2, Z + 3.06), lit(sheet(Math.round(sign[0] * px), Math.round(sign[1] * px), art.head), 0.4), world, false);
      const L = CHUTE.x + BOX.x, B = HIGH.base - 3, front = put(new PlaneGeometry(X * 2 + 1.6, B).translate(0, -3 - B / 2, Z + 2.42), lit(sheet(Math.round((X * 2 + 1.6) * (fine ? 60 : 24)), Math.round(B * (fine ? 60 : 24)), art.panel ?? ((x, w, h) => { x.fillStyle = d.body; x.fillRect(0, 0, w, h); })), 0.16), world, false); front.name = "front";
      put(rounded(X * 2 + 4.6, HIGH.base, Z * 2 + 4.6, 2.2), body).position.set(0, -1 - HIGH.base / 2, 0);
      if (!art.plain) put(rounded(L + 1, CHUTE.deep - 4, 1.2, 0.8), trim, world, false).position.set((CHUTE.x - BOX.x) / 2, -CHUTE.deep / 2 - 3.5, Z + 2.5); if (!art.plain) put(rounded(L - 1.6, CHUTE.deep - 6.6, 1.2, 0.5), plastic(d.ink, { roughness: 0.2 }), world, false).position.set((CHUTE.x - BOX.x) / 2, -CHUTE.deep / 2 - 3.5, Z + 2.75);
      for (const x of [-1, 1]) for (const z of [-1, 1]) put(new CylinderGeometry(3, 2.4, 4, 32), chrome).position.set(x * (X - 3), -HIGH.base - 3, z * (Z - 3));

      // Bulbs round the window, on the edge of the cabinet.
      bulbOn = keep(new MeshBasicMaterial({ color: new Color(1.5, 1.36, 1.02) })); bulbOff = plastic("#F4D9A8", { roughness: 0.2 });
      const seat = keep(white(new CylinderGeometry(0.98, 1.12, 0.6, 28).rotateX(Math.PI / 2))), glass = keep(white(new SphereGeometry(0.8, 28, 20))), seats: BufferGeometry[] = [], glasses: BufferGeometry[][] = [];
      for (const [x, y] of bulbsAt()) { const z = Z + (Math.abs(x) === X ? 2.1 : 2.2), n = seats.length; seats.push(seat.clone().translate(x, y, z)); (glasses[n % 3] ??= []).push(glass.clone().translate(x, y, z + 0.5)); }
      world.add(new Mesh(keep(mergeGeometries(seats)), chrome)); for (const l of glasses) { const b = new Mesh(keep(mergeGeometries(l)), bulbOn); world.add(b); bulbs.push(b); } for (const g of [...seats, ...glasses.flat()]) g.dispose();

      // The claw: rails, bridge, carriage, cable, the body and its fingers. A finger's pins and bends are where lib/claw has them.
      for (const z of [-1, 1]) put(new CylinderGeometry(0.7, 0.7, BOX.x * 2, 20).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).scale(1, 1, (BOX.z * 2) / (BOX.x * 2)), chrome).position.set(z * (BOX.x - 1.4), RAIL.y + 1.2, 0);
      for (const z of [-1.9, 1.9]) put(new CylinderGeometry(0.55, 0.55, BOX.x * 2 - 2.5, 20).rotateZ(Math.PI / 2), chrome, bridge).position.set(0, 0.6, z);
      put(rounded(6.4, 3, 6.4, 0.9), trim, carriage).position.y = 0.6; put(new CylinderGeometry(1.5, 1.8, 1.4, 36), chrome, carriage).position.y = -1.4;
      cable = put(new CylinderGeometry(0.17, 0.17, 1, 12), chrome);
      put(new CylinderGeometry(2, 2, 2.3, 48).translate(0, 0.25, 0), trim, claw); put(new CylinderGeometry(1.1, 2, 0.9, 48).translate(0, 1.8, 0), chrome, claw); put(new CylinderGeometry(2.2, 2.2, 0.5, 48).translate(0, -0.9, 0), chrome, claw); put(new CylinderGeometry(0.55, 0.55, 1.2, 24).translate(0, 2.7, 0), chrome, claw); put(new SphereGeometry(1.5, 32, 20).scale(1, 0.7, 1).translate(0, -1.1, 0), chrome, claw);
      for (let k = 0; k < 3; k++) {
        const a = [0, 0, 0], b = [0, 0, 0], arm = new Group(), f = new Group(), pin = FINGER.path[0]; fingerPoint(k, 0, 0, a); fingerPoint(k, 1, 0, b); arm.rotation.y = -Math.atan2(b[2] - a[2], b[0] - a[0]); f.position.set(pin[0], pin[1], 0); arm.add(f); claw.add(arm); fingers.push(f);
        for (let i = 1; i < FINGER.path.length; i++) { const p = FINGER.path[i - 1], q = FINGER.path[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]), o = put(new CapsuleGeometry(FINGER.r, l, 10, 24).scale(1, 1, 1.5), i === FINGER.path.length - 1 ? trim : chrome, f); o.position.set((p[0] + q[0]) / 2 - pin[0], (p[1] + q[1]) / 2 - pin[1], 0); o.rotation.z = Math.atan2(q[1] - p[1], q[0] - p[0]) - Math.PI / 2; }
        put(new CylinderGeometry(0.62, 0.62, 1.7, 24).rotateX(Math.PI / 2), trim, f); put(new CylinderGeometry(0.56, 0.56, 1.6, 24).rotateX(Math.PI / 2), chrome, f).position.set(FINGER.path[1][0] - pin[0], FINGER.path[1][1] - pin[1], 0);
      }
      world.add(claw, carriage, bridge);
      // With only a few passes a thin rail would draw a hard stripe on the wall.
      if (!fine) for (const g of [bridge, carriage]) g.traverse((o) => { o.castShadow = false; }), (cable.castShadow = false);

      // Where the claw comes down, seen through whatever is in front of it.
      ring = new Group(); ring.visible = false; world.add(ring);
      const flatOf = (c: string, opacity: number) => keep(new MeshBasicMaterial({ color: c, transparent: true, opacity, depthTest: false })), over = (o: Mesh) => { o.receiveShadow = false; o.renderOrder = 9; return o; };
      for (const [a, b, c] of [[2.5, 3.3, "#ffffff"], [3.3, 3.8, d.ink], [2.1, 2.5, d.ink]] as const) over(put(new RingGeometry(a, b, 48).rotateX(-Math.PI / 2), flatOf(c, 1), ring, false));
      disc = over(put(new RingGeometry(0, 1.5, 40).rotateX(-Math.PI / 2), flatOf("#ffffff", 1), ring, false)); beam = over(put(new CylinderGeometry(0.34, 0.34, 1, 10).translate(0, 0.5, 0), flatOf(d.ink, 1), ring, false)); beam.renderOrder = 8; over(put(new CylinderGeometry(0.19, 0.19, 1, 10).translate(0, 0.5, 0), flatOf("#ffffff", 1), beam, false));

      // White tiles.
      const tile = d.tile ?? "#F6F7FA", t = sheet(1024, 1024, (x) => { x.fillStyle = "#C9CEDB"; x.fillRect(0, 0, 1024, 1024); x.fillStyle = tile; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.beginPath(); x.roundRect(i * 256 + 4, j * 256 + 4, 248, 248, 10); x.fill(); } }); t.wrapS = t.wrapT = 1000; t.repeat.set(9, 9);
      put(new PlaneGeometry(1000, 1000).rotateX(-Math.PI / 2).translate(0, -HIGH.base - 5, 0), printed(t, 0, { roughness: 0.25 }), world, false).receiveShadow = true;
      stage.pose(poseOf(m));
    },
    size(w: number, h: number) { W = w; HH = h; renderer.setPixelRatio(1); renderer.setSize(w, h, false); one.dispose(); sum.dispose(); one = new WebGLRenderTarget(w, h, { type: HalfFloatType, samples: 4 }); sum = new WebGLRenderTarget(w, h, { type: fine ? FloatType : HalfFloatType, depthBuffer: false }); camera.aspect = w / h; },
    /** Which bulbs are lit: one in three is dark, and the dark ones walk on by `step`. */
    chase(step: number) { bulbs.forEach((b, i) => { b.material = ((i - Math.floor(step)) % 3 + 3) % 3 ? bulbOn! : bulbOff!; }); },
    /** Draws `n` pictures and shows their mean; `each` may move things between them, which blurs what is quick. */
    draw(v: View, n = 1, each?: (i: number, n: number) => void) {
      if (!dress) return;
      const reach = v.near === false ? 105 : 40, mid = v.near === false ? -10 : 18, dist = Math.hypot(...v.eye.map((a, i) => a - v.at[i])), sharp = v.sharp ?? dist;
      for (const l of lamps) { const s = l.shadow.camera; s.left = s.bottom = -reach; s.right = s.top = reach; s.updateProjectionMatrix(); l.target.position.set(0, mid, 0); }
      renderer.setRenderTarget(sum); renderer.setClearColor(0, 0); renderer.clear();
      for (let i = 0; i < n; i++) {
        each?.(i, n);
        const [a, b] = spread(i, 0.754878, 0.56984), [c, e] = spread(i, 0.618034, 0.414214), [jx, jy] = spread(i, 0.7071, 0.5497);
        // The light box: high in front of the toys. The room: any way from above, more often from high up.
        const live = n < 8, r = live ? 0.3 : 1; lamps[0].position.set(-26 + (a - 0.5) * 60 * r, 135 + mid, 84 + (b - 0.5) * 50 * r); lamps[0].intensity = 3.3;
        const h = Math.sqrt(1 - c * 0.94), s = Math.sqrt(1 - h * h), g = e * Math.PI * 2; if (live) lamps[1].position.set(18 + (c - 0.5) * 40, 180 + mid, 34 + (e - 0.5) * 40); else lamps[1].position.set(Math.cos(g) * s * 180, h * 180 + mid, Math.sin(g) * s * 180); lamps[1].intensity = live ? 1.7 : 2.3;
        camera.fov = v.fov; camera.up.set(...(v.up ?? [0, 1, 0])); camera.position.set(...v.eye); camera.lookAt(...v.at); camera.updateMatrixWorld(); camera.clearViewOffset(); camera.updateProjectionMatrix();
        const P = camera.projectionMatrix.elements; P[8] += ((jx - 0.5) * 2) / W; P[9] += ((jy - 0.5) * 2) / HH;
        if (v.lens) { const t = a * Math.PI * 2, q = Math.sqrt(b) * v.lens, ox = Math.cos(t) * q, oy = Math.sin(t) * q; side.setFromMatrixColumn(camera.matrixWorld, 0); dir.setFromMatrixColumn(camera.matrixWorld, 1); camera.position.addScaledVector(side, ox).addScaledVector(dir, oy); camera.updateMatrixWorld(); P[8] -= (ox * P[0]) / sharp; P[9] -= (oy * P[5]) / sharp; }
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
        renderer.setRenderTarget(one); renderer.autoClear = true; renderer.render(scene, camera);
        quad.material = addMat; addMat.uniforms.t.value = one.texture; addMat.uniforms.k.value = 1 / n; renderer.setRenderTarget(sum); renderer.autoClear = false; renderer.render(post, flat); renderer.autoClear = true;
      }
      renderer.setRenderTarget(null); quad.material = endMat; endMat.uniforms.t.value = sum.texture; renderer.render(post, flat);
    },
    /** Toy `i` in two halves with its paper pulled out between them, all facing the player: `k` from 0, shut, to 1. */
    open(i: number, k: number, x: number, y: number, z: number, line: Paint, size = 1, tilt = 0) {
      const t = toys[i], s = c01(k), wide = 33 * s;
      if (paper && opened !== i) stage.shut();
      if (!paper) { opened = i; paper = put(new PlaneGeometry(1, 6.6), printed(sheet(2400, 480, line), 0, { clearcoat: 0.3 }), scene); }
      t.all.visible = true; t.shut.visible = false; for (const h of t.halves) h.visible = true; t.all.position.set(x, y, z); t.all.scale.setScalar(size); t.all.rotation.set(tilt, 0, 0);
      t.halves[0].position.set(-wide / 2 - 0.6 * s, 0, 0); t.halves[1].position.set(wide / 2 + 0.6 * s, 0, s > 0 ? -0.4 : 0); t.halves[1].scale.z = s > 0 ? 1 : -1; // It slides out from behind with its face to the player.
     
      paper.visible = s > 0.01; paper.position.set(x, y, z + 0.2); paper.rotation.x = tilt; paper.scale.set(Math.max(0.01, wide) * size, size, 1);
      const uv = paper.geometry.attributes.uv; [0, 1, 0, 1].forEach((u, n) => uv.setX(n, 0.5 + (u - 0.5) * s)); uv.needsUpdate = true;
    },
    /** Marks where the claw will come down, with a line from the claw; the ring is filled when that is `on` a toy. */
    aim(at: [number, number, number] | null, on = false) { if (!ring || !beam || !disc) return; ring.visible = !!at; if (at) { ring.position.set(...at); const up = claw.position.clone().sub(ring.position); up.y -= 2; beam.scale.y = Math.max(0.1, up.length()); beam.quaternion.setFromUnitVectors(UP, up.normalize()); disc.visible = on; } },
    /** Puts the open toy and its paper away. */
    shut() { if (paper) scene.remove(paper); paper = null; if (toys[opened]) toys[opened].all.visible = false; opened = -1; },
    /** Where a point is in the picture of the last view, 0 to 1 across and down. */
    spot(x: number, y: number, z: number): [number, number] { v3.set(x, y, z).project(camera); return [c01((v3.x + 1) / 2), c01((1 - v3.y) / 2)]; },
    /** three looks at its materials until the last program is there, so it has to be let finish. */
    close() { void prepared.catch(() => {}).then(() => { drop(); env?.dispose(); one.dispose(); sum.dispose(); addMat.dispose(); endMat.dispose(); quad.geometry.dispose(); pmrem.dispose(); renderer.dispose(); }); },
  };
  return stage;
}
