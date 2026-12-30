"use client";

import {
  AdditiveBlending, AmbientLight, BufferAttribute, BufferGeometry, CanvasTexture, Color, DirectionalLight, Group, HalfFloatType, LinearMipmapLinearFilter, LinearSRGBColorSpace, Mesh, MeshLambertMaterial,
  NoBlending, NoToneMapping, OrthographicCamera, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, ShapeUtils, SRGBColorSpace, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
} from "three";
import { outline, type Puzzle } from "@/lib/jigsaw";
import { THICK, type V3, type View } from "./view";

/**
 * The table the puzzle is solved on: thick lacquered pieces under one hard lamp. A picture is the mean of several
 * passes, each with the camera, the lamp and a second weak lamp moved a little, so edges are smooth, shadows are crisp
 * and little light gets into the cuts. One cell is 1; x right, y up on the table, z towards the lamp; the table is z = 0.
 */
export { THICK, type V3, type View } from "./view";
const BEVEL = 0.034, SEAM = 0.007;
/** One color, or up to three parted by straight lines [a, b, c]: past a·x + b·y = c the table has the next color. */
export type Table = { hexes: string[]; lines?: V3[] };
/** A puzzle on the table. Turn or move `group` to take it as a whole; its middle is the finished puzzle's. */
export type Pieces = { group: Group; parts: Mesh[]; /** Piece i this far from its own place, z above the table, turned by three angles. */ put: (i: number, x: number, y: number, z?: number, rx?: number, ry?: number, rz?: number) => void; /** Prints another picture on the back. */ back: (c: HTMLCanvasElement) => void; remove: () => void };
export type Stage = {
  scene: Scene; /** Resolves when the graphics driver has the programs, without holding up the page: the first time takes a while. */ ready: () => Promise<void>; table: (t: Table) => void; lay: (p: Puzzle, front: HTMLCanvasElement, back: HTMLCanvasElement, fine?: number, shine?: number) => Pieces;
  size: (w: number, h: number) => void;
  /** Shows `n` passes; `at(k)` moves things to pass k (0 to 1 through the exposure) and gives its view. `sharp`: the round part of the table that shadows are drawn for. `part`: only passes from up to to, shown with the last one. */
  draw: (n: number, at: (k: number) => View, sharp: V3, part?: [number, number]) => void;
  /** The point at height z that lies under a point of the picture (0 to 1, from its top left), and the way back. */
  under: (view: View, x: number, y: number, z?: number) => [number, number]; over: (view: View, p: V3) => [number, number];
  /** `lose`: gives the graphics memory back at once; the canvas cannot be drawn on again. */
  close: (lose?: boolean) => void;
};

/** The whole puzzle turned over its long way, k from 0 to 1, `high` cells up at the most. It lands on its face. */
export function turnOver(group: Group, k: number, high: number) { const a = Math.PI * k; group.rotation.x = -a; group.position.z = (THICK / 2) * (1 - Math.cos(a)) * group.scale.x + high * Math.sin(a) ** 0.8; }

