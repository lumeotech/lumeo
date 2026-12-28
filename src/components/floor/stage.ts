"use client";

import type { Plan, Shape, View } from "@/lib/floor";

/**
 * A bright hall with the glued print lying on its polished floor, drawn by one ray per sample: the floor, the sun through
 * the windows, the windows mirrored in the floor, the paper. Nothing here stands up: the object is only the print, seen
 * through a plain perspective camera. Meters in the shader, z up. Nothing moves by itself: `draw` is one frame.
 */
export type Stage = { /** `turn`: the sheets' numbers upright for someone that far round, in radians. */ show: (p: Plan, turn?: number) => void; size: (w: number, h: number) => void; draw: (v: View, numbers: number, shift?: [number, number], jitter?: [number, number]) => void; /** `lose`: also give the graphics context back, for a canvas that is not used again. */ close: (lose?: boolean) => void };

const css = (s: Shape) => `rgb(${s.rgb.map((v) => Math.round(v * 255)).join(" ")})`;
/** The print's shapes on a 2D canvas whose transform is already in floor mm (y away from the viewer, so upside down). */
export function paint(x: CanvasRenderingContext2D, shapes: Shape[]) {
  x.lineWidth = 0.35; x.lineJoin = "round";
  for (const s of shapes) {
    x.beginPath();
    for (const l of s.loops) { l.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); }
    x.fillStyle = css(s); x.fill("evenodd");
    if (s.seam) { x.strokeStyle = css(s); x.stroke(); }
  }
}

/** The glued sheets as they lie: paper only where there is a sheet, a fine line where one overlaps the next. */
function sheetsOf(p: Plan, most: number) {
  const [x0, y0, x1, y1] = p.floor, k = Math.min(4, most / Math.max(x1 - x0, y1 - y0)), c = document.createElement("canvas"), x = c.getContext("2d")!;
  c.width = Math.round((x1 - x0) * k); c.height = Math.round((y1 - y0) * k);
  x.setTransform(k, 0, 0, -k, -x0 * k, y1 * k);
  x.beginPath();
  // A hair over their edges, so neighbors meet without a gap.
  for (const { laid: [a, b, u, v] } of p.sheets) x.rect(a - 0.2, b - 0.2, u - a + 0.4, v - b + 0.4);
  x.fillStyle = "#fff"; x.fill(); x.save(); x.clip();
  paint(x, p.shapes);
  x.lineWidth = 0.9; x.strokeStyle = "rgba(20,24,34,.15)";
  for (const s of p.sheets) { const [a, b, u, v] = s.laid; x.beginPath(); if (s.left) { x.moveTo(a, b); x.lineTo(a, v); } if (s.above) { x.moveTo(a, v); x.lineTo(u, v); } x.stroke(); }
  x.restore();
  return c;
}
/** The sheets' numbers, for the view from above. They are not part of the print. */
function numbersOf(p: Plan, turn: number) {
  const [x0, y0, x1, y1] = p.floor, k = 1.5, c = document.createElement("canvas"), x = c.getContext("2d")!;
  c.width = Math.round((x1 - x0) * k); c.height = Math.round((y1 - y0) * k);
  x.textAlign = "center"; x.textBaseline = "middle"; x.font = "700 78px 'Instrument Sans', Arial, sans-serif";
  for (const s of p.sheets) {
    const [a, b, u, v] = s.laid, cx = ((a + u) / 2 - x0) * k, cy = (y1 - (b + v) / 2) * k;
    x.fillStyle = "#14161B"; x.beginPath(); x.arc(cx, cy, 63, 0, Math.PI * 2); x.fill();
    x.save(); x.translate(cx, cy); x.rotate(-turn); x.fillStyle = "#fff"; x.fillText(String(s.n), 0, 5); x.restore();
  }
  return c;
}

