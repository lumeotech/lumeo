import { hexToRgb, luminance, type RGB } from "./color.ts";
import { picture } from "./picture.ts";
import { openShader, parseShader } from "./shader-scene.ts";

/**
 * Puts a GPU picture in the kit's colors. A model reads color names, not hex, so its orange is never quite the kit's. A
 * shader in the browser keeps the picture's shapes, the same ones the job's public page shows, and maps its light and dark
 * onto the kit's own colors at full size. Same picture and kit: same result.
 */
export const FINISH = "kit colors";
/** One flat color: what SD 1.5 gives when its safety filter drops a picture. */
export class EmptyPicture extends Error {}

const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t) as RGB;

const isLight = (palette: string[]) => luminance(hexToRgb(palette[0])) > 0.4;

/** Five stops from shade to light. A dark kit rises from its ground to the accent; a light kit falls back to its ground. */
export function finishRamp(palette: string[]): RGB[] {
  const ground = hexToRgb(palette[0]), accent = hexToRgb(palette[1] ?? palette[0]);
  const extra = palette[3] ? hexToRgb(palette[3]) : mix(accent, [0, 0, 0], 0.45);
  if (isLight(palette)) return [extra, mix(extra, accent, 0.5), accent, mix(accent, ground, 0.6), mix(ground, [255, 255, 255], 0.5)];
  return [ground, mix(ground, extra, 0.45), mix(extra, accent, 0.35), accent, mix(accent, [255, 255, 255], 0.72)];
}

/**
 * Where each pixel sits on the ramp, from 0 to 1, with the darkest and lightest 2% cut off. Light and dark decide; the
 * picture's greys move halfway to the kit's ground (0 on a dark kit, 1 on a light one), so only its colored parts take
 * the accent. A flat picture gives an even middle.
 */
export function lightField(rgba: ArrayLike<number>, light = false): Float32Array {
  const v = Float32Array.from({ length: rgba.length / 4 }, (_, i) => {
    const [r, g, b] = [rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]], y = 0.3 * r + 0.59 * g + 0.11 * b;
    const keep = 0.5 + 0.5 * Math.min(1, (Math.max(r, g, b) - Math.min(r, g, b)) / 140);
    return light ? 255 - (255 - y) * keep : y * keep;
  });
  const sorted = Float32Array.from(v).sort(), lo = sorted[Math.floor(v.length * 0.02)], hi = sorted[Math.floor(v.length * 0.98)];
  return v.map((a) => (hi - lo < 1 ? 0.5 : Math.max(0, Math.min(1, (a - lo) / (hi - lo)))));
}

/** Cells a side in the depth map: the picture averaged down, so whole shapes move and not their grain. */
const DEPTH = 24;
export function depthOf(field: Float32Array, w: number, h: number): Float32Array {
  const sum = new Float32Array(DEPTH * DEPTH), n = new Float32Array(DEPTH * DEPTH);
  field.forEach((v, i) => { const c = Math.floor((Math.floor(i / w) * DEPTH) / h) * DEPTH + Math.floor(((i % w) * DEPTH) / w); sum[c] += v; n[c]++; });
  return sum.map((v, i) => (n[i] ? v / n[i] : 0.5));
}

