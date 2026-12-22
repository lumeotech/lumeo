"use client";

import { CARD, type Plan, type Tilt } from "@/lib/holo";

/**
 * The holo card, drawn by one fragment shader: every pixel casts a ray at the tilted card, finds where it meets each
 * layer (the pattern under the face, the logo and the words above it), and lights the foil by the angle it is seen
 * from. The same draw makes the page, the picture and every frame of the video.
 */

/** The pictures a card is made of. `atlas`: the cast logo's turn steps in a grid, `frames` of them. */
export type HoloLayers = { back: HTMLCanvasElement; mask: HTMLCanvasElement; words: HTMLCanvasElement; atlas: HTMLCanvasElement; frames: number; grid: number; plan: Plan };
export type Box = { x: number; y: number; w: number; h: number };
export type HoloStage = { canvas: HTMLCanvasElement; set: (l: HoloLayers) => void; draw: (tilt: Tilt, box: Box) => void; close: () => void };

/** How far the card leans at full tilt, in radians (about 12 degrees). */
const LEAN = 0.21;

const VERT = `#version 300 es
void main() { vec2 v = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(v * 2.0 - 1.0, 0.0, 1.0); }`;

const FRAG = /* glsl */ `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform vec4 uCard;     // x, y, w, h in pixels from the top left
uniform vec2 uLean;     // around y, around x
uniform vec3 uDepth;    // back, logo, words: height above the face, in card heights
uniform vec4 uLogo;     // centre (card uv) and half the cast frame's size (card uv)
uniform float uFrame, uGrid;
uniform sampler2D uBack, uMask, uWords, uAtlas;
out vec4 o;

const float F = 2.4;    // the eye's distance, in card heights
vec3 rot(vec3 v, vec2 a) {
  float c = cos(a.y), s = sin(a.y);
  v = vec3(v.x, v.y * c - v.z * s, v.y * s + v.z * c);
  c = cos(a.x); s = sin(a.x);
  return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c);
}
vec3 unrot(vec3 v, vec2 a) {
  float c = cos(a.x), s = sin(a.x);
  v = vec3(v.x * c - v.z * s, v.y, v.x * s + v.z * c);
  c = cos(a.y); s = sin(a.y);
  return vec3(v.x, v.y * c + v.z * s, -v.y * s + v.z * c);
}
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }

// Holographic foil: six spectral colors in hard-edged bands, anti-aliased by one pixel.
const vec3 SPEC[6] = vec3[6](vec3(0.30, 0.93, 1.0), vec3(0.42, 0.52, 1.0), vec3(0.76, 0.42, 1.0), vec3(1.0, 0.42, 0.74), vec3(1.0, 0.84, 0.38), vec3(0.46, 1.0, 0.62));
vec3 spectrum(float ph) {
  float x = fract(ph) * 6.0, i = floor(x), f = fract(x), w = clamp(fwidth(ph) * 6.0, 0.001, 0.5);
  return mix(SPEC[int(i) % 6], SPEC[int(i + 1.0) % 6], smoothstep(1.0 - w, 1.0, f));
}

vec4 mark(vec2 uv) {
  vec2 l = (uv - uLogo.xy) / (2.0 * uLogo.zw) + 0.5;
  if (any(lessThan(l, vec2(0.0))) || any(greaterThan(l, vec2(1.0)))) return vec4(0.0);
  float i = floor(uFrame), k = uFrame - i, j = min(i + 1.0, uGrid * uGrid - 1.0);
  vec2 a = (vec2(mod(i, uGrid), floor(i / uGrid)) + l) / uGrid, b = (vec2(mod(j, uGrid), floor(j / uGrid)) + l) / uGrid;
  return mix(texture(uAtlas, a), texture(uAtlas, b), k);
}

void main() {
  float aspect = uCard.z / uCard.w;
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 p = (px - uCard.xy - 0.5 * uCard.zw) / uCard.w;
  vec3 eye = unrot(vec3(0.0, 0.0, F), uLean), ray = unrot(normalize(vec3(p, -F)), uLean);
  // Where the ray meets a layer h card heights above the face, as card uv.
  #define AT(h) (((eye + ray * ((h) - eye.z) / ray.z).xy) / vec2(aspect, 1.0) + 0.5)
  vec2 face = AT(0.0);
  vec2 local = (face - 0.5) * vec2(aspect, 1.0);

  // The card's rounded outline.
  vec2 q = abs(local) - (vec2(aspect, 1.0) * 0.5 - 0.035);
  float edge = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.035, aa = fwidth(edge);
  float inside = 1.0 - smoothstep(-aa, aa, edge);
  vec3 ground = vec3(0.043, 0.043, 0.055);
  if (inside <= 0.0) { o = vec4(ground, 1.0); return; }

  // Seen from: the light sits up and to the left, so the bands move as the eye moves.
  vec3 V = -ray;
  vec2 look = V.xy / V.z;
  vec2 dir = normalize(vec2(1.0, 0.6));

  vec2 bu = AT(uDepth.x);
  vec3 col = texture(uBack, bu).rgb;
  float marks = texture(uMask, bu).a;

  // The sheen: one wide band and one thin one, hard edged, sliding across as the card tilts.
  float s = dot(local, dir) + dot(look, vec2(3.2, 2.0));
  float wide = 1.0 - smoothstep(0.17 - aa, 0.17 + aa, abs(s));
  float thin = 1.0 - smoothstep(0.018 - aa, 0.018 + aa, abs(s - 0.32));
  float lit = 0.52 + 0.48 * wide;

  // Facets: a diamond lattice of tiny mirrors, each with its own grating angle, so each catches its own color.
  vec2 d = mat2(0.7071, 0.7071, -0.7071, 0.7071) * local / 0.026;
  vec2 cell = floor(d);
  float r = hash(cell), g = r * 6.2832;
  float facetPh = dot(look + vec2(-0.25, -0.4), vec2(cos(g), sin(g))) * 4.0 + r * 0.6;
  float bandPh = dot(local, dir) * 4.2 + dot(look, vec2(3.0, 1.8));

  // The frame: a foil border from the edge in, with one thin line of the card's ground inside it.
  float ring = smoothstep(-aa, aa, edge + 0.026), line = smoothstep(-aa, aa, edge + 0.034) * (1.0 - ring);

  // Foil is metal first: a silver base the spectrum tints, darker where it does not catch the light.
  vec3 facet = mix(vec3(0.86), spectrum(facetPh), 0.72) * lit;
  vec3 ink = col;
  col = mix(col, facet, clamp(marks * 0.85 + ring, 0.0, 1.0));
  col = mix(col, ink, line);
  // Screen, not mix: the band brightens a dark card and tints a light one, never greys it.
  col = 1.0 - (1.0 - col) * (1.0 - spectrum(bandPh) * 0.34 * wide * (1.0 - ring));

  vec4 logo = mark(AT(uDepth.y));
  col = col * (1.0 - logo.a) + logo.rgb;
  col = 1.0 - (1.0 - col) * (1.0 - spectrum(bandPh + 0.5) * 0.22 * wide * logo.a);

  vec4 words = texture(uWords, AT(uDepth.z));
  col = col * (1.0 - words.a) + words.rgb;

  col += thin * 0.22;
  o = vec4(mix(ground, col, inside), 1.0);
}`;

