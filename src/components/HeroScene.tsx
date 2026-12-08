"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/**
 * The hero's 3D layer, drawn over the hero (it never takes clicks; the page underneath stays usable):
 * - A ring of six real Lumeo visuals around the headline, planned by the layout engine with Lumeo's kit in every
 *   format. The back of the ring sits small and far, the front large and near; it turns slowly, faster as you scroll.
 *   A card under the pointer lifts, and a click opens the studio.
 * - One short amber stroke under the start of the headline and two Lumeo sunbursts built in 3D from the logo's twelve
 *   rays. None of them touches the words.
 * - A field of small sparks.
 *
 * Kept light on purpose:
 * - three.js and the card drawing load only after the page is idle, as their own chunks; the page looks right without
 *   them (the CSS glow stays underneath).
 * - About 20 draw calls, textures at most 512 px, pixel ratio capped at 1.25, no post-processing.
 * - Phones and browsers that ask to save data skip it. It stops drawing when the hero is off screen or the tab is
 *   hidden, and draws one still frame for people who prefer reduced motion. Without WebGL it simply does not appear.
 */

/** Shader colors are written as raw sRGB values, the same numbers as the site's CSS. */
const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] as [number, number, number];
};
const SUNSET = ["#ffb627", "#ff6b35", "#e0348c", "#7b3fe4"];

const CARD_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const CARD_FRAG = /* glsl */ `
uniform sampler2D map; uniform float uAspect; uniform float uOpacity; uniform float uTime; uniform float uPhase; uniform float uLift;
uniform vec3 uEdgeA; uniform vec3 uEdgeB;
varying vec2 vUv;
float sdRound(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  float d = sdRound(p, vec2(uAspect * 0.5, 0.5), 0.05);
  float aa = fwidth(d);
  float inside = 1.0 - smoothstep(-aa, aa, d);
  vec3 col = texture2D(map, vUv).rgb;
  // A light that sweeps across the card now and then.
  float sweep = fract(uTime * 0.07 + uPhase) * 3.0 - 1.0;
  float x = (p.x / uAspect + p.y * 0.55) - sweep;
  col += vec3(1.0, 0.96, 0.9) * exp(-x * x * 90.0) * 0.2;
  col += uLift * 0.06;
  // Glass edge in the sunset gradient.
  float rim = 1.0 - smoothstep(0.0, 0.012 + aa, abs(d + 0.006));
  col = mix(col, mix(uEdgeA, uEdgeB, vUv.x * 0.7 + vUv.y * 0.3), rim * (0.75 + 0.25 * uLift));
  gl_FragColor = vec4(col, inside * uOpacity);
}`;

const GLOW_FRAG = /* glsl */ `
uniform float uAspect; uniform float uOpacity; uniform vec3 uColor;
varying vec2 vUv;
float sdRound(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0) * 1.7;
  float d = max(sdRound(p, vec2(uAspect * 0.5, 0.5), 0.1), 0.0);
  float g = exp(-d * 6.0) * uOpacity;
  gl_FragColor = vec4(uColor * g, g);
}`;

