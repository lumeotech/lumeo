"use client";

import {
  ACESFilmicToneMapping, AmbientLight, BackSide, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DirectionalLight, Fog, Group, Mesh, MeshBasicMaterial,
  MeshPhysicalMaterial, MirroredRepeatWrapping, PerspectiveCamera, PlaneGeometry, PMREMGenerator, RepeatWrapping, Scene, SRGBColorSpace, TorusGeometry, WebGLRenderer,
  type Material, type MeshPhysicalMaterialParameters, type Object3D, type Texture,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { blend, hexToRgb, rgbToHex } from "@/lib/color";
import type { Look } from "@/lib/game/look";
import { EYE, flightAt, flightSeconds, groundAt, START, walk, wrapDeg, type Style, type View } from "@/lib/world";
import { drawCast, type Cast } from "../ar/cast";
import { encode, type VideoResult } from "../video";
import { band, inkOn, nameSign, posters, type Brand } from "./posters";

/**
 * The world: one compact place per style round the kit's logo, cast in the house finish and standing as a monument, with
 * the kit's posters, name and tagline on its walls. Plain three.js materials lit by RoomEnvironment, and a mirror floor
 * where the screen can afford one, so it starts fast on a phone. The camera walks (keys, drag, wheel) or flies a path.
 */

export const CLIP = { w: 1920, h: 1080, hold: 1.5 } as const;
const D = Math.PI / 180;

const gloss = (color: string, o: MeshPhysicalMaterialParameters = {}) => new MeshPhysicalMaterial({ color: new Color(color), roughness: 0.16, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05, ...o });
const chrome = () => new MeshPhysicalMaterial({ color: "#eceef2", metalness: 1, roughness: 0.06, clearcoat: 1 });
const mix = (a: string, b: string, k: number) => rgbToHex(blend(hexToRgb(b), hexToRgb(a), k));
function texture(c: HTMLCanvasElement) { const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; }
function at<T extends Object3D>(o: T, x: number, y: number, z: number, ry = 0): T { o.position.set(x, y, z); o.rotation.y = ry; return o; }
const box = (w: number, h: number, d: number, m: Material, r = 0.06) => new Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2)), m);

/** A poster in a frame, on a stand: front faces +z. */
function screen(pic: Texture, frame: Material, foot: number) {
  const g = new Group(), w = 1.7, h = 2.55;
  g.add(at(box(w + 0.16, h + 0.16, 0.12, frame, 0.05), 0, foot + h / 2 + 0.5, 0));
  g.add(at(new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ map: pic, toneMapped: false })), 0, foot + h / 2 + 0.5, 0.065));
  g.add(at(box(0.08, 0.5, 0.08, chrome()), 0, foot + 0.25, 0));
  g.add(at(box(0.7, 0.05, 0.4, chrome()), 0, foot + 0.025, 0));
  return g;
}

/** A sky all round: the kit's scene on the inside of a far cylinder, mirrored at its seams. */
function sky(scene: HTMLCanvasElement | null, ground: string) {
  if (!scene) return null;
  const t = texture(scene);
  t.wrapS = MirroredRepeatWrapping; t.repeat.set(4, 1);
  return new Mesh(new CylinderGeometry(120, 120, 120, 64, 1, true), new MeshBasicMaterial({ map: t, side: BackSide, fog: false, toneMapped: false, color: mix(ground, "#ffffff", 0.75) }));
}

/** A floor that mirrors what stands on it, under a tinted gloss coat. Without the mirror (a phone), the gloss alone. */
function floor(geo: () => CircleGeometry | PlaneGeometry, color: string, mirror: boolean, size: number) {
  const g = new Group(), coat = new Mesh(geo(), gloss(color, { roughness: 0.22, transparent: mirror, opacity: 0.84 }));
  coat.rotation.x = -Math.PI / 2;
  g.add(coat);
  if (mirror) {
    const m = new Reflector(geo(), { textureWidth: size, textureHeight: size, color: 0x9a9a9a });
    m.rotation.x = -Math.PI / 2; m.position.y = -0.004;
    // The coat would cover the mirror's own view from below.
    const draw = m.onBeforeRender.bind(m);
    m.onBeforeRender = (...a) => { coat.visible = false; draw(...a); coat.visible = true; };
    g.add(m);
  }
  return g;
}

