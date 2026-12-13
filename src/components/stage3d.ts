"use client";

import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector3,
  WebGLRenderer,
} from "three";
import type { Layout } from "@/lib/layout";
import type { MotionPreset } from "@/lib/motion";
import { STAGE, cameraDistance, cardFrame, fitCard, poseAt, stageColors, type CardFit } from "@/lib/motion3d";
import { drawLayout, type Assets, type Background } from "./render";

/**
 * The 3D stage of the video export, in three.js. This module is only ever imported lazily (by the 3D preview and the
 * 3D export), so three.js stays out of the studio's first load.
 *
 * Colors are written as they are: every material is a ShaderMaterial without color-space conversion, and the card's
 * texture is the layout drawn by the same canvas code as the PNG export. At rest (poseAt returns REST_POSE) the front
 * face fills whole stage pixels one to one, so the frame is the checked layout.
 */

const vec3 = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return new Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

/** Points around a rounded rectangle centred on the origin, counter-clockwise, with their outward normals. */
function outline(w: number, h: number, r: number, seg = 10) {
  const pts: [number, number, number, number][] = [];
  const corners: [number, number, number][] = [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, Math.PI / 2], [-w / 2 + r, -h / 2 + r, Math.PI], [w / 2 - r, -h / 2 + r, (3 * Math.PI) / 2]];
  for (const [cx, cy, a0] of corners) {
    for (let i = 0; i <= seg; i++) {
      const a = a0 + (i / seg) * (Math.PI / 2);
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a), Math.cos(a), Math.sin(a)]);
    }
  }
  return pts;
}

/** The front face (with UVs over the whole card), the back face and the side wall of the slab. */
function slabGeometry(f: CardFit) {
  const ring = outline(f.width, f.height, f.radius);
  const n = ring.length;
  const fan = (z: number, facing: 1 | -1, uv: boolean) => {
    const g = new BufferGeometry();
    const pos = [0, 0, z], uvs = [0.5, 0.5], idx: number[] = [];
    for (const [x, y] of ring) {
      pos.push(x, y, z);
      uvs.push(x / f.width + 0.5, y / f.height + 0.5);
    }
    for (let i = 0; i < n; i++) {
      const a = 1 + i, b = 1 + ((i + 1) % n);
      if (facing === 1) idx.push(0, a, b); else idx.push(0, b, a);
    }
    g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
    if (uv) g.setAttribute("uv", new BufferAttribute(new Float32Array(uvs), 2));
    g.setIndex(idx);
    return g;
  };
  const side = new BufferGeometry();
  const pos: number[] = [], nor: number[] = [], back: number[] = [], idx: number[] = [];
  for (const [x, y, nx, ny] of ring) {
    pos.push(x, y, 0, x, y, -f.depth);
    nor.push(nx, ny, 0, nx, ny, 0);
    back.push(0, 1);
  }
  for (let i = 0; i < n; i++) {
    const a = 2 * i, b = 2 * ((i + 1) % n);
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  side.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  side.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3));
  side.setAttribute("aBack", new BufferAttribute(new Float32Array(back), 1));
  side.setIndex(idx);
  return { front: fan(0, 1, true), back: fan(-f.depth, -1, false), side };
}

