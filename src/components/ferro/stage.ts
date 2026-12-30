"use client";

import { thickness, RIM } from "@/lib/ferro";
import { cameraOf, lightOf, lin, TAN, type Painter } from "./view";
export { project, type Look, type View } from "./view";

/**
 * The liquid on its tray, one traced ray a sample: the surface is the engine's own level map, the liquid a mirror in a
 * dark studio with long strip lights, the tray a sheet of glossy enamel. World: x right, y away from the viewer, z up,
 * in lengths of the logo. Nothing moves by itself: `draw` is one frame.
 *
 * The program has every costly part in it once: one march, one normal, one look at the room. Windows writes each call out
 * again and then works on all of it, and written out per case it took 5 to 8 seconds to build on a first visit.
 */
export type Stage = Painter & { close: (lose?: boolean) => void };

const VERT = `#version 300 es
void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float; precision highp sampler2D;
uniform vec3 uEye, uR, uU, uF, uTray, uF0, uGlowA, uGlowB, uBody; uniform vec2 uRes, uShift, uReach; uniform float uTan, uHalf, uTop, uLamps, uFill, uFloor, uKey, uDeep; uniform int uSamples, uSteps, uLegs; uniform sampler2D uSoft, uExact; out vec4 O;
const float RIM = ${RIM.toFixed(4)};
float thick(float v) { return v > 0. ? sqrt(v * v + 2. * v * RIM) : 0.; }
float height(vec2 p) { return thick(textureLod(uSoft, vec2(p.x, -p.y) / (2. * uHalf) + .5, 0.).r); }
/* The level read with a cubic, and its slope: the reflections show every kink a straight blend would leave. bend is how fast it turns. */
vec3 normal(vec2 p, out float bend) {
  float n = float(textureSize(uExact, 0).x), k = n / (2. * uHalf); vec2 q = (vec2(p.x, -p.y) / (2. * uHalf) + .5) * n - .5, f = fract(q); ivec2 b = ivec2(floor(q)) - 1, hi = ivec2(int(n) - 1);
  vec2 f2 = f * f, f3 = f2 * f, a = 1. - f;
  mat4x2 w = mat4x2(a * a * a / 6., (3. * f3 - 6. * f2 + 4.) / 6., (-3. * f3 + 3. * f2 + 3. * f + 1.) / 6., f3 / 6.), d = mat4x2(-a * a / 2., (3. * f2 - 4. * f) / 2., (-3. * f2 + 2. * f + 1.) / 2., f2 / 2.), e = mat4x2(a, 3. * f - 2., 1. - 3. * f, f);
  mat2x4 wt = transpose(w), dt = transpose(d), et = transpose(e); vec4 m, s1, s2;
  for (int j = 0; j < 4; j++) { vec4 row; for (int i = 0; i < 4; i++) row[i] = texelFetch(uExact, clamp(b + ivec2(i, j), ivec2(0), hi), 0).r; m[j] = dot(row, wt[0]); s1[j] = dot(row, dt[0]); s2[j] = dot(row, et[0]); }
  float v = dot(m, wt[1]); vec2 g = vec2(dot(s1, wt[1]), dot(m, dt[1])); vec3 c = vec3(dot(s2, wt[1]), dot(s1, dt[1]), dot(m, et[1]));
  v = max(v, 1e-5); float s = k * (v + RIM) / thick(v); g *= s; g.y = -g.y; bend = min(400., k * s * length(vec4(c.x, c.y, c.y, c.z)) / (1. + dot(g, g)));
  return normalize(vec3(-g, 1.));
}
/* A lamp: a rectangle with a hard edge, w wide where it blurs into the pixel. */
float lamp(vec2 p, vec2 c, vec2 h, vec2 w) { vec2 e = smoothstep(-w, w, h - abs(p - c)); return e.x * e.y * min(1., 2. * h.x / w.x) * min(1., 2. * h.y / w.y); }
/* Two cards on the viewer's side, so far away that only the angle counts: every slope that faces the camera catches them. */
vec3 front(vec3 d, float wide) {
  if (d.y > -.08) return vec3(0.);
  vec2 p = vec2(d.x, d.z) / -d.y, w = vec2(.012 + wide * 3.);
  return vec3(4.) * lamp(p, vec2(-.42 + uLamps * .3, -.26), vec2(.3, .13), w) + uGlowA * 4. * lamp(p, vec2(.72 + uLamps * .3, -.2), vec2(.12, .34), w);
}
/* What a ray sees after its last mirror. The studio: a black room, two long white strips and two colored ones overhead, a white and a colored one along the back; or the tray, and what lies round it. */
vec3 room(vec3 o, vec3 d, float wide) {
  vec3 c = vec3(0.), under;
  if (d.z < 0.) {
    vec3 q = o + d * (o.z / -d.z);
    if (height(q.xy) > 0.) return vec3(.012);
    /* Light bars lie round the tray, just out of the picture: they draw the near side of each spike. */
    vec2 w = vec2(.02 + wide * 2. * length(q - o)); under = uTray * uFloor;
    c += vec3(3.6) * lamp(q.xy, vec2(uLamps * .3, -uReach.y - .44), vec2(uReach.x + .4, .16), w) + vec3(2.6) * lamp(q.xy, vec2(uLamps * .3, -uReach.y - .1), vec2(uReach.x + .2, .035), w) + uGlowB * 3.4 * lamp(q.xy, vec2(-uReach.x - .42, .1), vec2(.13, 1.), w) + uGlowA * 3.4 * lamp(q.xy, vec2(uReach.x + .42, .1), vec2(.13, 1.), w);
  } else {
    under = vec3(mix(.1, 1., smoothstep(.40 - wide * 6., .46 + wide * 6., d.z)) * uFill);
    if (d.z > .02) {
      vec2 p = o.xy + d.xy * (2.2 - o.z) / d.z; vec2 w = vec2(.012 + wide * (1. + length(p)) * 1.4); float a = .34, x = p.x * cos(a) - p.y * sin(a) + uLamps, y = p.x * sin(a) + p.y * cos(a); p = vec2(x, y);
      c += vec3(5.6) * lamp(p, vec2(-1.15, .9), vec2(.13, 2.6), w);
      c += uGlowA * 4.2 * lamp(p, vec2(.62, 1.1), vec2(.2, 2.3), w); c += uGlowB * 4.2 * lamp(p, vec2(-2.35, .4), vec2(.26, 2.4), w);
    }
    if (d.y > .05) { vec2 p = (o + d * (4.2 - o.y) / d.y).xz; vec2 w = vec2(.02 + wide * 5.); c += vec3(3.2) * lamp(p, vec2(-.4 + uLamps * .5, 1.25), vec2(1.5, .07), w) + uGlowA * 2.6 * lamp(p, vec2(.9 + uLamps * .5, .62), vec2(1.9, .13), w); }
    if (d.y < -.05) { vec2 p = (o - d * (4.4 + o.y) / d.y).xz; vec2 w = vec2(.03 + wide * 5.); c += vec3(3.) * lamp(p, vec2(1.5 + uLamps, 1.5), vec2(.22, 1.6), w) + uGlowB * 3. * lamp(p, vec2(-1.7 + uLamps, 1.4), vec2(.4, 1.5), w); }
    /* Tall cards left and right: the long highlight down the side of every spike. */
    if (abs(d.x) > .05) { float s = sign(d.x); vec2 p = (o + d * (3.4 - s * o.x) * s / d.x).yz; vec2 w = vec2(.025 + wide * 5.); vec3 k = s < 0. ? vec3(4.2) : uGlowA * 4.6; c += k * lamp(p, vec2(.35 + uLamps * .6, 1.6), vec2(.42, 1.7), w); }
  }
  return under + (c + front(d, wide)) * uKey;
}
/* Follows a ray through the space the liquid can fill, in longer steps the further it is above it. Gives the length to the surface, or -1. */
float hit(vec3 o, vec3 d, float from, float to, int steps) {
  float t = from, dt = (to - from) / float(steps), last = from, go = dt; bool got = false;
  /* Never a return from inside a loop: Direct3D's compiler chokes on it. */
  for (int i = 0; i < steps && !got && t < to; i++) {
    t = min(t + go, to); vec3 p = o + d * t; float h = height(p.xy);
    if (h > 0. && p.z < h) got = true; else { last = t; go = max(dt, .12 * (p.z - h)); }
  }
  for (int k = 0; k < 6 && got; k++) { float m = .5 * (last + t); vec3 q = o + d * m; float h = height(q.xy); if (h > 0. && q.z < h) t = m; else last = m; }
  return got ? t : -1.;
}
vec3 enamel(vec3 p) {
  /* The key light's shadow, sharp near the foot and softer further out. */
  vec3 l = normalize(vec3(-.75, .55, .85)); float lit = 1., t = .006;
  for (int i = 0; i < 40 && p.z + l.z * t <= uTop; i++) { vec3 q = p + l * t; lit = min(lit, .5 + (q.z - height(q.xy)) / (t * .14)); t += uTop / 26.; }
  float close = 0.; for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472; close += min(1., height(p.xy + vec2(cos(a), sin(a)) * .05) / .06); }
  lit = clamp(lit, 0., 1.); lit = lit * lit * (3. - 2. * lit);
  return uTray * (.34 + .7 * lit) * (1. - .30 * close / 6.);
}
vec3 fresnel(float c) { return uF0 + (1. - uF0) * pow(1. - max(0., c), 5.); }
vec3 look(vec2 px, float shake) {
  vec2 q = (px * 2. - uRes) / uRes.y - uShift; vec3 d = normalize(uF + (uR * q.x + uU * q.y) * uTan); float wide = uTan / uRes.y * 2.; bool below = d.z < -1e-3; d.z = min(d.z, -1e-3);
  float a = max(0., (uTop - uEye.z) / d.z), b = -uEye.z / d.z; vec2 m = (vec2(uHalf) * sign(d.xy) - uEye.xy) / d.xy, k = (-vec2(uHalf) * sign(d.xy) - uEye.xy) / d.xy;
  float from = max(a, max(k.x, k.y)), to = min(b, min(m.x, m.y)), cap = 1e4; int steps = uSteps; from -= shake * max(0., to - from) / float(uSteps);
  /* Two legs: the eye's ray to the liquid or the tray, then its mirror ray to the liquid or away. What it sees last counts for "gain", over what it has gathered. */
  vec3 o = uEye, at = o, base = vec3(0.), gain = vec3(1.); bool wet = false;
  for (int leg = 0; leg < uLegs; leg++) {
    float t = hit(o, d, from, to, steps); bool got = t > 0.; vec3 n = vec3(0., 0., 1.), p = o + d * (got ? t : b); float bend = 0.;
    if (got) n = normal(p.xy, bend);
    if (leg == 0) {
      wet = got; at = p; from = 0.;
      if (wet) {
        /* Where the surface turns a lot inside one pixel, that pixel sees a wide piece of the room. */
        wide += bend * t * wide / (max(.25, dot(n, -d)) * sqrt(float(uSamples)));
        base = uBody * (.3 + .8 * max(0., dot(n, normalize(vec3(-.55, .3, .8))))); gain = fresnel(dot(n, -d)); d = reflect(d, n); o = p + n * .003; to = min(d.z > .02 ? (uTop - p.z) / d.z : .5, .5); steps = uSteps / 4;
      } else { float f = .045 + .955 * pow(1. + d.z, 5.); base = enamel(p) * (1. - f * .4); gain = vec3(f * .9); d.z = -d.z; o = p + vec3(0., 0., .002); to = uTop / d.z; steps = 26; }
    } else if (got) { at = p; if (wet) { gain *= fresnel(dot(n, -d)) * uDeep; wide *= 26.; } else { gain *= uF0; wide *= 3.; } d = reflect(d, n); }
    else if (!wet) { gain *= .7; cap = 3.; }
  }
  return below ? base + gain * min(room(at, d, wide), cap) : vec3(0.);
}
/* Keeps the color of what is brighter than white instead of clipping it channel by channel. */
vec3 develop(vec3 c) { float m = max(c.r, max(c.g, c.b)); if (m > .8) { float t = .8 + .2 * (1. - exp(-(m - .8) / .55)); c = mix(c * t / m, vec3(t), clamp((m - 2.6) / 5., 0., 1.)); } return c; }
void main() {
  vec3 c = vec3(0.); int n = uSamples;
  for (int i = 0; i < n; i++) c += develop(look(gl_FragCoord.xy + fract(vec2(.754878, .56984) * float(i) + .5) - .5, fract(.618 * float(i))));
  c = clamp(c / float(n), 0., 1.); O = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)), 1.);
}`;

