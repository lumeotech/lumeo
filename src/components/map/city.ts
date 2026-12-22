"use client";

import {
  ACESFilmicToneMapping, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, Fog, Float32BufferAttribute, GridHelper, Group, LineBasicMaterial,
  LineSegments, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Raycaster, RingGeometry, Scene, Sprite, SpriteMaterial,
  SRGBColorSpace, Vector2, Vector3, WebGLRenderer, type MeshPhysicalMaterialParameters, type Object3D,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mapLogo, OPEN_PLOTS, plot, towerHeight, type MapHub } from "@/lib/map";

/**
 * The map's 3D city: Lumeo's coin in the middle, every Hub a glossy tower in its kit colors with its logo floating
 * above, and open plots marked for the next ones. Drawn with plain three.js materials and the studio light from
 * RoomEnvironment, so it starts fast on a phone.
 */

const S = 2.4, GROUND = "#0b0a0a", ACCENT = "#ff6b35";
const VIEW = new Vector3(1, 0.78, 1.3).normalize();

export type Pick = { slug: string; x: number; y: number } | { open: true; x: number; y: number };
type Tower = { hub: MapHub; group: Group; top: number; logo: Sprite; image: HTMLImageElement | null };

const gloss = (color: string, o: MeshPhysicalMaterialParameters = {}) =>
  new MeshPhysicalMaterial({ color: new Color(color), roughness: 0.14, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.06, ...o });
const CHROME = new MeshPhysicalMaterial({ color: "#e9e9ee", metalness: 1, roughness: 0.07, clearcoat: 1 });
// One geometry per shape for every tower (a city can hold a few hundred), bodies one per height.
const box = (w: number, h: number, seg: number, r: number) => new RoundedBoxGeometry(w, h, w, seg, r);
let shapes: { plinth: RoundedBoxGeometry; band: RoundedBoxGeometry; cap: RoundedBoxGeometry; body: Map<number, RoundedBoxGeometry> } | null = null;
const shape = () => (shapes ??= { plinth: box(1.5, 0.14, 2, 0.04), band: box(1.05, 0.12, 2, 0.04), cap: box(0.78, 0.07, 2, 0.03), body: new Map() });
const bodyOf = (h: number) => { const b = shape().body; if (!b.has(h)) b.set(h, box(1, h, 4, 0.12)); return b.get(h)!; };

