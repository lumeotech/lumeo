"use client";

import { materialColors } from "@/lib/brand-board";
import { markOrder } from "@/lib/brand-material";
import { outlineOf, type Score } from "@/lib/brand-sound";
import { SR, type Stereo } from "@/lib/brand-sound-render";
import { blur, FIELD, logoShape, outlineField } from "@/lib/cast";
import { hexToRgb } from "@/lib/color";
import type { Kit } from "@/lib/kit";
import { picture } from "@/lib/picture";

/**
 * The logo as a record: a glossy sheet in the kit's colors, pressed with grooves in the logo's own shape. The logo is
 * cut into as many keys as the melody has notes; each note lifts the key it was read from, and the grooves carry its
 * loudness outward, so a ring that is far from the logo is a note played a moment ago. Drawn by one shader from the
 * score and the finished samples: the page and the MP4 show the same frame at the same time.
 */

/** The logo fills this much of its square, and the wide distance field covers this many of those squares. */
const FILL = 0.72, WIDE = 4;

export type Mark = {
  /** The logo at FILL of a square canvas, with its empty margins left out. */
  art: HTMLCanvasElement; near: Float32Array; far: Float32Array;
  /** Its width and height as parts of the square. */
  w: number; h: number;
  outline: number[] | null; order: number;
};