const VERT = `#version 300 es
void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float;
uniform vec3 uEye, uR, uU, uF; uniform vec2 uRes, uShift, uJit; uniform float uTan, uNumbers; uniform vec4 uRect; uniform sampler2D uPrint, uNum; out vec4 O;
const vec3 LO = vec3(-4.6, -9., 0.), HI = vec3(4.6, 6.2, 30.);
float box(vec2 p, vec2 c, vec2 h) { vec2 d = abs(p - c) - h; return max(d.x, d.y) < 0. ? 1. : 0.; }
/* A tall window: glass, a slim dark frame, two bars. p from its lower middle, in meters. */
vec4 window(vec2 p) {
  float glass = box(p, vec2(0., 1.75), vec2(.78, 1.75)); if (glass < .5) return vec4(0.);
  float bar = 1. - min(step(.024, abs(p.x)), min(step(.024, abs(p.y - 1.15)), step(.024, abs(p.y - 2.4)))), rim = 1. - box(p, vec2(0., 1.75), vec2(.74, 1.71));
  return vec4(mix(mix(vec3(1.75, 1.9, 2.1), vec3(1.5, 1.75, 2.1), p.y / 3.5), vec3(.16, .17, .19), max(bar, rim)), 1.);
}
vec3 walls(vec3 o, vec3 d) {
  vec3 t = max((LO - o) / d, (HI - o) / d); float m = min(t.x, min(t.y, t.z)); vec3 p = o + d * m, c; vec4 w = vec4(0.);
  if (m == t.y) { c = vec3(.83, .835, .84); if (d.y > 0.) w = window(vec2(mod(p.x + 1.15, 2.3) - 1.15, p.z - .32)); }
  else if (m == t.x) { c = d.x < 0. ? vec3(.7, .71, .73) : vec3(.88, .875, .86); w = window(vec2(mod(p.y + .6, 2.3) - 1.15, p.z - .32)); if (d.x > 0.) w.a = 0.; }
  else c = vec3(.86);
  c *= p.z < .1 ? .55 : 1.;
  return mix(c, w.rgb, w.a);
}
/* Sun on the floor: the windows of the left wall, laid out along the light. It leaves the paper alone. */
float sun(vec2 p) {
  float u = p.y - p.x * .95, v = p.x, a = mod(u + 1.02, 1.9) - .95;
  float gap = max(-uRect.x, uRect.x + uRect.z) + .11, side = abs(v) - gap, on = step(abs(a), .72) * step(0., side) * step(side, 2.35);
  return on * step(.03, abs(a)) * step(.035, abs(side - .8)) * step(.035, abs(side - 1.6));
}
vec2 ground(vec3 d) { return uEye.xy - d.xy * uEye.z / d.z; }
vec4 look(sampler2D s, vec2 uv, vec2 dx, vec2 dy) { return all(lessThan(abs(uv - .5), vec2(.5))) ? textureGrad(s, uv, dx, dy) : vec4(0.); }
vec3 ray(vec2 px) {
  vec2 q = ((px + uJit) * 2. - uRes) / uRes.y + uShift; float e = 2. / uRes.y;
  vec3 d = uF + (uR * q.x + uU * q.y) * uTan, X = uR * e * uTan, Y = uU * e * uTan;
  if (d.z > -1e-4) return walls(uEye, normalize(d));
  vec2 p = ground(d); vec3 n = normalize(d);
  if (p.x < LO.x || p.x > HI.x || p.y > HI.y || p.y < LO.y) return walls(uEye, n);
  vec2 px1 = (ground(d + X) - p) / uRect.zw, py1 = (ground(d + Y) - p) / uRect.zw, uv = (p - uRect.xy) / uRect.zw;
  vec4 paper = look(uPrint, uv, px1, py1); float shade = look(uPrint, uv + vec2(-.0035, .0012) / uRect.zw, px1, py1).a * .6;
  float lit = sun(p), f = .05 + .95 * pow(1. + n.z, 5.);
  vec2 slab = abs(fract(p / vec2(2.3, 2.3) + vec2(0., .27)) - .5) * 2.3; float joint = smoothstep(.0008, .0024, min(slab.x, slab.y));
  vec3 base = mix(vec3(.52, .535, .56), vec3(.97, .87, .72), lit) * mix(.6, 1., joint) * (1. - shade * .5);
  vec3 c = base * (1. - f) + walls(vec3(p, 0.), vec3(n.xy, -n.z)) * f * 1.5;
  c = mix(c, paper.rgb / max(paper.a, 1e-3) * .96, paper.a);
  vec4 num = look(uNum, uv, px1, py1); return mix(c, num.rgb / max(num.a, 1e-3), num.a * uNumbers);
}
void main() {
  vec3 c = vec3(0.);
  c += min(ray(gl_FragCoord.xy + vec2(.125, .375)), 1.6); c += min(ray(gl_FragCoord.xy + vec2(-.375, .125)), 1.6); c += min(ray(gl_FragCoord.xy + vec2(.375, -.125)), 1.6); c += min(ray(gl_FragCoord.xy + vec2(-.125, -.375)), 1.6);
  c = min(c / 4., 1.); O = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)), 1.);
}`;