/** Lit, glossy solids (the strokes and the sunburst rays), colored along the sunset gradient. */
const SOLID_VERT = /* glsl */ `
uniform float uMode;
varying vec3 vN; varying vec3 vView; varying float vG;
void main() {
  vec4 local = vec4(position, 1.0);
  vec3 n = normal;
  #ifdef USE_INSTANCING
    local = instanceMatrix * local;
    n = mat3(instanceMatrix) * n;
  #endif
  vec4 world = modelMatrix * local;
  vN = normalize(mat3(modelMatrix) * n);
  vView = normalize(cameraPosition - world.xyz);
  // Strokes run the gradient along their length; the sunburst runs it left to right, like the logo.
  vG = uMode < 0.5 ? uv.x : clamp(local.x * 0.6 + 0.5, 0.0, 1.0);
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const SOLID_FRAG = /* glsl */ `
uniform vec3 uC0; uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3;
uniform float uOpacity;
varying vec3 vN; varying vec3 vView; varying float vG;
vec3 grad(float g) {
  g = clamp(g, 0.0, 1.0) * 3.0;
  return g < 1.0 ? mix(uC0, uC1, g) : g < 2.0 ? mix(uC1, uC2, g - 1.0) : mix(uC2, uC3, g - 2.0);
}
void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 L = normalize(vec3(-0.35, 0.8, 0.6));
  float diff = max(dot(n, L), 0.0);
  float spec = pow(max(dot(n, normalize(L + vView)), 0.0), 48.0);
  float rim = pow(1.0 - max(dot(n, vView), 0.0), 2.5);
  vec3 base = grad(vG);
  vec3 col = base * (0.42 + 0.7 * diff) + spec * 0.55 + rim * base * 0.4;
  gl_FragColor = vec4(col, uOpacity);
}`;

const SPARK_VERT = /* glsl */ `
attribute float aSize; attribute float aPhase; attribute vec3 aColor;
uniform float uTime; uniform float uScale;
varying vec3 vColor; varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float tw = 0.5 + 0.5 * sin(uTime * (0.8 + fract(aPhase * 7.0) * 1.6) + aPhase * 6.2831);
  vAlpha = 0.2 + 0.8 * tw * tw;
  vColor = aColor;
  gl_PointSize = aSize * uScale * (0.6 + 0.4 * tw) / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const SPARK_FRAG = /* glsl */ `
varying vec3 vColor; varying float vAlpha;
void main() {
  float r = length(gl_PointCoord - 0.5);
  float core = smoothstep(0.5, 0.0, r);
  float a = core * core * vAlpha;
  gl_FragColor = vec4(vColor * a, a);
}`;

type Box = { cx: number; cy: number; hw: number; hh: number };