type Built = { root: Group; logoAt: { x: number; y: number; z: number; size: number }; fog: Fog | null; background: string };

function plaza(look: Look, b: Brand, pics: Texture[], mirror: boolean, size: number): Built {
  const root = new Group(), [w0, w1 = w0, w2 = w1] = look.walls, dark = mix(look.ground, "#000000", 0.35);
  root.add(floor(() => new CircleGeometry(14, 96), look.ground, mirror, size));
  // A stepped round plinth; the middle tier carries the name all the way round.
  const tiers: [number, number, Material][] = [[2.3, 0.32, gloss(dark)], [1.95, 0.42, gloss(w0)], [1.6, 0.18, chrome()]];
  let y = 0;
  for (const [r, h, m] of tiers) { root.add(at(new Mesh(new CylinderGeometry(r, r, h, 96), m), 0, y + h / 2, 0)); y += h; }
  const name = texture(band({ ...b, line: b.name }, w0, inkOn(w0, [look.ground, look.text]), 3));
  root.add(at(new Mesh(new CylinderGeometry(1.96, 1.96, 0.36, 96, 1, true), new MeshBasicMaterial({ map: name, toneMapped: false })), 0, 0.32 + 0.21, 0));
  // A ring of tall fins, alternating the kit's colors, under a chrome ring with the tagline running inside it.
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    root.add(at(box(0.42, 6.4, 1.5, gloss([w0, w1, w2][i % 3], { iridescence: 0.3, iridescenceIOR: 1.35 }), 0.16), Math.sin(a) * 11.6, 3.2, Math.cos(a) * 11.6, a));
  }
  root.add(at(new Mesh(new TorusGeometry(11.6, 0.14, 16, 128), chrome()), 0, 6.5, 0).rotateX(Math.PI / 2));
  const line = texture(band(b, look.ground, inkOn(look.ground, look.walls.concat(look.text)), 5));
  line.wrapS = RepeatWrapping; line.repeat.x = -1;
  root.add(at(new Mesh(new CylinderGeometry(11.2, 11.2, 0.9, 128, 1, true), new MeshBasicMaterial({ map: line, side: BackSide, toneMapped: false })), 0, 5.7, 0));
  // Posters at the edge of where you can walk, facing the monument, none straight behind it.
  [-50, 50, -130, 130].forEach((deg, i) => root.add(at(screen(pics[i % 3], gloss(look.walls[i % look.walls.length]), 0), Math.sin(deg * D) * 9.8, 0, Math.cos(deg * D) * 9.8, deg * D + Math.PI)));
  const s = sky(b.scene, look.ground);
  if (s) root.add(at(s, 0, 30, 0));
  return { root, logoAt: { x: 0, y: y + 2.15, z: 0, size: 4.4 }, fog: new Fog(look.ground, 40, 110), background: look.ground };
}

