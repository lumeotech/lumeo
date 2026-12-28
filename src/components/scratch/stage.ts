"use client";

import { contrast, hexToRgb } from "@/lib/color";
import { ASPECT, FOILS, MOST, panel, type Card, type Look, type Play, type Point } from "@/lib/scratch";

/**
 * The card, drawn by our own shader: a sheet of metal with banknote lines and the logo stamped into it, torn where the
 * mask says so, over the printed news. The shavings are bent strips of the same metal.
 */
const EYE = 2.4, BENDS = 10;
/** `look`: the card's point in the middle of the picture. `turn`: how it leans, around x, y and z. `light`: where the lamps have moved to. */
export type Camera = { zoom: number; look: Point; turn: [number, number, number]; light: Point };
export const camera = (zoom = 0.8): Camera => ({ zoom, look: [0, 0], turn: [0, 0, 0], light: [0, 0] });

const rot = ([a, b, c]: [number, number, number]) => {
  const [sa, ca, sb, cb, sc, cc] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b), Math.sin(c), Math.cos(c)];
  return [cb * cc, cb * sc, -sb, sa * sb * cc - ca * sc, sa * sb * sc + ca * cc, sa * cb, ca * sb * cc + sa * sc, ca * sb * sc - sa * cc, ca * cb];
};
/** Which point of the card lies under a point of the picture (in picture heights from its middle). */
export function under([x, y]: Point, c: Camera): Point {
  const m = rot(c.turn), [nx, ny, nz] = [m[6], m[7], m[8]], t = (-EYE * nz) / (x * nx + y * ny - EYE * nz), p = [x * t, y * t, EYE - EYE * t], at = (i: number) => m[i] * p[0] + m[i + 1] * p[1] + m[i + 2] * p[2];
  return [at(0) / c.zoom + c.look[0], at(3) / c.zoom + c.look[1]];
}

