"use client";

import { ShapeUtils, Vector2 } from "three";
import { blend, hexToRgb } from "@/lib/color";
import { firm, MICRO, NOTE, pieces, rosette, type Note, type Numbers, type Shape, type Stroke, type View } from "@/lib/engrave";

/**
 * The note as a glossy sheet, every line of it a strip of triangles: nothing is a picture, so the camera can go as close
 * as it likes. A line knows its own width, and each pixel is covered by exactly the part of the line that lies in it,
 * which keeps hundreds of fine lines from shimmering. `draw` draws one frame.
 */
export type Stage = { show: (note: Note, numbers: Numbers) => void; size: (w: number, h: number) => void; draw: (v: View) => void; close: (forGood?: boolean) => void };

const TAN = Math.tan((12 * Math.PI) / 180);
/** How many mm of the note the picture is high at zoom 1. */
export const spanOf = (aspect: number) => Math.max(NOTE.h * 1.3, (NOTE.w * 1.12) / aspect);

const VERT = `#version 300 es
precision highp float;
layout(location=0) in vec2 aPos; layout(location=1) in vec2 aDir; layout(location=2) in vec2 aSide; layout(location=3) in float aInk;
uniform vec2 uAt, uTilt; uniform float uSpan, uAspect, uPx, uMode, uMicro;
out vec2 vPos; out vec3 vN, vP; out vec2 vD; out float vHalf, vPixel; flat out int vInk; out vec3 vT;
vec3 sheet(vec2 p) { vec2 q = (p - vec2(80., 36.)) / vec2(80., 36.); return vec3(p.x - 80., 36. - p.y, 4.6 * q.x * q.x + 1.9 * q.x * q.y); }
mat3 turn() { float a = uTilt.x, b = uTilt.y; return mat3(cos(b), 0., -sin(b), 0., 1., 0., sin(b), 0., cos(b)) * mat3(1., 0., 0., 0., cos(a), sin(a), 0., -sin(a), cos(a)); }
void main() {
  mat3 R = turn(); float D = uSpan / (2. * ${TAN.toFixed(6)});
  vec2 q = (aPos - vec2(80., 36.)) / vec2(80., 36.);
  bool flatly = uMode > 2.5;
  vec3 P = flatly ? vec3(aPos.x - uAt.x, uAt.y - aPos.y, uMode > 3.5 ? -30. : -14.) : R * (sheet(aPos) - sheet(uAt));
  vec3 N = normalize(vec3(-(9.2 * q.x + 1.9 * q.y) / 80., (1.9 * q.x) / 36., 1.));
  float px = max(1e-6, (D - P.z) * uPx), wide = aSide.y > 1e5 ? 0. : aSide.y + px;
  vec2 off = aDir * aSide.x * wide;
  P += flatly ? vec3(off.x, -off.y, 0.) : R * vec3(off.x, -off.y, dot(vec2(9.2 * q.x + 1.9 * q.y, 1.9 * q.x) / vec2(80., 36.), off));
  vPos = aPos + off; vN = flatly ? vec3(0., 0., 1.) : R * N; vP = P; vD = vec2(aSide.x * wide, 0.); vHalf = aSide.y; vPixel = px; vInk = int(aInk + .5); vT = R * vec3(aDir.x, -aDir.y, 0.);
  gl_Position = vec4(P.x / (${TAN.toFixed(6)} * uAspect), P.y / ${TAN.toFixed(6)}, 0., D - P.z);
}`;
const FRAG = `#version 300 es
precision highp float; precision highp int;
in vec2 vPos; in vec3 vN, vP; in vec2 vD; in float vHalf, vPixel; flat in int vInk; in vec3 vT;
uniform vec3 uInks[16]; uniform vec3 uPaper, uLine, uTo; uniform float uSpan, uMode, uMicro; uniform int uShift; out vec4 O;
float box(vec2 q, vec2 c, vec2 h, float e) { vec2 d = abs(q - c) - h; return smoothstep(e, -e, max(d.x, d.y)); }
/** What the gloss sees: two long studio windows, one with a bar across it. */
float windows(vec3 r) { vec2 q = r.xy / max(.05, r.z); q.x += q.y * .55; return box(q, vec2(.4, .1), vec2(.13, 1.6), .012) * (1. - .85 * box(q, vec2(.38, .1), vec2(.006, 2.), .008)) + .55 * box(q, vec2(-.6, 0.), vec2(.05, 1.6), .012); }
void main() {
  if (uMode > 2.5 && uMode < 3.5) { // the sheet's shadow on the ground
    vec2 q = abs(vPos - vec2(80., 36.) - vec2(3., 5.)) - vec2(74., 30.); float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.);
    float a = smoothstep(13., -6., d); O = vec4(vec3(0.), a * a * .5); return;
  }
  vec3 N = normalize(vN), V = normalize(vec3(0., 0., uSpan / (2. * ${TAN.toFixed(6)})) - vP), L = normalize(vec3(-.35, .55, .8));
  if (uMode < .5) { // the paper
    vec2 q = abs(vPos - vec2(80., 36.)) - vec2(80. - ${NOTE.corner.toFixed(1)}, 36. - ${NOTE.corner.toFixed(1)}); float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - ${NOTE.corner.toFixed(1)};
    float a = clamp(.5 - d / vPixel, 0., 1.);
    vec3 c = uPaper * (.86 + .17 * dot(N, L)); c = mix(c, vec3(1.), .55 * windows(reflect(-V, N)));
    O = vec4(c * a, a); return;
  }
  float cover = vHalf > 1e5 ? 1. : clamp((min(vD.x + vPixel * .5, vHalf) - max(vD.x - vPixel * .5, -vHalf)) / vPixel, 0., 1.);
  if (uMode > 3.5) { O = vec4(uLine, 1.) * cover; return; }
  cover *= uMicro;
  vec3 ink = uInks[vInk]; float seen = vHalf > 1e5 ? 0. : smoothstep(1.5, 7., vHalf / vPixel), u = vHalf > 1e5 ? 0. : clamp(vD.x / vHalf, -1., 1.);
  // Intaglio ink stands up from the paper: close by, every line is a round ridge.
  vec3 M = normalize(N + normalize(vT + vec3(1e-6)) * u * abs(u) * .75 * seen), r = reflect(-V, M);
  if (vInk == uShift) {
    vec3 f = reflect(-V, N); float t = .5 + .5 * sin(f.x * 5.2 + f.y * 3.4 + (vPos.x + vPos.y) * .13 + .4);
    ink = mix(ink, uTo, smoothstep(.12, .88, t)) * (1. + .18 * pow(abs(2. * t - 1.), 6.));
  }
  vec3 c = ink * (.72 + .36 * max(0., dot(M, L)) + .1 * seen);
  float shine = windows(r) * .3 + pow(max(0., dot(M, normalize(L + V))), 90.) * .5 * seen;
  c = mix(c, vec3(1.), min(.85, shine + (vInk == uShift ? .12 * windows(r) : 0.)));
  O = vec4(c * cover, cover);
}`;