function gallery(look: Look, b: Brand, pics: Texture[], mirror: boolean, size: number): Built {
  const root = new Group(), [w0, w1 = w0] = look.walls, wall = mix(look.ground, look.text, 0.1);
  root.add(at(floor(() => new PlaneGeometry(10, 32), look.ground, mirror, size), 0, 0, 11));
  for (const x of [-5.15, 5.15]) root.add(at(box(0.3, 6.6, 32, gloss(wall, { roughness: 0.3 }), 0.05), x, 3.3, 11));
  root.add(at(box(10.6, 6.6, 0.3, gloss(w0), 0.05), 0, 3.3, -5.15));
  root.add(at(box(10.6, 0.2, 32.6, gloss(mix(look.ground, "#000000", 0.4)), 0.05), 0, 6.7, 11));
  // A light strip down the ceiling, mirrored by the floor.
  root.add(at(box(0.5, 0.04, 30, new MeshBasicMaterial({ color: "#ffffff" })), 0, 6.58, 11));
  // Portals every four metres: colored posts, chrome lintels.
  for (let z = -1; z <= 25; z += 4.4) {
    for (const x of [-4.6, 4.6]) root.add(at(box(0.5, 5.9, 0.5, gloss(w1, { iridescence: 0.25 }), 0.08), x, 2.95, z));
    root.add(at(box(9.7, 0.42, 0.5, chrome(), 0.08), 0, 6.1, z));
  }
  // Posters along both walls, each across from a different one.
  [4, 11.5, 19].forEach((z, i) => {
    for (const [x, ry, k] of [[-4.98, Math.PI / 2, i], [4.98, -Math.PI / 2, i + 1]] as const) {
      const g = new Group();
      g.add(box(2.16, 3.16, 0.1, gloss(look.walls[k % look.walls.length]), 0.04));
      g.add(at(new Mesh(new PlaneGeometry(2, 3), new MeshBasicMaterial({ map: pics[k % 3], toneMapped: false })), 0, 0, 0.055));
      root.add(at(g, x, 2.7, z, ry));
    }
  });
  // The plinth carries the name on its front; the tagline runs across the far wall above the monument.
  root.add(at(box(3.2, 1, 3.2, gloss(w0), 0.08), 0, 0.5, 0));
  root.add(at(box(3.0, 0.08, 3.0, chrome(), 0.03), 0, 1.04, 0));
  const sign = texture(nameSign(b, inkOn(w0, [look.ground, look.text])));
  root.add(at(new Mesh(new PlaneGeometry(2.9, 0.45), new MeshBasicMaterial({ map: sign, transparent: true, toneMapped: false })), 0, 0.52, 1.605));
  const line = texture(band(b, look.ground, inkOn(look.ground, look.walls.concat(look.text)), 2));
  root.add(at(new Mesh(new PlaneGeometry(10.2, 0.64), new MeshBasicMaterial({ map: line, toneMapped: false })), 0, 5.35, -4.99));
  return { root, logoAt: { x: 0, y: 3.3, z: 0, size: 4.4 }, fog: null, background: mix(look.ground, "#000000", 0.4) };
}

