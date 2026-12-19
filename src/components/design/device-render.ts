"use client";

import {
  BufferGeometry, BackSide, BoxGeometry, Camera, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, Group, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, MeshPhysicalMaterial,
  PlaneGeometry, PMREMGenerator, Scene, SRGBColorSpace, WebGLRenderer, type Material, type Object3D, type WebGLRenderTarget,
} from "three";
import { BAR, cameraOf, inkOn, parseDeviceKey, POSE, ringOf, screenCrop, SHAPES, shotOf, viewOf, type DeviceSpec, type Slab } from "@/lib/design/devices";
import { picture } from "@/lib/picture";

/**
 * Draws a device mockup in 3D: a slab of metal in the kit's color under a small photo studio (white softboxes and a
 * strip in the kit's accent, which the metal mirrors), with the screenshot unlit on the screen so its colors stay its
 * own. three.js and this file load only when a design has a device. One renderer is kept for the page, so changing an
 * angle or scrolling a screenshot redraws in a few milliseconds.
 */

type Studio = { renderer: WebGLRenderer; env: WebGLRenderTarget | null; accent: string };
let studio: Studio | null = null;

function openStudio(accent: string): Studio {
  if (studio?.renderer.getContext().isContextLost()) { studio.renderer.dispose(); studio = null; }
  studio ??= { renderer: new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" }), env: null, accent: "" };
  if (studio.accent === accent) return studio;
  const room = new Scene(), geo = new PlaneGeometry(1, 1);
  const light = (color: string, power: number, w: number, h: number, x: number, y: number, z: number) => {
    const m = new Mesh(geo, new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power), side: DoubleSide }));
    m.scale.set(w, h, 1); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
  };
  const walls = new Mesh(new BoxGeometry(40, 40, 40), new MeshBasicMaterial({ color: new Color(0.2, 0.2, 0.215), side: BackSide }));
  room.add(walls);
  light("#ffffff", 5, 14, 7, 0, 14, 5); // overhead
  light("#ffffff", 6, 3.4, 17, -13, 2, 6); // tall, left
  light("#ffffff", 3, 2, 17, 14, 1, 2); // thin, right
  light("#ffffff", 1.5, 22, 12, 2, 4, 17); // wide, behind the camera
  light("#ffffff", 2.1, 13, 8, -7, 11, -13); // behind and above: a laptop's deck mirrors it with a crisp edge
  light("#ffffff", 1.1, 5, 8, 6, 11, -13);
  light(accent, 4, 3, 15, 9, -3, 12);
  light(accent, 3, 16, 2.4, -2, -13, 7);
  const pmrem = new PMREMGenerator(studio.renderer), env = pmrem.fromScene(room, 0.01);
  pmrem.dispose(); geo.dispose(); walls.geometry.dispose();
  room.traverse((o) => { if (o instanceof Mesh) (o.material as Material).dispose(); });
  studio.env?.dispose();
  Object.assign(studio, { env, accent });
  return studio;
}

/** A slab with rounded corners and rounded edges, its normals exact, so the metal reflects without facets. */
function slab(s: Slab): BufferGeometry {
  const ring = ringOf(s.w, s.h, s.r, 24), n = ring.length, STEPS = 8;
  const edge: [number, number, number, number][] = []; // out from the ring, z, and the normal's part along each
  for (const side of [1, -1]) for (let i = 0; i <= STEPS; i++) {
    const a = ((side > 0 ? i : STEPS - i) / STEPS) * (Math.PI / 2);
    edge.push([s.bevel * (Math.sin(a) - 1), side * (s.d / 2 - s.bevel + s.bevel * Math.cos(a)), Math.sin(a), side * Math.cos(a)]);
  }
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for (const [o, z, out, along] of edge) for (const [x, y, nx, ny] of ring) { pos.push(x + nx * o, y + ny * o, z); nor.push(nx * out, ny * out, along); }
  for (let k = 0; k < edge.length - 1; k++) for (let i = 0; i < n; i++) { const a = k * n + i, b = k * n + ((i + 1) % n); idx.push(a, a + n, b, b, a + n, b + n); }
  for (const [row, z] of [[0, 1], [edge.length - 1, -1]]) {
    const c = pos.length / 3;
    pos.push(0, 0, z * (s.d / 2)); nor.push(0, 0, z);
    for (let i = 0; i < n; i++) { const a = row * n + i, b = row * n + ((i + 1) % n); if (z > 0) idx.push(c, a, b); else idx.push(c, b, a); }
  }
  return new BufferGeometry().setAttribute("position", new Float32BufferAttribute(pos, 3)).setAttribute("normal", new Float32BufferAttribute(nor, 3)).setIndex(idx);
}