/** One piece around its own middle, its cut edge rounded over on both faces. Two groups: the front with the sides, and the back. */
function solid(p: Puzzle, i: number, fine?: number): BufferGeometry {
  const { col, row } = p.pieces[i], line = outline(p, i, fine).map(({ at: [x, y], corner }) => ({ x: x - col - 0.5, y: row + 0.5 - y, corner })), n = line.length, h = THICK / 2;
  const way = line.map((q, k) => { const r = line[(k + 1) % n], l = Math.hypot(r.x - q.x, r.y - q.y) || 1; return [-(r.y - q.y) / l, (r.x - q.x) / l]; });
  // At a corner the point is there twice, each time with its own side's slope.
  const rim = line.flatMap((q, k) => {
    const a = way[(k - 1 + n) % n], b = way[k], m = 1 + a[0] * b[0] + a[1] * b[1], s = [(a[0] + b[0]) / Math.max(m, 0.4), (a[1] + b[1]) / Math.max(m, 0.4)], l = Math.hypot(s[0], s[1]) || 1;
    return (q.corner ? [a, b] : [[s[0] / l, s[1] / l]]).map((nor) => ({ x: q.x, y: q.y, s, nor }));
  });
  const N = rim.length, ARC = fine ? 6 : 3, pos: number[] = [], nor: number[] = [], uv: number[] = [], front: number[] = [], back: number[] = [];
  const point = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => { pos.push(x, y, z); nor.push(nx, ny, nz); const v = 1 - (row + 0.5 - y) / p.rows; uv.push((x + col + 0.5) / p.cols, z < -h + BEVEL * 0.99 ? 1 - v : v); return pos.length / 3 - 1; };
  const ring = (inset: number, z: number, out: number, up: number) => { const from = pos.length / 3; for (const r of rim) point(r.x - r.s[0] * (inset + SEAM), r.y - r.s[1] * (inset + SEAM), z, r.nor[0] * out, r.nor[1] * out, up); return from; };
  const skin = (a: number, b: number, to: number[]) => { for (let k = 0; k < N; k++) { const l = (k + 1) % N; to.push(a + k, b + k, b + l, a + k, b + l, a + l); } };
  const arc = (side: 1 | -1) => Array.from({ length: ARC + 1 }, (_, k) => { const t = ((k / ARC) * Math.PI) / 2, c = Math.cos(t), s = Math.sin(t); return ring(BEVEL * (1 - c), side * (h - BEVEL * (1 - s)), c, side * s); });
  const up = arc(1), down = arc(-1);
  for (let k = 0; k < ARC; k++) { skin(up[k], up[k + 1], front); skin(down[k + 1], down[k], back); }
  const wall = [ring(0, -h + BEVEL, 1, 0), ring(0, h - BEVEL, 1, 0)]; skin(wall[0], wall[1], front);
  // Pieces never lie perfectly level: each one catches the lamp a little differently.
  const tip = (k: number) => (Math.sin((i + 1) * 12.9898 + k * 78.233 + p.count) * 0.5) * 0.022, flat = line.map((_, k) => { const a = way[(k - 1 + n) % n], b = way[k], m = Math.max(0.4, 1 + a[0] * b[0] + a[1] * b[1]), d = BEVEL + SEAM; return new Vector2(line[k].x - ((a[0] + b[0]) / m) * d, line[k].y - ((a[1] + b[1]) / m) * d); }), faces = ShapeUtils.triangulateShape(flat, []);
  for (const side of [1, -1]) {
    const from = pos.length / 3; for (const q of flat) point(q.x, q.y, side * h, tip(1), tip(2), side);
    for (const [a, b, c] of faces) { const ccw = (flat[b].x - flat[a].x) * (flat[c].y - flat[a].y) - (flat[b].y - flat[a].y) * (flat[c].x - flat[a].x) > 0; (side > 0 ? front : back).push(from + a, ...(ccw === side > 0 ? [from + b, from + c] : [from + c, from + b])); }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3)); g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex([...front, ...back]); g.addGroup(0, front.length, 0); g.addGroup(front.length, back.length, 1);
  return g;
}

const FLAT = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
const ADD = `uniform sampler2D tMap; uniform float uShare; varying vec2 vUv; void main() { gl_FragColor = vec4(min(texture2D(tMap, vUv).rgb, vec3(6.)) * uShare, 1.); }`;
/* The shoulder bends the strongest channel and takes the others with it, so a color stays itself; only the lamps go white. */
const LAST = `uniform sampler2D tMap; varying vec2 vUv; void main() { vec3 c = max(texture2D(tMap, vUv).rgb, 0.); float m = max(c.r, max(c.g, c.b)), k = m > .75 ? .75 + .25 * (1. - exp(-(m - .75) / .25)) : m; c = mix(vec3(k), c * k / max(m, 1e-4), 1. / (1. + .5 * max(m - 1.2, 0.))); gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)), 1.); }`;
/* Softboxes with a hard edge hang over the table; the lacquer mirrors them exactly, piece by piece. The bevels also catch four bright strips along the walls of a dim room. */
const MIRROR = `
  vec3 eyeW = normalize(cameraPosition - vAt), up_ = normalize(gl_FrontFacing ? vUpW : -vUpW), ray = reflect(-eyeW, up_);
  if (ray.z > .05) {
    vec2 q = vAt.xy + ray.xy / ray.z * (uHigh - vAt.z), s = vec2(q.x * .866 + q.y * .5, q.y * .866 - q.x * .5) / uHigh;
    float lit = step(abs(s.x + .62), .27) * step(abs(s.y), 1.3) + step(abs(s.x + .19), .045) * step(abs(s.y), 1.3) + step(abs(s.x - .8), .2) * step(abs(s.y - .1), 1.1);
    outgoingLight += lit * uShine * (.035 + .965 * pow(1. - clamp(dot(eyeW, up_), 0., 1.), 5.)) * vec3(1., .99, .97);
  }
  if (uShine > 0.) {
    vec3 hit = ray * 19. / max(max(abs(ray.x), abs(ray.y)), 1e-3);
    vec4 along = vec4(hit.y - 4., hit.x - 5., hit.y + 6., hit.x + 6.), high_ = vec4(hit.z - 6., hit.z - 7., hit.z - 5., hit.z - 8.), wall = vec4(-ray.x, ray.y, ray.x, -ray.y) / max(max(abs(ray.x), abs(ray.y)), 1e-3);
    vec4 on = step(.999, wall) * smoothstep(vec4(1.), vec4(-1.), abs(along) - vec4(8., 9., 3.5, 6.)) * smoothstep(vec4(1.), vec4(-1.), abs(high_) - vec4(2.5, 2., 3., 1.));
    outgoingLight += (ray.z > 0. ? .42 + dot(on, vec4(8.6, 6.6, 2.6, 2.6)) : .2) * .7 * (.04 + .96 * pow(1. - clamp(dot(eyeW, up_), 0., 1.), 5.));
  }
  // A sliver of a triangle has no normal; without this its pixel would stay a white speck.
  if (any(isnan(outgoingLight)) || any(isinf(outgoingLight))) outgoingLight = diffuseColor.rgb;
  outgoingLight = min(outgoingLight, vec3(1.6));`;