/** The logo on a rounded tile of the kit's background, for the sprite above a tower; the name's first letter without a logo. */
function tile(hub: MapHub, img: HTMLImageElement | null, px: number) {
  const c = document.createElement("canvas");
  c.width = c.height = px;
  const g = c.getContext("2d")!;
  g.scale(px / 256, px / 256);
  g.fillStyle = hub.colors[0];
  g.beginPath(); g.roundRect(8, 8, 240, 240, 56); g.fill();
  g.strokeStyle = "rgba(255,255,255,0.22)"; g.lineWidth = 3; g.stroke();
  if (img) {
    const box = 164, a = hub.aspect, w = a >= 1 ? box : box * a, h = a >= 1 ? box / a : box;
    g.drawImage(img, 128 - w / 2, 128 - h / 2, w, h);
  } else if (!mapLogo(hub)) {
    g.fillStyle = hub.colors[2]; g.font = "800 132px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(hub.name.slice(0, 1).toUpperCase(), 128, 136);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.decoding = "async"; i.onload = () => ok(i); i.onerror = no; i.src = src; });

export function createCity(canvas: HTMLCanvasElement, on: { hover(p: Pick | null): void; pick(p: Pick, touch: boolean): void }, still: boolean) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new Scene();
  scene.background = new Color(GROUND);
  scene.fog = new Fog(GROUND, 26, 70);
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  const key = new DirectionalLight("#ffd2ad", 1.6); key.position.set(6, 10, 4); scene.add(key);
  const rim = new DirectionalLight("#c9d2ff", 0.7); rim.position.set(-8, 4, -6); scene.add(rim);

  const floor = new Mesh(new PlaneGeometry(800, 800), new MeshStandardMaterial({ color: "#0f0d0c", metalness: 0, roughness: 0.92, envMapIntensity: 0.12 }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  // Lumeo's coin, standing on edge in the middle of the city.
  const coin = new Group();
  const face = new MeshPhysicalMaterial({ color: "#1a1615", metalness: 0.6, roughness: 0.2, clearcoat: 1 });
  loadImage("/lumeo-icon.svg").then((img) => {
    const c = document.createElement("canvas"); c.width = c.height = 512;
    const g = c.getContext("2d")!; g.fillStyle = "#1a1615"; g.fillRect(0, 0, 512, 512); g.drawImage(img, 56, 56, 400, 400);
    face.map = new CanvasTexture(c); face.map.colorSpace = SRGBColorSpace; face.color.set("#ffffff"); face.needsUpdate = true;
  }).catch(() => undefined);
  const disc = new Mesh(new CylinderGeometry(1.05, 1.05, 0.2, 96), [new MeshPhysicalMaterial({ color: "#ff8a3d", metalness: 1, roughness: 0.16, clearcoat: 1 }), face, face]);
  disc.rotation.x = Math.PI / 2;
  disc.position.y = 5.1;
  // Above the tallest tower (towerHeight tops out near 3.7), so it is seen from every side.
  const stem = new Mesh(new CylinderGeometry(0.05, 0.09, 3.9, 24), CHROME);
  stem.position.y = 2.05;
  coin.add(disc, new Mesh(new RoundedBoxGeometry(1.5, 0.14, 1.5, 2, 0.04), CHROME), stem);
  scene.add(coin);

  const city = new Group(), open = new Group();
  scene.add(city, open);
  let grid: GridHelper | null = null;
  const ring = new Mesh(new RingGeometry(1.02, 1.14, 64), new MeshBasicMaterial({ color: ACCENT }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01; ring.visible = false;
  scene.add(ring);

  let towers = new Map<string, Tower>();
  let span = S * 2;
  const camera = new PerspectiveCamera(36, 1, 0.1, 200);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, minDistance: 4, maxDistance: 70, maxPolarAngle: 1.36, minPolarAngle: 0.25, screenSpacePanning: false, autoRotate: !still, autoRotateSpeed: 0.35 });
  controls.addEventListener("start", () => { controls.autoRotate = false; fly = null; });

  /** Where the camera stands to see the whole city, the coin on its spire included, at this aspect ratio. */
  function overview(aspect: number) {
    const v = (36 * Math.PI) / 180, h = 2 * Math.atan(Math.tan(v / 2) * aspect);
    // The coin tops out near 6.2: a small city is framed by its spire, a big one by its streets, whose corners swing out sideways as it turns.
    const fit = (w: number, fov: number) => (Math.hypot(w, 3.4) * 1.04) / Math.sin(fov / 2);
    const target = new Vector3(0, 2.6, 0), d = Math.max(fit(span * Math.SQRT2, h), fit(span * 0.8, v));
    return { target, position: VIEW.clone().multiplyScalar(d).add(target) };
  }
  /** Where the camera stands to show one tower, from the side it is looking from now. */
  function closeUp(t: Tower, from = camera.position) {
    // On a tall screen the card covers the lower half, so the tower is framed higher.
    const target = t.group.position.clone().setY(t.top * 0.55 - (camera.aspect < 0.9 ? 2.2 : 0));
    // From above at about 50°, so neighbouring towers do not stand in the way.
    const dir = from.clone().sub(target).setY(0).normalize().multiplyScalar(8).setY(9);
    return { target, position: target.clone().add(dir) };
  }

  let fly: { t: number; from: { target: Vector3; position: Vector3 }; to: { target: Vector3; position: Vector3 } } | null = null;
  function goTo(to: { target: Vector3; position: Vector3 }) {
    if (still) { controls.target.copy(to.target); camera.position.copy(to.position); controls.update(); return; }
    fly = { t: 0, from: { target: controls.target.clone(), position: camera.position.clone() }, to };
  }

  function setHubs(hubs: MapHub[]) {
    for (const t of towers.values()) { t.logo.material.map?.dispose(); t.group.traverse((o) => { if (o instanceof Mesh) (o.material as MeshPhysicalMaterial).dispose(); }); }
    city.clear(); open.clear();
    const next = new Map<string, Tower>(), { plinth, band, cap } = shape();
    // Tiles cost GPU memory: a big city gets smaller ones (they stand far off anyway).
    const px = hubs.length > 40 ? 128 : 256;
    hubs.forEach((hub, n) => {
      const [gx, gz] = plot(n), h = towerHeight(hub.done), [bg, accent, text, extra] = hub.colors;
      const group = new Group();
      group.position.set(gx * S, 0, gz * S);
      const parts: [Mesh, number][] = [
        [new Mesh(plinth, gloss(bg, { roughness: 0.25 })), 0.07],
        [new Mesh(bodyOf(h), gloss(accent, { iridescence: 0.35, iridescenceIOR: 1.4 })), 0.14 + h / 2],
        [new Mesh(band, gloss(extra || text)), 0.14 + h * 0.8],
        [new Mesh(cap, CHROME), 0.16 + h],
      ];
      for (const [m, y] of parts) { m.position.y = y; m.userData.slug = hub.slug; group.add(m); }
      const top = 0.2 + h;
      const logo = new Sprite(new SpriteMaterial({ map: tile(hub, null, px), fog: true }));
      logo.scale.setScalar(0.95); logo.position.y = top + 0.72; logo.userData.slug = hub.slug;
      group.add(logo);
      city.add(group);
      const t: Tower = { hub, group, top, logo, image: null };
      next.set(hub.slug, t);
      const src = mapLogo(hub);
      if (src) loadImage(src).then((img) => {
        if (towers.get(hub.slug) !== t) return;
        t.image = img;
        logo.material.map?.dispose();
        logo.material.map = tile(hub, img, px); logo.material.needsUpdate = true;
      }).catch(() => undefined);
    });
    towers = next;
    // Open plots for the next projects: an outline and a plus, in Lumeo's orange.
    const lines = new LineBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.6 });
    const pad = new MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.07, depthWrite: false });
    for (let n = hubs.length; n < hubs.length + OPEN_PLOTS; n++) {
      const [gx, gz] = plot(n), a = 0.72, p = 0.18;
      const g = new BufferGeometry();
      g.setAttribute("position", new Float32BufferAttribute([-a, 0, -a, a, 0, -a, a, 0, -a, a, 0, a, a, 0, a, -a, 0, a, -a, 0, a, -a, 0, -a, -p, 0, 0, p, 0, 0, 0, 0, -p, 0, 0, p], 3));
      const lot = new Group();
      lot.position.set(gx * S, 0.012, gz * S);
      const hit = new Mesh(new PlaneGeometry(a * 2, a * 2), pad);
      hit.rotation.x = -Math.PI / 2; hit.userData.open = true;
      // Rays pick lines from a whole unit away, so the outline answers as the plot too.
      const edge = new LineSegments(g, lines);
      edge.userData.open = true;
      lot.add(edge, hit);
      open.add(lot);
    }
    const rings = Math.max(1, ...Array.from({ length: hubs.length + OPEN_PLOTS }, (_, n) => Math.max(...plot(n).map(Math.abs))));
    span = (rings + 0.5) * S;
    if (grid) { scene.remove(grid); grid.geometry.dispose(); }
    grid = new GridHelper(S * (2 * rings + 1), 2 * rings + 1, "#2b2522", "#2b2522");
    grid.position.y = 0.004;
    scene.add(grid);
    resize();
    const view = overview(camera.aspect), far = view.position.distanceTo(view.target);
    // Fog and the zoom limit follow the city's size, so a big one is not lost in the haze.
    Object.assign(scene.fog!, { near: far * 0.8, far: far * 2.2 });
    controls.maxDistance = Math.max(70, far * 1.5);
    camera.far = Math.max(200, far * 3); camera.updateProjectionMatrix();
    // The first time, the camera comes down onto the city.
    if (!placed) { placed = true; camera.position.copy(view.position.clone().multiplyScalar(1.7)); controls.target.copy(view.target); }
    if (!selected) goTo(view);
  }
  let placed = false;

  /** The ring on the floor around one tower, in its accent color. */
  function ringOn(t: Tower | undefined) {
    ring.visible = !!t;
    if (!t) return;
    ring.position.set(t.group.position.x, 0.01, t.group.position.z);
    (ring.material as MeshBasicMaterial).color.set(t.hub.colors[1]);
  }

  let selected: string | null = null;
  function select(slug: string | null) {
    selected = slug && towers.has(slug) ? slug : null;
    for (const t of towers.values()) t.logo.scale.setScalar(t.hub.slug === selected ? 1.25 : 0.95);
    const t = selected ? towers.get(selected) : undefined;
    ringOn(t);
    if (t) {
      controls.autoRotate = false;
      goTo(closeUp(t));
    } else goTo(overview(camera.aspect));
  }

  // Pointer: hover shows a card, a click (or a tap) picks. A drag turns the city and picks nothing.
  const ray = new Raycaster(), ndc = new Vector2();
  let pointer: { x: number; y: number } | null = null, down: { x: number; y: number } | null = null, dirty = false;
  function hitAt(x: number, y: number): Pick | null {
    const r = canvas.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const o: Object3D | undefined = ray.intersectObjects([city, open], true)[0]?.object;
    if (o?.userData.slug) return { slug: o.userData.slug as string, x: x - r.left, y: y - r.top };
    if (o?.userData.open) return { open: true, x: x - r.left, y: y - r.top };
    return null;
  }
  const move = (e: PointerEvent) => { if (e.pointerType === "mouse") { pointer = { x: e.clientX, y: e.clientY }; dirty = true; } };
  const leave = () => { pointer = null; on.hover(null); canvas.style.cursor = ""; };
  const press = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; };
  const release = (e: PointerEvent) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) { down = null; return; }
    down = null;
    const p = hitAt(e.clientX, e.clientY);
    if (p) on.pick(p, e.pointerType !== "mouse");
  };
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerleave", leave);
  canvas.addEventListener("pointerdown", press);
  canvas.addEventListener("pointerup", release);

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);

  // Draws only while the map is on screen and the tab is visible.
  let seen = true, frame = 0, last = performance.now();
  const watch = new IntersectionObserver(([e]) => { seen = e.isIntersecting; });
  watch.observe(canvas);
  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (!seen || document.hidden) return;
    if (fly) {
      fly.t = Math.min(1, fly.t + dt / 0.9);
      const k = 1 - (1 - fly.t) ** 3;
      controls.target.lerpVectors(fly.from.target, fly.to.target, k);
      camera.position.lerpVectors(fly.from.position, fly.to.position, k);
      if (fly.t >= 1) fly = null;
    }
    if (!still) disc.rotation.z += dt * 0.6;
    controls.update(dt);
    if (dirty && pointer) {
      dirty = false;
      const p = hitAt(pointer.x, pointer.y);
      canvas.style.cursor = p ? "pointer" : "";
      on.hover(p);
    }
    renderer.render(scene, camera);
  }
  frame = requestAnimationFrame(tick);

  /**
   * The city as a 1920×1080 picture: the whole of it, or one tower close up and set to the right, leaving the left side
   * for words. Draws once at that size and puts the view back as it was.
   */
  function picture(slug: string | null): HTMLCanvasElement {
    const W = 1920, H = 1080, was = { target: controls.target.clone(), position: camera.position.clone(), ratio: renderer.getPixelRatio() };
    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    const t = slug ? towers.get(slug) : undefined;
    const view = t ? closeUp(t, t.group.position.clone().add(VIEW.clone().multiplyScalar(10))) : overview(W / H);
    camera.position.copy(view.position);
    camera.lookAt(view.target);
    if (t) {
      camera.position.add(view.position.clone().sub(view.target).multiplyScalar(0.4));
      camera.setViewOffset(W, H, -W * 0.2, 0, W, H);
    } else camera.setViewOffset(W, H, -W * 0.24, 0, W, H);
    ringOn(t);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    const out = document.createElement("canvas");
    out.width = W; out.height = H;
    out.getContext("2d")!.drawImage(renderer.domElement, 0, 0, W, H);
    camera.clearViewOffset();
    renderer.setPixelRatio(was.ratio);
    camera.position.copy(was.position); controls.target.copy(was.target);
    ringOn(selected ? towers.get(selected) : undefined);
    resize();
    controls.update();
    return out;
  }

  return {
    setHubs, select, picture,
    logoOf: (slug: string) => towers.get(slug)?.image ?? null,
    dispose() {
      cancelAnimationFrame(frame); sizes.disconnect(); watch.disconnect(); controls.dispose();
      canvas.removeEventListener("pointermove", move); canvas.removeEventListener("pointerleave", leave);
      canvas.removeEventListener("pointerdown", press); canvas.removeEventListener("pointerup", release);
      scene.traverse((o) => { if (o instanceof Mesh || o instanceof Sprite || o instanceof LineSegments) o.geometry.dispose(); });
      pmrem.dispose(); renderer.dispose();
    },
  };
}

export type City = ReturnType<typeof createCity>;