/** A flat rounded rect with the picture's corners at its own. */
function sheet(w: number, h: number, r: number): BufferGeometry {
  const ring = ringOf(w, h, r, 16), pos = [0, 0, 0], uv = [0.5, 0.5], idx: number[] = [];
  ring.forEach(([x, y], i) => { pos.push(x, y, 0); uv.push(x / w + 0.5, y / h + 0.5); idx.push(0, 1 + i, 1 + ((i + 1) % ring.length)); });
  const nor = pos.map((_, i) => (i % 3 === 2 ? 1 : 0));
  return new BufferGeometry().setAttribute("position", new Float32BufferAttribute(pos, 3)).setAttribute("normal", new Float32BufferAttribute(nor, 3)).setAttribute("uv", new Float32BufferAttribute(uv, 2)).setIndex(idx);
}

function canvasOf(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const el = document.createElement("canvas");
  el.width = Math.max(1, Math.round(w)); el.height = Math.max(1, Math.round(h));
  const c = el.getContext("2d")!;
  c.imageSmoothingQuality = "high";
  draw(c);
  return el;
}

const loaded = new Map<string, Promise<HTMLImageElement>>();
function load(src: string): Promise<HTMLImageElement> {
  let p = loaded.get(src);
  if (!p) {
    p = picture(src);
    loaded.set(src, p);
    p.catch(() => loaded.delete(src));
    if (loaded.size > 6) loaded.delete(loaded.keys().next().value!);
  }
  return p;
}

/** The screen's picture: the screenshot, or the kit's logo on the kit's ground. */
function paintScreen(c: CanvasRenderingContext2D, spec: DeviceSpec, img: HTMLImageElement | null, w: number, h: number) {
  c.fillStyle = spec.palette[0];
  c.fillRect(0, 0, w, h);
  if (!img) return;
  // An SVG without a size of its own reports 0.
  const iw = img.naturalWidth || 300, ih = img.naturalHeight || 150;
  if (spec.shows === "logo") {
    const k = Math.min((w * 0.34) / iw, (h * 0.34) / ih);
    c.drawImage(img, (w - iw * k) / 2, (h - ih * k) / 2, iw * k, ih * k);
    return;
  }
  const r = screenCrop(iw, ih, w, h, spec.fit, spec.scroll);
  c.drawImage(img, r.sx, r.sy, r.sw, r.sh, r.dx, r.dy, r.dw, r.dh);
}