/** x, y, direction across, which side, half the width, ink. */
const PER = 7, SOLID = 1e6;
class Mesh {
  readonly data: number[] = [];
  readonly index: number[] = [];
  put(x: number, y: number, dx = 0, dy = 0, side = 0, half: number = SOLID, ink = 0) { this.data.push(x, y, dx, dy, side, half, ink); return this.data.length / PER - 1; }
  /** A line as a strip, with a point added between every two so it stays round when the camera is close. */
  line(s: Stroke) {
    const n = s.p.length / 3, at = (i: number, k: number) => s.p[(s.closed ? (i + n) % n : Math.min(n - 1, Math.max(0, i))) * 3 + k], count = s.closed ? n : n - 1, p: number[][] = [];
    if (n < 2) return;
    for (let i = 0; i < count; i++) {
      p.push([at(i, 0), at(i, 1), at(i, 2)]);
      if (n < 3) continue;
      // Next to a much longer step the curve would swing out: there the middle is just the middle.
      const step = (j: number) => Math.hypot(at(j + 1, 0) - at(j, 0), at(j + 1, 1) - at(j, 1)), even = Math.max(step(i - 1), step(i + 1)) < step(i) * 2.5;
      p.push([0, 1, 2].map((k) => (even ? (9 * (at(i, k) + at(i + 1, k)) - at(i - 1, k) - at(i + 2, k)) / 16 : (at(i, k) + at(i + 1, k)) / 2)));
    }
    p.push([at(count, 0), at(count, 1), at(count, 2)]);
    const m = p.length;
    p.forEach(([x, y, w], i) => {
      const a = p[i ? i - 1 : s.closed ? m - 2 : 0], b = p[i < m - 1 ? i + 1 : s.closed ? 1 : m - 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = -(b[1] - a[1]) / len, dy = (b[0] - a[0]) / len, h = Math.max(0, w) / 2, l = this.put(x, y, dx, dy, 1, h, s.ink);
      this.put(x, y, dx, dy, -1, h, s.ink);
      if (i < m - 1) this.index.push(l, l + 1, l + 2, l + 1, l + 3, l + 2);
    });
  }
  /** Filled, with `rim` mm of ridge along its edge: that is how the ink of a letter stands up, and what keeps it smooth. */
  shape(s: Shape, rim: number) {
    for (const l of s.loops) this.line({ ink: s.ink, even: true, closed: true, p: firm(l, rim * 0.2).flatMap(([x, y]) => [x, y, rim]) });
    for (const { outer, holes } of pieces(s.loops)) {
      const v = (l: [number, number][]) => l.map(([x, y]) => new Vector2(x, y)), a = v(outer), b = holes.map(v);
      // ShapeUtils wants the outside one way round and the holes the other.
      if (ShapeUtils.isClockWise(a)) a.reverse();
      for (const h of b) if (!ShapeUtils.isClockWise(h)) h.reverse();
      const from = this.data.length / PER;
      for (const q of [a, ...b].flat()) this.put(q.x, q.y, 0, 0, 0, SOLID, s.ink);
      for (const t of ShapeUtils.triangulateShape(a, b)) this.index.push(...t.map((i) => i + from));
    }
  }
}
const grid = (x0: number, y0: number, x1: number, y1: number, nx: number, ny: number) => {
  const m = new Mesh();
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) m.put(x0 + ((x1 - x0) * i) / nx, y0 + ((y1 - y0) * j) / ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; m.index.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1); }
  return m;
};