function terraces(look: Look, b: Brand, pics: Texture[], mirror: boolean, size: number): Built {
  const root = new Group(), [w0, w1 = w0, w2 = w1] = look.walls, top = mix(look.ground, "#ffffff", 0.06);
  // Three floating slabs stepping up to the monument, each on a colored edge.
  const slab = (geo: () => CylinderGeometry | RoundedBoxGeometry, y: number, z: number, edge: string) => {
    root.add(at(new Mesh(geo(), gloss(top, { roughness: 0.2 })), 0, y - 0.25, z));
    const e = new Mesh(geo(), gloss(edge, { iridescence: 0.5, iridescenceIOR: 1.5 }));
    e.scale.set(1.02, 0.5, 1.02);
    root.add(at(e, 0, y - 0.62, z));
  };
  slab(() => new CylinderGeometry(7, 7, 0.5, 6), 1.2, 0, w0);
  slab(() => new RoundedBoxGeometry(9, 0.5, 7.8, 3, 0.1), 0.6, 10.1, w1);
  slab(() => new RoundedBoxGeometry(18, 0.5, 8.8, 3, 0.1), 0, 17.6, w2);
  // The name on the riser between the lowest and the middle slab.
  const sign = texture(nameSign(b, inkOn(top, look.walls.concat(look.text))));
  root.add(at(new Mesh(new PlaneGeometry(3.6, 0.56), new MeshBasicMaterial({ map: sign, transparent: true, toneMapped: false })), 0, 0.3, 14.02));
  // A hexagonal plinth, and the tagline as a ring floating round the logo between two chrome hoops.
  root.add(at(new Mesh(new CylinderGeometry(2.1, 2.3, 0.6, 6), gloss(w0)), 0, 1.5, 0));
  root.add(at(new Mesh(new CylinderGeometry(1.7, 1.7, 0.12, 6), chrome()), 0, 1.86, 0));
  const line = texture(band(b, w0, inkOn(w0, [look.ground, look.text]), 3));
  root.add(at(new Mesh(new CylinderGeometry(3.4, 3.4, 0.62, 96, 1, true), new MeshBasicMaterial({ map: line, toneMapped: false })), 0, 7.3, 0));
  for (const y of [6.93, 7.67]) root.add(at(new Mesh(new TorusGeometry(3.4, 0.05, 12, 96), chrome()), 0, y, 0).rotateX(Math.PI / 2));
  // Posters on stands at the slabs' outer edges, turned towards the middle.
  ([[-8.5, 0, 18, 0.75, 0], [8.5, 0, 18, -0.75, 1], [-4.1, 0.6, 9.5, 0.6, 2], [4.1, 0.6, 9.5, -0.6, 0]] as const).forEach(([x, y, z, ry, k]) => root.add(at(screen(pics[k], chrome(), y), x, 0, z, ry)));
  const s = sky(b.scene, look.ground);
  if (s) root.add(at(s, 0, 10, 0));
  // A still mirror far below, so the slabs float over their own reflection.
  if (mirror) {
    const m = new Reflector(new PlaneGeometry(240, 240), { textureWidth: size, textureHeight: size, color: 0x7a7a7a });
    m.rotation.x = -Math.PI / 2; m.position.y = -5;
    root.add(m);
  }
  return { root, logoAt: { x: 0, y: 4.5, z: 0, size: 5.8 }, fog: null, background: look.ground };
}

const BUILD = { plaza, gallery, terraces };

export type World = {
  view: () => View;
  setView: (v: View) => void;
  /** Flies the camera through `points` on the page, then gives the walk back where it was. */
  fly: (points: View[], done: () => void) => void;
  stop: () => void;
  /** The flight as a 1920 × 1080 clip: MP4 where the browser encodes it, else WebM. */
  record: (points: View[], onProgress: (p: number) => void) => Promise<VideoResult>;
  dispose: () => void;
};

