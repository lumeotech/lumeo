"use client";

import {
  ACESFilmicToneMapping, Box3, BufferAttribute, BufferGeometry, CircleGeometry, Color, DirectionalLight, Group, Mesh, MeshPhysicalMaterial, PCFSoftShadowMap,
  PerspectiveCamera, PMREMGenerator, Scene, SRGBColorSpace, Vector3, WebGLRenderer,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Mesh as PrintMesh, Model } from "@/lib/print";

/** The printed object under studio light, glossy like fresh PLA, turning slowly until someone grabs it. Millimetres throughout. */
export type Stage = { show: (m: Model, colors: { base: string; logo: string; mark: string }, reframe: boolean) => void; close: () => void };

const plastic = (color: string) => new MeshPhysicalMaterial({ color: new Color(color), roughness: 0.24, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06 });

function geometry(m: PrintMesh) {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(m.pos), 3));
  g.setIndex(m.tri);
  // Smooth round the curves, sharp where a wall meets a face.
  return toCreasedNormals(g, Math.PI / 5);
}

export function openStage(canvas: HTMLCanvasElement, calm: boolean): Stage {
  const renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.85;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  const scene = new Scene(), pmrem = new PMREMGenerator(renderer), env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  scene.background = new Color("#0c0c0f");
  const camera = new PerspectiveCamera(32, 1, 1, 5000), controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.autoRotate = !calm;
  controls.autoRotateSpeed = 1.4;
  controls.addEventListener("start", () => { controls.autoRotate = false; });
  const sun = new DirectionalLight("#ffffff", 1.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  scene.add(sun, sun.target);
  const floor = new Mesh(new CircleGeometry(1, 96), new MeshPhysicalMaterial({ color: "#101014", roughness: 0.7, envMapIntensity: 0.12, clearcoat: 0.5, clearcoatRoughness: 0.25 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  let shown: Group | null = null;

  const fit = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const watch = new ResizeObserver(fit);
  watch.observe(canvas);
  fit();
  renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });

  return {
    show(model, colors, reframe) {
      if (shown) {
        scene.remove(shown);
        shown.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); o.material.dispose(); } });
      }
      // The print is z-up; three.js is y-up.
      const root = new Group();
      root.rotation.x = -Math.PI / 2;
      const place = (mesh: PrintMesh, color: string, stand?: Model["bodies"][number]["stand"]) => {
        const holder = new Group(), m = new Mesh(geometry(mesh), plastic(color));
        m.castShadow = m.receiveShadow = true;
        if (stand) { holder.rotation.x = stand.rx; holder.position.set(...stand.t); }
        holder.add(m);
        root.add(holder);
      };
      for (const b of model.bodies) place(b.mesh, b.part === "logo" ? colors.logo : colors.base, b.stand);
      if (model.thin) place(model.thin, colors.mark, model.bodies.find((b) => b.part === "logo")?.stand);
      const outer = new Group();
      outer.add(root);
      outer.updateMatrixWorld(true);
      const box = new Box3().setFromObject(outer), mid = box.getCenter(new Vector3()), size = box.getSize(new Vector3());
      root.position.set(-mid.x, -box.min.y, -mid.z);
      scene.add(outer);
      shown = outer;
      const r = Math.max(size.x, size.y, size.z);
      floor.scale.setScalar(r * 14);
      sun.position.set(r * 0.8, r * 2.2, r * 1.2);
      const s = sun.shadow.camera;
      s.left = s.bottom = -r; s.right = s.top = r; s.near = 1; s.far = r * 6;
      s.updateProjectionMatrix();
      if (reframe) {
        controls.target.set(0, size.y * 0.4, 0);
        camera.position.set(r * 0.35, r * 1.35, r * 2.5);
        controls.minDistance = r * 0.6;
        controls.maxDistance = r * 5;
        controls.update();
      }
    },
    close() {
      renderer.setAnimationLoop(null);
      watch.disconnect();
      controls.dispose();
      env.dispose();
      pmrem.dispose();
      shown?.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); o.material.dispose(); } });
      renderer.dispose();
    },
  };
}