/** The browser window's bar: one open tab, two more, and the address, drawn in two kit colors. `u` is pixels per unit. */
function paintBar(c: CanvasRenderingContext2D, spec: DeviceSpec, w: number, h: number, u: number) {
  const bar = spec.body, ink = inkOn(bar, spec.palette), strip = h * 0.48, row = h - strip;
  const pill = (x: number, y: number, ww: number, hh: number, r: number | number[], a: number) => { c.globalAlpha = a; c.beginPath(); c.roundRect(x, y, ww, hh, r); c.fill(); };
  c.fillStyle = bar; c.fillRect(0, 0, w, h);
  c.fillStyle = ink;
  pill(0, 0, w, strip, 0, 0.1);
  for (let i = 0; i < 3; i++) pill(u * (8 + i * 6.4), strip / 2 - u * 1.7, u * 3.4, u * 3.4, u * 1.7, 0.55);
  const tab = u * 58, x0 = u * 32;
  c.globalAlpha = 1; c.fillStyle = bar;
  c.beginPath(); c.roundRect(x0, strip * 0.2, tab, strip * 0.8 + 1, [u * 3, u * 3, 0, 0]); c.fill();
  c.fillStyle = spec.palette[1] ?? ink; pill(x0 + u * 5, strip * 0.6 - u * 1.8, u * 3.6, u * 3.6, u * 1, 1);
  c.fillStyle = ink;
  pill(x0 + u * 12, strip * 0.6 - u * 1.1, u * 30, u * 2.2, u * 1.1, 0.6);
  for (const i of [1, 2]) pill(x0 + i * tab + u * 8, strip * 0.6 - u * 1.1, u * (i === 1 ? 34 : 26), u * 2.2, u * 1.1, 0.28);
  pill(u * 34, strip + row * 0.2, w - u * 68, row * 0.6, row * 0.3, 0.1);
  pill(u * 41, strip + row / 2 - u * 1.1, u * 62, u * 2.2, u * 1.1, 0.5);
  // Back, forward and menu.
  c.globalAlpha = 0.55; c.strokeStyle = ink; c.lineWidth = u * 1.1; c.lineCap = c.lineJoin = "round";
  const y = strip + row / 2;
  for (const [x, d] of [[11, 1], [22, -1]]) { c.beginPath(); c.moveTo(u * (x + d * 1.4), y - u * 2.6); c.lineTo(u * (x - d * 1.4), y); c.lineTo(u * (x + d * 1.4), y + u * 2.6); c.stroke(); }
  for (const i of [-1, 0, 1]) pill(w - u * 13, y + i * u * 2.6 - u * 0.5, u * 7, u * 1, u * 0.5, 0.55);
  c.globalAlpha = 1;
}

/** The laptop's keys and trackpad, seen from above, over the metal of its deck. */
const paintDeck = (w: number, h: number) => canvasOf(w, h, (c) => {
  const u = w / 316, x0 = 22 * u, x1 = w - x0, y0 = 22 * u, rows = [14, 14, 14, 14, 14, 14], key = 16 * u, gap = 2.4 * u;
  c.fillStyle = "rgba(0,0,0,0.5)"; c.beginPath(); c.roundRect(x0 - 3 * u, y0 - 3 * u, x1 - x0 + 6 * u, rows.length * (14.6 * u + gap) + 4 * u, 4 * u); c.fill();
  c.fillStyle = "#111214";
  rows.forEach((n, r) => {
    const y = y0 + r * (14.6 * u + gap), hh = 14.6 * u;
    // The last row has the space bar; the others start with a wider key, each a little wider than the one above.
    const ws = r === 5 ? [1, 1, 1, 1.25, 5.6, 1.25, 1, 1, 1].map((k) => k * key) : Array.from({ length: n }, (_, i) => (i === 0 ? key * (1 + r * 0.16) : key));
    const free = x1 - x0 - gap * (ws.length - 1) - ws.reduce((a, b) => a + b, 0);
    if (r === 5) ws[4] += free; else ws[ws.length - 1] += free;
    let x = x0;
    for (const ww of ws) { c.beginPath(); c.roundRect(x, y, ww, hh, 2.2 * u); c.fill(); x += ww + gap; }
  });
  c.strokeStyle = "rgba(0,0,0,0.34)"; c.lineWidth = 0.8 * u; c.fillStyle = "rgba(255,255,255,0.07)";
  c.beginPath(); c.roundRect(w / 2 - 62 * u, h - 82 * u, 124 * u, 74 * u, 5 * u); c.fill(); c.stroke();
});