/** The card's GL stage on `canvas`. `keep`: hold each picture after it is shown, for a video encoder or toBlob to read. */
export function openHolo(canvas: HTMLCanvasElement, keep = false): HoloStage {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: keep });
  if (!gl) throw new Error("This browser cannot draw the card (it needs WebGL 2).");
  const shader = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "the card's shader did not compile");
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "the card's shader did not link");
  gl.useProgram(prog);
  const u = (n: string) => gl.getUniformLocation(prog, n);
  const names = ["uBack", "uMask", "uWords", "uAtlas"] as const;
  const tex = names.map((n, i) => {
    const t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.uniform1i(u(n), i);
    return t;
  });
  // Words and the cast have see-through edges: premultiplied, so a smaller copy has no dark fringe.
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  let layers: HoloLayers | null = null;

  return {
    canvas,
    set(l) {
      layers = l;
      [l.back, l.mask, l.words, l.atlas].forEach((c, i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, tex[i]);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
        gl.generateMipmap(gl.TEXTURE_2D);
      });
    },
    draw(tilt, box) {
      if (!layers) return;
      const { plan, frames, grid } = layers;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(u("uRes"), canvas.width, canvas.height);
      gl.uniform4f(u("uCard"), box.x, box.y, box.w, box.h);
      gl.uniform2f(u("uLean"), tilt.x * LEAN, -tilt.y * LEAN);
      gl.uniform3f(u("uDepth"), plan.depth.back, plan.depth.logo, plan.depth.words);
      gl.uniform4f(u("uLogo"), plan.logo.cx / CARD.w, plan.logo.cy / CARD.h, plan.logo.side / CARD.w, plan.logo.side / CARD.h);
      // The logo turns a little with the card, so its side catches the light too.
      gl.uniform1f(u("uFrame"), ((Math.max(-1, Math.min(1, -tilt.x * 0.7)) + 1) / 2) * (frames - 1));
      gl.uniform1f(u("uGrid"), grid);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    close() {
      for (const t of tex) gl.deleteTexture(t);
      gl.deleteProgram(prog);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