export function createWorld(canvas: HTMLCanvasElement, style: Style, look: Look, b: Brand, cast: Cast | null, opt: { mirror: boolean }): World {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, opt.mirror ? 2 : 1.5));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new Scene(), pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  const key = new DirectionalLight("#fff1e4", 1.5); key.position.set(5, 10, 7);
  const rim = new DirectionalLight("#dfe6ff", 0.6); rim.position.set(-8, 5, -6);
  scene.add(key, rim, new AmbientLight("#ffffff", 0.25));

  const pics = posters(b).map(texture), built = BUILD[style](look, b, pics, opt.mirror, opt.mirror ? 1280 : 512);
  scene.add(built.root);
  scene.background = new Color(built.background);
  scene.fog = built.fog;

  // The monument: the cast turned towards wherever the camera stands, on a square that always faces it.
  const side = cast?.side ?? 512, face = document.createElement("canvas");
  face.width = face.height = side;
  const fctx = face.getContext("2d")!, faceTex = texture(face), L = built.logoAt;
  if (!cast) { const k = (side * 0.5) / Math.max(b.logo.width, b.logo.height); fctx.drawImage(b.logo, (side - b.logo.width * k) / 2, (side - b.logo.height * k) / 2, b.logo.width * k, b.logo.height * k); }
  const logo = at(new Mesh(new PlaneGeometry(L.size, L.size), new MeshBasicMaterial({ map: faceTex, transparent: true, toneMapped: false, depthWrite: false })), L.x, L.y, L.z);
  logo.renderOrder = 2;
  scene.add(logo);
  let turned = NaN;
  const camera = new PerspectiveCamera(58, 1, 0.1, 400);
  camera.rotation.order = "YXZ";
  function aim() {
    const a = Math.atan2(camera.position.x - L.x, camera.position.z - L.z);
    logo.rotation.y = a;
    if (!cast) return;
    // From the side the logo shows its side, up to a 60° look; it never shows its back, where it would read mirrored.
    const turn = Math.max(-1, Math.min(1, a / (Math.PI / 3)));
    if (Math.abs(turn - turned) < 0.004) return;
    turned = turn;
    fctx.clearRect(0, 0, side, side);
    drawCast(fctx, cast, turn, side / 2, side / 2, side / 2);
    faceTex.needsUpdate = true;
  }

  // Where the walk is.
  let me: View = { ...START[style] }, floorY = groundAt(style, me.x, me.z) ?? 0;
  const put = (v: View) => { camera.position.set(v.x, v.y, v.z); camera.rotation.set(v.pitch * D, v.yaw * D, 0); aim(); };
  put(me);

  const keys = new Set<string>();
  const typing = (e: KeyboardEvent) => !!(e.target as HTMLElement).closest?.("input, textarea, select, [contenteditable]");
  const down = (e: KeyboardEvent) => { if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.code; if (/^(Key[WASD]|Arrow(Up|Down|Left|Right))$/.test(k) && seen) { keys.add(k); if (k.startsWith("Arrow")) e.preventDefault(); } };
  const up = (e: KeyboardEvent) => keys.delete(e.code);
  const blur = () => keys.clear();
  addEventListener("keydown", down); addEventListener("keyup", up); addEventListener("blur", blur);
  // A drag turns sideways and walks up or down the screen; the wheel walks too.
  let drag: { x: number; y: number; id: number } | null = null, push = 0;
  const press = (e: PointerEvent) => { if (drag || flight) return; drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; canvas.setPointerCapture(e.pointerId); };
  const move = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    me.yaw = wrapDeg(me.yaw + dx * 0.22);
    push += -dy * 0.025;
  };
  const release = (e: PointerEvent) => { if (drag?.id === e.pointerId) drag = null; };
  const wheel = (e: WheelEvent) => { if (flight) return; e.preventDefault(); push += -e.deltaY * 0.004; };
  canvas.addEventListener("pointerdown", press); canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", release); canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("wheel", wheel, { passive: false });

  function stepWalk(dt: number) {
    const on = (k: string) => (keys.has(k) ? 1 : 0);
    const fwd = on("KeyW") + on("ArrowUp") - on("KeyS") - on("ArrowDown"), strafe = on("KeyD") - on("KeyA");
    me.yaw = wrapDeg(me.yaw + (on("ArrowLeft") - on("ArrowRight")) * 95 * dt);
    const taken = Math.max(-1.2, Math.min(1.2, push * Math.min(1, dt * 10)));
    push -= taken;
    const go = fwd * 3.4 * dt + taken, side = strafe * 2.8 * dt, y = me.yaw * D;
    if (go || side) {
      const tx = me.x - Math.sin(y) * go + Math.cos(y) * side, tz = me.z - Math.cos(y) * go - Math.sin(y) * side;
      Object.assign(me, walk(style, me.x, me.z, tx, tz));
    }
    floorY = groundAt(style, me.x, me.z) ?? floorY;
    // Up and down a step smoothly, not in a jump.
    me.y += (floorY + EYE - me.y) * Math.min(1, dt * 8);
    put(me);
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  resize();

  let flight: { points: View[]; t: number; seconds: number; was: View; done: () => void } | null = null, busy = false;
  let seen = true, raf = 0, last = performance.now();
  const watch = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (!seen) keys.clear(); });
  watch.observe(canvas);
  function tick(now: number) {
    raf = requestAnimationFrame(tick);
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (!seen || document.hidden || busy) return;
    if (flight) {
      flight.t += dt;
      put(flightAt(flight.points, flight.t / flight.seconds));
      if (flight.t >= flight.seconds + 0.4) { const f = flight; flight = null; me = f.was; put(me); f.done(); }
    } else stepWalk(dt);
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(tick);

  /** The brand's name and tagline on a plate in the clip's last moments, in the kit's own type. */
  function title(g: CanvasRenderingContext2D, k: number) {
    if (k <= 0) return;
    const pad = 72, ink = inkOn(look.ground, look.walls.concat(look.text));
    g.save();
    g.globalAlpha = k;
    g.font = `800 84px ${b.display}`;
    const name = Math.min(g.measureText(b.name).width, 1100);
    g.font = `500 36px ${b.body}`;
    const line = b.line ? Math.min(g.measureText(b.line).width, 1100) : 0, w = Math.max(name, line, 420) + 2 * 48, h = b.line ? 236 : 176, y = CLIP.h - pad - h + (1 - k) * 24;
    g.fillStyle = look.ground; g.beginPath(); g.roundRect(pad, y, w, h, 28); g.fill();
    g.fillStyle = ink; g.textBaseline = "alphabetic";
    g.font = `800 84px ${b.display}`; g.fillText(b.name, pad + 48, y + 112, 1100);
    if (b.line) { g.font = `500 36px ${b.body}`; g.fillText(b.line, pad + 48, y + 170, 1100); }
    g.globalAlpha = k * 0.7; g.font = `500 24px ${b.body}`; g.fillText("Made with Lumeo", pad + 48, y + h - 30);
    g.restore();
  }

  return {
    view: () => ({ ...me }),
    setView(v) { me = { ...v }; floorY = groundAt(style, v.x, v.z) ?? floorY; put(me); },
    fly(points, done) { flight = { points, t: 0, seconds: flightSeconds(points.length), was: { ...me }, done }; keys.clear(); drag = null; push = 0; },
    stop() { if (!flight) return; const f = flight; flight = null; me = f.was; put(me); f.done(); },
    async record(points, onProgress) {
      busy = true;
      const was = renderer.getPixelRatio(), out = document.createElement("canvas"), seconds = flightSeconds(points.length);
      out.width = CLIP.w; out.height = CLIP.h;
      const g = out.getContext("2d", { alpha: false })!;
      renderer.setPixelRatio(1); renderer.setSize(CLIP.w, CLIP.h, false);
      camera.aspect = CLIP.w / CLIP.h; camera.updateProjectionMatrix();
      try {
        return await encode(out, seconds + CLIP.hold, (t) => {
          put(flightAt(points, t / seconds));
          renderer.render(scene, camera);
          g.drawImage(renderer.domElement, 0, 0, CLIP.w, CLIP.h);
          title(g, Math.min(1, Math.max(0, (t - seconds + 0.9) / 0.6)));
        }, onProgress);
      } finally {
        renderer.setPixelRatio(was); resize(); put(me); busy = false; last = performance.now();
      }
    },
    dispose() {
      cancelAnimationFrame(raf); sizes.disconnect(); watch.disconnect();
      removeEventListener("keydown", down); removeEventListener("keyup", up); removeEventListener("blur", blur);
      canvas.removeEventListener("pointerdown", press); canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", release); canvas.removeEventListener("pointercancel", release); canvas.removeEventListener("wheel", wheel);
      scene.traverse((o) => {
        if (o instanceof Reflector) o.dispose();
        else if (o instanceof Mesh) { o.geometry.dispose(); for (const m of [o.material].flat() as MeshBasicMaterial[]) { m.map?.dispose(); m.dispose(); } }
      });
      pmrem.dispose(); renderer.dispose();
    },
  };
}