const BG_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }`;

const BG_FRAG = /* glsl */ `
uniform vec3 uGround; uniform vec3 uGlow; uniform vec3 uGlow2; uniform float uTime; uniform float uLight;
varying vec2 vUv;
void main() {
  vec2 p = vUv - 0.5; p.x *= ${(STAGE.width / STAGE.height).toFixed(5)};
  vec2 a = vec2(-0.58 + 0.05 * sin(uTime * 0.45), 0.30 + 0.03 * cos(uTime * 0.35));
  vec2 b = vec2(0.62 + 0.04 * cos(uTime * 0.3), -0.34 + 0.04 * sin(uTime * 0.4));
  vec3 c = uGround;
  c = mix(c, uGlow, exp(-dot(p - a, p - a) * 3.2) * 0.30);
  c = mix(c, uGlow2, exp(-dot(p - b, p - b) * 4.0) * 0.16);
  float v = smoothstep(0.4, 1.15, length(p * vec2(0.8, 1.3)));
  c *= 1.0 - v * mix(0.42, 0.12, uLight);
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  gl_FragColor = vec4(c + (n - 0.5) / 255.0, 1.0);
}`;

const GLOW_VERT = /* glsl */ `
varying vec2 vP;
void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const GLOW_FRAG = /* glsl */ `
uniform vec3 uGlow; uniform vec2 uHalf; uniform float uRadius; uniform float uFall; uniform float uStrength;
varying vec2 vP;
void main() {
  vec2 q = abs(vP) - uHalf + uRadius;
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius;
  float a = exp(-max(d, 0.0) / uFall) * uStrength;
  gl_FragColor = vec4(uGlow, a);
}`;

const FRONT_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const FRONT_FRAG = /* glsl */ `
uniform sampler2D uMap; uniform vec3 uGround; uniform float uAlpha; uniform float uSweep; uniform float uSweepStrength; uniform float uTilt;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(uMap, vUv).rgb;
  c *= 1.0 - 0.45 * uTilt;
  float s = vUv.x + (vUv.y - 0.5) * 0.4 - uSweep;
  c += exp(-s * s / 0.006) * uSweepStrength;
  gl_FragColor = vec4(mix(uGround, c, uAlpha), 1.0);
}`;

const SIDE_VERT = /* glsl */ `
attribute float aBack;
varying vec3 vN; varying float vBack;
void main() { vN = normalize(normalMatrix * normal); vBack = aBack; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const SIDE_FRAG = /* glsl */ `
uniform vec3 uEdge; uniform vec3 uGround; uniform float uAlpha;
varying vec3 vN; varying float vBack;
void main() {
  vec3 l = normalize(vec3(0.45, 0.7, 0.55));
  float d = max(dot(normalize(vN), l), 0.0);
  vec3 c = uEdge * (0.42 + 0.58 * d) + (1.0 - vBack) * 0.12;
  gl_FragColor = vec4(mix(uGround, c, uAlpha), 1.0);
}`;

const SOLID_FRAG = /* glsl */ `
uniform vec3 uColor;
void main() { gl_FragColor = vec4(uColor, 1.0); }`;

const SOLID_VERT = /* glsl */ `
void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export type Stage3D = {
  /** Draws the clip at time t (seconds) on the stage's canvas. */
  render: (t: number) => void;
  dispose: () => void;
  fit: CardFit;
};

/**
 * Builds the stage on `canvas`, rendering at `width` × `height` (1920 × 1080 for the export; smaller for the preview,
 * which scales the whole stage). The layout's assets must already be loaded.
 */
