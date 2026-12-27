"use client";

import {
  AmbientLight, BufferAttribute, BufferGeometry, CanvasTexture, Color, DirectionalLight, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, NoToneMapping, PCFSoftShadowMap,
  PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, ShadowMaterial, SRGBColorSpace, Vector3, WebGLRenderer, type Material,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Sculpture } from "@/lib/shadow";

/**
 * The corner of a bright room: the object in the middle, a light for each wall, and on each wall the shadow in that
 * logo's own color. Millimetres, z up. Nothing moves by itself: `turn` draws one frame.
 */
export type Stage = { show: (s: Sculpture, colors: { a: string; b: string }) => void; size: (w: number, h: number, dpr?: number) => void; turn: (angle: number) => void; close: () => void };

/** A wall as painted plaster lit from its middle: a plain color looks like a blank page. */
function plaster(mid: string, edge: string, x: number, y: number) {
  const c = document.createElement("canvas"), n = 512;
  c.width = c.height = n;
  const g = c.getContext("2d")!, f = g.createRadialGradient(n * x, n * y, 0, n * x, n * y, n * 0.95);
  f.addColorStop(0, mid); f.addColorStop(1, edge);
  g.fillStyle = f; g.fillRect(0, 0, n, n);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

const PAD = 1.5;
/** A blurred square, two thirds of the picture wide. */
function patch() {
  const c = document.createElement("canvas"), n = 256, in_ = (n * (1 - 1 / PAD)) / 2, g = c.getContext("2d")!;
  c.width = c.height = n;
  g.shadowColor = "rgba(38,26,14,0.75)"; g.shadowBlur = in_ * 0.95; g.shadowOffsetX = n * 2;
  g.fillRect(in_ - n * 2, in_, n - in_ * 2, n - in_ * 2);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export function openStage(canvas: HTMLCanvasElement): Stage {
  const renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  const scene = new Scene(), pmrem = new PMREMGenerator(renderer), env = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environment = env;
  scene.environmentIntensity = 0.75;
  scene.add(new AmbientLight("#ffffff", 0.25));
  const camera = new PerspectiveCamera(24, 1, 10, 20000);
  camera.up.set(0, 0, 1);

  const light = (map: number) => { const l = new DirectionalLight("#ffffff", 1.5); l.castShadow = true; l.shadow.mapSize.set(map, map); l.shadow.bias = -0.0004; scene.add(l, l.target); return l; };
  const front = light(2048), side = light(2048);

  const unit = new PlaneGeometry(1, 1), textures = [plaster("#F7F2EA", "#CDC4B6", 0.3, 0.6), plaster("#EFE8DD", "#BDB3A4", 0.7, 0.6), plaster("#E4DBCD", "#B4A999", 0.5, 0.5)];
  /** The painted surface and, a hair in front of it, the shadow that falls on it. */
  const surface = (i: number) => {
    const paint = new Mesh(unit, new MeshBasicMaterial({ map: textures[i] })), shade = new Mesh(unit, new ShadowMaterial({ opacity: 0.94 })), g = new Group();
    shade.receiveShadow = true;
    shade.position.z = 0.05;
    g.add(paint, shade);
    scene.add(g);
    return { g, shade };
  };
  const back = surface(0), left = surface(1), floor = surface(2);
  floor.shade.visible = false;
  back.g.rotation.x = Math.PI / 2;
  left.g.rotation.set(Math.PI / 2, Math.PI / 2, 0, "XYZ");

  const lacquer = new MeshPhysicalMaterial({ color: "#1B1D24", roughness: 0.16, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.04 }), root = new Group();
  scene.add(root);
  // The soft dark patch an object leaves on the floor around it.
  const under = new Mesh(unit, new MeshBasicMaterial({ map: (textures[3] = patch()), transparent: true, depthWrite: false }));
  under.position.z = 0.1;
  root.add(under);
  let object: Mesh | null = null, frame = { w: 1, h: 1, half: 100, tall: 84 };

  /** Far enough back that both shadows are in the picture, whatever its shape. */
  const look = () => {
    const { w, h, half, tall } = frame, tan = Math.tan((camera.fov * Math.PI) / 360), aspect = w / h;
    camera.aspect = aspect;
    const away = Math.max((half * 1.08) / (tan * aspect), (tall * 0.86) / tan) + half * 0.5, at = new Vector3(-half * 0.1, half * 0.1, tall * 0.47), dir = new Vector3(1, -1, 0.42).normalize();
    camera.position.copy(at).addScaledVector(dir, away);
    camera.lookAt(at);
    camera.updateProjectionMatrix();
  };
  const aim = (l: DirectionalLight, from: [number, number, number], to: [number, number, number], box: [number, number, number, number], far: number) => {
    l.position.set(...from); l.target.position.set(...to);
    const c = l.shadow.camera;
    [c.left, c.right, c.bottom, c.top] = box; c.near = 1; c.far = far;
    c.up.set(0, 0, 1);
    c.updateProjectionMatrix();
    l.shadow.needsUpdate = true;
  };

  return {
    show(s, colors) {
      if (object) { root.remove(object); object.geometry.dispose(); }
      const g = new BufferGeometry();
      g.setAttribute("position", new BufferAttribute(new Float32Array(s.mesh.pos), 3));
      g.setIndex(s.mesh.tri);
      object = new Mesh(toCreasedNormals(g, Math.PI / 7), lacquer);
      g.dispose();
      object.castShadow = object.receiveShadow = true;
      root.add(object);
      const [w, d, h] = s.size, reach = Math.hypot(w, d) / 2 + 4, D = Math.max(w, d) * 0.72 + reach * 0.95, far = D * 4, room = D * 14;
      back.g.position.set(room / 2 - D, D, room / 2); back.g.scale.set(room, room, 1);
      left.g.position.set(-D, D - room / 2, room / 2); left.g.scale.set(room, room, 1);
      floor.g.position.set(room / 2 - D, D - room / 2, 0); floor.g.scale.set(room, room, 1);
      (back.shade.material as ShadowMaterial).color.set(colors.a);
      (left.shade.material as ShadowMaterial).color.set(colors.b);
      // The lights' boxes start just over the floor: a beam along it would drag the base's shadow all the way to the wall.
      const mid = h / 2 + 0.4, box: [number, number, number, number] = [-reach, reach, -h / 2, h / 2 + 4];
      aim(front, [0, -far / 2, mid], [0, 0, mid], box, far);
      aim(side, [far / 2, 0, mid], [0, 0, mid], box, far);
      under.scale.set(w * PAD, d * PAD, 1);
      frame = { ...frame, half: (D + Math.max(w, d) / 2) * Math.SQRT1_2 * 1.02, tall: h };
      look();
    },
    size(w, h, dpr = 1) { renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); frame = { ...frame, w, h }; look(); },
    turn(angle) { root.rotation.z = angle; renderer.render(scene, camera); },
    close() {
      object?.geometry.dispose(); lacquer.dispose(); unit.dispose();
      for (const t of textures) t.dispose();
      under.material.dispose();
      for (const { g } of [back, left, floor]) for (const m of g.children) ((m as Mesh).material as Material).dispose();
      for (const l of [front, side]) l.dispose();
      env.dispose(); pmrem.dispose(); renderer.dispose();
    },
  };
}