const FRAG = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uField, uDepth; uniform vec2 uSize, uTexels; uniform vec3 uRamp[5]; uniform float uAt;
out vec4 color;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// Cubic, so edges stay smooth when the picture is enlarged.
float cubic(sampler2D map, vec2 q, vec2 texels) {
  vec2 p = q * texels - 0.5, f = fract(p); p -= f;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, w3 = f * f * f / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0, w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3, a = (p - 0.5 + w1 / g0) / texels, b = (p + 1.5 + w3 / g1) / texels;
  return g0.y * (g0.x * texture(map, a).r + g1.x * texture(map, vec2(b.x, a.y)).r) + g1.y * (g0.x * texture(map, vec2(a.x, b.y)).r + g1.x * texture(map, b).r);
}
float field(vec2 q) { return cubic(uField, q, uTexels); }
vec3 ramp(float t) {
  t = clamp(t, 0.0, 1.0);
  vec3 c = mix(uRamp[0], uRamp[1], smoothstep(0.0, 0.3, t));
  c = mix(c, uRamp[2], smoothstep(0.18, 0.5, t)); c = mix(c, uRamp[3], smoothstep(0.4, 0.78, t));
  return mix(c, uRamp[4], smoothstep(0.76, 1.0, t));
}
void main() {
  vec2 q = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y) / uSize, e = 0.9 / uTexels;
  // In a clip the camera pulls back as light crosses the scene; the lighter parts stand nearer. At 1 all of it is zero.
  float away = (1.0 - uAt) * (1.0 - uAt), dark = 1.0 - smoothstep(0.35, 1.0, uAt);
  if (away > 0.0) q = 0.5 + (q - 0.5) * (1.0 - away * (0.1 + 0.16 * cubic(uDepth, q, vec2(${DEPTH}.0))));
  float t = field(q), around = (field(q + vec2(e.x, 0.0)) + field(q - vec2(e.x, 0.0)) + field(q + vec2(0.0, e.y)) + field(q - vec2(0.0, e.y))) / 4.0;
  // A little sharper than the picture, to make up for enlarging it.
  t += (t - around) * 1.2;
  float band = (q.x * 0.8 + q.y * 0.6 - mix(-0.25, 1.65, smoothstep(0.0, 0.85, uAt))) / 0.3;
  t *= mix(1.0, 0.22 + 1.05 * exp(-band * band), dark);
  color = vec4(ramp(t) + (hash(gl_FragCoord.xy) - 0.5) * 0.03, 1.0);
}`;
const VERT = `#version 300 es
void main() { vec2 v = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(v * 2.0 - 1.0, 0.0, 1.0); }`;

export type Scene = {
  /** The picture in the kit's colors, as last drawn. */
  canvas: HTMLCanvasElement;
  /** Draws the scene with the light `at` of its way across (0 to 1). At 1 it is the still picture. */
  draw: (at: number, fine?: boolean) => void;
  close: () => void;
};

/** The picture in the kit's colors, at its own shape and 1600 pixels on the short side. Throws EmptyPicture for a flat picture, and where WebGL 2 is missing. A scene drawn by code (shader-scene.ts) opens the same way. */
export async function openScene(src: string, palette: string[], size?: number): Promise<Scene> {
  if (parseShader(src)) return openShader(src, palette, size);
  const img = await picture(src);
  const w = img.naturalWidth, h = img.naturalHeight, up = Math.max(1, 1600 / Math.min(w, h));
  const cut = document.createElement("canvas");
  cut.width = w; cut.height = h;
  const ctx = cut.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  const data = lightField(ctx.getImageData(0, 0, w, h).data, isLight(palette));
  if (data.every((v) => v === 0.5)) throw new EmptyPicture();
  const depth = depthOf(data, w, h);

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * up); canvas.height = Math.round(h * up);
  const gl = canvas.getContext("webgl2", { antialias: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error("WebGL 2 is not available");
  const close = () => gl.getExtension("WEBGL_lose_context")?.loseContext();
  try {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("The finish did not compile");
    gl.useProgram(program);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    const at = (name: string) => gl.getUniformLocation(program, name);
    for (const [unit, name, tw, th, values] of [[0, "uField", w, h, data], [1, "uDepth", DEPTH, DEPTH, depth]] as const) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, tw, th, 0, gl.RED, gl.FLOAT, values);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.uniform1i(at(name), unit);
    }
    gl.uniform2f(at("uSize"), canvas.width, canvas.height);
    gl.uniform2f(at("uTexels"), w, h);
    gl.uniform3fv(at("uRamp"), finishRamp(palette).flat().map((v) => v / 255));
    gl.viewport(0, 0, canvas.width, canvas.height);
    const uAt = at("uAt");
    return { canvas, close, draw: (v) => { gl.uniform1f(uAt, v); gl.drawArrays(gl.TRIANGLES, 0, 3); } };
  } catch (e) {
    close();
    throw e;
  }
}

export const finishImage = (src: string, palette: string[]) => openScene(src, palette).then(stillOf);

/** A scene's still picture as a file. Closes the scene. */
export async function stillOf(scene: Scene): Promise<Blob> {
  try {
    scene.draw(1);
    const blob = await new Promise<Blob | null>((ok) => scene.canvas.toBlob(ok, "image/png"));
    if (!blob) throw new Error("The picture could not be saved");
    return blob;
  } finally {
    scene.close();
  }
}