/** Reads a logo once: its picture, the distance to its outline, and what the composer needs from its shape. */
export async function readMark(src: string): Promise<Mark> {
  const img = await picture(src), n = FIELD * 2, art = document.createElement("canvas"), ctx = art.getContext("2d", { willReadFrequently: true })!;
  art.width = art.height = n;
  ctx.imageSmoothingQuality = "high";
  const iw = img.naturalWidth || n, ih = img.naturalHeight || n, k = (n * FILL) / Math.max(iw, ih);
  const box = { x: 0, y: 0, w: iw * k, h: ih * k };
  const draw = (x: number, y: number, s: number) => { ctx.clearRect(0, 0, n, n); ctx.drawImage(img, x, y, box.w * s, box.h * s); return ctx.getImageData(0, 0, n, n).data; };
  const inked = (rgba: Uint8ClampedArray) => { const m = new Uint8Array(n * n); let x0 = n, x1 = -1, y0 = n, y1 = -1; for (let i = 0; i < m.length; i++) if (rgba[i * 4 + 3] > 127) { m[i] = 1; const x = i % n, y = (i / n) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return { m, x0, x1, y0, y1 }; };
  let rgba = draw((n - box.w) / 2, (n - box.h) / 2, 1), ink = inked(rgba);
  if (ink.x1 < 0) throw new Error("This logo is empty");
  // Drawn again so what is inked, not the file's margins, fills the square.
  const s = (n * FILL) / Math.max(ink.x1 - ink.x0 + 1, ink.y1 - ink.y0 + 1), cx = (ink.x0 + ink.x1 + 1) / 2 - (n - box.w) / 2, cy = (ink.y0 + ink.y1 + 1) / 2 - (n - box.h) / 2;
  rgba = draw(n / 2 - cx * s, n / 2 - cy * s, s); ink = inked(rgba);
  const fine = outlineField(ink.m, n), near = Float32Array.from({ length: FIELD * FIELD }, (_, i) => { const at = ((i / FIELD) | 0) * 2 * n + (i % FIELD) * 2; return (fine[at] + fine[at + 1] + fine[at + n] + fine[at + n + 1]) / 4; });
  const small = new Uint8Array(n * n);
  for (let y = 0; y < n / WIDE; y++) for (let x = 0; x < n / WIDE; x++) small[(y + (n * (WIDE - 1)) / WIDE / 2) * n + x + (n * (WIDE - 1)) / WIDE / 2] = ink.m[(y * WIDE + 2) * n + x * WIDE + 2];
  const far = blur(outlineField(small, n).map((v) => v * WIDE), n, n, 2);
  // The mark on a plate is what is read, not the plate.
  const tiny = document.createElement("canvas"), t = tiny.getContext("2d")!;
  tiny.width = tiny.height = 96;
  t.imageSmoothingQuality = "high";
  t.drawImage(art, 0, 0, 96, 96);
  return { art, near: blur(near, FIELD, FIELD, 1), far, w: (ink.x1 - ink.x0 + 1) / n, h: (ink.y1 - ink.y0 + 1) / n, outline: outlineOf(logoShape(rgba, n) ?? ink.m, n), order: markOrder(t.getImageData(0, 0, 96, 96).data, 96) };
}

// ---- time -----------------------------------------------------------------------------------------------------

const STEPS = 2048;
/** What the grooves carry: how hard the logo is struck at each moment, with the sound's own level under it. 0 to 1. */
export function levels(score: Score, [l, r]: Stereo): Float32Array {
  const out = new Float32Array(STEPS), hop = l.length / STEPS, loop = score.kind === "loop";
  let top = 1e-6;
  for (let i = 0; i < STEPS; i++) { let s = 0; const a = Math.floor(i * hop), b = Math.floor((i + 1) * hop); for (let k = a; k < b; k++) s += l[k] * l[k] + r[k] * r[k]; out[i] = Math.sqrt(s / Math.max(1, b - a)); top = Math.max(top, out[i]); }
  const beats = [...score.hits.map((h) => ({ at: h.at, v: h.land ? 1 : h.v * 0.85, fall: h.land ? 2.6 : 6 })), ...score.notes.filter((x) => x.voice === "kick").map((x) => ({ at: x.at, v: x.v * 0.4, fall: 9 }))];
  for (let i = 0; i < STEPS; i++) {
    const t = (i / STEPS) * score.seconds;
    let hit = 0;
    for (const b of beats) { const age = t - b.at, a = age >= 0 ? age : loop ? age + score.seconds : -1; if (a >= 0) hit = Math.max(hit, b.v * Math.exp(-a * b.fall)); }
    out[i] = Math.min(1, hit * 0.85 + (out[i] / top) * 0.22);
  }
  return out;
}

/** How high each key stands at time t, and how much of its color it has. */
function keys(score: Score, t: number, playing: boolean) {
  const count = score.melody.length, lift = new Float32Array(5), ink = new Float32Array(5).fill(1);
  if (!playing) return { lift, ink };
  const spring = (a: number) => (a < -0.045 ? 0 : a < 0 ? (1 + a / 0.045) ** 2 : Math.exp(-5.2 * a) * Math.cos(10.5 * a));
  for (const h of score.hits) for (let k = 0; k < count; k++) {
    const own = Math.floor(h.x * count) === k, wait = Math.abs((k + 0.5) / count - 0.5) * 0.16;
    let age = t - h.at - (h.land && !own ? 0.03 + wait : 0);
    if (score.kind === "loop" && age < -0.045 && t + score.seconds - h.at < 1.5) age += score.seconds;
    if (own || h.land) lift[k] += spring(age) * h.v * (own ? 0.085 : 0.05);
  }
  // In the logo sound the notes color the logo in, one key at a time.
  if (score.kind === "logo") for (let k = 0; k < count; k++) { const first = Math.min(...score.hits.filter((h) => Math.floor(h.x * count) === k).map((h) => h.at)); ink[k] = Math.max(0, Math.min(1, (t - first + 0.03) / 0.09)); }
  return { lift, ink };
}

// ---- picture --------------------------------------------------------------------------------------------------

const VERT = `#version 300 es
void main() { vec2 v = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(v * 2.0 - 1.0, 0.0, 1.0); }`;

const FRAG = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uNear, uFar, uArt, uLevel;
uniform vec2 uSize; uniform float uUnit, uT, uLen, uWrap, uPeriod, uSpeed, uSpan, uTurn, uLight; uniform int uCount;
uniform float uLift[5], uInk[5];
uniform vec3 uGround, uFloor, uAccent, uExtra, uPale;
out vec4 color;
const float TAU = 6.2831853;
float near(vec2 p) { return texture(uNear, clamp(p, -0.498, 0.498) + 0.5).r; }
float dist(vec2 p) {
  float m = max(abs(p.x), abs(p.y));
  return mix(near(p), texture(uFar, p / ${WIDE}.0 + 0.5).r, smoothstep(0.38, 0.47, m));
}
/** What left the logo long enough ago to be here now. */
float carried(float d) {
  float t = uT - max(d, 0.0) / uSpeed;
  if (t < 0.0) { if (uWrap < 0.5) return 0.0; t += uLen; }
  return texture(uLevel, vec2(t / uLen, 0.5)).r * exp(-max(d, 0.0) * 0.55);
}
/** Light along the grooves: two opposite wedges, as on a record under a lamp. */
float wedge(vec2 g, float a, float tight) { float s = dot(vec2(-g.y, g.x), vec2(cos(a), sin(a))) * 0.62; return pow(1.0 - s * s, tight); }
void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uSize) / uUnit; p.y = -p.y;
  float px = 1.0 / uUnit, d = dist(p);
  vec2 g = vec2(dist(p + vec2(2.0 * px, 0.0)) - dist(p - vec2(2.0 * px, 0.0)), dist(p + vec2(0.0, 2.0 * px)) - dist(p - vec2(0.0, 2.0 * px)));
  g /= max(length(g), 1e-5);
  // Every so often a smooth band, as between two songs; and a lip round the logo.
  float song = uPeriod * 17.0, band = abs(fract(d / song + 0.06) - 0.5) * song, cut = smoothstep(0.5 * song - 1.4 * uPeriod, 0.5 * song - 1.4 * uPeriod - 2.0 * px, band) * smoothstep(1.6 * uPeriod, 1.6 * uPeriod + 2.0 * px, d);
  float e = carried(d), ahead = carried(d + 1.5 * uPeriod), front = clamp((e - ahead) * 2.6, -1.0, 1.0);
  float ph = TAU * d / uPeriod, slope = sin(ph) * cut;
  float deep = mix(0.80, 0.62, uLight) + 0.85 * e, face = 0.5 + 0.5 * slope;
  float a1 = uTurn, a2 = uTurn + 2.15;
  float w1 = wedge(g, a1, 26.0), w2 = wedge(g, a2, 34.0);
  // Which side of the groove looks at the lamp: each line has a bright flank and a dark one.
  float s1 = mix(1.0 - face, face, step(0.0, dot(g, vec2(cos(a1), sin(a1))))), s2 = mix(1.0 - face, face, step(0.0, dot(g, vec2(cos(a2), sin(a2)))));
  float l1 = w1 * mix(0.35, pow(s1, 3.0) * 1.5, cut) * deep, l2 = w2 * mix(0.30, pow(s2, 3.0) * 1.4, cut) * deep;
  vec3 base = mix(uGround, uFloor, cut * mix(0.55, 0.10, uLight) * (1.0 - face) * deep);
  base = mix(base, mix(uGround, uAccent, 0.5), cut * pow(face, 4.0) * mix(0.10, 0.12, uLight));
  vec3 c = base;
  c = mix(c, mix(uAccent, uPale, clamp(l1 - 0.62, 0.0, 1.0) * mix(0.9, 0.2, uLight)), clamp(l1, 0.0, 1.0));
  c = mix(c, mix(uExtra, uPale, clamp(l2 - 0.7, 0.0, 1.0) * mix(0.8, 0.2, uLight)), clamp(l2, 0.0, 1.0) * 0.85);
  // The note itself, on its way out: whole grooves light up, crisp at the front.
  float glow = e * e * (0.30 + 1.10 * pow(face, 1.6)) * mix(0.30, 1.0, cut);
  c = mix(c, uAccent, clamp(glow * 1.6, 0.0, 0.96) * step(0.0, d));
  c = mix(c, uPale, clamp(front, 0.0, 1.0) * mix(0.60, 0.25, uLight) * pow(face, 2.0) * cut);
  c *= 1.0 - (1.0 - uLight) * 0.35 * smoothstep(0.55, 1.15, length((gl_FragCoord.xy / uSize - 0.5) * vec2(1.5, 1.5)));

  // The logo, cut into keys.
  float at = (p.x + 0.5 * uSpan) / uSpan * float(uCount); int k = clamp(int(floor(at)), 0, uCount - 1);
  float up = uLift[k], most = 0.0;
  for (int i = 0; i < uCount; i++) most = max(most, abs(uLift[i]));
  // Its shadow falls on the sheet, longer while it is up.
  float sh = near(p - vec2(cos(a1), -sin(a1)) * -0.004 - vec2(0.0, 0.012 + max(up, 0.0) * 0.55));
  c = mix(c, mix(uFloor, uAccent, uLight * 0.35), smoothstep(0.012 + 0.10 * max(up, 0.0), -0.006, sh) * mix(0.75, 0.30, uLight));
  vec2 q = p + vec2(0.0, up);
  vec4 art = texture(uArt, clamp(q + 0.5, 0.0, 1.0));
  float r = near(q);
  vec2 n = vec2(near(q + vec2(2.0 * px, 0.0)) - near(q - vec2(2.0 * px, 0.0)), near(q + vec2(0.0, 2.0 * px)) - near(q - vec2(0.0, 2.0 * px)));
  n /= max(length(n), 1e-5);
  float rim = smoothstep(-0.011, -0.001, r), lit = dot(n, normalize(vec2(-0.45, -0.9))) * rim;
  // Enamel: the logo keeps its own colors, light only runs along its edge and once across its face.
  vec3 own = art.a > 0.003 ? art.rgb / art.a : vec3(0.0);
  float sweep = q.x * 0.75 + q.y * 0.55 - (fract(uTurn / TAU) - 0.5) * 1.2, gloss = smoothstep(0.075, 0.06, abs(sweep)) * 0.10;
  vec3 full = mix(own, vec3(1.0), clamp(lit, 0.0, 1.0) * 0.55 + gloss + clamp(up, 0.0, 0.1) * 1.2) * (1.0 - clamp(-lit, 0.0, 1.0) * 0.30);
  // Not played yet: only pressed into the sheet.
  vec3 blank = mix(mix(uGround, uAccent, mix(0.07, 0.10, uLight)), mix(uAccent, uPale, 0.3), clamp(lit, 0.0, 1.0) * 0.8 + rim * 0.12);
  float wipe = uInk[k];
  c = mix(c, mix(blank, full, wipe), art.a);
  // Between two keys at different heights, the edge of the upper one.
  float seam = abs(at - floor(at + 0.5)) / float(uCount) * uSpan;
  int j = clamp(int(floor(at + 0.5)), 1, uCount - 1);
  float step2 = uCount > 1 ? abs(uLift[j] - uLift[j - 1]) : 0.0;
  c *= 1.0 - smoothstep(1.6 * px, 0.4 * px, seam) * smoothstep(0.002, 0.02, step2) * art.a * 0.5;
  color = vec4(c, 1.0);
}`;

export type RecordStage = {
  canvas: HTMLCanvasElement;
  size: (w: number, h: number) => void;
  /** The sheet at `t` seconds of a sound, or at rest (null). `again`: this is not the first time round a loop. */
  draw: (now: { score: Score; t: number; again: boolean } | null) => void;
  /** The levels (levels()) the grooves carry. */
  load: (levels: Float32Array) => void;
  close: () => void;
};

/** Opens the sheet for a kit and its logo. Throws when WebGL 2 is missing. */
export function openRecord(kit: Kit, mark: Mark): RecordStage {
  const canvas = document.createElement("canvas"), gl = canvas.getContext("webgl2", { antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  if (!gl) throw new Error("This browser cannot draw the picture (WebGL 2), but the sounds work");
  const close = () => gl.getExtension("WEBGL_lose_context")?.loseContext(), program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.warn("[record]", gl.getShaderInfoLog(shader));
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { close(); throw new Error("The picture did not compile"); }
  gl.useProgram(program);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  const at = (name: string) => gl.getUniformLocation(program, name), one = gl.getExtension("OES_texture_float_linear") ? gl.R32F : gl.R16F, n = FIELD * 2;
  const texture = (unit: number, name: string) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.uniform1i(at(name), unit); };
  texture(0, "uNear"); gl.texImage2D(gl.TEXTURE_2D, 0, one, FIELD, FIELD, 0, gl.RED, gl.FLOAT, mark.near);
  texture(1, "uFar"); gl.texImage2D(gl.TEXTURE_2D, 0, one, n, n, 0, gl.RED, gl.FLOAT, mark.far);
  texture(2, "uArt");
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mark.art);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  texture(3, "uLevel");
  const load = (v: Float32Array) => { gl.activeTexture(gl.TEXTURE3); gl.texImage2D(gl.TEXTURE_2D, 0, one, STEPS, 1, 0, gl.RED, gl.FLOAT, v); };
  load(new Float32Array(STEPS));
  const m = materialColors(kit);
  for (const [name, hex] of [["uGround", m.ground], ["uFloor", m.floor], ["uAccent", m.base], ["uExtra", m.extra], ["uPale", m.light]] as const) gl.uniform3f(at(name), ...(hexToRgb(hex).map((v) => v / 255) as [number, number, number]));
  gl.uniform1f(at("uLight"), m.isLight ? 1 : 0);
  gl.uniform1f(at("uSpan"), mark.w);
  const u = Object.fromEntries(["uSize", "uUnit", "uT", "uLen", "uWrap", "uPeriod", "uSpeed", "uTurn", "uCount", "uLift", "uInk"].map((k) => [k, at(k)]));
  return {
    canvas, load, close,
    size(w, h) {
      if (canvas.width === w && canvas.height === h) return;
      canvas.width = w; canvas.height = h;
      const short = Math.min(w, h), unit = Math.min((w * 0.62) / mark.w, (h * 0.42) / mark.h);
      gl.viewport(0, 0, w, h);
      gl.uniform2f(u.uSize, w, h); gl.uniform1f(u.uUnit, unit);
      gl.uniform1f(u.uPeriod, (short * 0.0145) / unit); gl.uniform1f(u.uSpeed, (short * 0.85) / unit);
    },
    draw(now) {
      const k = now ? keys(now.score, now.t, true) : { lift: new Float32Array(5), ink: new Float32Array(5).fill(1) }, len = now?.score.seconds ?? 1, t = now?.t ?? 0;
      gl.uniform1f(u.uT, t); gl.uniform1f(u.uLen, len); gl.uniform1f(u.uWrap, now?.again ? 1 : 0);
      if (!now) load(new Float32Array(STEPS));
      gl.uniform1i(u.uCount, now?.score.melody.length ?? 1);
      gl.uniform1fv(u.uLift, k.lift); gl.uniform1fv(u.uInk, k.ink);
      // The lamp swings over and is back where it was when a sound ends, so nothing jumps.
      gl.uniform1f(u.uTurn, -2.25 + 0.55 * Math.sin((Math.PI * 2 * t) / len));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

/** The finished samples as something the browser can play or encode. */
export function audioBuffer([l, r]: Stereo): AudioBuffer {
  const b = new AudioBuffer({ length: l.length, numberOfChannels: 2, sampleRate: SR });
  b.copyToChannel(l, 0); b.copyToChannel(r, 1);
  return b;
}
