"use client";

import { materialColors } from "@/lib/brand-board";
import { blur } from "@/lib/cast";
import { contrast, hexToRgb } from "@/lib/color";
import { colorOf, textPair, type Kit } from "@/lib/kit";

/**
 * A line of text as polished letters on the kit's ground: the font's own outlines, lifted and lit by one shader, so the
 * joints, cuts and corners of the drawing catch the light. The letter's edge is the font's exact edge.
 */

/** Sets the words as large as they fit in the canvas, breaking only between words. */
function setWords(ctx: CanvasRenderingContext2D, words: string, family: string, w: number, h: number) {
  const list = words.split(/\s+/).filter(Boolean), wide = w * 0.88, tall = h * 0.8;
  for (let size = Math.floor(h * 0.62); size > 8; size = Math.floor(size * 0.95)) {
    ctx.font = `${size}px "${family}", sans-serif`;
    const lines: string[] = [];
    for (const word of list) { const last = lines[lines.length - 1]; if (last !== undefined && ctx.measureText(`${last} ${word}`).width <= wide) lines[lines.length - 1] = `${last} ${word}`; else lines.push(word); }
    if (lines.length * size * 0.94 <= tall && lines.every((l) => ctx.measureText(l).width <= wide)) {
      // Centered on what is drawn, from the top of the capitals to the last baseline.
      const block = (lines.length - 1) * size * 0.94 + size * 0.7, top = (h - block) / 2 + size * 0.7;
      ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
      lines.forEach((l, i) => ctx.fillText(l, w / 2, top + i * size * 0.94));
      return size;
    }
  }
  return 8;
}

