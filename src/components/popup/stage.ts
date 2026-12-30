"use client";

import { hexToRgb } from "@/lib/color";
import { PAGE, type PopUp } from "@/lib/popup";

/**
 * The card on a table in front of a wall, drawn by one WebGL 2 shader. Every page of the card is a slab of paper whose
 * outline comes from the engine's distances, turned to where the opening puts it; a ray finds the paper it meets, its
 * cut edge included, and the same search gives the shadows. A picture is the mean of many views, each with another ray
 * through the pixel, another point of the sun and another direction of the room's light, the same ones for every pixel:
 * soft light without grain. Lengths in mm: x across, y up, z toward the viewer, the fold on the x axis.
 */
export type Look = { paper: string; behind: string | null; ribbon: string | null; table: string; wall: string };
export type View = {
  eye: [number, number, number]; at: [number, number, number]; up?: [number, number, number]; /** Up and down, in degrees. */ fov: number;
  /** 0 shut, 90 open, 180 the flat sheet. */
  open: number;
  /** Where the sun stands, any length. */
  sun: [number, number, number];
  /** How far behind the fold the wall is. */
  wall: number;
  /** Turn of the card on the table, in degrees, and how high it floats. */
  turn?: number; lift?: number;
  /** A round thing that only throws a shadow: middle, radius, the way it faces. */
  coin?: { at: [number, number, number]; r: number; n: [number, number, number] } | null;
};
export type Stage = {
  card: (slot: number, c: PopUp) => void;
  /** What is printed on the open sheet, page side: PAGE.w x 2 PAGE.h, its top edge first. */
  print: (slot: number, sheet: HTMLCanvasElement) => void;
  look: (slot: number, l: Look) => void;
  size: (w: number, h: number) => void;
  draw: (slot: number, view: (i: number) => View, n?: number, part?: Part) => void;
  /** False while the graphics driver is still building the shaders: drawing then would hold up the page. */
  ready: () => boolean;
  close: () => void;
};
/** For live use: only the views `from` to `to` of the `n`, on top of the ones before them, on a grid `scale` as fine. */
export type Part = { from: number; to: number; scale: number; /** Work on, but keep the picture that is on the canvas. */ quiet?: boolean };
const MOST = 5, PAPER = 0.55, BOARD = 0.8;
const VERT = `#version 300 es
void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 0., 1.); }`;
const LAST = `#version 300 es
precision highp float; uniform sampler2D uA; uniform vec4 uPart; uniform float uMore; out vec4 O;
void main() { vec3 c = clamp(texture(uA, min(gl_FragCoord.xy * uPart.xy, uPart.zw)).rgb * uMore, 0., 1.); O = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)), 1.); }`;
const FRAG = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray;
out vec4 O;
uniform vec2 uRes, uJit; uniform float uShare, uFoc, uSrgb, uOpen, uWall, uBack, uRibbon; uniform mat3 uCam; uniform vec3 uEye, uSun, uSky;
uniform int uN, uStraps, uRays, uSteps; uniform float uD[${MOST}]; uniform vec4 uStrap[${MOST * 2}]; uniform float uTo[${MOST * 2}];
uniform sampler2DArray uPaper; uniform sampler2D uSheet;
uniform vec3 uBase, uBehind, uRib, uTable, uWallC, uCoinAt, uCoinN; uniform float uCoinR; uniform vec2 uTurn; uniform float uLift, uPass, uCell, uSharp;
/* uRays and uSteps are always 4 and 9: as uniforms they keep Windows from writing the loops out, which costs it seconds. */
const float W = ${PAGE.w}., H = ${PAGE.h}., T = ${PAPER}, B = ${BOARD}, FAR = 1e9;
struct Hit { float t; vec3 n; int kind; vec2 q; float depth; };
vec3 U, N; /* Shadows see paper a hair larger, so no light slips through a cut. */ float fat = 0.;

