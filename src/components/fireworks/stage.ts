"use client";

import { MOST, STREAK, streaks, type Shell, type View } from "@/lib/fireworks";

/**
 * The night: every spark of lib/fireworks as a hard bright line, summed as light, over a dark city and still black
 * water that mirrors it. The city's glass and the ripples take their light from the fireworks themselves.
 */
const LINE = `#version 300 es
layout(location = 0) in vec4 a; layout(location = 1) in vec4 b; layout(location = 2) in vec3 rgb;
uniform vec2 uRes; out vec2 p; flat out vec4 A, B; flat out vec3 C;
void main() {
  float px = 1. / uRes.y; vec4 q = a, r = b;
  // A line thinner than a pixel is drawn a pixel wide and that much dimmer.
  float ka = min(1., q.z / (.72 * px)), kb = min(1., r.z / (.72 * px)); q.z = max(q.z, .72 * px); r.z = max(r.z, .72 * px); q.w *= ka; r.w *= kb;
  vec2 d = r.xy - q.xy; float l = length(d); d = l > 1e-6 ? d / l : vec2(1, 0);
  float w = max(q.z, r.z) * 3.2 + px; vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  p = mix(q.xy - d * w, r.xy + d * w, c.x) + vec2(-d.y, d.x) * (c.y * 2. - 1.) * w;
  A = q; B = r; C = rgb; gl_Position = vec4(p * 2. * vec2(uRes.y / uRes.x, 1), 0, 1);
}`;
const LIGHT = `#version 300 es
precision highp float; in vec2 p; flat in vec4 A, B; flat in vec3 C; out vec4 O;
void main() {
  vec2 d = B.xy - A.xy; float l = dot(d, d), u = l > 1e-9 ? dot(p - A.xy, d) / l : 0.;
  if (l > 1e-9 && (u < 0. || u > 1.)) discard;
  float w = mix(A.z, B.z, u), i = mix(A.w, B.w, u), r = length(p - A.xy - d * u) / w, core = exp(-r * r * 1.6);
  O = vec4(i * (C * (core * 1.5 + .05 * exp(-r * 1.3)) + vec3(.6) * pow(core, 5.) * step(l, 1e-9)), 1);
}`;
const FULL = `#version 300 es
void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 0, 1); }`;
/** The city's strip: from -SPAN to SPAN across and TALL up from the water. */
const SPAN = 1.6, TALL = 0.26, CITY = { w: 4096, h: 333 };
const NIGHT = `#version 300 es
precision highp float; uniform sampler2D uLight, uCity; uniform vec2 uRes; uniform vec4 uView; uniform float uTime; out vec4 O;
float h21(vec2 v) { v = fract(v * vec2(123.34, 456.21)); v += dot(v, v + 45.32); return fract(v.x * v.y); }
float noise(vec2 v) { vec2 i = floor(v), f = fract(v); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + 1.), f.x), f.y); }
vec2 uv(vec2 w) { vec2 s = (w - uView.xy) * uView.z; s.x *= uRes.y / uRes.x; return s + .5; }
vec3 light(vec2 w, float lod) { vec2 s = uv(w); vec2 e = smoothstep(vec2(0), vec2(.02), s) * smoothstep(vec2(0), vec2(.02), 1. - s); return textureLod(uLight, s, lod).rgb * e.x * e.y; }
vec4 city(vec2 w) { vec2 s = vec2(w.x / ${(SPAN * 2).toFixed(1)} + .5, 1. - w.y / ${TALL}); return s.x < 0. || s.x > 1. || s.y < 0. || w.y < 0. ? vec4(0) : texture(uCity, s); }
/** The sky and the city at a point above the water. */
vec3 night(vec2 w, bool crisp) {
  vec3 c = mix(vec3(.0030, .0023, .0032), vec3(.0009, .0008, .0013), smoothstep(0., .75, w.y));
  vec4 k = city(w);
  if (k.a > 0.) {
    // Glass sends back the sky in front of it: the light of the burst nearest above this street.
    vec3 near = light(vec2(w.x * .8, .5), 7.) * 1.3 + light(vec2(w.x * .9, .32), 6.) * .7;
    c = mix(c, vec3(.0016, .0014, .0022) + near * (.015 + .3 * k.r) + vec3(1., .62, .3) * k.g * .3, k.a);
  }
  return c + (crisp ? textureLod(uLight, uv(w), 0.).rgb : vec3(0));
}
void main() {
  vec2 w = (gl_FragCoord.xy / uRes - .5) * vec2(uRes.x / uRes.y, 1) / uView.z + uView.xy; vec3 c;
  if (w.y >= 0.) c = night(w, true);
  else {
    // Still water: rows of flat ripples, finer toward the far shore, each tilting the mirror a little.
    float d = -w.y, v = 9. / (d + .045), far = 1. - smoothstep(0., .3, d); c = vec3(0);
    float a = noise(vec2(w.x * 5. + uTime * .15, v * 1.7 + uTime * .5)) - .5, b = noise(vec2(w.x * 16. - uTime * .2, v * 3. - uTime * .7)) - .5;
    for (int i = 0; i < 9; i++) {
      float s = (float(i) - 4.) / 4., y = d / uView.w * (1. + (a * .10 + s * .075)) + s * .0025;
      vec2 m = vec2(w.x + (a * .8 + b * .22) * (.004 + d * .075), y);
      c += (night(m, false) + light(m, .6)) * (1. - abs(s) * .7) / 5.8;
    }
    c *= (.72 - .36 * smoothstep(0., .36, d)) * (.82 + .5 * b + .3 * a);
    c += vec3(.0010, .0011, .0017);
  }
  // A bright spark keeps its color and only the hottest middle turns white.
  float m = max(c.r, max(c.g, c.b)) + 1e-5; c *= (1. - exp(-m * 2.2)) / m; c = mix(c, vec3(1), .85 * smoothstep(2.2, 7., m)); c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
  O = vec4(c + (h21(gl_FragCoord.xy + .5) - .5) / 255., 1);
}`;