const LIGHT = /* glsl */ `
precision highp float;
uniform vec2 uLight; uniform vec3 uTint; uniform int uKind;
float bar(float a, float c, float w, float s) { return smoothstep(w + s, w - s, abs(a - c)); }
/** A room of tall lamps with crisp edges; it repeats, so some lamp is in the metal however it leans. */
float room(vec3 r) {
  float a = r.x * 1.15 + r.y * .8 + uLight.x, b = r.y * 1.1 - r.x * .35 + uLight.y;
  a = mod(a + .8, 1.6) - .8;
  return .13 + 1.25 * bar(a, .20, .085, .02) + .5 * bar(a, .365, .022, .008) + .42 * bar(a, -.34, .20, .05) + .30 * bar(a, -.7, .05, .02) + .22 * bar(b, .42, .22, .12);
}
vec3 metal(float l) { vec3 deep = uTint * uTint * .9; return mix(deep * (l + .15) * 1.7, uTint * l, smoothstep(.1, .55, l)) + (vec3(1., .97, .92) - uTint * .4) * smoothstep(.75, 1.5, l) * .85; }
vec3 rainbow(float h) { vec3 c = .5 + .5 * cos(6.28318 * (h - vec3(0., .33, .67))); return c * c * vec3(1.15, .95, 1.25); }
vec3 done(vec3 c) { c = mix(c, .62 + .38 * (1. - exp((.62 - c) / .38)), step(.62, c)); return mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
`;
const VERT = `#version 300 es
void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 1., 1.); }`;
const FRAG = /* glsl */ `#version 300 es
${LIGHT}
uniform vec2 uRes, uShift, uLook, uEye, uPanel; uniform float uZoom, uAspect, uPeel, uFlash, uFade; uniform mat3 uTurn;
uniform vec3 uInk, uTable; uniform sampler2D uMask, uArt, uUnder; out vec4 O;
float px, lod;
float h1(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float vn(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + 1.), f.x), f.y); }
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
vec2 sheet(vec2 c) { return vec2(c.x / uAspect + .5, .5 - c.y); }
float worn(vec2 c) { return textureLod(uMask, vec2(c.x / uPanel.x + .5, .5 - c.y / uPanel.y), 0.).r; }
/** The mask with a rough edge: full and empty stay full and empty. */
float torn(vec2 c) {
  float m = worn(c), w = m * (1. - m) * 4.;
  return w < .01 ? m : m + w * ((vn(c * 64.) - .5) * .34 + (vn(c * 170.) - .5) * .30 + (vn(c * 430.) - .5) * .20);
}
float inside(vec2 c) { return smoothstep(px, -px, box(c, uPanel * .5, .03)); }
/** Is there still foil here, 0 to 1. */
float left(vec2 c) { float s = clamp(px * 9., .03, .25); return smoothstep(.5 + s, .5 - s, torn(c)) * inside(c); }
/** Banknote lines: rings around the logo whose waves mirror each other, as a lathe cuts them. */
float cut(vec2 c, float i) { c.y -= .05; float r = length(c), t = atan(c.y, c.x); return r + (i - 1.) * .034 * sin(t * 18.) * smoothstep(.0, .25, r); }

vec3 foil(vec2 c, vec3 V, out float height) {
  vec2 uv = sheet(c), e = vec2(max(px * 1.4, .0011), 0.);
  float soft = max(lod, 0.) + 2.; vec3 art = textureLod(uArt, uv, max(lod, 0.)).rgb; float inked = max(art.r, art.b);
  vec2 rise = vec2(textureLod(uArt, uv + e.xy / vec2(uAspect, 1.), soft).r - textureLod(uArt, uv - e.xy / vec2(uAspect, 1.), soft).r, textureLod(uArt, uv - e.yx, soft).r - textureLod(uArt, uv + e.yx, soft).r);
  // Foil is never quite flat: slow swells bend the lamps in it.
  vec2 swell = vec2(cos(c.x * 4.1 + c.y * 2.3) * .060 + cos(c.y * 7.3 - c.x * 3.) * .030, cos(c.y * 4.3 - c.x * 1.7) * .050 + cos(c.x * 8.1 + c.y * 4.) * .022);
  vec3 n = vec3(-swell, 1.), glow = vec3(0.); float lines = 0.;
  for (float i = 0.; i < 3.; i++) {
    float f = cut(c, i); vec2 g = (vec2(cut(c + vec2(.0006, 0.), i), cut(c + vec2(0., .0006), i)) - f) / .0006; float s = max(length(g), .2);
    for (float k = 0.; k < 2.; k++) {
      float N = k < .5 ? 26. : 130., q = fract(f * N) - .5, w = k < .5 ? .075 : .16, a = px * s * N, on = smoothstep(w + a, w - a, abs(q)) * smoothstep(.6, .25, a) * (1. - max(inked, art.g)), part = k < .5 ? 1. : .35;
      lines += on * part; n.xy += g / s * clamp(q / w, -1., 1.) * on * .085 * part * min(1., .05 / a);
    }
    // Each set of lines splits the light along its own direction, so the colors move as the card or the lamps do.
    float way = dot(g / s, V.xy * 1.5 + uLight * .8);
    glow += rainbow(way * 1.7 + i * .16 + .86 + art.g * .33 + art.r * .5) * (.6 + .4 * smoothstep(.0, .3, abs(way)));
  }
  n.xy -= rise * .42;
  // A torn edge curls up a little and catches the light.
  float t = torn(c), d = 1.6 / 480.; vec2 slope = vec2(worn(c + vec2(d, 0.)) - worn(c - vec2(d, 0.)), worn(c + vec2(0., d)) - worn(c - vec2(0., d)));
  float lip = smoothstep(.06, .44, t); n.xy += slope * lip * 3.4;
  n = normalize(n); float l = room(reflect(-V, n));
  height = lip;
  vec3 col = metal(l); float bright = .35 + .65 * min(l, 1.4);
  // The small logos are polished the other way, the big one is printed in the brand's ink.
  col = mix(col, metal(room(reflect(-V, n) + vec3(.62, .1, 0.))) * 1.12 + .02, art.g * .92);
  if (uKind == 3) col = mix(col * .42, glow * .72 * bright, .78) + smoothstep(.8, 1.5, l) * .5;
  else col += glow * (uKind == 2 ? .10 : .055) * bright * (uKind == 0 ? .5 + uTint : vec3(1.));
  col *= 1. - min(lines, 1.) * .34;
  float L2 = room(reflect(-V, n) + vec3(.3, 0., 0.)); vec3 ink = uInk * (.45 + .9 * L2) + smoothstep(.7, 1.5, L2) * .45;
  col = mix(col, ink, inked * .94);
  // The paint tears first and leaves the grey under it showing at the very edge.
  float bare = smoothstep(.40, .455, t); return mix(col, vec3(.40, .385, .38) * (.55 + .8 * min(l, 1.2)), bare * .85);
}
vec3 news(vec2 c, vec3 V) {
  vec3 col = textureLod(uUnder, sheet(c), max(lod, 0.)).rgb; float l = room(reflect(-V, vec3(0., 0., 1.)));
  col = col * (.95 + .05 * l) + .035 * smoothstep(.5, 1.4, l);
  float t = torn(c), crumb = smoothstep(.70, .80, vn(c * 210.) * .6 + vn(c * 95.) * .4) * smoothstep(.86, .56, t) * inside(c) * (1. - smoothstep(0., .8, uPeel)) * (1. - uFade);
  return mix(col, vec3(.34, .32, .33) * (.6 + l * .5), crumb * .9);
}

void main() {
  vec2 p = (gl_FragCoord.xy + uShift - .5 * uRes) / uRes.y; vec3 e = vec3(uEye, ${EYE}), way = vec3(p, 0.) - e, n = uTurn[2]; float t = -dot(e, n) / dot(way, n);
  vec3 q = transpose(uTurn) * (e + t * way), V = transpose(uTurn) * normalize(-way); vec2 c = q.xy / uZoom + uLook;
  px = 1. / (uRes.y * uZoom); lod = log2(px * 1200.);
  float d = box(c, vec2(uAspect, 1.) * .5, .05);
  // The table: dark lacquer with two lamps in it, cut off sharp.
  float s = p.x * .9 + p.y * .55; vec3 col = uTable * (.62 + .30 * bar(s, -.52, .11, .003) + .16 * bar(s, -.34, .02, .003) + .22 * bar(s, .66, .17, .003));
  float shade = smoothstep(.16, -.10, box(c - vec2(.035, -.055), vec2(uAspect, 1.) * .5, .08)); col *= 1. - .72 * shade;
  float card = smoothstep(px, -px, d);
  if (card > 0.) {
    vec3 body = news(c, V); float h = 0.;
    vec2 D = normalize(vec2(1., .42)); float R = .085, far = dot(uPanel * .5, D), line = mix(-far - R * 1.2, far * 2.4, uPeel * uPeel * (1.8 - .8 * uPeel)), u = dot(c, D) - line;
    bool peeling = uPeel > 0.;
    if (!peeling || u > 0.) {
      float on = left(c) * (1. - uFade), over = left(c + vec2(-.0045, .0075)) * (1. - uFade);
      if (on < 1.) body *= 1. - .55 * over * (1. - on);
      if (on > 0.) body = mix(body, foil(c, V, h), on);
    }
    if (peeling) {
      // The sheet rolls up along a line that crosses the card: under the roll, the roll itself, and the flap lying on what is left.
      float a = asin(clamp(-u / R, 0., 1.));
      if (u > -R && u <= 0.) { vec2 from = c + D * (-R * a - u); float on = left(from); vec3 N = normalize(vec3(-D * sin(a), cos(a))); body = mix(body, foil(from, V, h) * (.35 + .65 * cos(a)), on); }
      float back = u > 0. ? -(3.14159 * R + u) : -R * (3.14159 - a);
      if (u > -R) {
        vec2 from = c + D * (back - u); float on = left(from);
        body *= 1. - .45 * left(c + D * (-(3.14159 * R + u + .05) - u)) * step(0., u);
        float bend = u > 0. ? 1. : cos(a); vec3 N = normalize(vec3(D * (u > 0. ? 0. : -sin(a)), bend + .05)); float l = room(reflect(-V, N));
        body = mix(body, vec3(.60, .58, .57) * (.32 + .75 * l), on);
      } else body *= 1. - .35 * smoothstep(-R * 2.2, -R, u) * left(c + D * (-R * 1.6 - u));
    }
    body += .30 * smoothstep(-.014, -.004, d) * (.4 + room(reflect(-V, normalize(vec3(c * .5, 1.)))) * .5);
    // One flash of light runs across the finished card.
    float g = dot(c, normalize(vec2(1., .5))) - mix(-1.3, 1.4, uFlash); if (uFlash > 0. && uFlash < 1.) body += vec3(1.) * (bar(g, 0., .10, .008) * .55 + bar(g, -.17, .02, .006) * .5) + .5 * exp(-uFlash * 9.);
    col = mix(col, body, card);
  }
  O = vec4(done(col), 1.);
}`;
const CURL_V = /* glsl */ `#version 300 es
layout(location = 0) in vec2 aAt; layout(location = 1) in vec4 aPos; layout(location = 2) in vec4 aTurn; layout(location = 3) in float aWide;
uniform vec2 uRes, uShift, uEye; uniform float uFall; out vec3 vN; out float vS;
void main() {
  float k = aTurn.w, a = aAt.x * k, r = aPos.w / k, w = aWide * (.55 + .45 * sin(3.14159 * min(aAt.x * 1.15 + .1, 1.))) * (.8 + .2 * sin(aAt.x * 23. + k * 9.));
  float R = r * (1. - .3 * aAt.x); vec3 p = vec3(sin(a) * R, (1. - cos(a)) * R - r * .6, aAt.y * w), n = vec3(sin(a), -cos(a), 0.);
  vec3 s = sin(aTurn.xyz), c = cos(aTurn.xyz); mat3 m = mat3(c.y * c.z, c.y * s.z, -s.y, s.x * s.y * c.z - c.x * s.z, s.x * s.y * s.z + c.x * c.z, s.x * c.y, c.x * s.y * c.z + s.x * s.z, c.x * s.y * s.z - s.x * c.z, c.x * c.y);
  p = m * p; vN = m * n; vS = aAt.x; p += aPos.xyz; float h = max(p.z, 0.);
  p.xy = mix(p.xy, p.xy + vec2(.010, -.016) * (.35 + h * 5.), uFall); p.xy += (p.xy - uEye) * h / max(${EYE} - h, .3);
  gl_Position = vec4((p.xy * uRes.y + uShift * -1.) * 2. / uRes, -clamp(p.z, -.9, .9) * .5 - uFall * .0, 1.);
}`;
const CURL_F = /* glsl */ `#version 300 es
${LIGHT}
in vec3 vN; in float vS; uniform float uFall; out vec4 O;
void main() {
  if (uFall > .5) { O = vec4(0., 0., 0., .34); return; }
  vec3 n = normalize(vN); bool front = n.z > 0.; if (!front) n = -n; float l = room(reflect(vec3(0., 0., -1.), n));
  vec3 col = front ? metal(l) : vec3(.56, .54, .53) * (.25 + .8 * l); if (front && uKind == 3) col = mix(col, rainbow(n.x * 1.3 + n.y + vS * .4) * (.3 + .7 * min(l, 1.3)), .75);
  O = vec4(done(col * (.45 + .55 * n.z)), 1.);
}`;