export default function HeroScene({ className }: { className?: string }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    // Phones (the copy fills the width, so there is no room around it) and people who asked the browser to save data
    // keep the CSS glow and never download the 3D chunk.
    if (!window.matchMedia("(min-width: 768px)").matches) return;
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    let disposed = false;
    let cleanup = () => {};

    const start = async () => {
      const [THREE, { heroCards }] = await Promise.all([import("./hero-three"), import("./hero-cards")]);
      if (disposed || !el.isConnected) return;
      await document.fonts.ready;
      const cards = await heroCards(512);
      if (disposed || !el.isConnected || !cards.length) return;

      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
      } catch {
        return; // no WebGL: the CSS glow is enough
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      renderer.setPixelRatio(dpr);
      renderer.setClearColor(0x000000, 0);
      const canvas = renderer.domElement;
      canvas.setAttribute("aria-hidden", "true");
      canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;opacity:0;transition:opacity 1s ease";
      el.appendChild(canvas);

      const CAM_Z = 12;
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
      camera.position.set(0, 0, CAM_Z);

      const disposables: { dispose: () => void }[] = [];
      const keep = <T extends { dispose: () => void }>(x: T) => (disposables.push(x), x);
      const time = { value: 0 };

      // --- the ring of visuals ------------------------------------------------------------------------------------
      const ring = new THREE.Group();
      scene.add(ring);
      const cardGeo = keep(new THREE.PlaneGeometry(1, 1));
      const items = cards.map((card, i) => {
        const tex = keep(new THREE.CanvasTexture(card.canvas));
        tex.minFilter = THREE.LinearFilter;
        tex.generateMipmaps = false;
        tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
        const edgeA = rgb(SUNSET[(i + 1) % 4]), edgeB = rgb(SUNSET[(i + 2) % 4]);
        const mat = keep(new THREE.ShaderMaterial({
          vertexShader: CARD_VERT,
          fragmentShader: CARD_FRAG,
          uniforms: {
            map: { value: tex }, uAspect: { value: card.aspect }, uOpacity: { value: 0 }, uTime: time, uPhase: { value: i / cards.length },
            uLift: { value: 0 }, uEdgeA: { value: edgeA }, uEdgeB: { value: edgeB },
          },
          transparent: true,
          depthWrite: false,
        }));
        const glowMat = keep(new THREE.ShaderMaterial({
          vertexShader: CARD_VERT,
          fragmentShader: GLOW_FRAG,
          uniforms: { uAspect: { value: card.aspect }, uOpacity: { value: 0 }, uColor: { value: edgeA } },
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }));
        const g = new THREE.Group();
        const glow = new THREE.Mesh(cardGeo, glowMat);
        glow.position.z = -0.02;
        const face = new THREE.Mesh(cardGeo, mat);
        g.add(glow, face);
        ring.add(g);
        return { g, face, glow, mat, glowMat, aspect: card.aspect, phase: (i / cards.length) * Math.PI * 2, bob: i * 1.7, tilt: ((i * 37) % 10) / 10 - 0.5, lift: 0 };
      });

      // --- strokes and sunbursts ----------------------------------------------------------------------------------
      const solid = (stops: string[], mode: number) =>
        keep(new THREE.ShaderMaterial({
          vertexShader: SOLID_VERT,
          fragmentShader: SOLID_FRAG,
          uniforms: {
            uC0: { value: rgb(stops[0]) }, uC1: { value: rgb(stops[1]) }, uC2: { value: rgb(stops[2]) }, uC3: { value: rgb(stops[3]) },
            uOpacity: { value: 1 }, uMode: { value: mode },
          },
          transparent: true,
        }));
      const strokeMats = [solid(["#ffb627", "#ffb627", "#ff8a3d", "#ff6b35"], 0)];
      const strokes = strokeMats.map((m) => {
        const mesh = new THREE.Mesh(new THREE.BufferGeometry(), m);
        mesh.frustumCulled = false;
        scene.add(mesh);
        return mesh;
      });

      const burstMat = solid(SUNSET, 1);
      const rayGeo = keep(new THREE.CapsuleGeometry(0.11, 0.36, 4, 10));
      const RAYS = 12;
      const bursts = [0, 1].map(() => {
        const m = new THREE.InstancedMesh(rayGeo, burstMat, RAYS);
        const o = new THREE.Object3D();
        for (let k = 0; k < RAYS; k++) {
          const a = (k / RAYS) * Math.PI * 2;
          o.position.set(Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0);
          o.rotation.set(0, 0, a - Math.PI / 2);
          o.updateMatrix();
          m.setMatrixAt(k, o.matrix);
        }
        m.frustumCulled = false;
        scene.add(m);
        disposables.push(m);
        return m;
      });
      const burstSize = [1, 1];

      // --- sparks -------------------------------------------------------------------------------------------------
      const SPARKS = 300;
      const sp = new Float32Array(SPARKS * 3), sSize = new Float32Array(SPARKS), sPhase = new Float32Array(SPARKS), sCol = new Float32Array(SPARKS * 3);
      let seed = 7;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < SPARKS; i++) {
        sp.set([(rnd() - 0.5) * 26, (rnd() - 0.5) * 13, (rnd() - 0.5) * 10 - 3], i * 3);
        sSize[i] = 4 + rnd() * 8;
        sPhase[i] = rnd();
        sCol.set(rgb(SUNSET[i % 4]).map((v) => v + (1 - v) * 0.35), i * 3);
      }
      const sparkGeo = keep(new THREE.BufferGeometry());
      sparkGeo.setAttribute("position", new THREE.BufferAttribute(sp, 3));
      sparkGeo.setAttribute("aSize", new THREE.BufferAttribute(sSize, 1));
      sparkGeo.setAttribute("aPhase", new THREE.BufferAttribute(sPhase, 1));
      sparkGeo.setAttribute("aColor", new THREE.BufferAttribute(sCol, 3));
      const sparks = new THREE.Points(sparkGeo, keep(new THREE.ShaderMaterial({
        vertexShader: SPARK_VERT,
        fragmentShader: SPARK_FRAG,
        uniforms: { uTime: time, uScale: { value: dpr * 10 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })));
      sparks.frustumCulled = false;
      sparks.renderOrder = -1;
      scene.add(sparks);

      // --- layout: everything is placed around the real headline on the page ---------------------------------------
      const section = el.parentElement;
      const title = section?.querySelector<HTMLElement>("[data-hero-title]") ?? null;
      let W = 1, H = 1, perPx = 0.01;
      let box: Box = { cx: 0, cy: 0, hw: 3, hh: 1.3 };
      /** Page text and buttons (in host pixels) that cards must never cover: a card passing over one fades away. */
      let keepClear: { x0: number; y0: number; x1: number; y1: number }[] = [];
      let orbit = { rx: 6, ry: 3, depth: 3.2, unit: 1.2 };
      const toWorld = (px: number, py: number) => [(px - W / 2) * perPx, (H / 2 - py) * perPx] as const;

      const STROKE_SEGMENTS = 80, STROKE_RADIAL = 10;
      const buildStrokes = () => {
        const { cx, cy, hw, hh } = box;
        const r = Math.max(0.05, hh * 0.05);
        // A short swoosh under the start of the headline, clear of the letters and of the line below it.
        const swooshPts = [[-1.16, -0.98, 0.2], [-0.92, -1.16, 0.3], [-0.68, -1.08, 0.3], [-0.5, -1.16, 0.2]].map(
          ([u, v, z]) => new THREE.Vector3(cx + u * hw, cy + v * hh, z),
        );
        const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(swooshPts), STROKE_SEGMENTS, r * 1.1, STROKE_RADIAL, false);
        strokes[0].geometry.dispose();
        strokes[0].geometry = geo;
        // Two sunbursts beside the headline: a larger one above its right end, a small one by its left end.
        const spots = [[0.66, 1.34, 0.44], [-1.14, 0.92, 0.26]];
        bursts.forEach((b, i) => {
          b.position.set(cx + spots[i][0] * hw, cy + spots[i][1] * hh, 0.4);
          burstSize[i] = spots[i][2] * hh;
        });
      };

      const resize = () => {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        W = r.width;
        H = r.height;
        renderer.setSize(W, H, false);
        camera.aspect = W / H;
        camera.updateProjectionMatrix();
        perPx = (2 * Math.tan((camera.fov * Math.PI) / 360) * CAM_Z) / H;
        if (title) {
          const t = title.getBoundingClientRect();
          const [x0, y0] = toWorld(t.left - r.left, t.top - r.top);
          const [x1, y1] = toWorld(t.right - r.left, t.bottom - r.top);
          box = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, hw: (x1 - x0) / 2, hh: (y0 - y1) / 2 };
        }
        keepClear = Array.from(section?.querySelectorAll<HTMLElement>("[data-hero-keep]") ?? []).map((k) => {
          const b = k.getBoundingClientRect();
          return { x0: b.left - r.left - 14, y0: b.top - r.top - 14, x1: b.right - r.left + 14, y1: b.bottom - r.top + 14 };
        });
        // The ring circles the headline with room to spare, and stays inside the hero.
        const rxPx = Math.min(W * 0.455, Math.max(box.hw / perPx + 200, W * 0.4));
        const ryPx = Math.min(H * 0.36, Math.max(box.hh / perPx + 150, H * 0.3));
        orbit = { rx: rxPx * perPx, ry: ryPx * perPx, depth: 3.2, unit: 122 * Math.min(1.15, Math.max(0.7, W / 1440)) * perPx };
        for (const it of items) {
          const cw = orbit.unit * Math.sqrt(it.aspect), ch = orbit.unit / Math.sqrt(it.aspect);
          it.face.scale.set(cw, ch, 1);
          it.glow.scale.set(cw * 1.7, ch * 1.7, 1);
        }
        buildStrokes();
      };
      resize();
      const ro = new ResizeObserver(resize);
      ro.observe(el);

      // --- pointer: parallax, and the card under it lifts; a click on a card opens the studio ----------------------
      const target = { x: 0, y: 0 }, eased = { x: 0, y: 0 };
      const ray = new THREE.Raycaster();
      const ndc = new THREE.Vector2();
      let hovered: (typeof items)[number] | null = null;
      const pick = (e: PointerEvent | MouseEvent) => {
        const r = el.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return null;
        // Never steal a link, a button or the words the visitor is pointing at.
        const under = document.elementFromPoint(e.clientX, e.clientY);
        if (under?.closest("a,button,input,p,h1")) return null;
        ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ndc, camera);
        const hit = ray.intersectObjects(items.filter((it) => it.mat.uniforms.uOpacity.value > 0.4).map((it) => it.face), false)[0];
        return hit ? (items.find((it) => it.face === hit.object) ?? null) : null;
      };
      const onMove = (e: PointerEvent) => {
        target.x = (e.clientX / window.innerWidth) * 2 - 1;
        target.y = (e.clientY / window.innerHeight) * 2 - 1;
        hovered = e.pointerType === "mouse" ? pick(e) : null;
        if (section) section.style.cursor = hovered ? "pointer" : "";
      };
      const onClick = (e: MouseEvent) => {
        if (pick(e)) window.location.assign("/studio");
      };
      window.addEventListener("pointermove", onMove, { passive: true });
      window.addEventListener("click", onClick);

      // --- drawing ------------------------------------------------------------------------------------------------
      const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
      const ease = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
      const back = (x: number) => {
        const c = 1.7, v = clamp01(x) - 1;
        return 1 + (c + 1) * v * v * v + c * v * v;
      };
      const draw = (t: number) => {
        time.value = t;
        eased.x += (target.x - eased.x) * 0.05;
        eased.y += (target.y - eased.y) * 0.05;
        const spin = t * 0.045 + window.scrollY * 0.0022;
        const { rx, ry, depth } = orbit;
        ring.rotation.y = eased.x * 0.05;
        ring.rotation.x = eased.y * 0.04;
        items.forEach((it, i) => {
          const a = it.phase + spin;
          const intro = ease((t - 0.1 - i * 0.06) / 1.3);
          const spread = 0.25 + 0.75 * intro;
          // Back of the ring (top) far away, front (bottom) close. Positions are corrected for perspective, so the
          // cards trace an even ellipse on screen while their size still follows depth.
          const z = -Math.sin(a) * depth;
          const k = (CAM_Z - z) / CAM_Z;
          it.lift += ((hovered === it ? 1 : 0) - it.lift) * 0.15;
          it.g.position.set(Math.cos(a) * rx * spread * k, (Math.sin(a) * ry * spread + box.cy + Math.sin(t * 0.6 + it.bob) * 0.06) * k, z + 0.6 * it.lift);
          it.g.quaternion.copy(camera.quaternion);
          it.g.rotateY(-Math.cos(a) * 0.3 + eased.x * 0.1);
          it.g.rotateX(Math.sin(a) * 0.12 + eased.y * 0.06);
          it.g.rotateZ(Math.sin(t * 0.3 + it.bob) * 0.03 + it.tilt * 0.14 * (1 - it.lift));
          it.g.scale.setScalar((0.9 + 0.1 * intro) * (1 + 0.14 * it.lift));
          // Where the card sits on screen, in host pixels; it fades while it passes over page text or buttons.
          const sx = (Math.cos(a) * rx * spread) / perPx + W / 2;
          const sy = H / 2 - (Math.sin(a) * ry * spread + box.cy) / perPx;
          const sz = (it.g.scale.x / k) / perPx;
          const hwPx = (it.face.scale.x * sz) / 2, hhPx = (it.face.scale.y * sz) / 2;
          let cover = 0;
          for (const c of keepClear) {
            const ox = Math.min(sx + hwPx, c.x1) - Math.max(sx - hwPx, c.x0), oy = Math.min(sy + hhPx, c.y1) - Math.max(sy - hhPx, c.y0);
            if (ox > 0 && oy > 0) cover = Math.max(cover, (ox * oy) / (4 * hwPx * hhPx));
          }
          const clear = 1 - 0.92 * Math.min(1, cover / 0.08);
          const dim = (0.72 + 0.28 * (1 - (Math.sin(a) + 1) / 2)) * clear;
          it.mat.uniforms.uOpacity.value = intro * dim;
          it.mat.uniforms.uLift.value = it.lift;
          it.glowMat.uniforms.uOpacity.value = intro * (0.3 + 0.45 * it.lift) * dim;
        });
        // Strokes draw themselves in, then follow the pointer a touch.
        strokes.forEach((s, i) => {
          const p = still ? 1 : ease((t - 0.8 - i * 0.25) / 1.4);
          const count = s.geometry.index?.count ?? 0;
          const per = STROKE_RADIAL * 6;
          s.geometry.setDrawRange(0, Math.floor((count / per) * p) * per);
          s.rotation.set(eased.y * 0.015, eased.x * 0.02, 0);
        });
        bursts.forEach((b, i) => {
          const pop = still ? 1 : back((t - 1.3 - i * 0.2) / 0.8);
          b.scale.setScalar(Math.max(0.0001, burstSize[i] * pop));
          b.rotation.set(Math.sin(t * 0.5 + i) * 0.35 + eased.y * 0.2, Math.cos(t * 0.4 + i) * 0.45 + eased.x * 0.3, t * (0.18 + i * 0.05) * (i % 2 ? -1 : 1));
        });
        sparks.rotation.y = t * 0.01 + eased.x * 0.05;
        renderer.render(scene, camera);
      };

      let raf = 0, visible = true, running = false;
      const t0 = performance.now();
      const loop = () => {
        raf = requestAnimationFrame(loop);
        draw((performance.now() - t0) / 1000);
      };
      const play = () => { if (!running && !still && visible && !document.hidden) { running = true; loop(); } };
      const pause = () => { running = false; cancelAnimationFrame(raf); };
      const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) play(); else pause(); });
      io.observe(el);
      const onVis = () => (document.hidden ? pause() : play());
      document.addEventListener("visibilitychange", onVis);
      // With reduced motion the ring holds still, but still answers to scrolling, one frame at a time.
      const onScroll = () => { if (still && visible) draw(14); };
      window.addEventListener("scroll", onScroll, { passive: true });

      draw(still ? 14 : 0);
      requestAnimationFrame(() => { canvas.style.opacity = "1"; });
      play();

      cleanup = () => {
        pause();
        io.disconnect();
        ro.disconnect();
        document.removeEventListener("visibilitychange", onVis);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("click", onClick);
        window.removeEventListener("scroll", onScroll);
        if (section) section.style.cursor = "";
        strokes.forEach((s) => s.geometry.dispose());
        disposables.forEach((d) => d.dispose());
        renderer.dispose();
        canvas.remove();
      };
    };

    // Wait until the page is idle, so the 3D layer never competes with the first paint.
    const ric = typeof window.requestIdleCallback === "function";
    const handle = ric ? window.requestIdleCallback(() => void start(), { timeout: 1500 }) : window.setTimeout(() => void start(), 300);
    return () => {
      disposed = true;
      if (ric) window.cancelIdleCallback(handle);
      else window.clearTimeout(handle);
      cleanup();
    };
  }, []);

  return <div ref={host} aria-hidden="true" className={cn("pointer-events-none overflow-hidden", className)} />;
}