/** The skyline: plain towers. Red says how much a pane of glass sends back, green is a lit window, alpha is the shape. */
function skyline(): HTMLCanvasElement {
  const c = document.createElement("canvas"), x = c.getContext("2d")!, u = CITY.w / (SPAN * 2), rnd = (n: number) => { const s = Math.sin(n * 91.7) * 43758.5; return s - Math.floor(s); };
  c.width = CITY.w; c.height = CITY.h;
  for (let row = 0; row < 2; row++) for (let i = 0, at = -SPAN; at < SPAN; i++) {
    const q = i * 3.1 + row * 400, wide = 0.028 + rnd(q) * 0.05, mid = 1 - Math.min(1, Math.abs(at + 0.25 + row * 0.2) / 1.5), tall = (row ? 0.022 : 0.045) + rnd(q + 1) * (row ? 0.05 : 0.09) + mid * mid * (rnd(q + 2) > 0.6 ? 0.11 : 0.03) * (row ? 0.4 : 1), L = (at + SPAN) * u, W = wide * u, H = Math.min(TALL - 0.03, tall) * u, top = CITY.h - H, glass = 20 + rnd(q + 3) * 60;
    x.fillStyle = `rgb(${row ? 6 : 14},0,0)`; x.fillRect(L, top, W, H);
    if (!row && rnd(q + 4) > 0.72) x.fillRect(L + W / 2 - 1.5, top - 22, 3, 22);
    // Panes: tall bays on some towers, floors on others.
    const bays = rnd(q + 5) > 0.5, cell = bays ? 9 : 7;
    for (let y = top + 6; y < CITY.h - 5; y += cell) for (let z = L + 4; z < L + W - 6; z += 9) {
      const r = rnd(z * 1.7 + y * 3.3 + q), lit = r > 0.985;
      x.fillStyle = lit ? "rgb(20,190,0)" : `rgb(${Math.round(glass * (0.55 + r * 0.7))},0,0)`; x.fillRect(z, y, 6, bays ? cell : 3.5);
    }
    at += wide * (row ? 0.95 : 1.04) + (row ? 0 : rnd(q + 6) * 0.05);
  }
  return c;
}