export function openStage(canvas: HTMLCanvasElement, shadow = 2048): Stage {
  const gl = new WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
  gl.outputColorSpace = LinearSRGBColorSpace; gl.toneMapping = NoToneMapping; gl.shadowMap.enabled = true; gl.shadowMap.type = PCFShadowMap;
  const scene = new Scene(), camera = new PerspectiveCamera(30, 1, 0.1, 400), high = { value: 12 };
  scene.add(new AmbientLight("#ffffff", 0.75));
  const key = new DirectionalLight("#ffffff", 2.15), sky = new DirectionalLight("#ffffff", 0.95), map = Math.min(shadow, gl.capabilities.maxTextureSize);
  for (const [l, m] of [[key, map], [sky, map / 2]] as const) { l.castShadow = true; l.shadow.mapSize.set(m, m); l.shadow.bias = -0.0004; l.shadow.normalBias = 0.006; scene.add(l, l.target); }

  const lines = { value: [new Vector3(0, 0, 1e6), new Vector3(0, 0, 1e6)] }, tones = { value: [new Color(), new Color()] };
  const lacquer = (shine: number, own: ConstructorParameters<typeof MeshLambertMaterial>[0], floor = false) => {
    const m = new MeshLambertMaterial(own);
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uHigh: high, uShine: { value: shine }, ...(floor ? { uLines: lines, uTones: tones } : {}) });
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vAt, vUpW;").replace("#include <project_vertex>", "#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.)).xyz; vUpW = mat3(modelMatrix) * objectNormal;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vAt, vUpW; uniform float uHigh, uShine;${floor ? " uniform vec3 uLines[2], uTones[2];" : ""}`)
        .replace("#include <color_fragment>", `#include <color_fragment>${floor ? "\nif (dot(vAt.xy, uLines[0].xy) > uLines[0].z) diffuseColor.rgb = uTones[0];\nif (dot(vAt.xy, uLines[1].xy) > uLines[1].z) diffuseColor.rgb = uTones[1];" : ""}`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n totalEmissiveRadiance += pow(diffuseColor.rgb, vec3(1.4)) * ${floor ? ".05" : ".1"};`)
        .replace("#include <opaque_fragment>", `${MIRROR}\n#include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => (floor ? "jigsaw-floor" : "jigsaw-piece");
    return m;
  };
  const top = lacquer(0, {}, true), plane = new PlaneGeometry(400, 400), ground = new Mesh(plane, top);
  ground.receiveShadow = true; scene.add(ground);
  const linear = (hex: string) => new Color().setStyle(hex, SRGBColorSpace);
  const target = (samples: number) => new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples }), one = target(4), sum = target(0), flat = new OrthographicCamera(), quad = new PlaneGeometry(2, 2);
  const add = new ShaderMaterial({ vertexShader: FLAT, fragmentShader: ADD, uniforms: { tMap: { value: one.texture }, uShare: { value: 1 } }, blending: AdditiveBlending, depthTest: false, depthWrite: false, transparent: true, premultipliedAlpha: true }), last = new ShaderMaterial({ vertexShader: FLAT, fragmentShader: LAST, uniforms: { tMap: { value: sum.texture } }, blending: NoBlending, depthTest: false });
  const sheet = new Mesh(quad, add), page = new Scene(); page.add(sheet); sheet.frustumCulled = false;
  const print = (c: HTMLCanvasElement) => { const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 16; t.generateMipmaps = true; t.minFilter = LinearMipmapLinearFilter; return t; };
  let w = 1, h = 1;

  const aim = (view: View) => {
    const d = Math.hypot(...view.eye.map((v, i) => v - view.at[i]));
    camera.fov = view.fov; camera.aspect = w / h; camera.position.set(...view.eye); camera.up.set(...(view.up ?? [0, 1, 0])); camera.lookAt(...view.at);
    camera.near = d * 0.08; camera.far = d * 40; high.value = Math.max(3, d * 0.8); camera.clearViewOffset(); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  };

  return {
    scene,
    async ready() {
      const c = document.createElement("canvas"); c.width = c.height = 4;
      const one_ = new Mesh(plane, lacquer(1, { map: print(c) })), set = new Scene(); one_.receiveShadow = true;
      for (const m of [add, last]) { const q = new Mesh(quad, m); set.add(q); }
      scene.add(one_);
      try { await Promise.all([gl.compileAsync(scene, camera), gl.compileAsync(set, flat)]); } finally { scene.remove(one_); one_.material.map?.dispose(); }
    },
    under(view, x, y, z = 0) { aim(view); const p = new Vector3(x * 2 - 1, 1 - y * 2, 0.5).unproject(camera).sub(camera.position), k = (z - camera.position.z) / p.z; return [camera.position.x + p.x * k, camera.position.y + p.y * k]; },
    over(view, p) { aim(view); const q = new Vector3(...p).project(camera); return [(q.x + 1) / 2, (1 - q.y) / 2]; },
    table({ hexes, lines: cuts = [] }) { top.color.copy(linear(hexes[0])); for (let i = 0; i < 2; i++) { lines.value[i].set(...(cuts[i] ?? [0, 0, 1e6])); tones.value[i].copy(linear(hexes[i + 1] ?? hexes[0])); } scene.background = linear(hexes[0]); },
    lay(p, front, back, fine, shine = 4.4) {
      const maps = [print(front), print(back)], skins = maps.map((m) => lacquer(shine, { map: m })), group = new Group();
      const parts = p.pieces.map((_, i) => { const m = new Mesh(solid(p, i, fine), skins); m.castShadow = m.receiveShadow = true; group.add(m); return m; });
      const put: Pieces["put"] = (i, x, y, z = 0, rx = 0, ry = 0, rz = 0) => { const { col, row } = p.pieces[i]; parts[i].position.set(col + 0.5 - p.cols / 2 + x, p.rows / 2 - row - 0.5 + y, THICK / 2 + z); parts[i].rotation.set(rx, ry, rz); };
      parts.forEach((_, i) => put(i, 0, 0)); scene.add(group);
      return { group, parts, put, back(c) { maps[1].dispose(); maps[1] = skins[1].map = print(c); }, remove() { scene.remove(group); for (const m of parts) m.geometry.dispose(); for (const s of skins) s.dispose(); for (const m of maps) m.dispose(); } };
    },
    size(a, b) { w = a; h = b; gl.setPixelRatio(1); gl.setSize(a, b, false); one.setSize(a, b); sum.setSize(a, b); },
    draw(n, at, [cx, cy, r], [from, to] = [0, n]) {
      const v = new Vector3(), side = new Vector3(), up = new Vector3();
      if (!from) { gl.setRenderTarget(sum); gl.setClearColor(0x000000, 1); gl.clear(); }
      for (let i = from; i < to; i++) {
        const u = (k: number) => (0.5 + (i + 1) * k) % 1, view = at(n > 1 ? i / n : 0), a = u(0.7548776662) * Math.PI * 2, q = Math.sqrt(u(0.569840291)) * 0.02, az = u(0.6180339887) * Math.PI * 2, el = Math.asin(Math.sqrt(0.06 + 0.94 * u(0.3819660113)));
        for (const [l, x, y, z] of [[key, -0.62 + q * Math.cos(a), 0.5 + q * Math.sin(a), 1], [sky, Math.cos(az) * Math.cos(el), Math.sin(az) * Math.cos(el), Math.sin(el)]] as [DirectionalLight, number, number, number][]) {
          l.target.position.set(cx, cy, 0); v.set(x, y, z).normalize().multiplyScalar(r * 4 + 10); l.position.copy(v).add(l.target.position); l.target.updateMatrixWorld();
          const c = l.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = r * 8 + 20; c.updateProjectionMatrix();
        }
        aim(view);
        if (view.lens) { v.set(...view.at); side.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1); const t = u(0.4142135624) * Math.PI * 2, m = view.lens * Math.sqrt(u(0.7320508076)); camera.position.addScaledVector(side, m * Math.cos(t)).addScaledVector(up, m * Math.sin(t)); camera.lookAt(v); }
        if (n > 1) camera.setViewOffset(w, h, u(0.7548776662) - 0.5, u(0.569840291) - 0.5, w, h);
        gl.setRenderTarget(one); gl.render(scene, camera);
        sheet.material = add; add.uniforms.uShare.value = 1 / n; gl.autoClear = false; gl.setRenderTarget(sum); gl.render(page, flat); gl.autoClear = true;
      }
      if (to < n) return;
      sheet.material = last; gl.setRenderTarget(null); gl.render(page, flat);
    },
    close(lose) { for (const g of [plane, quad]) g.dispose(); for (const m of [top, add, last]) m.dispose(); one.dispose(); sum.dispose(); key.dispose(); sky.dispose(); gl.dispose(); if (lose) gl.forceContextLoss(); },
  };
}