export function createStage3D(canvas: HTMLCanvasElement, l: Layout, assets: Assets, bg: Background, opts: { width: number; height: number; preset: MotionPreset; seconds: number }): Stage3D {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(1);
  renderer.setSize(opts.width, opts.height, false);

  const fit = fitCard(l.width, l.height);
  const colors = stageColors(bg.palette.length ? bg.palette : [l.ground], l.ground);
  const scene = new Scene();
  const D = cameraDistance();
  const camera = new PerspectiveCamera(STAGE.fov, STAGE.width / STAGE.height, 10, D + 6000);
  camera.position.set(0, 0, D);
  camera.lookAt(0, 0, 0);

  // The card's face: the layout drawn at the card's own pixel size.
  const face = document.createElement("canvas");
  face.width = fit.width;
  face.height = fit.height;
  const ctx = face.getContext("2d", { alpha: false })!;
  const map = new CanvasTexture(face);
  map.generateMipmaps = true;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const ground = vec3(colors.ground);
  const bgMat = new ShaderMaterial({ vertexShader: BG_VERT, fragmentShader: BG_FRAG, depthTest: false, depthWrite: false, uniforms: { uGround: { value: ground }, uGlow: { value: vec3(colors.glow) }, uGlow2: { value: vec3(colors.glow2) }, uTime: { value: 0 }, uLight: { value: colors.light ? 1 : 0 } } });
  const bgMesh = new Mesh(new PlaneGeometry(2, 2), bgMat);
  bgMesh.frustumCulled = false;
  bgMesh.renderOrder = -10;
  scene.add(bgMesh);

  const geo = slabGeometry(fit);
  const frontMat = new ShaderMaterial({ vertexShader: FRONT_VERT, fragmentShader: FRONT_FRAG, uniforms: { uMap: { value: map }, uGround: { value: ground }, uAlpha: { value: 0 }, uSweep: { value: 0 }, uSweepStrength: { value: 0 }, uTilt: { value: 0 } } });
  const sideMat = new ShaderMaterial({ vertexShader: SIDE_VERT, fragmentShader: SIDE_FRAG, uniforms: { uEdge: { value: vec3(colors.edge) }, uGround: { value: ground }, uAlpha: { value: 0 } } });
  const backMat = new ShaderMaterial({ vertexShader: SOLID_VERT, fragmentShader: SOLID_FRAG, uniforms: { uColor: { value: ground.clone().multiplyScalar(0.85) } } });
  const pad = Math.round(Math.min(fit.width, fit.height) * 0.4);
  const glowMat = new ShaderMaterial({
    vertexShader: GLOW_VERT, fragmentShader: GLOW_FRAG, transparent: true, depthWrite: false,
    uniforms: { uGlow: { value: vec3(colors.glow) }, uHalf: { value: [fit.width / 2, fit.height / 2] }, uRadius: { value: fit.radius }, uFall: { value: pad * 0.32 }, uStrength: { value: 0 } },
  });

  const card = new Group();
  const glow = new Mesh(new PlaneGeometry(fit.width + 2 * pad, fit.height + 2 * pad), glowMat);
  glow.position.z = -fit.depth - 2;
  card.add(glow, new Mesh(geo.side, sideMat), new Mesh(geo.back, backMat), new Mesh(geo.front, frontMat));
  scene.add(card);

  let faceSettled = false;
  const drawFace = (t: number) => {
    const frame = cardFrame(l, opts.preset, t, opts.seconds);
    const still = frame.layers.every((p) => p.alpha === 1 && p.wipe === 1 && p.scale === 1 && p.dx === 0 && p.dy === 0) && frame.lines.every((ls) => !ls || ls.every((p) => p.alpha === 1 && p.wipe === 1 && p.scale === 1 && p.dx === 0 && p.dy === 0));
    const moving = assets.scene?.(t) ?? false;
    if (still && !moving && faceSettled) return;
    ctx.setTransform(fit.width / l.width, 0, 0, fit.height / l.height, 0, 0);
    ctx.clearRect(0, 0, l.width, l.height);
    drawLayout(ctx, l, assets, bg, frame);
    map.needsUpdate = true;
    faceSettled = still && !moving;
  };

  return {
    fit,
    render(t: number) {
      drawFace(t);
      const p = poseAt(t, opts.seconds);
      card.position.set(p.x, p.y, p.z);
      card.rotation.set(p.rx, p.ry, p.rz);
      frontMat.uniforms.uAlpha.value = p.alpha;
      frontMat.uniforms.uSweep.value = p.sweep;
      frontMat.uniforms.uSweepStrength.value = p.sweepStrength;
      frontMat.uniforms.uTilt.value = p.tilt;
      sideMat.uniforms.uAlpha.value = p.alpha;
      glowMat.uniforms.uStrength.value = (colors.light ? 0.3 : 0.42) * p.alpha;
      bgMat.uniforms.uTime.value = t;
      renderer.render(scene, camera);
    },
    dispose() {
      for (const g of [geo.front, geo.back, geo.side, glow.geometry, bgMesh.geometry]) g.dispose();
      for (const m of [frontMat, sideMat, backMat, glowMat, bgMat]) m.dispose();
      map.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