export type Look = View & { squash?: number };
export function openStage(canvas: HTMLCanvasElement) {
  const g = canvas.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  if (!g) throw new Error("WebGL 2 is needed");
  const deep = !!(g.getExtension("EXT_color_buffer_float") ?? g.getExtension("EXT_color_buffer_half_float"));
  const program = (vert: string, frag: string) => {
    const p = g.createProgram()!;
    for (const [kind, text] of [[g.VERTEX_SHADER, vert], [g.FRAGMENT_SHADER, frag]] as const) { const s = g.createShader(kind)!; g.shaderSource(s, text); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s) ?? "shader"); g.attachShader(p, s); }
    g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p) ?? "link");
    return p;
  };
  const line = program(LINE, LIGHT), night = program(FULL, NIGHT), at = (n: string) => g.getUniformLocation(night, n), data = new Float32Array(MOST * STREAK), buf = g.createBuffer(), lines = g.createVertexArray(), none = g.createVertexArray(), town = g.createTexture(), into = g.createFramebuffer();
  g.bindVertexArray(lines); g.bindBuffer(g.ARRAY_BUFFER, buf); g.bufferData(g.ARRAY_BUFFER, data.byteLength, g.DYNAMIC_DRAW);
  [[0, 4, 0], [1, 4, 16], [2, 3, 32]].forEach(([i, n, off]) => { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, n, g.FLOAT, false, STREAK * 4, off); g.vertexAttribDivisor(i, 1); });
  g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, town); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, skyline()); g.generateMipmap(g.TEXTURE_2D);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
  for (const p of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, p, g.CLAMP_TO_EDGE);
  let sky: WebGLTexture | null = null, size = "";
  function room(w: number, h: number) {
    if (size === `${w}x${h}`) return;
    size = `${w}x${h}`; g!.deleteTexture(sky); sky = g!.createTexture();
    g!.activeTexture(g!.TEXTURE0); g!.bindTexture(g!.TEXTURE_2D, sky); g!.texStorage2D(g!.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, deep ? g!.RGBA16F : g!.RGBA8, w, h);
    g!.texParameteri(g!.TEXTURE_2D, g!.TEXTURE_MIN_FILTER, g!.LINEAR_MIPMAP_LINEAR);
    for (const p of [g!.TEXTURE_WRAP_S, g!.TEXTURE_WRAP_T]) g!.texParameteri(g!.TEXTURE_2D, p, g!.CLAMP_TO_EDGE);
    g!.bindFramebuffer(g!.FRAMEBUFFER, into); g!.framebufferTexture2D(g!.FRAMEBUFFER, g!.COLOR_ATTACHMENT0, g!.TEXTURE_2D, sky, 0);
  }
  return {
    /** Gives how many streaks it drew. */
    draw(shells: Shell[], t: number, view: Look): number {
      const { width: w, height: h } = canvas, n = streaks(shells, t, { ...view, aspect: w / h }, data);
      room(w, h); g.viewport(0, 0, w, h);
      g.bindFramebuffer(g.FRAMEBUFFER, into); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE);
      g.useProgram(line); g.uniform2f(g.getUniformLocation(line, "uRes"), w, h); g.bindVertexArray(lines); g.bindBuffer(g.ARRAY_BUFFER, buf); g.bufferSubData(g.ARRAY_BUFFER, 0, data, 0, n * STREAK);
      g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, n);
      g.disable(g.BLEND); g.bindFramebuffer(g.FRAMEBUFFER, null); g.bindVertexArray(none); g.useProgram(night);
      g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, sky); g.generateMipmap(g.TEXTURE_2D);
      g.uniform1i(at("uLight"), 0); g.uniform1i(at("uCity"), 1); g.uniform2f(at("uRes"), w, h); g.uniform4f(at("uView"), view.x, view.y, view.zoom, view.squash ?? 0.62); g.uniform1f(at("uTime"), t);
      g.drawArrays(g.TRIANGLES, 0, 3);
      return n;
    },
    close() { g.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}
export type Stage = ReturnType<typeof openStage>;