const lin = (hex: string) => hexToRgb(hex).map((v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
/** The ink on the foil: the paper's own shade when it stands out there, else a deep one. */
const inkOn = (l: Look, foil: Card["foil"]) => { const on = { brand: l.foil, gold: "#D79A3C", chrome: "#B9BCC6", holo: "#A79BD8" }[foil]; return [l.ink, l.table].find((c) => contrast(c, on) >= 2.4) ?? l.ray; };
const TINTS: Record<Card["foil"], (l: Look) => number[]> = { brand: (l) => lin(l.foil).map((v) => 0.06 + v * 0.94), gold: () => [1, 0.6, 0.17], chrome: () => [0.8, 0.82, 0.87], holo: () => [0.82, 0.82, 0.86] };

export function openStage(canvas: HTMLCanvasElement) {
  const g = canvas.getContext("webgl2", { antialias: true, alpha: false, preserveDrawingBuffer: true });
  if (!g) throw new Error("This browser cannot draw the card (it needs WebGL 2).");
  const program = (v: string, f: string) => {
    const p = g.createProgram()!;
    for (const [kind, src] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]] as const) { const s = g.createShader(kind)!; g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS) && !g.isContextLost()) throw new Error(g.getShaderInfoLog(s) ?? "shader"); g.attachShader(p, s); }
    g.linkProgram(p);
    const at = new Map<string, WebGLUniformLocation | null>();
    return { p, at: (n: string) => { if (!at.has(n)) at.set(n, g.getUniformLocation(p, n)); return at.get(n)!; } };
  };
  const sheetP = program(VERT, FRAG), curlP = program(CURL_V, CURL_F), plain = g.createVertexArray(), curls = g.createVertexArray(), strip = g.createBuffer(), each = g.createBuffer(), data = new Float32Array(MOST * 9);
  g.bindVertexArray(curls);
  g.bindBuffer(g.ARRAY_BUFFER, strip); g.bufferData(g.ARRAY_BUFFER, new Float32Array(Array.from({ length: (BENDS + 1) * 2 }, (_, i) => [Math.floor(i / 2) / BENDS, (i % 2) - 0.5]).flat()), g.STATIC_DRAW);
  g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
  g.bindBuffer(g.ARRAY_BUFFER, each); g.bufferData(g.ARRAY_BUFFER, data.byteLength, g.DYNAMIC_DRAW);
  for (const [i, n, o] of [[1, 4, 0], [2, 4, 16], [3, 1, 32]]) { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, n, g.FLOAT, false, 36, o); g.vertexAttribDivisor(i, 1); }
  const [mask, art, news] = [0, 1, 2].map((u) => { const t = g.createTexture(); g.activeTexture(g.TEXTURE0 + u); g.bindTexture(g.TEXTURE_2D, t); for (const s of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, s, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, u ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR); return t; });
  let card: Card | null = null, look: Look | null = null;
  const print = (unit: number, c: HTMLCanvasElement, format: number) => { g.activeTexture(g.TEXTURE0 + unit); g.pixelStorei(g.UNPACK_ALIGNMENT, 4); g.texImage2D(g.TEXTURE_2D, 0, format, g.RGBA, g.UNSIGNED_BYTE, c); g.generateMipmap(g.TEXTURE_2D); };
  return {
    show(next: Card, colors: Look, foil: HTMLCanvasElement, under: HTMLCanvasElement) { card = next; look = colors; print(1, foil, g.RGBA); print(2, under, g.SRGB8_ALPHA8); },
    /** `eye`, `shift`: a step aside of the eye and part of a pixel, for a picture that is a mean of several. */
    draw(play: Play, cam: Camera, { fade = 0, eye = [0, 0], shift = [0, 0] }: { fade?: number; eye?: Point; shift?: Point } = {}) {
      if (!card || !look || g.isContextLost()) return;
      const { width: W, height: H } = canvas, a = ASPECT[card.shape], p = panel(a), tint = TINTS[card.foil](look), kind = FOILS.indexOf(card.foil);
      g.viewport(0, 0, W, H); g.clear(g.DEPTH_BUFFER_BIT);
      g.activeTexture(g.TEXTURE0); g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.texImage2D(g.TEXTURE_2D, 0, g.R8, play.mask.w, play.mask.h, 0, g.RED, g.UNSIGNED_BYTE, play.mask.data);
      const light = ({ at }: typeof sheetP) => { g.uniform2f(at("uLight"), ...cam.light); g.uniform3f(at("uTint"), tint[0], tint[1], tint[2]); g.uniform1i(at("uKind"), kind); g.uniform2f(at("uRes"), W, H); g.uniform2f(at("uShift"), ...shift); g.uniform2f(at("uEye"), ...eye); };
      const { at } = sheetP; g.useProgram(sheetP.p); g.bindVertexArray(plain); g.disable(g.DEPTH_TEST); g.disable(g.BLEND); light(sheetP);
      g.uniform2f(at("uLook"), ...cam.look); g.uniform2f(at("uPanel"), p.w, p.h); g.uniform1f(at("uZoom"), cam.zoom); g.uniform1f(at("uAspect"), a); g.uniform1f(at("uPeel"), play.peel); g.uniform1f(at("uFlash"), play.flash); g.uniform1f(at("uFade"), fade);
      g.uniformMatrix3fv(at("uTurn"), false, rot(cam.turn)); g.uniform3fv(at("uInk"), lin(inkOn(look, card.foil))); g.uniform3fv(at("uTable"), lin(look.table)); g.uniform1i(at("uMask"), 0); g.uniform1i(at("uArt"), 1); g.uniform1i(at("uUnder"), 2);
      g.drawArrays(g.TRIANGLES, 0, 3);
      const n = play.shavings.length;
      if (!n) return;
      play.shavings.forEach((s, i) => data.set([s.x, s.y, s.z, s.size, ...s.turn, s.curl, s.wide], i * 9));
      g.useProgram(curlP.p); g.bindVertexArray(curls); g.bindBuffer(g.ARRAY_BUFFER, each); g.bufferSubData(g.ARRAY_BUFFER, 0, data); light(curlP);
      g.enable(g.BLEND); g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA); g.uniform1f(curlP.at("uFall"), 1); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, (BENDS + 1) * 2, n);
      g.disable(g.BLEND); g.enable(g.DEPTH_TEST); g.uniform1f(curlP.at("uFall"), 0); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, (BENDS + 1) * 2, n);
    },
    close() { for (const t of [mask, art, news]) g.deleteTexture(t); g.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}
export type Stage = ReturnType<typeof openStage>;
