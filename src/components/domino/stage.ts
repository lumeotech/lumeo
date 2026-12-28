"use client";

import {
  AmbientLight, BufferAttribute, Color, DirectionalLight, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, NoToneMapping, PCFShadowMap,
  PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, ShadowMaterial, SRGBColorSpace, WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { anglesAt, PIECE, type Field, type Picture, type Run, type View } from "@/lib/domino";

/**
 * A bright studio floor with the dominoes on it: two-tone glossy plastic, one hard lamp, clean shadows. Millimeters, z up.
 * Nothing moves by itself: `draw` shows the field at one moment from one place.
 */
export type Stage = {
  show: (f: Field, r: Run, p: Picture, look: { stand: string; floor: string }) => void;
  size: (w: number, h: number, dpr?: number) => void;
  /** `t` is in seconds of the real run. `sharp`: where the shadows are needed, as x, y and a radius; the whole field when left out. */
  draw: (t: number, view: View, sharp?: [number, number, number]) => void;
  /** For the film, which puts a coin's shadow in. */
  scene: Scene;
  close: () => void;
};
const { tall: H, wide: W, thick: D } = PIECE;

/** `fine`: rounder edges, for pictures taken from close by. */
export function openStage(canvas: HTMLCanvasElement, fine = false): Stage {
  const renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene(), pmrem = new PMREMGenerator(renderer), env = pmrem.fromScene(new RoomEnvironment(), 0.02).texture;
  scene.environment = env;
  scene.environmentIntensity = 0.5;
  scene.add(new AmbientLight("#ffffff", 0.3));
  const lamp = new DirectionalLight("#ffffff", 1.95), map = Math.min(4096, renderer.capabilities.maxTextureSize);
  lamp.castShadow = true; lamp.shadow.mapSize.set(map, map); lamp.shadow.normalBias = 0.35; lamp.shadow.bias = -0.0002;
  scene.add(lamp, lamp.target);
  const camera = new PerspectiveCamera(20, 1, 10, 60000);
  camera.up.set(0, 0, 1);

  const unit = new PlaneGeometry(60000, 60000), paint = new MeshBasicMaterial(), shade = new ShadowMaterial({ opacity: 0.42 }), floor = new Mesh(unit, paint), dark = new Mesh(unit, shade);
  floor.position.z = -0.05; dark.receiveShadow = true;
  scene.add(floor, dark);

  // Both parts are drawn round the front bottom edge, which is what a domino turns on.
  const body = new RoundedBoxGeometry(D, W, H, fine ? 4 : 1, 1.1).translate(-D / 2, 0, H / 2), back = new RoundedBoxGeometry(0.9, W - 1.6, H - 1.6, fine ? 3 : 1, 0.4).translate(-D + 0.15, 0, H / 2);
  // Little light gets down between standing dominoes.
  const p = body.getAttribute("position"), tint = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) tint.fill(0.5 + 0.5 * Math.min(1, p.getZ(i) / 26), i * 3, i * 3 + 3);
  body.setAttribute("color", new BufferAttribute(tint, 3));
  const plastic = { roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06 } as const, plain = new MeshPhysicalMaterial({ ...plastic, vertexColors: true }), colored = new MeshPhysicalMaterial(plastic);
  let bodies: InstancedMesh | null = null, backs: InstancedMesh | null = null, field: Field | null = null, run: Run | null = null, now: Float32Array<ArrayBuffer> = new Float32Array(0), was: Float32Array<ArrayBuffer> = new Float32Array(0), lit = "";
  const drop = () => { for (const m of [bodies, backs]) if (m) { scene.remove(m); m.dispose(); } };

  return {
    scene,
    show(f, r, pic, { stand, floor: under }) {
      drop();
      field = f; run = r; now = new Float32Array(f.n); was = new Float32Array(f.n).fill(-1); lit = "";
      const at = new InstancedBufferAttribute(new Float32Array(f.n * 16), 16), c = new Color(), tones = new Float32Array(f.n * 3);
      at.setUsage(DynamicDrawUsage);
      bodies = new InstancedMesh(body, plain, f.n); backs = new InstancedMesh(back, colored, f.n);
      for (let i = 0; i < f.n; i++) c.set(pic.colors[pic.face[i]]).toArray(tones, i * 3);
      backs.instanceColor = new InstancedBufferAttribute(tones, 3);
      for (const m of [bodies, backs]) { m.instanceMatrix = at; m.frustumCulled = false; m.receiveShadow = true; scene.add(m); }
      bodies.castShadow = true;
      plain.color.set(stand); paint.color.set(under); scene.background = new Color(under);
      shade.color.set(under).multiplyScalar(0.12);
    },
    size(w, h, dpr = 1) { renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); camera.aspect = w / h; },
    draw(t, view, sharp) {
      if (!field || !run || !bodies) return;
      const f = field, a = anglesAt(run, t, now), e = bodies.instanceMatrix, m = e.array;
      let moved = false;
      for (let i = 0; i < f.n; i++) {
        if (Math.abs(a[i] - was[i]) < 1e-6) continue;
        moved = true; was[i] = a[i];
        const c = Math.cos(f.dir[i]), s = Math.sin(f.dir[i]), up = Math.cos(a[i]), over = Math.sin(a[i]);
        m.set([up * c, up * s, -over, 0, -s, c, 0, 0, over * c, over * s, up, 0, f.x[i] + (D / 2) * c, f.y[i] + (D / 2) * s, 0, 1], i * 16);
      }
      if (moved) e.needsUpdate = true;
      const [x0, y0, x1, y1] = f.box, [x, y, r] = sharp ?? [(x0 + x1) / 2, (y0 + y1) / 2, Math.hypot(x1 - x0, y1 - y0) / 2 + 60], key = `${x},${y},${r}`, cam = lamp.shadow.camera;
      if (key !== lit) {
        lit = key;
        lamp.target.position.set(x, y, 0);
        lamp.position.set(x - 1200, y - 3000, 3800);
        cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.near = 5000 - r * 1.2 - 400; cam.far = 5000 + r * 1.2 + 400;
        cam.updateProjectionMatrix();
      }
      camera.fov = view.fov; camera.position.set(...view.eye); camera.lookAt(...view.at);
      const far = Math.hypot(...view.eye.map((v, i) => v - view.at[i])); camera.near = Math.max(4, far * 0.05); camera.far = far * 6 + 4000;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    },
    close() {
      drop();
      for (const g of [unit, body, back]) g.dispose();
      for (const x of [paint, shade, plain, colored]) x.dispose();
      lamp.dispose(); env.dispose(); pmrem.dispose(); renderer.dispose();
    },
  };
}
