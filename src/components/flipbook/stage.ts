"use client";

import {
  AmbientLight, BackSide, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, CubeUVReflectionMapping, DataTexture, DirectionalLight, DoubleSide, DynamicDrawUsage, ExtrudeGeometry, Group, HalfFloatType, LinearFilter,
  Mesh, MeshBasicMaterial, MeshPhysicalMaterial, NoToneMapping, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Scene, ShadowMaterial, Shape, SRGBColorSpace, TubeGeometry, Vector3, WebGLRenderer,
} from "three";
import { bend, CARD, curlAt, FREE, LEAVES, LOOP, PAGE, SHEET, THICK, type Book } from "@/lib/flipbook";
import { paintLeaf } from "./draw";
import { SUN, type View } from "./flat";
import { ROOM } from "./room";

/**
 * The flipbook as a thing: 48 sheets and two glossy cards held by a clip, on a floor in hard daylight. Millimeters, x
 * from the hinge to the free edge, y up the page, z up from the floor. Nothing moves by itself: `pose` sets every leaf,
 * `draw` shows it from one place.
 */
export { deskView } from "./flat";
export type Model = {
  root: Group;
  clip: Group;
  leaves: Mesh[];
  show: (b: Book) => void;
  /** `curl`: how hard the thumb bends the edge up. */
  pose: (turn: ArrayLike<number>, pos: number, curl: number) => void;
  /** For the film: another picture on the front of one leaf. */
  print: (leaf: number, paint: (x: CanvasRenderingContext2D) => void) => void;
  close: () => void;
};
export type Stage = { scene: Scene; add: () => Model; floor: (hex: string) => void; size: (w: number, h: number, dpr?: number) => void; draw: (v: View, reach?: [number, number, number]) => void; /** Builds the shaders beside the page; a drawing before that waits for them. */ ready: () => Promise<void>; close: () => void };

const N = 30, H2 = PAGE.h / 2, B = PAGE.bind;

/** The light of a studio room, stored: made here it held the page for seconds. */
function room(): DataTexture {
  const b = Uint8Array.from(atob(ROOM), (c) => c.charCodeAt(0)), v = new Uint16Array(b.buffer), px = new Uint16Array(v.length * 4);
  v.forEach((h, i) => px.set([h, h, h, 0x3c00], i * 4));
  const t = new DataTexture(px, 336, 256, undefined, HalfFloatType, undefined, undefined, undefined, LinearFilter, LinearFilter);
  t.mapping = CubeUVReflectionMapping; t.needsUpdate = true;
  return t;
}