/** Building the program takes a while on a first visit, so it is waited for, never asked about before it is done: any other question would stop the page until then. */
export async function openStage(canvas: HTMLCanvasElement): Promise<Stage> {
  const g = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: true });
  if (!g) throw new Error("This browser cannot draw the liquid (it needs WebGL 2).");
  const p = g.createProgram()!, aside = g.getExtension("KHR_parallel_shader_compile");
  const parts = ([[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, FRAG]] as const).map(([kind, text]) => { const s = g.createShader(kind)!; g.shaderSource(s, text); g.compileShader(s); g.attachShader(p, s); return s; });
  g.linkProgram(p);
  while (aside && !g.isContextLost() && !g.getProgramParameter(p, aside.COMPLETION_STATUS_KHR)) await new Promise((ok) => setTimeout(ok, 30));
  if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p) || parts.map((s) => g.getShaderInfoLog(s)).join("") || "The liquid could not be drawn.");
  parts.forEach((s) => g.deleteShader(s)); g.useProgram(p);
  const at = (n: string) => g.getUniformLocation(p, n), three = (n: string, v: number[]) => g.uniform3f(at(n), v[0], v[1], v[2]), tex = [g.createTexture(), g.createTexture()];
  g.uniform1i(at("uSoft"), 0); g.uniform1i(at("uExact"), 1); g.uniform1i(at("uLegs"), 2);
  tex.forEach((t, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, i ? g.NEAREST : g.LINEAR], [g.TEXTURE_MAG_FILTER, i ? g.NEAREST : g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); });
  return {
    look(l) {
      const { f0, body, fill, floor, deep, key } = lightOf(l);
      three("uTray", lin(l.tray)); three("uGlowA", lin(l.glow[0])); three("uGlowB", lin(l.glow[1])); three("uF0", f0); three("uBody", body);
      g.uniform1f(at("uFill"), fill); g.uniform1f(at("uFloor"), floor); g.uniform1f(at("uDeep"), deep); g.uniform1f(at("uKey"), key);
    },
    size(w, h) { if (canvas.width === w && canvas.height === h) return; canvas.width = w; canvas.height = h; g.viewport(0, 0, w, h); g.uniform2f(at("uRes"), w, h); },
    pour(level, { n, half, top, wide, deep }) {
      for (const [i, inside] of [[0, g.R16F], [1, g.R32F]] as const) { g.activeTexture(g.TEXTURE0 + i); g.texImage2D(g.TEXTURE_2D, 0, inside, n, n, 0, g.RED, g.FLOAT, level); }
      let most = 0; for (let i = 0; i < level.length; i++) if (level[i] > most) most = level[i];
      g.uniform1f(at("uHalf"), half); g.uniform2f(at("uReach"), wide, deep); g.uniform1f(at("uTop"), Math.min(top, thickness(most)) + 0.004);
    },
    draw(v, samples = 1) {
      const { eye, F, R, U } = cameraOf(v);
      three("uEye", eye); three("uF", F); three("uR", R); three("uU", U);
      g.uniform1f(at("uTan"), v.tan ?? TAN); g.uniform1f(at("uLamps"), v.lamps ?? 0); g.uniform2f(at("uShift"), ...(v.shift ?? [0, 0])); g.uniform1i(at("uSamples"), samples); g.uniform1i(at("uSteps"), samples > 1 ? 170 : 100);
      // A fine picture goes in bands, so that a slow graphics card is never kept busy long enough for the browser to give up on it.
      const bands = samples > 1 ? 8 : 1, tall = Math.ceil(canvas.height / bands);
      g.enable(g.SCISSOR_TEST);
      for (let i = 0; i < bands; i++) { g.scissor(0, i * tall, canvas.width, tall); g.drawArrays(g.TRIANGLES, 0, 3); g.flush(); }
    },
    close(lose) { for (const t of tex) g.deleteTexture(t); g.deleteProgram(p); if (lose) g.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}
