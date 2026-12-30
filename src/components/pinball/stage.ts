"use client";

import {
  AmbientLight, BoxGeometry, BufferGeometry, CanvasTexture, CapsuleGeometry, Color, CubeCamera, CurvePath, CylinderGeometry, DirectionalLight, ExtrudeGeometry, Group, HalfFloatType, LineCurve3, Matrix4, Mesh, MeshBasicMaterial,
  MeshPhysicalMaterial, NoToneMapping, Path, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, Shape, ShapeGeometry, SphereGeometry, SRGBColorSpace, TubeGeometry, Vector3, WebGLCubeRenderTarget, WebGLRenderer, WebGLRenderTarget,
  type Material, type Object3D,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { blend, contrast, hexToRgb, rgbToHex } from "@/lib/color";
import { area, type Loop } from "@/lib/morph";
import { ARCH, BALL, flipAngle, FLIP, HZ, LANE, MID, RAIL, REST, SIZE, SLING, WEDGES, type Dress, type Game, type Table } from "@/lib/pinball";

/**
 * The machine, drawn: a lacquered playfield that mirrors what stands on it, the logo's parts as bumpers with a lamp in
 * each, clear plastic guides, a steel ball that reflects the table around it, and a cabinet in flat stripes. The world is
 * in centimeters: x to the right, y up from the playfield, z down the table towards the player.
 */
export type View = { eye: [number, number, number]; at: [number, number, number]; fov: number; up?: [number, number, number] };
export type Stage = {
  show: (t: Table, d: Dress, name: string, font: string) => void;
  size: (w: number, h: number, dpr?: number) => void;
  /** Once for every tick of the game: the lamps remember what was hit. */
  feed: (g: Game) => void;
  draw: (g: Game, view: View) => void;
  /** Where the player stands: the whole field in the picture, and as much of the head as the picture's shape leaves room for. */
  seat: (aspect: number) => View;
  /** Steady lamps, for people who asked their system for less motion. */
  calm: boolean;
  /** For the film. */
  scene: Scene; ball: Mesh;
  close: () => void;
};

const TALL = 3, BACK = { w: 62, h: 46, y: 13, z: -5 };
const c01 = (v: number) => Math.min(1, Math.max(0, v)), mix = (a: string, b: string, k: number) => rgbToHex(blend(hexToRgb(a), hexToRgb(b), k));

export function openStage(canvas: HTMLCanvasElement, fine = false): Stage {
  const renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = SRGBColorSpace; renderer.toneMapping = NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  // Pixels to a centimeter, of the paint and of the lamps, which are sent to the graphics card again at every hit.
  const PX = fine ? 36 : 24, LX = fine ? 36 : 14, scene = new Scene(), camera = new PerspectiveCamera(30, 1, 1, 2000), under = new PerspectiveCamera(30, 1, 1, 2000), pmrem = new PMREMGenerator(renderer);

  // The room: long hard-edged tubes of light over pale walls with dark gaps, which is what the steel, the chrome and the lacquer show.
  const room = new Scene(), tubes = new Group(), white = new MeshBasicMaterial({ color: new Color(7, 7, 7) }), dim = new MeshBasicMaterial({ color: new Color(1.9, 1.95, 2.05) }), dark = new MeshBasicMaterial({ color: new Color(0.03, 0.035, 0.05) });
  room.background = new Color(0.62, 0.66, 0.74);
  for (const [x, w] of [[-120, 14], [-40, 26], [50, 14], [130, 30]]) { const m = new Mesh(new BoxGeometry(w, 2, 420), white); m.position.set(x, 170, 0); tubes.add(m); }
  for (const s of [-1, 1]) for (const [y, h, m] of [[60, 60, dim], [4, 26, dark], [118, 30, dark]] as const) { const o = new Mesh(new BoxGeometry(2, h, 520), m), p = new Mesh(new BoxGeometry(460, h, 2), m); o.position.set(s * 230, y, 0); p.position.set(0, y, s * 260); tubes.add(o, p); }
  room.add(tubes.clone());
  // Below the horizon it is dark with three bright bars, so upright chrome gets its hard edges too.
  const under0 = new Mesh(new BoxGeometry(460, 2, 520), dark); under0.position.y = -70; room.add(under0);
  for (const x of [-150, 10, 120]) { const m = new Mesh(new BoxGeometry(26, 2, 520), dim); m.position.set(x, -67, 0); room.add(m); }
  const env = pmrem.fromScene(room, 0.005).texture;
  scene.environment = env; scene.environmentIntensity = 0.34;
  tubes.traverse((o) => o.layers.set(1)); tubes.position.set(MID, 0, 50); scene.add(tubes);
  scene.add(new AmbientLight("#ffffff", 0.2));
  const lamp = new DirectionalLight("#ffffff", 2.35), map = Math.min(fine ? 4096 : 2048, renderer.capabilities.maxTextureSize), sc = lamp.shadow.camera;
  lamp.position.set(MID - 60, 150, 10); lamp.target.position.set(26, 0, 48); lamp.castShadow = true; lamp.shadow.mapSize.set(map, map); lamp.shadow.normalBias = 0.06; lamp.shadow.bias = -0.0004; lamp.shadow.radius = 1.5;
  sc.left = sc.bottom = -72; sc.right = sc.top = 72; sc.near = 10; sc.far = 420;
  scene.add(lamp, lamp.target);

  const shiny = (color: string, more: object = {}) => new MeshPhysicalMaterial({ color, roughness: 0.28, envMapIntensity: 1.7, clearcoat: 1, clearcoatRoughness: 0.03, ...more });
  const chrome = new MeshPhysicalMaterial({ color: "#E9EDF2", metalness: 1, roughness: 0.06, envMapIntensity: 3 }), clear = new MeshPhysicalMaterial({ color: "#ffffff", transparent: true, opacity: 0.3, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6, depthWrite: false });

  // The steel ball shows the real table around it, drawn anew every time.
  const cube = new WebGLCubeRenderTarget(fine ? 1024 : 256, { type: HalfFloatType }), eye = new CubeCamera(0.4, 700, cube), ball = new Mesh(new SphereGeometry(BALL, 64, 48), new MeshBasicMaterial({ envMap: cube.texture, color: "#F2F5FA" }));
  eye.layers.enable(1); ball.castShadow = true; scene.add(eye, ball);
  const mirror = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 4 }), turn = { value: new Matrix4() };

  // `low` is what the lacquer does not mirror: the field itself, the cabinet and the head.
  const world = new Group(), low = new Group(), sky = new Color(0.17, 0.19, 0.25);
  scene.add(world, low);
  let made: { dispose: () => void }[] = [], drawn = 0, ground: Mesh | null = null, lampCtx: CanvasRenderingContext2D | null = null, lampTex: CanvasTexture | null = null, boardCtx: CanvasRenderingContext2D | null = null, boardTex: CanvasTexture | null = null;
  let table: Table | null = null, dress: Dress | null = null, title = "", face = "sans-serif", bumpers: { body: Mesh; mat: MeshPhysicalMaterial; rim: MeshPhysicalMaterial; on: Color; off: Color; bright: Color; dull: Color }[] = [], slings: { mesh: Mesh; mat: MeshPhysicalMaterial }[] = [], flips: Group[] = [], rod: Group | null = null, spring: Mesh | null = null, gate: Mesh | null = null, points: Mesh[] = [];
  let hit: number[] = [], kicked = [-999, -999], full = -999, wasLamps = "", wasBoard = "";

  const keep = <T extends { dispose: () => void }>(x: T): T => { made.push(x); return x; };
  const put = (g: BufferGeometry, m: Material, to: Object3D = world, shadow = true) => { const o = new Mesh(keep(g), m); o.castShadow = shadow; o.receiveShadow = true; to.add(o); return o; };
  /** Loops drawn on the table, stood up from `y0` by `h`. The first loop is the outside when they are sorted by size. */
  const slab = (loops: Loop[], y0: number, h: number, bevel = 0, out = 0) => {
    const list = [...loops].sort((p, q) => Math.abs(area(q)) - Math.abs(area(p))), inside = (p: readonly [number, number], l: Loop) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i][1] > p[1] !== l[j][1] > p[1] && p[0] < ((l[j][0] - l[i][0]) * (p[1] - l[i][1])) / (l[j][1] - l[i][1]) + l[i][0]) c = !c; return c; };
    const shapes: { shape: Shape; loop: Loop }[] = [];
    for (const l of list) { const home = shapes.find((s) => inside(l[0], s.loop)); if (home) home.shape.holes.push(new Path().setFromPoints(l.map(([x, y]) => ({ x, y: -y }) as never))); else shapes.push({ shape: new Shape(l.map(([x, y]) => ({ x, y: -y }) as never)), loop: l }); }
    return new ExtrudeGeometry(shapes.map((s) => s.shape), { depth: Math.max(0.01, h - 2 * bevel), bevelEnabled: bevel > 0 || out !== 0, bevelThickness: bevel, bevelSize: bevel + 0.0001, bevelOffset: out - bevel, bevelSegments: fine ? 6 : 3, curveSegments: 24 }).translate(0, 0, bevel).rotateX(-Math.PI / 2).translate(0, y0, 0);
  };
  /** A part's top, as softly rounded as its corners allow: on sharp tips a wide round folds over itself and the top would close across the gaps. */
  const cap = (p: Table["parts"][number]) => {
    for (const round of [0.32, 0.24, 0.16]) {
      const g = slab(p.loops, 1.25, TALL - 1.25, round, -0.02), at = g.attributes.position, top = TALL - 1e-3;
      let flat = 0;
      for (let i = 0; i < at.count; i += 3) if (at.getY(i) > top && at.getY(i + 1) > top && at.getY(i + 2) > top) flat += Math.abs((at.getX(i + 1) - at.getX(i)) * (at.getZ(i + 2) - at.getZ(i)) - (at.getX(i + 2) - at.getX(i)) * (at.getZ(i + 1) - at.getZ(i))) / 2;
      if (flat <= p.area * 1.03) return g;
      g.dispose();
    }
    return slab(p.loops, 1.25, TALL - 1.25);
  };
  const pill = (x0: number, y0: number, x1: number, y1: number, r0: number, r1 = r0): Loop => { const a = Math.atan2(y1 - y0, x1 - x0), d = Math.hypot(x1 - x0, y1 - y0), lean = Math.asin((r0 - r1) / d), n = 18, l: Loop = []; for (let i = 0; i <= n; i++) { const b = a + Math.PI / 2 - lean + (i / n) * (Math.PI + 2 * lean); l.push([x0 + Math.cos(b) * r0, y0 + Math.sin(b) * r0]); } for (let i = 0; i <= n; i++) { const b = a - Math.PI / 2 + lean + (i / n) * (Math.PI - 2 * lean); l.push([x1 + Math.cos(b) * r1, y1 + Math.sin(b) * r1]); } return l; };
  const flipped = (l: readonly (readonly [number, number])[]): Loop => l.map(([x, y]) => [2 * MID - x, y]);
  const sheet = (w: number, h: number) => { const c = document.createElement("canvas"), x = c.getContext("2d")!; c.width = w; c.height = h; return x; };
  const picture = (x: CanvasRenderingContext2D) => { const t = keep(new CanvasTexture(x.canvas)); t.colorSpace = SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t; };

  /** Flat stripes with a dark line between them, round a corner: the look of the machine's paint. */
  const stripes = (x: CanvasRenderingContext2D, path: [number, number][], colors: string[], wide: number, ink: string) => {
    const n = colors.length, off = (k: number): [number, number][] => path.map((p, i) => { const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(u[0], u[1]) || 1, lv = Math.hypot(v[0], v[1]) || 1, n0 = lu === 1 && !u[0] && !u[1] ? [-v[1] / lv, v[0] / lv] : [-u[1] / lu, u[0] / lu], n1 = lv === 1 && !v[0] && !v[1] ? n0 : [-v[1] / lv, v[0] / lv], m = [n0[0] + n1[0], n0[1] + n1[1]], s = 2 / (m[0] * m[0] + m[1] * m[1]); return [p[0] + m[0] * s * k, p[1] + m[1] * s * k]; });
    const run = (l: [number, number][], w: number, c: string) => { x.beginPath(); l.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.lineWidth = w; x.strokeStyle = c; x.stroke(); };
    x.lineJoin = "miter"; x.miterLimit = 20;
    run(path, n * wide + 0.7, ink);
    colors.forEach((c, i) => run(off((i - (n - 1) / 2) * wide), wide - 0.35, c));
  };
  const trail = (x: CanvasRenderingContext2D, loops: Loop[]) => { x.beginPath(); for (const l of loops) { l.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); } };
  const INSERTS = Array.from({ length: 5 }, (_, i) => { const a = (-19.2 + i * 9.6) * (Math.PI / 180); return [MID + Math.sin(a) * 29, 100.5 - Math.cos(a) * 29] as const; });
  /** The arrows between the flippers, pointing at the logo. */
  const ARROWS = [0, 1, 2].map((i) => [MID, 89 - i * 4] as const);
  const arrow = (x: CanvasRenderingContext2D, [a, b]: readonly [number, number], s = 1) => { x.beginPath(); x.moveTo(a - 1.9 * s, b + 1.2 * s); x.lineTo(a, b - 1.5 * s); x.lineTo(a + 1.9 * s, b + 1.2 * s); x.lineTo(a, b + 0.35 * s); x.closePath(); };

  function paint(t: Table, d: Dress) {
    const x = sheet(SIZE.w * PX, (SIZE.h + 8) * PX), all = t.parts.flatMap((p) => p.loops);
    x.scale(PX, PX); x.fillStyle = d.ground; x.fillRect(0, 0, 60, 120);
    // Down from the arch, across behind the logo and out at the flippers.
    stripes(x, [[4, 112], [4, 84], [47, 41], [47, -4]], [d.a, d.b, d.light], 4.4, d.ink);
    x.strokeStyle = d.ink; x.lineWidth = 0.35;
    for (const [r, c] of [[24.6, d.a], [21.4, d.b], [18.2, d.light]] as const) { x.beginPath(); x.arc(ARCH.x, ARCH.y, r, Math.PI, Math.PI * 2); x.lineWidth = 3.4; x.strokeStyle = d.ink; x.stroke(); x.lineWidth = 2.85; x.strokeStyle = c; x.stroke(); }
    // The logo's place: its outline three times over, hard-edged.
    x.lineJoin = "round";
    for (const [w, c] of [[8.6, d.ink], [7.8, d.light], [5, d.ink], [4.2, d.ground]] as const) { trail(x, all); x.lineWidth = w; x.strokeStyle = c; x.stroke(); x.fillStyle = c; x.fill(); }
    // The shooter lane and the lanes at the flippers.
    x.fillStyle = d.ink; x.fillRect(LANE.x, LANE.top, 6, 100);
    x.fillStyle = d.b; for (let y = 32; y < 84; y += 6) { x.beginPath(); x.moveTo(48.7, y + 3); x.lineTo(50.1, y); x.lineTo(51.5, y + 3); x.lineTo(51.5, y + 4.6); x.lineTo(50.1, y + 1.6); x.lineTo(48.7, y + 4.6); x.closePath(); x.fill(); }
    const off = (c: string) => mix(c, d.ink, 0.66);
    INSERTS.forEach(([a, b], i) => { for (const [r, c] of [[2.35, d.ink], [2.05, d.light], [1.75, off(i % 2 ? d.b : d.a)]] as const) { x.beginPath(); x.arc(a, b, r, 0, 7); x.fillStyle = c; x.fill(); } x.fillStyle = d.light; x.font = `900 2px ${face}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(`${i + 2}×`, a, b + 0.12); });
    for (const p of ARROWS) { arrow(x, p, 1.75); x.fillStyle = d.ink; x.fill(); arrow(x, p, 1.3); x.fillStyle = off(d.b); x.fill(); }
    return x;
  }
  function lampsOf(g: Game) {
    const t = table!, d = dress!, x = lampCtx!, show = g.tick - full < HZ * 1.5, chase = stage.calm ? 0 : Math.floor(g.tick / 24) % 3, calling = g.phase === "ready" && g.score === 0;
    // Every lamp is on until the first ball is on its way.
    const on = t.parts.map((_, i) => calling || (show ? stage.calm || (g.tick - full) % 60 < 46 : g.lit[i]) || g.tick - hit[i] < 10), key = `${on.map(Number).join("")}|${g.mult}`;
    points.forEach((p, i) => { p.visible = i === chase || show; });
    if (key !== wasLamps) {
      wasLamps = key;
      x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = "#000"; x.fillRect(0, 0, x.canvas.width, x.canvas.height); x.scale(LX, LX); x.lineJoin = "round";
      // Light from a bumper fills the band round its foot, and stops at the band's painted edge.
      t.parts.forEach((p, i) => { if (!on[i]) return; trail(x, p.loops); x.lineWidth = 4.2; x.strokeStyle = contrast(t.colors[p.color], d.ink) < 1.8 ? d.b : t.colors[p.color]; x.stroke(); });
      INSERTS.forEach(([a, b], i) => { if (g.mult < i + 2) return; x.beginPath(); x.arc(a, b, 1.75, 0, 7); x.fillStyle = i % 2 ? d.b : d.a; x.fill(); x.fillStyle = "#fff"; x.font = `900 2px ${face}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(`${i + 2}×`, a, b + 0.12); });
      lampTex!.needsUpdate = true;
    }
    bumpers.forEach((b, i) => {
      const since = g.tick - hit[i], k = since < 14 ? 1 - since / 14 : 0;
      b.mat.color.copy(on[i] ? b.on : b.off); b.mat.emissive.copy(b.on); b.mat.emissiveIntensity = on[i] ? (0.5 + 0.7 * k) * (1.1 - Math.max(b.on.r, b.on.g, b.on.b) * Math.min(b.on.r, b.on.g, b.on.b)) : 0;
      b.rim.color.copy(on[i] ? b.bright : b.dull); b.rim.emissiveIntensity = on[i] ? 0.85 : 0;
      b.body.position.y = -0.55 * Math.sin(Math.PI * Math.min(1, since / 14)) * (since < 14 ? 1 : 0);
    });
    slings.forEach((s, i) => { s.mat.emissiveIntensity = g.tick - kicked[i] < 12 ? 0.9 : 0; });
  }
  function board(g: Game) {
    const d = dress!, x = boardCtx!, key = `${g.score}|${g.ball}|${g.mult}`;
    if (key === wasBoard) return;
    wasBoard = key;
    const W = x.canvas.width, H = x.canvas.height, all = table!.parts;
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = d.ground; x.fillRect(0, 0, W, H);
    x.save(); x.scale(W / 100, W / 100);
    stripes(x, [[-6, 62], [22, 34], [78, 34], [106, 6]], [d.a, d.b, d.light], 9, d.ink);
    // The mark on the glass, with the same hard outlines as on the playfield.
    const xs = all.flatMap((p) => p.loops.flat()), x0 = Math.min(...xs.map((p) => p[0])), x1 = Math.max(...xs.map((p) => p[0])), y0 = Math.min(...xs.map((p) => p[1])), y1 = Math.max(...xs.map((p) => p[1])), k = Math.min(36 / (y1 - y0), 60 / (x1 - x0));
    x.translate(50, 25); x.scale(k, k); x.translate(-(x0 + x1) / 2, -(y0 + y1) / 2); x.lineJoin = "round";
    for (const [w, c] of [[8, d.ink], [6.8, d.light], [3, d.ink]] as const) { trail(x, all.flatMap((p) => p.loops)); x.lineWidth = w; x.strokeStyle = c; x.stroke(); x.fillStyle = c; x.fill(); }
    for (const p of all) { trail(x, p.loops); x.fillStyle = table!.colors[p.color]; x.fill("evenodd"); }
    x.restore();
    const u = W / 100;
    x.fillStyle = d.ink; x.fillRect(0, H - 22 * u, W, 22 * u); x.fillStyle = d.b; x.fillRect(0, H - 22.8 * u, W, 0.8 * u);
    x.textBaseline = "middle"; x.fillStyle = d.light; x.textAlign = "left"; x.font = `900 ${8 * u}px ${face}`; x.fillText(title, 4 * u, H - 10.5 * u, 34 * u);
    x.textAlign = "right"; x.fillStyle = contrast(d.b, d.ink) >= 4.5 ? d.b : d.light; x.font = `900 ${15 * u}px ${face}`; x.fillText(g.score.toLocaleString("en-US"), 96 * u, H - 10 * u, 56 * u);
    boardTex!.needsUpdate = true;
  }

  /** One mesh for everything that shares a material and never moves: the table is drawn several times for every picture. */
  function weld(moves: Set<Object3D | null>) {
    for (const g of [world, low]) {
      const sets = new Map<string, Mesh<BufferGeometry, Material>[]>();
      for (const o of g.children) { if (!(o instanceof Mesh) || moves.has(o) || Array.isArray(o.material)) continue; const k = `${o.material.uuid}|${o.castShadow}|${o.renderOrder}`; sets.set(k, [...(sets.get(k) ?? []), o]); }
      for (const l of sets.values()) {
        if (l.length < 2) continue;
        const one = mergeGeometries(l.map((o) => { o.updateMatrix(); const q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); q.clearGroups(); return q.applyMatrix4(o.matrix); }));
        if (!one) continue;
        g.remove(...l); put(one, l[0].material, g, l[0].castShadow).renderOrder = l[0].renderOrder;
      }
    }
  }
  function drop() { world.clear(); low.clear(); points = []; for (const m of made) m.dispose(); made = []; bumpers = []; slings = []; flips = []; }

  const stage: Stage = {
    scene, ball, calm: false,
    show(t, d, name, font) {
      drop();
      table = t; dress = d; title = name; face = font; hit = t.parts.map(() => -999); kicked = [-999, -999]; full = -999; wasLamps = wasBoard = "";
      scene.background = new Color(d.floor[0]);
      const ink = keep(shiny(d.ink)), a = keep(shiny(d.a)), b = keep(shiny(d.b)), light = keep(shiny(d.light, { roughness: 0.4 }));
      // The playfield, with a mirror under its lacquer.
      const x = paint(t, d), lx = sheet(SIZE.w * LX, (SIZE.h + 8) * LX);
      lampCtx = lx; lampTex = picture(lx);
      const field = keep(shiny("#ffffff", { map: picture(x), emissiveMap: lampTex, emissive: new Color("#ffffff"), emissiveIntensity: 0, roughness: 0.5, envMapIntensity: 2.2 }));
      field.onBeforeCompile = (s) => {
        s.uniforms.uMirror = { value: mirror.texture }; s.uniforms.uTurn = turn;
        s.vertexShader = s.vertexShader.replace("void main() {", "uniform mat4 uTurn; varying vec4 vTurn;\nvoid main() { vTurn = uTurn * modelMatrix * vec4(position, 1.);");
        s.fragmentShader = s.fragmentShader.replace("void main() {", "uniform sampler2D uMirror; varying vec4 vTurn;\nvoid main() {").replace("#include <opaque_fragment>", "{ vec3 lit = texture2D(emissiveMap, vEmissiveMapUv).rgb; outgoingLight = mix(outgoingLight, lit * 1.08, .92 * smoothstep(.01, .1, max(lit.r, max(lit.g, lit.b)))); vec4 m = texture2D(uMirror, vTurn.xy / vTurn.w); float f = .1 + .75 * pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.); outgoingLight = mix(outgoingLight, m.rgb, m.a * f); }\n#include <opaque_fragment>");
      };
      const plate = put(new PlaneGeometry(SIZE.w, SIZE.h + 8).rotateX(-Math.PI / 2).translate(SIZE.w / 2, 0, (SIZE.h + 8) / 2), field, low, false);
      plate.renderOrder = -1;

      const spark = keep(new MeshBasicMaterial({ color: d.b }));
      points = ARROWS.map(([a, b]) => put(new ShapeGeometry(new Shape([[a - 2.47, b + 1.56], [a, b - 1.95], [a + 2.47, b + 1.56], [a, b + 0.455]].map(([p, q]) => ({ x: p, y: -q })) as never)).rotateX(-Math.PI / 2).translate(0, 0.03, 0), spark, low, false));

      // The logo.
      for (const p of t.parts) {
        put(slab(p.loops, 0, 0.5, 0, 0.0), ink); const rim = keep(shiny("#ffffff", { emissive: new Color(d.light), emissiveIntensity: 0 })); put(slab(p.loops, 0.5, 0.75, 0.12, 0.08), rim);
        const on = new Color(t.colors[p.color]), mat = keep(shiny("#ffffff")), body = put(cap(p), mat), dark = contrast(t.colors[p.color], d.ink) < 1.8;
        bumpers.push({ body, mat, rim, on, off: new Color(dark ? mix(t.colors[p.color], d.ground, 0.5) : mix(t.colors[p.color], d.ink, 0.42)), bright: new Color(d.light), dull: new Color(mix(d.light, d.ink, 0.62)) });
      }
      for (const l of t.covers) put(slab([l], 1.1, 1.6, 0.12), clear, world, false).renderOrder = 3;

      // The rim, its chrome, the walls and the guides.
      const arc = (r: number, y = ARCH.y) => Array.from({ length: 73 }, (_, i): [number, number] => { const q = Math.PI + (i / 72) * Math.PI; return [ARCH.x + Math.cos(q) * r, y + Math.sin(q) * r]; });
      const hole: Loop = [[0, SIZE.h + 8], ...arc(ARCH.r), [SIZE.w, SIZE.h + 8]], rim: Loop = [[-2.4, SIZE.h + 8.1], [-2.4, -2.4], [SIZE.w + 2.4, -2.4], [SIZE.w + 2.4, SIZE.h + 8.1]], frame = [...rim, ...hole.slice().reverse()] as Loop;
      put(slab([frame], -1, 4.6), a);
      const line = new CurvePath<Vector3>(), top = hole.map(([p, q]) => new Vector3(p, 3.62, q));
      for (let i = 1; i < top.length; i++) line.add(new LineCurve3(top[i - 1], top[i]));
      put(new TubeGeometry(line as never, 400, 0.3, 12), chrome);
      put(slab([[[-3, SIZE.h + 8], [-3, -2.8], [-1.8, -2.8], [-1.8, SIZE.h + 8]]], -0.8, 5, 0.55), chrome); put(slab([[[SIZE.w + 1.8, SIZE.h + 8], [SIZE.w + 1.8, -2.8], [SIZE.w + 3, -2.8], [SIZE.w + 3, SIZE.h + 8]]], -0.8, 5, 0.55), chrome);
      put(slab([pill(LANE.x, LANE.top, LANE.x, SIZE.h + 8, LANE.half)], 0, 3.2, 0.15), light);
      const both = (l: readonly (readonly [number, number])[]) => [l.map(([p, q]) => [p, q]) as Loop, flipped(l)];
      for (const l of both(RAIL)) {
        for (let i = 1; i < l.length; i++) put(slab([pill(...l[i - 1], ...l[i], 0.3)], 0, 2.6, 0.08), clear, world, false).renderOrder = 3;
        for (const [p, q] of [l[0], l[1]]) put(new CylinderGeometry(0.42, 0.42, 3.1, 24).translate(p, 1.55, q), light);
      }
      WEDGES.forEach((w) => both(w).forEach((l) => { const s = l.map(([p, q], i) => [i === 1 ? p : p < MID ? Math.max(0, p) : p, q]) as Loop; put(slab([s], 0, 2.9, 0.15, 0.2), b); }));
      both(SLING).forEach((l) => {
        put(slab([l], 0.7, 0.9, 0.2, 0.42), light);
        const mat = keep(shiny(d.a, { emissive: new Color(d.a), emissiveIntensity: 0 })); slings.push({ mesh: put(slab([l], 1.7, 1.2, 0.25, 0.3), mat), mat });
        for (const [p, q] of l) put(new CylinderGeometry(0.42, 0.42, 3.3, 24).translate(p, 1.65, q), light);
      });
      gate = put(new CapsuleGeometry(0.16, 4.2, 6, 16).rotateZ(Math.PI / 2), chrome);
      gate.position.set((LANE.x + 50.7) / 2, 2, 20); gate.rotation.y = Math.atan2(4, 2.9);

      // Flippers, plunger, apron.
      for (const s of [1, -1]) {
        const g = new Group(), l = pill(0, 0, FLIP.long, 0, FLIP.r0, FLIP.r1), core = pill(0, 0, FLIP.long, 0, FLIP.r0 - 0.35, FLIP.r1 - 0.3);
        put(slab([l], 0.5, 1.5, 0.22), b, g); put(slab([core], 0.4, 2.1, 0.12), light, g); put(new CylinderGeometry(0.42, 0.42, 0.3, 24).translate(0, 2.6, 0), chrome, g);
        g.position.set(s > 0 ? FLIP.x : 2 * MID - FLIP.x, 0, FLIP.y); g.userData.side = s; flips.push(g); world.add(g);
      }
      rod = new Group(); world.add(rod);
      put(new CylinderGeometry(0.42, 0.42, 24, 24).rotateX(Math.PI / 2).translate(REST.x, BALL, 12), chrome, rod); put(new CylinderGeometry(0.95, 0.95, 0.9, 32).rotateX(Math.PI / 2).translate(REST.x, BALL, 0.45), b, rod); put(new SphereGeometry(1.7, 40, 24).scale(1, 1, 0.8).translate(REST.x, BALL, 24.8), a, rod);
      const coil = Array.from({ length: 200 }, (_, i) => new Vector3(Math.cos(i * 0.36) * 0.95, Math.sin(i * 0.36) * 0.95, i / 199)), c2 = new CurvePath<Vector3>();
      for (let i = 1; i < coil.length; i++) c2.add(new LineCurve3(coil[i - 1], coil[i]));
      spring = put(new TubeGeometry(c2 as never, 700, 0.17, 6), chrome); spring.position.set(REST.x, BALL, 0);
      const ap: Loop = [[0, 97], [9, 97], [17, 100.4], [2 * MID - 17, 100.4], [2 * MID - 9, 97], [LANE.x - 0.6, 97], [LANE.x - 0.6, SIZE.h + 8], [0, SIZE.h + 8]];
      put(slab([ap], 2.1, 0.7, 0.15), ink);
      const ax = sheet(1024, 128); ax.fillStyle = d.ink; ax.fillRect(0, 0, 1024, 128); ax.fillStyle = d.light; ax.font = `900 104px ${face}`; ax.textAlign = "center"; ax.textBaseline = "middle"; ax.fillText(name, 512, 70, 1000);
      put(new PlaneGeometry(27, 3.4).rotateX(-Math.PI / 2).translate(MID, 2.83, 102.9), keep(shiny("#ffffff", { map: picture(ax) })), world, false);

      // The cabinet: one long box in flat stripes, the head with its glass, four legs.
      const side = sheet(2200, 640); side.fillStyle = d.ground; side.fillRect(0, 0, 2200, 640); side.save(); side.scale(20, 20);
      stripes(side, [[-6, 26], [34, 26], [52, 8], [116, 8]], [d.a, d.b, d.light], 5.6, d.ink); side.restore();
      const art = keep(shiny("#ffffff", { map: picture(side) })), box = put(new BoxGeometry(SIZE.w + 5, 26, SIZE.h + 11), [art, art, ink, ink, a, ink] as never, low); box.position.set(SIZE.w / 2, -14.2, SIZE.h / 2 + 2.8);
      put(new CapsuleGeometry(2.5, SIZE.w + 3.4, 16, 40).rotateZ(Math.PI / 2).scale(1, 0.8, 1), chrome, low).position.set(SIZE.w / 2, 2.4, SIZE.h + 10);
      for (const p of [-1, SIZE.w + 1]) for (const q of [2, SIZE.h + 4]) put(new CylinderGeometry(1.7, 1.2, 60, 32), chrome, low).position.set(p, -56, q);
      const head = put(new BoxGeometry(BACK.w, BACK.h + 4, 14), [art, art, ink, ink, a, ink] as never, low, false); head.position.set(SIZE.w / 2, BACK.y + BACK.h / 2, BACK.z - 7);
      put(new BoxGeometry(BACK.w - 14, 20, 9), ink, low, false).position.set(SIZE.w / 2, 4, BACK.z - 6);
      boardCtx = sheet(fine ? 2480 : 930, fine ? 1840 : 690); boardTex = picture(boardCtx);
      const glass = put(new PlaneGeometry(BACK.w - 2, BACK.h), keep(new MeshBasicMaterial({ map: boardTex })), low, false); glass.name = "glass"; glass.position.set(SIZE.w / 2, BACK.y + BACK.h / 2, BACK.z + 0.12);
      for (const s of [-1, 1]) put(new CapsuleGeometry(0.8, BACK.h + 3.2, 12, 32), chrome, low, false).position.set(SIZE.w / 2 + s * (BACK.w / 2 - 0.4), BACK.y + BACK.h / 2, BACK.z + 0.4);
      for (const s of [-1, 1]) put(new CapsuleGeometry(0.8, BACK.w - 0.8, 12, 32).rotateZ(Math.PI / 2), chrome, low, false).position.set(SIZE.w / 2, BACK.y + BACK.h / 2 + s * (BACK.h / 2 + 1.6), BACK.z + 0.4);

      const fx = sheet(2048, 2048), n = d.floor.length;
      for (let i = 0; i < 24; i++) { fx.fillStyle = d.floor[i % n]; fx.fillRect(0, (i * 2048) / 24, 2048, 2048 / 24 + 1); }
      ground = put(new PlaneGeometry(1300, 1300).rotateX(-Math.PI / 2), keep(new MeshBasicMaterial({ map: picture(fx) })), low, false); ground.position.y = -86;
      // The machine's own shadow on the floor, as hard as the stripes.
      const shade = put(new PlaneGeometry(SIZE.w + 5, SIZE.h + 11).rotateX(-Math.PI / 2), keep(new MeshBasicMaterial({ color: d.ink, transparent: true, opacity: 0.28 })), low, false); shade.position.set(SIZE.w / 2 + 28, -85.7, SIZE.h / 2 + 20);
      weld(new Set([...bumpers.map((q) => q.body), ...slings.map((q) => q.mesh), ...points, gate, spring, ground, plate, glass]));
    },
    size(w, h, dpr = 1) { renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); mirror.setSize(Math.round(w * dpr * (fine ? 1 : 0.5)), Math.round(h * dpr * (fine ? 1 : 0.5))); camera.aspect = under.aspect = w / h; },
    feed(g) { if (g.tick <= 1) { hit = hit.map(() => -999); kicked = [-999, -999]; full = -999; } for (const h of g.hits) { if (h.kind === "part") hit[h.at!] = g.tick; if (h.kind === "sling") kicked[h.at!] = g.tick; if (h.kind === "full") full = g.tick; } },
    seat(aspect) {
      // Back along one line of sight until every corner of the field is in the picture.
      const wide = c01(aspect - 0.9), at: View["at"] = [26, 0, 51 - 13 * wide], dir = [0, 0.86 - 0.1 * wide, 0.51 + 0.14 * wide], corners = [[-3.5, 4, 0], [55.5, 4, 0], [-3.5, 3, 113], [55.5, 3, 113], ...(wide > 0.3 ? [[26, 24, -5]] : [])], probe = new PerspectiveCamera(30, aspect, 1, 2000), p = new Vector3();
      for (let far = 80; far < 900; far += 4) { probe.position.set(at[0] + dir[0] * far, at[1] + dir[1] * far, at[2] + dir[2] * far); probe.lookAt(...at); probe.updateMatrixWorld(); if (corners.every(([x, y, z]) => { p.set(x, y, z).project(probe); return Math.abs(p.x) < 0.99 && p.y < 0.95 && p.y > -0.98; })) break; }
      return { eye: [probe.position.x, probe.position.y, probe.position.z], at, fov: 30 };
    },
    draw(g, v) {
      if (!table) return;
      // On the page the shadows and the mirror take turns, and the ball's own picture gets one of its six sides at a time: a hundredth of a second late, and half the work.
      const odd = drawn++ % 2 === 1, whole = fine || drawn === 1;
      renderer.shadowMap.needsUpdate = whole || odd;
      lampsOf(g); board(g);
      const pull = g.phase === "ready" ? g.pull * 5 : 0, seen = g.phase === "ready" || g.phase === "play";
      ball.position.set(g.x, BALL, g.y + pull); ball.visible = seen;
      rod!.position.z = REST.y + BALL + pull; spring!.position.z = REST.y + BALL + 0.9 + pull; spring!.scale.z = 13 - pull;
      flips[0].rotation.y = -flipAngle(g.left); flips[1].rotation.y = Math.PI + flipAngle(g.right);
      gate!.visible = !g.open;
      camera.fov = v.fov; camera.up.set(...(v.up ?? [0, 1, 0])); camera.position.set(...v.eye); camera.lookAt(...v.at); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      const back = scene.background;
      if (ball.visible) {
        ball.visible = ground!.visible = false; scene.background = sky; eye.position.copy(ball.position);
        if (whole) eye.update(renderer, scene); else { const side = drawn % 6; eye.updateMatrixWorld(); renderer.setRenderTarget(cube, side); renderer.render(scene, eye.children[side] as PerspectiveCamera); renderer.setRenderTarget(null); }
        ball.visible = ground!.visible = true;
      }
      // What the lacquer mirrors: the same scene from below, without the playfield and the cabinet.
      const [ux, uy, uz] = v.up ?? [0, 1, 0];
      under.fov = v.fov; under.up.set(-ux, uy, -uz); under.position.set(v.eye[0], -v.eye[1], v.eye[2]); under.lookAt(v.at[0], -v.at[1], v.at[2]); under.updateProjectionMatrix(); under.updateMatrixWorld();
      turn.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(under.projectionMatrix).multiply(under.matrixWorldInverse);
      const was = renderer.getClearAlpha();
      if (whole || !odd) { low.visible = false; scene.background = null; renderer.setClearColor(0x000000, 0); renderer.setRenderTarget(mirror); renderer.clear(); renderer.render(scene, under);
      renderer.setRenderTarget(null); renderer.setClearAlpha(was); low.visible = true; }
      scene.background = back;
      renderer.render(scene, camera);
    },
    close() { drop(); for (const m of [chrome, clear, white, dim, dark, ball.material as Material, ball.geometry, cube, mirror, env, lamp, pmrem]) m.dispose(); renderer.dispose(); },
  };
  return stage;
}