const VERT = `#version 300 es
void main() { vec2 v = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(v * 2.0 - 1.0, 0.0, 1.0); }`;
const FRAG = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uMask, uHigh; uniform vec2 uSize, uLamp; uniform float uDeep, uDark;
uniform vec3 uGround, uFloor, uLow, uBase, uPale;
out vec4 color;
float high(vec2 p) { return texture(uHigh, p).r; }
/** A studio round the letters: one long softbox overhead and a thin strip low down, with clean edges. */
float studio(vec3 r) {
  float a = r.y * 0.92 + r.x * 0.32 * uLamp.x + uLamp.y * 0.25;
  return smoothstep(0.30, 0.42, a) * smoothstep(0.98, 0.80, a) + 0.55 * smoothstep(-0.52, -0.58, a) * smoothstep(-0.80, -0.72, a);
}
void main() {
  vec2 p = gl_FragCoord.xy / uSize; p.y = 1.0 - p.y;
  vec2 e = vec2(1.5) / vec2(textureSize(uHigh, 0));
  vec2 g = vec2(high(p + vec2(e.x, 0.0)) - high(p - vec2(e.x, 0.0)), high(p - vec2(0.0, e.y)) - high(p + vec2(0.0, e.y)));
  vec3 n = normalize(vec3(-g * uDeep, 1.0));
  // The sheet: lit from the lamp's side, with the letters' shadow on it.
  float fall = clamp(0.5 + 0.5 * dot(p - 0.5, vec2(-uLamp.x, 1.1)), 0.0, 1.0);
  vec3 c = mix(uGround, mix(uGround, uBase, mix(0.10, 0.20, uDark)), fall * fall);
  vec2 off = vec2(-uLamp.x * 0.006, 0.014) * vec2(uSize.y / uSize.x, 1.0);
  c = mix(c, mix(uFloor, uGround * 0.3, uDark), smoothstep(0.05, 0.75, high(p - off)) * mix(0.42, 0.8, uDark));
  float ink = texture(uMask, p).r;
  if (ink > 0.0) {
    vec3 v = vec3((p.x - 0.5) * 0.35, (0.5 - p.y) * 0.35, 1.0), r = reflect(-normalize(v), n);
    float up = clamp(dot(n, normalize(vec3(uLamp.x * 0.5, 0.75, 0.62))), 0.0, 1.0), s = studio(r);
    vec3 body = mix(uLow, uBase, smoothstep(0.30, 0.66, up));
    body = mix(body, mix(uBase, uPale, 0.35), smoothstep(0.72, 0.98, up) * 0.7);
    float rim = pow(1.0 - n.z, 1.6);
    vec3 letter = mix(body, uPale, clamp(s * (0.30 + rim * 0.95), 0.0, 0.92));
    c = mix(c, letter, ink);
  }
  // Half a step of noise, so the sheet's slow gradient shows no bands.
  color = vec4(c + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0, 1.0);
}`;

export type Letters = {
  /** Sets the words in a loaded font family, for a canvas of w x h pixels. */
  set: (words: string, family: string, w: number, h: number) => void;
  /** Draws with the lamp at x, y (each -1 to 1). */
  draw: (x: number, y: number) => void;
  close: () => void;
};

const mask = () => { const c = document.createElement("canvas"); return { c, ctx: c.getContext("2d", { willReadFrequently: true })! }; };

/** The kit's color for the letters: its accent when that stands clear of the ground, else its text color. */
export function inkOf(kit: Kit): { ink: string; ground: string } {
  const { text, ground } = textPair(kit), accent = colorOf(kit, "accent");
  return { ground, ink: accent && contrast(accent, ground) >= 2.4 ? accent : text };
}

export function openLetters(canvas: HTMLCanvasElement, kit: Kit): Letters {
  const { ink, ground } = inkOf(kit), full = mask(), low = mask();
  const paint = (m: typeof full, words: string, family: string, w: number, h: number) => { m.c.width = w; m.c.height = h; m.ctx.fillStyle = "#000"; m.ctx.fillRect(0, 0, w, h); m.ctx.fillStyle = "#fff"; return setWords(m.ctx, words, family, w, h); };
  const gl = canvas.getContext("webgl2", { antialias: false, preserveDrawingBuffer: true, premultipliedAlpha: false });
  if (!gl) {
    // Without WebGL 2 the letters are flat.
    const ctx = canvas.getContext("2d")!;
    return { set(words, family, w, h) { canvas.width = w; canvas.height = h; ctx.fillStyle = ground; ctx.fillRect(0, 0, w, h); ctx.fillStyle = ink; setWords(ctx, words, family, w, h); }, draw() {}, close() {} };
  }
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.warn("[letters]", gl.getShaderInfoLog(shader));
  }
  gl.linkProgram(program); gl.useProgram(program);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  const at = (name: string) => gl.getUniformLocation(program, name), one = gl.getExtension("OES_texture_float_linear") ? gl.R32F : gl.R16F;
  ["uMask", "uHigh"].forEach((name, unit) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.uniform1i(at(name), unit); });
  const m = materialColors(kit), rgb = (hex: string) => hexToRgb(hex).map((v) => v / 255) as [number, number, number], base = rgb(ink), blend = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t) as [number, number, number];
  for (const [name, v] of Object.entries({ uGround: rgb(ground), uFloor: rgb(m.floor), uLow: blend(base, [0, 0, 0], 0.42), uBase: base, uPale: blend(base, [1, 1, 1], 0.86) })) gl.uniform3f(at(name), ...v);
  gl.uniform1f(at("uDark"), m.isLight ? 0 : 1);
  const uSize = at("uSize"), uLamp = at("uLamp"), uDeep = at("uDeep");
  return {
    set(words, family, w, h) {
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
      gl.uniform2f(uSize, w, h);
      const size = paint(full, words, family, w, h);
      gl.activeTexture(gl.TEXTURE0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, full.c);
      // The height: the same words, small and blurred twice, a tight bevel on a softer swell.
      const k = Math.min(1, 640 / Math.max(w, h)), sw = Math.round(w * k), sh = Math.round(h * k), r = Math.max(1, Math.round(size * k * 0.016));
      low.c.width = sw; low.c.height = sh; low.ctx.imageSmoothingQuality = "high"; low.ctx.drawImage(full.c, 0, 0, sw, sh);
      const px = low.ctx.getImageData(0, 0, sw, sh).data, flat = Float32Array.from({ length: sw * sh }, (_, i) => px[i * 4] / 255), a = blur(flat, sw, sh, r), b = blur(flat, sw, sh, r * 3);
      gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, one, sw, sh, 0, gl.RED, gl.FLOAT, a.map((v, i) => v * 0.6 + b[i] * 0.4));
      gl.uniform1f(uDeep, 1.5 * r + 1);
    },
    draw(x, y) { gl.uniform2f(uLamp, x, y); gl.drawArrays(gl.TRIANGLES, 0, 3); },
    close() { gl.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}