/** `sharp`: the width of a page's picture in pixels. */
export function openStage(canvas: HTMLCanvasElement, sharp = 1024): Stage {
  const renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene(), env = room();
  scene.environment = env;
  scene.environmentIntensity = 0.42;
  scene.add(new AmbientLight("#ffffff", 0.5));
  const sun = new DirectionalLight("#fffaf0", 1.8), map = Math.min(4096, renderer.capabilities.maxTextureSize);
  sun.castShadow = true; sun.shadow.mapSize.set(map, map); sun.shadow.normalBias = 0.12; sun.shadow.bias = -0.0004;
  scene.add(sun, sun.target);
  const camera = new PerspectiveCamera(30, 1, 4, 5000);
  camera.up.set(0, 0, 1);
  const plane = new PlaneGeometry(6000, 6000), paint = new MeshBasicMaterial(), shadow = new ShadowMaterial({ opacity: 0.34 }), floor = new Mesh(plane, paint), under = new Mesh(plane, shadow);
  floor.position.z = -0.4; under.position.z = -0.35; under.receiveShadow = true;
  scene.add(floor, under);
  const blank = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true;
  let building: Promise<unknown> | null = null;
  const models: Model[] = [], aniso = renderer.capabilities.getMaxAnisotropy();

  function add(): Model {
    const root = new Group(), clip = new Group(), side = new Float32Array((N + 1) * 3);
    scene.add(root); root.add(clip);
    // Front, back and rim share their places; each has its own way of taking the light.
    const V = N + 2, per = V * 2, geos: BufferGeometry[] = [], leaves: Mesh[] = [], mats: MeshPhysicalMaterial[] = [];
    // Every material has a picture and a coat, if only a blank and a trace: then all of them share one shader.
    const same = { map: blank, clearcoat: 1e-5, side: DoubleSide } as const;
    // Little glare on the pages, or the brand's colors come out pale.
    const paper = { ...same, specularIntensity: 0.12, roughness: 0.5, clearcoat: 0.05, clearcoatRoughness: 0.3 } as const, gloss = { ...same, specularIntensity: 0.4, roughness: 0.6, clearcoat: 0.05, clearcoatRoughness: 0 } as const;
    const index: number[] = [], quad = (a: number, b: number, c: number, d: number) => index.push(a, b, c, b, d, c);
    for (let i = 0; i < V - 1; i++) quad(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    const front = index.length;
    for (let i = 0; i < V - 1; i++) quad(per + i * 2, per + i * 2 + 1, per + i * 2 + 2, per + i * 2 + 3);
    const back = index.length - front, rim = per * 2;
    for (const s of [0, 1]) for (let i = 0; i < V - 1; i++) quad(rim + s * per + i * 2, rim + s * per + i * 2 + 2, rim + s * per + i * 2 + 1, rim + s * per + i * 2 + 3);
    quad(rim + 2 * per, rim + 2 * per + 1, rim + 2 * per + 2, rim + 2 * per + 3); quad(rim + 2 * per + 4, rim + 2 * per + 5, rim + 2 * per + 6, rim + 2 * per + 7);
    const total = rim + 2 * per + 8, uv = new Float32Array(total * 2);
    for (let i = 0; i < V; i++) for (const s of [0, 1]) { const u = i === 0 ? 0 : (B + ((i - 1) / N) * FREE) / PAGE.w; uv.set([u, s], (i * 2 + s) * 2); }
    for (let i = 0; i < LEAVES; i++) {
      const g = new BufferGeometry(), card = i === 0 || i === LEAVES - 1;
      for (const [k, n] of [["position", 3], ["normal", 3]] as const) { const a = new BufferAttribute(new Float32Array(total * n), n); a.setUsage(DynamicDrawUsage); g.setAttribute(k, a); }
      g.setAttribute("uv", new BufferAttribute(uv, 2)); g.setIndex(index);
      g.addGroup(0, front, 0); g.addGroup(front, back, 1); g.addGroup(front + back, index.length - front - back, 2);
      const set = [new MeshPhysicalMaterial(card ? gloss : paper), new MeshPhysicalMaterial(card ? gloss : paper), new MeshPhysicalMaterial({ ...same, roughness: 0.9 })], m = new Mesh(g, set);
      m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
      geos.push(g); mats.push(...set); leaves.push(m); root.add(m);
    }
    // The clip: a bent plate of glossy steel and two wire loops.
    const steel = new MeshPhysicalMaterial({ ...same, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.03 }), wire = new MeshPhysicalMaterial({ ...same, color: "#f2f4f8", metalness: 1, roughness: 0.12, shadowSide: BackSide });
    {
      const s = new Shape(), t = THICK, pts: [number, number][] = [[-7, t + 0.15], [-18.4, t + 6.4], [-19.6, t + 5.4], [-19.6, -0.3], [-7, -0.3], [-7, 0], [-18.6, 0.3], [-18.6, t + 5], [-7, t - 0.1]].map(([x, z]) => [x, z]) as [number, number][];
      pts.forEach(([x, z], i) => (i ? s.lineTo(x, z) : s.moveTo(x, z)));
      const body = new ExtrudeGeometry(s, { depth: 34, bevelEnabled: true, bevelSize: 0.28, bevelThickness: 0.28, bevelSegments: 3 }).rotateX(Math.PI / 2).translate(0, 17, 0), lip = new TubeGeometry(new CatmullRomCurve3([new Vector3(-7, 17.2, t + 0.75), new Vector3(-7, -17.2, t + 0.75)]), 2, 0.85, 14);
      const loop = new TubeGeometry(new CatmullRomCurve3(LOOP.map(([x, y, z]) => new Vector3(x, y, t + z))), 120, 0.72, 14);
      for (const [g, m] of [[body, steel], [lip, steel], [loop, wire]] as const) { const q = new Mesh(g, m); q.castShadow = true; q.receiveShadow = true; clip.add(q); geos.push(g); }
    }
    // Only the pages in sight have a picture; it is drawn when they come up.
    const POOL = 16, pool: { leaf: number; canvas: HTMLCanvasElement; tex: CanvasTexture; used: number }[] = [], own = new Map<number, (x: CanvasRenderingContext2D) => void>();
    let book: Book | null = null, clock = 0;
    const picture = (leaf: number) => {
      let p = pool.find((q) => q.leaf === leaf);
      if (!p) {
        if (pool.length < POOL) { const c = document.createElement("canvas"); c.width = sharp; c.height = Math.round((sharp * PAGE.h) / PAGE.w); const tex = new CanvasTexture(c); tex.colorSpace = SRGBColorSpace; tex.anisotropy = aniso; p = { leaf, canvas: c, tex, used: 0 }; pool.push(p); }
        else { p = pool.reduce((a, b) => (b.used < a.used ? b : a)); for (const m of mats) if (m.map === p.tex) m.map = blank; p.leaf = leaf; }
        const x = p.canvas.getContext("2d")!;
        x.setTransform(1, 0, 0, 1, 0, 0);
        if (own.has(leaf)) own.get(leaf)!(x); else paintLeaf(x, book!, leaf);
        p.tex.needsUpdate = true;
      }
      p.used = ++clock;
      return p.tex;
    };
    const model: Model = {
      root, clip, leaves,
      show(b) {
        book = b; own.clear();
        for (const p of pool) p.leaf = -1;
        for (let i = 0; i < LEAVES; i++) {
          const card = i === 0 || i === LEAVES - 1, ground = card ? b.cover : b.paper;
          mats[i * 3].map = blank; mats[i * 3].color.set(ground); mats[i * 3 + 1].color.set(ground);
          // Every other edge is a little darker, or the block would be one flat side.
          mats[i * 3 + 2].color.set(ground).multiplyScalar(card ? 0.85 : i % 2 ? 0.98 : 0.74);
        }
        steel.color.set(b.edge);
      },
      print(leaf, f) { own.set(leaf, f); const p = pool.find((q) => q.leaf === leaf); if (p) p.leaf = -1; },
      pose(turn, pos, curl) {
        if (!book) return;
        let shown = false, air = 0;
        for (let i = 0; i < LEAVES; i++) {
          bend(i, turn[i], curlAt(i, pos, curl), N, side);
          const g = geos[i], P = g.getAttribute("position").array as Float32Array, Q = g.getAttribute("normal").array as Float32Array, card = i === 0 || i === LEAVES - 1, t = (card ? CARD : SHEET * 0.96) / 2, half = card ? H2 + 0.15 : H2; // The covers stand out a hair, so their edge never flickers into the pages'.
          const put = (v: number, x: number, y: number, z: number, a: number, b: number, c: number) => { P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z; Q[v * 3] = a; Q[v * 3 + 1] = b; Q[v * 3 + 2] = c; };
          for (let k = 0; k < V; k++) {
            const j = Math.max(0, k - 1) * 3, x = k ? side[j] : -B, z = side[j + 1], a = k ? side[j + 2] : 0, nx = -Math.sin(a), nz = Math.cos(a);
            for (const s of [0, 1]) {
              const y = s ? half : -half, v = k * 2 + s;
              put(v, x + nx * t, y, z + nz * t, nx, 0, nz);
              put(per + v, x - nx * t, y, z - nz * t, -nx, 0, -nz);
              // The long sides, then the two ends below.
              for (const e of [0, 1]) put(rim + e * per + k * 2 + s, x + (s ? nx : -nx) * t, e ? half : -half, z + (s ? nz : -nz) * t, 0, e ? 1 : -1, 0);
            }
            if (k === 0 || k === V - 1) for (const s of [0, 1]) for (const f of [0, 1]) put(rim + 2 * per + (k ? 4 : 0) + s * 2 + f, x + (f ? nx : -nx) * t, s ? half : -half, z + (f ? nz : -nz) * t, (k ? 1 : -1) * Math.cos(a), 0, (k ? 1 : -1) * Math.sin(a));
          }
          g.getAttribute("position").needsUpdate = true; g.getAttribute("normal").needsUpdate = true;
          // A page shows while it is in the air, and the first one still lying does too. When all go at once, the first ones hide the rest.
          const front = mats[i * 3], see = (turn[i] > 0 && turn[i] < 1 && ++air < POOL) || (turn[i] === 0 && !shown);
          if (turn[i] === 0) shown = true;
          front.map = see ? picture(i) : blank;
          front.color.set(see ? "#ffffff" : card ? book.cover : book.paper);
        }
      },
      close() {
        scene.remove(root);
        for (const g of geos) g.dispose();
        for (const m of [...mats, steel, wire]) m.dispose();
        for (const p of pool) p.tex.dispose();
      },
    };
    models.push(model);
    return model;
  }

  return {
    scene, add,
    floor(hex) { paint.color.set(hex); scene.background = new Color(hex); shadow.color.set(hex).multiplyScalar(0.1); },
    size(w, h, dpr = 1) { renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); camera.aspect = w / h; },
    draw(v, [x, y, r] = [0, 0, 105]) {
      const c = sun.shadow.camera;
      sun.target.position.set(x, y, 0); sun.position.set(x + SUN[0], y + SUN[1], SUN[2]);
      c.left = c.bottom = -r; c.right = c.top = r; c.near = 420 - r * 1.3 - 60; c.far = 420 + r * 1.3 + 60; c.updateProjectionMatrix();
      camera.fov = v.fov; camera.position.set(...v.eye); camera.lookAt(...v.at);
      const far = Math.hypot(...v.eye.map((q, i) => q - v.at[i])); camera.near = Math.max(1, far * 0.05); camera.far = far * 8 + 500; camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    },
    async ready() { building = renderer.compileAsync(scene, camera); await building; building = null; },
    close() {
      const end = () => { for (const m of models) m.close(); plane.dispose(); paint.dispose(); shadow.dispose(); sun.dispose(); env.dispose(); blank.dispose(); renderer.dispose(); };
      // three is still asking after its materials while it builds.
      if (building) void building.finally(end); else end();
    },
  };
}