export function openStage(canvas: HTMLCanvasElement, detail = 4096): Stage {
  const g = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: true });
  if (!g) throw new Error("This browser cannot draw the floor (it needs WebGL 2).");
  const p = g.createProgram()!;
  for (const [kind, text] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, FRAG]] as const) { const s = g.createShader(kind)!; g.shaderSource(s, text); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s) ?? "shader"); g.attachShader(p, s); g.deleteShader(s); }
  g.linkProgram(p); g.useProgram(p);
  const at = (n: string) => g.getUniformLocation(p, n), tex = [g.createTexture(), g.createTexture()], sharp = g.getExtension("EXT_texture_filter_anisotropic"), most = Math.min(detail, g.getParameter(g.MAX_TEXTURE_SIZE) as number);
  g.uniform1i(at("uPrint"), 0); g.uniform1i(at("uNum"), 1);
  g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const load = (i: number, c: HTMLCanvasElement) => {
    g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, tex[i]); g.texImage2D(g.TEXTURE_2D, 0, g.SRGB8_ALPHA8, g.RGBA, g.UNSIGNED_BYTE, c); g.generateMipmap(g.TEXTURE_2D);
    for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v);
    if (sharp) g.texParameterf(g.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, g.getParameter(sharp.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number);
  };
  return {
    show(plan, turn = 0) { load(0, sheetsOf(plan, most)); load(1, numbersOf(plan, turn)); const [x0, y0, x1, y1] = plan.floor; g.uniform4f(at("uRect"), x0 / 1000, y0 / 1000, (x1 - x0) / 1000, (y1 - y0) / 1000); },
    size(w, h) { canvas.width = w; canvas.height = h; g.viewport(0, 0, w, h); g.uniform2f(at("uRes"), w, h); },
    draw({ eye, at: to, tan }, numbers, shift = [0, 0], jitter = [0, 0]) {
      const f = to.map((v, i) => v - eye[i]), l = Math.hypot(...f), F = f.map((v) => v / l), flat = Math.hypot(F[0], F[1]) || 1, R = [F[1] / flat, -F[0] / flat, 0], U = [R[1] * F[2], -R[0] * F[2], R[0] * F[1] - R[1] * F[0]];
      g.uniform3f(at("uEye"), eye[0] / 1000, eye[1] / 1000, eye[2] / 1000); g.uniform3f(at("uF"), F[0], F[1], F[2]); g.uniform3f(at("uR"), R[0], R[1], R[2]); g.uniform3f(at("uU"), U[0], U[1], U[2]);
      g.uniform1f(at("uTan"), tan); g.uniform1f(at("uNumbers"), numbers); g.uniform2f(at("uShift"), ...shift); g.uniform2f(at("uJit"), ...jitter);
      g.drawArrays(g.TRIANGLES, 0, 3);
    },
    close(lose) { for (const t of tex) g.deleteTexture(t); g.deleteProgram(p); if (lose) g.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}