/** The picture of a device key, `side` pixels on its long side, on a transparent ground. */
export async function drawDevice(key: string, side: number, logoSrc: string): Promise<HTMLCanvasElement> {
  const spec = parseDeviceKey(key);
  if (!spec) throw new Error("This device's address is not complete");
  const src = spec.shows === "logo" ? logoSrc : shotOf(spec.tag);
  const img = src ? await load(src).catch((e) => { if (spec.shows === "logo") return null; throw e; }) : null;

  const { renderer, env } = openStudio(spec.palette[1] ?? spec.palette[0]);
  const view = viewOf(spec.device, spec.angle), shape = SHAPES[spec.device], { far, center } = cameraOf(spec.device);
  const w = Math.max(1, Math.round(view.aspect >= 1 ? side : side * view.aspect)), h = Math.max(1, Math.round(view.aspect >= 1 ? side / view.aspect : side));
  const max = renderer.capabilities.maxTextureSize, over = Math.max(1, Math.min(2, Math.min(4096, max) / Math.max(w, h)));

  const garbage: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(x: T) => { garbage.push(x); return x; };
  const body = keep(new MeshPhysicalMaterial({
    color: spec.body, metalness: 1, roughness: spec.finish === "chrome" ? 0.07 : 0.36, envMap: env!.texture, envMapIntensity: spec.finish === "chrome" ? 1.15 : 1.35, clearcoat: spec.finish === "chrome" ? 0.6 : 0.15, clearcoatRoughness: spec.finish === "chrome" ? 0.03 : 0.3,
  }));
  const glass = keep(new MeshPhysicalMaterial({ color: "#050506", metalness: 0, roughness: 0.08, envMap: env!.texture, envMapIntensity: 0.2, clearcoat: 1, clearcoatRoughness: 0.02 }));
  const textured = (el: HTMLCanvasElement, transparent = false) => {
    const t = keep(new CanvasTexture(el));
    t.colorSpace = SRGBColorSpace; t.minFilter = LinearMipmapLinearFilter; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return keep(new MeshBasicMaterial({ map: t, transparent, toneMapped: false }));
  };
  const add = (to: Object3D, geo: BufferGeometry, mat: Material, x = 0, y = 0, z = 0) => { const m = new Mesh(keep(geo), mat); m.position.set(x, y, z); to.add(m); return m; };

  const scene = new Scene(), turn = new Group(), device = new Group();
  turn.rotation.set(...POSE[spec.device][spec.angle]);
  device.position.set(-center[0], -center[1], -center[2]);
  scene.add(turn.add(device));
  const parts = shape.parts.map((p) => { const g = new Group(); g.position.set(...p.at); g.rotation.x = p.tilt; device.add(g); add(g, slab(p), body); return g; });

  const s = shape.screen, part = shape.parts[s.part], on = parts[s.part], z = part.d / 2;
  // Texture pixels per unit: a little more than the picture has, up to what a texture holds.
  const full = { w: part.w, h: part.h }, u = Math.min((side * 1.5) / Math.max(full.w, full.h), Math.min(4096, max) / Math.max(full.w, full.h));
  if (spec.device === "browser") {
    const fw = full.w - 2, fh = full.h - 2, bar = BAR - 2;
    add(on, sheet(fw, fh, part.r - 1), textured(canvasOf(fw * u, fh * u, (c) => {
      c.save(); c.translate(0, bar * u); paintScreen(c, spec, img, fw * u, (fh - bar) * u); c.restore();
      paintBar(c, spec, fw * u, bar * u, u);
    })), 0, 0, z + 0.15);
  } else {
    const inset = spec.device === "phone" ? 2.4 : 3.4;
    add(on, sheet(part.w - inset, part.h - inset, part.r - inset / 2), glass, 0, 0, z + 0.06);
    add(on, sheet(s.w, s.h, s.r), textured(canvasOf(s.w * u, s.h * u, (c) => paintScreen(c, spec, img, s.w * u, s.h * u))), 0, s.y, z + 0.2);
  }
  if (spec.device === "phone") {
    for (const [x, y, hh] of [[1, 22, 19], [-1, 38, 10], [-1, 22, 14], [-1, 4, 14]]) add(on, slab({ w: 1.6, h: hh, d: 3, r: 0.7, bevel: 0.6 }), body, x * (part.w / 2 - 0.25), y, 0);
  }
  if (spec.device === "laptop") {
    const deck = shape.parts[1], k = Math.min(u, 6);
    add(parts[1], sheet(deck.w, deck.h, 1), textured(paintDeck(deck.w * k, deck.h * k), true), 0, 0, deck.d / 2 + 0.1);
  }

  const camera = new Camera(), near = far * 0.4;
  camera.position.z = far;
  camera.projectionMatrix.makePerspective(view.left * near, view.right * near, view.top * near, view.bottom * near, near, far * 1.8);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  try {
    renderer.setPixelRatio(1);
    renderer.setSize(Math.round(w * over), Math.round(h * over), false);
    renderer.setClearColor(0, 0);
    renderer.render(scene, camera);
    return canvasOf(w, h, (c) => c.drawImage(renderer.domElement, 0, 0, w, h));
  } finally {
    garbage.forEach((x) => x.dispose());
  }
}
