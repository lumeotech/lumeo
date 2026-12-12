import { hexToRgb, luminance, type RGB } from "./color.ts";

/**
 * Finishes a GPU picture with a shader. The model answers small (512 pixels on SD 1.5) and only roughly in the kit's
 * colors, so it never goes on a post as it came: its light and dark shape a crisp material, drawn in the browser at full
 * size and in the kit's own colors. Same picture, kit and seed: same result.
 */
export const FINISHES = ["pleats", "fluted glass"] as const;
export type Finish = (typeof FINISHES)[number];
export const finishOf = (seed: number): Finish => FINISHES[(seed >>> 0) % FINISHES.length];

const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t) as RGB;

/** Five stops from shade to light. A dark kit rises from its ground to the accent; a light kit falls back to its ground. */
export function finishRamp(palette: string[]): RGB[] {
  const ground = hexToRgb(palette[0]), accent = hexToRgb(palette[1] ?? palette[0]);
  const extra = palette[3] ? hexToRgb(palette[3]) : mix(accent, [0, 0, 0], 0.45);
  if (luminance(ground) > 0.4) return [extra, mix(extra, accent, 0.5), accent, mix(accent, ground, 0.6), mix(ground, [255, 255, 255], 0.5)];
  return [ground, mix(ground, extra, 0.45), mix(extra, accent, 0.35), accent, mix(accent, [255, 255, 255], 0.72)];
}

/** The picture's light and dark as a smooth field from 0 to 1. Floats, since 8 bits would show as steps along the edges. */
export function lightField(rgba: ArrayLike<number>, w: number, h: number, radius: number): Float32Array {
  let v = new Float32Array(w * h);
  for (let i = 0; i < v.length; i++) v[i] = 0.3 * rgba[i * 4] + 0.59 * rgba[i * 4 + 1] + 0.11 * rgba[i * 4 + 2];
  const pass = (dx: number, dy: number) => {
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0;
      for (let k = -radius; k <= radius; k++) s += v[Math.min(h - 1, Math.max(0, y + k * dy)) * w + Math.min(w - 1, Math.max(0, x + k * dx))];
      out[y * w + x] = s / (2 * radius + 1);
    }
    v = out;
  };
  for (let n = 0; n < 3; n++) { pass(1, 0); pass(0, 1); }
  const sorted = Float32Array.from(v).sort(), lo = sorted[Math.floor(v.length * 0.03)], hi = sorted[Math.floor(v.length * 0.97)];
  return v.map((a) => (hi - lo < 1 ? 0.5 : Math.max(0, Math.min(1, (a - lo) / (hi - lo)))));
}

const FRAG = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uField; uniform vec2 uSize, uTexels; uniform int uFinish; uniform vec3 uRamp[5];
out vec4 color;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// Cubic, so a fold's edge bends smoothly between the field's few points.
float field(vec2 q) {
  vec2 p = q * uTexels - 0.5, f = fract(p); p -= f;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, w3 = f * f * f / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0, w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3, a = (p - 0.5 + w1 / g0) / uTexels, b = (p + 1.5 + w3 / g1) / uTexels;
  return g0.y * (g0.x * texture(uField, a).r + g1.x * texture(uField, vec2(b.x, a.y)).r) + g1.y * (g0.x * texture(uField, vec2(a.x, b.y)).r + g1.x * texture(uField, b).r);
}
vec3 ramp(float t) {
  t = clamp(t, 0.0, 1.0);
  vec3 c = mix(uRamp[0], uRamp[1], smoothstep(0.0, 0.22, t));
  c = mix(c, uRamp[2], smoothstep(0.16, 0.42, t)); c = mix(c, uRamp[3], smoothstep(0.36, 0.62, t));
  return mix(c, uRamp[4], smoothstep(0.74, 1.0, t));
}
vec2 turn(vec2 p, float a) { return mat2(cos(a), -sin(a), sin(a), cos(a)) * p; }
vec3 pleats(vec2 q) {
  // The picture bends the folds and says how much light each one catches.
  vec2 p = turn(q, 0.42);
  float u = (p.x + (field(vec2(p.x * 0.16 + 0.1, p.y * 0.22)) - 0.5) * 0.34) * 10.5, c = floor(u), k = fract(u), h = field(vec2(c * 0.061, p.y * 0.30 + 0.2));
  return mix(ramp(mix(0.04, 0.92, k) * (0.42 + 0.72 * h)) * mix(0.55, 1.0, smoothstep(0.0, 0.10, k)), uRamp[4], exp(-pow((k - 0.955) / 0.022, 2.0)) * (0.10 + 0.55 * h));
}
vec3 glass(vec2 q) {
  // Each rod is a lens over the picture.
  vec2 p = turn(q, -0.30); float u = p.x * 11.0, c = floor(u), k = fract(u) - 0.5, h = field(vec2((c + 0.5) * 0.05 + k * 0.30, p.y * 0.20 + 0.12));
  vec3 col = ramp(h * 0.86 + 0.06) * mix(0.45, 1.0, smoothstep(0.5, 0.40, abs(k)));
  return mix(col, uRamp[4], clamp(exp(-pow((k * 2.0 + 0.52) / 0.10, 2.0)) * (0.10 + 0.45 * h) + exp(-pow((k * 2.0 - 0.86) / 0.06, 2.0)) * 0.22 * h, 0.0, 1.0));
}
void main() {
  vec3 c = vec3(0.0);
  for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) {
    vec2 px = gl_FragCoord.xy + (vec2(x, y) - 1.0) / 3.0, q = vec2(px.x, uSize.y - px.y) / min(uSize.x, uSize.y);
    c += uFinish == 0 ? pleats(q) : glass(q);
  }
  color = vec4(c / 9.0 + (hash(gl_FragCoord.xy) - 0.5) * 0.025, 1.0);
}`;
const VERT = `#version 300 es
void main() { vec2 v = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(v * 2.0 - 1.0, 0.0, 1.0); }`;

/** Draws the finished picture. Throws where WebGL 2 is missing; the caller then keeps the picture as it came. */
export async function finishImage(src: string, palette: string[], width: number, height: number, seed: number): Promise<Blob> {
  const img = new Image();
  img.src = src;
  await img.decode();
  // The middle of the picture, enlarged: its large shapes are the good part.
  const fit = 192 / Math.max(width, height), w = Math.max(8, Math.round(width * fit)), h = Math.max(8, Math.round(height * fit));
  const small = document.createElement("canvas");
  small.width = w; small.height = h;
  const ctx = small.getContext("2d", { willReadFrequently: true })!, s = Math.max(w / img.naturalWidth, h / img.naturalHeight) * 2.4;
  ctx.drawImage(img, (w - img.naturalWidth * s) / 2, (h - img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s);
  const data = lightField(ctx.getImageData(0, 0, w, h).data, w, h, 5);

  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const gl = canvas.getContext("webgl2", { antialias: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error("WebGL 2 is not available");
  try {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("The finish did not compile");
    gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, w, h, 0, gl.RED, gl.FLOAT, data);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT], [gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const at = (name: string) => gl.getUniformLocation(program, name);
    gl.uniform2f(at("uSize"), width, height);
    gl.uniform2f(at("uTexels"), w, h);
    gl.uniform1i(at("uFinish"), FINISHES.indexOf(finishOf(seed)));
    gl.uniform3fv(at("uRamp"), finishRamp(palette).flat().map((v) => v / 255));
    gl.viewport(0, 0, width, height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/png"));
    if (!blob) throw new Error("The finish could not be saved");
    return blob;
  } finally {
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