export function openStage(canvas: HTMLCanvasElement): Stage {
  const g = canvas.getContext("webgl2", { antialias: true, alpha: false, preserveDrawingBuffer: true });
  if (!g) throw new Error("This browser cannot show the note (it needs WebGL 2).");
  const program = g.createProgram()!;
  for (const [kind, text] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, FRAG]] as const) { const s = g.createShader(kind)!; g.shaderSource(s, text); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s) ?? "shader"); g.attachShader(program, s); }
  g.linkProgram(program); g.useProgram(program);
  g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
  const spots = new Map<string, WebGLUniformLocation | null>(), u = (name: string) => { if (!spots.has(name)) spots.set(name, g.getUniformLocation(program, name)); return spots.get(name)!; };
  type Loaded = { vao: WebGLVertexArrayObject; buffers: WebGLBuffer[]; count: number };
  const load = (m: Mesh): Loaded => {
    const vao = g.createVertexArray()!, buffers = [g.createBuffer()!, g.createBuffer()!];
    g.bindVertexArray(vao);
    g.bindBuffer(g.ARRAY_BUFFER, buffers[0]); g.bufferData(g.ARRAY_BUFFER, new Float32Array(m.data), g.STATIC_DRAW);
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, buffers[1]); g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint32Array(m.index), g.STATIC_DRAW);
    [[2, 0], [2, 2], [2, 4], [1, 6]].forEach(([n, at], i) => { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, n, g.FLOAT, false, PER * 4, at * 4); });
    return { vao, buffers, count: m.index.length };
  };
  const free = (l: Loaded | null) => { if (l) { g.deleteVertexArray(l.vao); l.buffers.forEach((b) => g.deleteBuffer(b)); } };
  const paper = load(grid(-0.4, -0.4, NOTE.w + 0.4, NOTE.h + 0.4, 48, 12)), under = load(grid(-30, -30, NOTE.w + 36, NOTE.h + 40, 1, 1));
  let lines: Loaded | null = null, tiny: Loaded | null = null, rules: Loaded | null = null, deck: Loaded | null = null, floor: [number, number, number] = [0.1, 0.1, 0.1];
  const run = (l: Loaded | null, mode: number, micro = 1) => { if (!l || micro <= 0) return; g.uniform1f(u("uMode"), mode); g.uniform1f(u("uMicro"), micro); g.bindVertexArray(l.vao); g.drawElements(g.TRIANGLES, l.count, g.UNSIGNED_INT, 0); };
  const part = (c: string) => hexToRgb(c).map((v) => v / 255) as [number, number, number];

  return {
    show(note, numbers) {
      const all = new Mesh(), far = new Mesh(), near = new Mesh(), below = new Mesh();
      note.strokes.forEach((s) => all.line(s));
      note.shapes.forEach((s) => all.shape(s, 0.09));
      // From afar a line of micro text is a gray hair, as heavy as its letters are together.
      for (const m of note.micro) { far.line({ ink: m.ink, even: true, closed: false, p: [m.x, m.y - MICRO / 2, MICRO * 0.4, m.x + m.w, m.y - MICRO / 2, MICRO * 0.4] }); m.letters.forEach((loops) => near.shape({ ink: m.ink, loops }, 0.016)); }
      rosette(numbers, NOTE.w / 2, NOTE.h / 2, 150, [0, 0], 0.5).forEach((s) => below.line(s));
      [lines, tiny, rules, deck].forEach(free);
      [lines, tiny, rules, deck] = [load(all), load(near), load(far), load(below)];
      floor = blend(hexToRgb(note.inks[0]), [6, 8, 10], 0.3).map((v) => v / 255) as [number, number, number];
      g.useProgram(program);
      g.uniform3fv(u("uInks"), new Float32Array(Array.from({ length: 16 }, (_, i) => part(note.inks[i] ?? note.inks[0])).flat()));
      g.uniform3f(u("uPaper"), ...part(note.paper)); g.uniform3f(u("uTo"), ...part(note.shiftTo)); g.uniform1i(u("uShift"), note.shift);
      g.uniform3f(u("uLine"), ...(floor.map((v) => v + (1 - v) * 0.05) as [number, number, number]));
    },
    size(w, h) { canvas.width = w; canvas.height = h; },
    draw(v) {
      const { width: w, height: h } = canvas, aspect = w / h, span = spanOf(aspect) / v.zoom, pixel = span / h;
      g.viewport(0, 0, w, h); g.clearColor(...floor, 1); g.clear(g.COLOR_BUFFER_BIT);
      if (!lines) return;
      g.useProgram(program);
      g.uniform2f(u("uAt"), v.x, v.y); g.uniform2f(u("uTilt"), v.tilt[0], v.tilt[1]); g.uniform1f(u("uSpan"), span); g.uniform1f(u("uAspect"), aspect); g.uniform1f(u("uPx"), (2 * TAN) / h);
      run(deck, 4); run(under, 3); run(paper, 0);
      const text = Math.min(1, Math.max(0, (MICRO / pixel - 2.5) / 3));
      run(lines, 2); run(rules, 2, 1 - text); run(tiny, 2, text);
      g.bindVertexArray(null);
    },
    close(forGood = false) { [lines, tiny, rules, deck, paper, under].forEach(free); g.deleteProgram(program); if (forGood) g.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}