float cut(int page, vec2 q) {
  float k = textureLod(uPaper, vec3((q.x + W * .5) / W, q.y / H, float(page)), 0.).r;
  return max(k, max(max(abs(q.x) - W * .5, q.y - H), -q.y)) - fat;
}
/* One page: a slab under its face, through O, up along S, its face looking along M. Kinds: 1 face, 2 the other side, 3 a cut edge. */
void page(vec3 ro, vec3 rd, int id, vec3 o, vec3 S, vec3 M, float depth, inout Hit h) {
  float dn = dot(rd, M), h0 = dot(ro - o, M); if (abs(dn) < 1e-5) return;
  float a = -h0 / dn, b = (-T - h0) / dn, t = max(min(a, b), 0.), end = min(max(a, b), h.t); if (t >= end) return;
  vec3 p = ro + rd * t - o; vec2 q = vec2(p.x, dot(p, S)), dq = vec2(rd.x, dot(rd, S)); float sp = length(dq), d = cut(id, q);
  if (d < 0.) { if (t <= 0.) return; h = Hit(t, dn < 0. ? M : -M, dn < 0. ? 1 : 2, q, depth); return; }
  for (int i = 0; i < uSteps; i++) {
    t += max(d, .015) / max(sp, 1e-4); if (t >= end) return;
    p = ro + rd * t - o; q = vec2(p.x, dot(p, S)); d = cut(id, q);
    if (d < .012) { vec2 e = vec2(.12, 0.), g = vec2(cut(id, q + e) - cut(id, q - e), cut(id, q + e.yx) - cut(id, q - e.yx)); g = normalize(g + 1e-6); h = Hit(t, vec3(g.x, 0., 0.) + S * g.y, 3, q, depth); return; }
  }
  if (fat > 0. && d < .4) h = Hit(t, M, 3, q, depth);
}
/* A plain slab: x0..x1 along x, c0..c1 along S from o, face at 0 and T2 thick. */
void slab(vec3 ro, vec3 rd, vec3 o, vec3 S, vec3 M, vec2 x, vec2 c, float thick, ivec2 kinds, float depth, inout Hit h) {
  vec3 p = ro - o; vec3 l = vec3(p.x, dot(p, S), dot(p, M)), v = vec3(rd.x, dot(rd, S), dot(rd, M));
  v = mix(v, vec3(1e-6), lessThan(abs(v), vec3(1e-6)));
  vec3 mid = vec3((x.x + x.y) * .5, (c.x + c.y) * .5, -thick * .5), half_ = vec3((x.y - x.x) * .5, (c.y - c.x) * .5, thick * .5), m = 1. / v, n = m * (l - mid), k = abs(m) * half_, t1 = -n - k, t2 = -n + k;
  float a = max(max(t1.x, t1.y), t1.z), b = min(min(t2.x, t2.y), t2.z);
  if (a > b || a <= 0. || a >= h.t) return;
  vec3 w = l + v * a, s = -sign(v) * step(t1.yzx, t1.xyz) * step(t1.zxy, t1.xyz);
  /* A strap ends in folds: its print runs on into the page. */
  if (kinds.x == 1 && abs(s.y) > .5) { h = Hit(a, N, 1, w.xy, depth); return; }
  h = Hit(a, vec3(s.x, 0., 0.) + S * s.y + M * s.z, s.z > .5 ? kinds.x : s.z < -.5 ? kinds.y : 3, w.xy, depth);
}
/* The card in its own frame. Kinds from 4: the plain card behind, inside and outside; 6 the ribbon. */
void card(vec3 ro, vec3 rd, inout Hit h) {
  /* Nothing of it reaches out of this box. */
  vec3 lo = vec3(-W * .5 - 2., -4., min(0., H * cos(uOpen)) - 4.), hi = vec3(W * .5 + 2., max(4., H * sin(uOpen) + 4.), H + 3.), m = 1. / mix(rd, vec3(1e-6), lessThan(abs(rd), vec3(1e-6))), t1 = (lo - ro) * m, t2 = (hi - ro) * m, a = min(t1, t2), b = max(t1, t2);
  if (max(max(a.x, a.y), max(a.z, 0.)) > min(min(b.x, b.y), min(b.z, h.t))) return;
  vec3 up = vec3(0., 1., 0.), out_ = vec3(0., 0., 1.);
  /* The floor, the back, the layers. */
  for (int i = -2; i < uN; i++) { float d = i < 0 ? 0. : uD[i]; bool low = i == -2; page(ro, rd, i < 0 ? 4 - i : i, vec3(0., 0., d), low ? out_ : U, low ? up : N, low ? -1. : d, h); }
  /* The plain card's two halves, the straps. */
  for (int i = uBack > .5 ? -2 : 0; i < uStraps; i++) {
    vec4 s = vec4(vec2(-W, W) * .5, 0., H); vec3 o = vec3(0., -T - .05, 0.), S = out_, M = up; vec2 c = vec2(0., H); float thick = B, depth = -1.; ivec2 kinds = ivec2(4, 5);
    if (i == -1) { o = -N * (T + .05); S = U; M = N; c.x = -1.2; depth = 0.; }
    if (i >= 0) { s = uStrap[i]; o = vec3(0., s.z * U.y + .05, s.z * U.z); c = vec2(uTo[i], s.w + .05); thick = T + .05; kinds = ivec2(1, 2); depth = 1000. + s.z; }
    slab(ro, rd, o, S, M, s.xy, c, thick, kinds, depth, h);
  }
}
Hit world(vec3 ro, vec3 rd, bool coin) {
  Hit h = Hit(FAR, vec3(0., 1., 0.), 0, vec2(0.), 0.);
  float table = ${(-(PAPER + 0.05 + BOARD)).toFixed(3)} - uLift;
  if (rd.y < 0.) { float t = (table - ro.y) / rd.y; if (t > .02) h = Hit(t, vec3(0., 1., 0.), 8, vec2(0.), 0.); }
  if (rd.z < 0.) { float t = (-uWall - ro.z) / rd.z; if (t > .02 && t < h.t) h = Hit(t, vec3(0., 0., 1.), 9, vec2(0.), 0.); }
  if (coin && uCoinR > 0.) { float t = dot(uCoinAt - ro, uCoinN) / dot(rd, uCoinN); if (t > .02 && t < h.t && length(ro + rd * t - uCoinAt) < uCoinR) h = Hit(t, uCoinN, 10, vec2(0.), 0.); }
  /* The card may stand turned on the table. */
  vec3 o = vec3(uTurn.x * ro.x - uTurn.y * ro.z, ro.y, uTurn.y * ro.x + uTurn.x * ro.z), d = vec3(uTurn.x * rd.x - uTurn.y * rd.z, rd.y, uTurn.y * rd.x + uTurn.x * rd.z); float was = h.t;
  card(o, d, h);
  if (h.t < was) h.n = vec3(uTurn.x * h.n.x + uTurn.y * h.n.z, h.n.y, -uTurn.y * h.n.x + uTurn.x * h.n.z);
  return h;
}
bool ribbon(Hit h) { return uRibbon > .5 && (h.kind == 1 || h.kind == 2 || h.kind == 5) && h.depth <= 0. && h.q.y > H - 8.5 && h.q.y < H - 3.; }
vec3 color(Hit h, float px) {
  if (h.kind == 8) return uTable;
  if (h.kind == 9) return uWallC;
  if (h.kind == 10) return vec3(.05);
  if (ribbon(h)) return uRib;
  if (h.kind == 1) {
    /* Where on the sheet this point is printed. */
    float v = h.depth > 900. ? h.depth - 1000. - h.q.y : h.depth < 0. ? -h.q.y : h.q.y - h.depth;
    return textureLod(uSheet, vec2((h.q.x + W * .5) / W, .5 - v / (2. * H)), max(0., log2(px * float(textureSize(uSheet, 0).x) / W))).rgb;
  }
  if (h.kind == 4 || h.kind == 5) return uBehind;
  return uBase * .96;
}
vec3 hash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx) - .5; }
void main() {
  U = vec3(0., sin(uOpen), cos(uOpen)); N = vec3(0., -cos(uOpen), sin(uOpen));
  vec2 uv = (gl_FragCoord.xy + uJit - .5 * uRes) / uRes.y; vec3 rd = normalize(uCam * vec3(uv, uFoc)), /* Each direction covers its part of the room, so its shadows melt into the next one's. */ sky = uSharp > .5 ? uSky : normalize(uSky + hash(vec3(gl_FragCoord.xy, uPass)) * uCell);
  /* Four rays: the eye's, from there to the sun, along one direction of the room, and from what that meets to the sun again.
     One loop round one search: with the search written out for each ray, Windows needs ten seconds to build it. */
  Hit h, g; vec3 p = uEye, dir = rd, n = vec3(0.), c = vec3(0.), light = vec3(0.), share = vec3(0.);
  for (int ray = 0; ray < uRays; ray++) {
    bool shade = ray == 1 || ray == 3; float l = 1.;
    if (ray == 2) { p = uEye + rd * h.t; n = h.n; dir = sky; l = dot(n, sky); share = vec3(4. * .62 * l); if (l <= 0.) break; }
    if (shade) { dir = uSun; l = dot(n, uSun); }
    if (l > 0.) g = world(p + n * .03, dir, shade);
    if (shade) { if (l > 0. && g.t > FAR * .5) light += share * l; continue; }
    /* The room: open sky, or the light another surface throws back. */
    if (ray == 2 && g.t > FAR * .5) { light += share * (vec3(.55, .57, .62) + .5 * max(0., sky.y)); break; }
    vec3 k = color(g, ray == 0 ? g.t / (uRes.y * uFoc) : 4.); p += n * .03 + dir * g.t; n = g.n;
    if (ray == 0) { h = g; c = k; fat = .08; share = vec3(1.02, .99, .94) * 1.02; } else { share *= k; light += share * vec3(.20, .20, .22); }
  }
  vec3 col = c * light;
  if (ribbon(h)) {
    /* Satin: threads across the band bend the lamps into streaks along it. */
    float w = (h.q.y - (H - 5.75)) / 2.75; vec3 along = h.depth < 0. ? vec3(0., 0., 1.) : U, R = reflect(rd, normalize(h.n + along * w * .55));
    float s = R.y * .8 + abs(R.z) * .45 + .16 * R.x; fat = 0.; col = col * .85 + (uRib * 1.2 + .22) * (smoothstep(.60, .66, s) - smoothstep(.80, .86, s)) + (uRib + .5) * .8 * smoothstep(.93, .96, s);
  }
  if (uSrgb > .5) { col = clamp(col, 0., 1.); col = mix(col * 12.92, 1.055 * pow(col, vec3(1. / 2.4)) - .055, step(.0031308, col)); }
  O = vec4(col * uShare, 1.);
}`;

/** Primes: one that does not divide the number of views visits every one of them. */
const HOPS = [89, 61, 37, 23, 13, 7, 5, 3];
type V3 = [number, number, number];
const linear = (hex: string) => hexToRgb(hex).map((v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
const unit = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** The picture place (in pictures' heights from the middle, y up) and distance of a point of the world. */
export function project(v: View, p: V3): { x: number; y: number; depth: number } {
  const f = unit([v.at[0] - v.eye[0], v.at[1] - v.eye[1], v.at[2] - v.eye[2]]), s = unit(cross(f, v.up ?? [0, 1, 0])), t = cross(s, f), d: V3 = [p[0] - v.eye[0], p[1] - v.eye[1], p[2] - v.eye[2]], dot = (a: V3) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2], foc = 0.5 / Math.tan((v.fov * Math.PI) / 360), z = dot(f);
  return { x: (dot(s) / z) * foc, y: (dot(t) / z) * foc, depth: z / foc };
}

/** Throws when the browser has no WebGL 2. */
export function openStage(canvas: HTMLCanvasElement, slots = 1): Stage {
  const g = canvas.getContext("webgl2", { preserveDrawingBuffer: true, antialias: false, alpha: false, powerPreference: "high-performance" });
  if (!g) throw new Error("This browser can't draw in 3D.");
  const program = (src: string) => {
    const p = g.createProgram()!;
    for (const [kind, text] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, src]] as const) { const s = g.createShader(kind)!; g.shaderSource(s, text); g.compileShader(s); g.attachShader(p, s); }
    g.linkProgram(p); return p;
  };
  const side = g.getExtension("KHR_parallel_shader_compile");
  let checked = false;
  /** Asking how the build went waits for its end, so it is only asked at the first drawing. */
  const check = () => { for (const p of [main, last]) if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getAttachedShaders(p)?.map((s) => g.getShaderInfoLog(s)).join("\n") || "The card could not be drawn."); checked = true; };
  const main = program(FRAG), last = program(LAST), where = new Map<string, WebGLUniformLocation | null>(), u = (n: string) => { if (!where.has(n)) where.set(n, g.getUniformLocation(main, n)); return where.get(n)!; };
  const mean = !!g.getExtension("EXT_color_buffer_float") || !!g.getExtension("EXT_color_buffer_half_float");
  const cards: { c: PopUp | null; pages: WebGLTexture | null; sheet: WebGLTexture | null; look: Look | null }[] = Array.from({ length: slots }, () => ({ c: null, pages: null, sheet: null, look: null }));
  let into: WebGLFramebuffer | null = null, sum: WebGLTexture | null = null;
  g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
  const clamp = (kind: number, min: number) => { g.texParameteri(kind, g.TEXTURE_MIN_FILTER, min); g.texParameteri(kind, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(kind, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(kind, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); };
  return {
    card(slot, c) {
      const s = cards[slot]; g.deleteTexture(s.pages); s.c = c; s.pages = g.createTexture();
      g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D_ARRAY, s.pages); g.texStorage3D(g.TEXTURE_2D_ARRAY, 1, g.R16F, c.w, c.h, 7); clamp(g.TEXTURE_2D_ARRAY, g.LINEAR);
      [...c.layers.map((l) => l.paper), ...Array<null>(MOST - c.layers.length).fill(null), c.back, c.floor].forEach((d, i) => { if (d) g.texSubImage3D(g.TEXTURE_2D_ARRAY, 0, 0, 0, i, c.w, c.h, 1, g.RED, g.FLOAT, d); });
    },
    print(slot, sheet) {
      const s = cards[slot]; s.sheet ??= g.createTexture();
      g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, s.sheet); g.texImage2D(g.TEXTURE_2D, 0, g.SRGB8_ALPHA8, g.RGBA, g.UNSIGNED_BYTE, sheet); g.generateMipmap(g.TEXTURE_2D); clamp(g.TEXTURE_2D, g.LINEAR_MIPMAP_LINEAR);
    },
    look(slot, l) { cards[slot].look = l; },
    size(w, h) { canvas.width = w; canvas.height = h; g.deleteTexture(sum); g.deleteFramebuffer(into); sum = into = null; },
    draw(slot, view, n = 1, part) {
      const { c, pages, sheet, look } = cards[slot], many = mean ? n : 1, W = canvas.width, H = canvas.height, first = part?.from ?? 0, end = Math.min(many, part?.to ?? many), w = many > 1 ? Math.round(W * (part?.scale ?? 1)) : W, h = many > 1 ? Math.round(H * (part?.scale ?? 1)) : H;
      // The room's directions run from the ceiling down: a part of them has to come from all over.
      const hop = part ? HOPS.find((k) => k < many && many % k) ?? 1 : 1;
      if (!c || !look || !sheet) return;
      if (!checked) check();
      g.viewport(0, 0, w, h);
      if (many > 1 && !into) {
        sum = g.createTexture(); g.activeTexture(g.TEXTURE2); g.bindTexture(g.TEXTURE_2D, sum); g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA16F, W, H);
        clamp(g.TEXTURE_2D, g.LINEAR);
        into = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, into); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, sum, 0);
      }
      g.useProgram(main); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D_ARRAY, pages); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, sheet); g.uniform1i(u("uPaper"), 0); g.uniform1i(u("uSheet"), 1);
      if (many > 1) { g.activeTexture(g.TEXTURE2); g.bindTexture(g.TEXTURE_2D, null); g.bindFramebuffer(g.FRAMEBUFFER, into); if (!first) { g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); } g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); }
      g.uniform1i(u("uRays"), 4); g.uniform1i(u("uSteps"), 9); g.uniform2f(u("uRes"), w, h); g.uniform1f(u("uShare"), 1 / many); g.uniform1f(u("uSrgb"), many > 1 ? 0 : 1);
      g.uniform1i(u("uN"), c.layers.length); c.layers.forEach((l, i) => g.uniform1f(u(`uD[${i}]`), l.depth)); g.uniform1i(u("uStraps"), c.straps.length); c.straps.forEach((s, i) => { g.uniform4f(u(`uStrap[${i}]`), s.x0, s.x1, s.at, s.from); g.uniform1f(u(`uTo[${i}]`), s.to); });
      g.uniform3fv(u("uBase"), linear(look.paper)); g.uniform1f(u("uBack"), look.behind ? 1 : 0); g.uniform3fv(u("uBehind"), linear(look.behind ?? "#000000")); g.uniform1f(u("uRibbon"), look.ribbon ? 1 : 0); g.uniform3fv(u("uRib"), linear(look.ribbon ?? "#000000")); g.uniform3fv(u("uTable"), linear(look.table)); g.uniform3fv(u("uWallC"), linear(look.wall));
      for (let q = first; q < end; q++) {
        const i = (q * hop) % many, v = view(i), f = unit([v.at[0] - v.eye[0], v.at[1] - v.eye[1], v.at[2] - v.eye[2]]), s = unit(cross(f, v.up ?? [0, 1, 0])), t = cross(s, f), j = (k: number) => ((i * k + 0.5) % 1) - 0.5, soft = many > 1 ? 0.022 : 0, a = ((v.turn ?? 0) * Math.PI) / 180;
        const sun = unit(v.sun), y = 1 - (2 * (i + 0.5)) / many, ring = Math.sqrt(Math.max(0, 1 - y * y)), phi = i * 2.399963;
        g.uniform2f(u("uJit"), many > 1 ? j(0.754878) : 0, many > 1 ? j(0.56984) : 0);
        g.uniform3fv(u("uSun"), unit([sun[0] + j(0.618034) * soft, sun[1] + j(0.4142136) * soft, sun[2] + j(0.7320508) * soft])); g.uniform3fv(u("uSky"), many > 1 ? [ring * Math.cos(phi), y, ring * Math.sin(phi)] : unit([0.3, 0.8, 0.52]));
        g.uniformMatrix3fv(u("uCam"), false, [...s, ...t, ...f]); g.uniform3f(u("uEye"), ...v.eye); g.uniform1f(u("uFoc"), 0.5 / Math.tan((v.fov * Math.PI) / 360));
        g.uniform1f(u("uOpen"), (v.open * Math.PI) / 180); g.uniform1f(u("uWall"), v.wall); g.uniform2f(u("uTurn"), Math.cos(a), Math.sin(a)); g.uniform1f(u("uLift"), v.lift ?? 0);
        g.uniform1f(u("uCoinR"), v.coin?.r ?? 0); if (v.coin) { g.uniform3fv(u("uCoinAt"), v.coin.at); g.uniform3fv(u("uCoinN"), unit(v.coin.n)); }
        g.uniform1f(u("uPass"), i); g.uniform1f(u("uCell"), 4 / Math.sqrt(many)); g.uniform1f(u("uSharp"), many > 1 ? 0 : 1);
        g.drawArrays(g.TRIANGLES, 0, 3);
        if (q % 8 === 7) g.flush();
      }
      if (many > 1) { g.disable(g.BLEND); g.bindFramebuffer(g.FRAMEBUFFER, null); if (part?.quiet) return g.flush(); g.useProgram(last); g.activeTexture(g.TEXTURE2); g.bindTexture(g.TEXTURE_2D, sum); g.uniform1i(g.getUniformLocation(last, "uA"), 2); g.viewport(0, 0, W, H); g.uniform4f(g.getUniformLocation(last, "uPart"), w / W / W, h / H / H, (w - 0.5) / W, (h - 0.5) / H); g.uniform1f(g.getUniformLocation(last, "uMore"), many / end); g.drawArrays(g.TRIANGLES, 0, 3); }
    },
    ready: () => !side || g.isContextLost() || [main, last].every((p) => g.getProgramParameter(p, side.COMPLETION_STATUS_KHR)),
    close() { cards.forEach((c) => { g.deleteTexture(c.pages); g.deleteTexture(c.sheet); }); g.deleteTexture(sum); g.deleteFramebuffer(into); g.deleteProgram(main); g.deleteProgram(last); g.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}
/** Waits for the graphics driver without holding up the page. A browser that can't say when it is done gets a moment to show the page first. */
export async function stageReady(s: Stage, wait = 0): Promise<void> {
  if (wait) await new Promise((ok) => setTimeout(ok, wait));
  while (!s.ready()) await new Promise((ok) => setTimeout(ok, 40));
}
