import { hexToRgb } from "./color.ts";
import { lightField, type Scene } from "./finish.ts";

/**
 * Cast: the kit's logo as a solid object, in a surface a GPU node rendered. The surface is a black and white picture that
 * knows nothing of the brand, so one render serves every kit. The logo is only read here, in the browser: its outline
 * becomes a distance field, a shader gives that depth, wraps the surface around it and lights it in the kit's colors.
 * Same logo, surface and kit: same picture.
 */

/** Samples a side of the outline's distance field, and how much of it the logo fills. */
export const FIELD = 512;
export const FILL = 0.72;

/** Squared distance from each cell to the nearest set cell (Felzenszwalb and Huttenlocher), in cells. */
function distances(set: Uint8Array, n: number): Float64Array {
  const far = 1e12, out = Float64Array.from(set, (v) => (v ? 0 : far)), v = new Int32Array(n), z = new Float64Array(n + 1), f = new Float64Array(n);
  const line = (at: number, step: number) => {
    for (let i = 0; i < n; i++) f[i] = out[at + i * step];
    let k = 0;
    v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < n; q++) {
      let s = 0;
      do { const p = v[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * q - 2 * p); } while (s <= z[k] && --k >= 0);
      v[++k] = q; z[k] = s; z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; out[at + q * step] = (q - v[k]) ** 2 + f[v[k]]; }
  };
  for (let x = 0; x < n; x++) line(x, n);
  for (let y = 0; y < n; y++) line(y * n, 1);
  return out;
}

/** Distance to the outline in field widths: below zero inside. `mask` is n × n, 1 inside. */
export function outlineField(mask: Uint8Array, n: number): Float32Array {
  const out = distances(mask, n), into = distances(mask.map((v) => 1 - v), n);
  return Float32Array.from(mask, (m, i) => (m ? 0.5 - Math.sqrt(into[i]) : Math.sqrt(out[i]) - 0.5) / n);
}

const gap = (p: ArrayLike<number>, i: number, c: readonly number[]) => Math.abs(p[i] - c[0]) + Math.abs(p[i + 1] - c[1]) + Math.abs(p[i + 2] - c[2]);

/**
 * The logo's shape from its pixels (RGBA, n × n, with empty room around it), or null when there is none to cast. A
 * logo that comes on a solid plate is cut from the plate: what differs from the plate's color is the shape.
 */
export function logoShape(rgba: ArrayLike<number>, n: number): Uint8Array | null {
  const solid = Uint8Array.from({ length: n * n }, (_, i) => (rgba[i * 4 + 3] > 127 ? 1 : 0));
  let x0 = n, y0 = n, x1 = -1, y1 = -1, area = 0;
  solid.forEach((v, i) => { if (!v) return; const x = i % n, y = (i / n) | 0; area++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
  if (area < n * n * 0.004) return null;
  // A plate is a filled square, squircle or disc (a disc fills 79% of its box).
  if (area / ((x1 - x0 + 1) * (y1 - y0 + 1)) < 0.75) return solid;
  const seen = new Map<number, number>();
  // The plate's color is the commonest one along the shape's own rim.
  const rim = outlineField(solid, n);
  for (let i = 0; i < n * n; i++) if (solid[i] && rim[i] > -0.02 && rim[i] < -0.004) { const k = ((rgba[i * 4] >> 4) << 8) | ((rgba[i * 4 + 1] >> 4) << 4) | (rgba[i * 4 + 2] >> 4); seen.set(k, (seen.get(k) ?? 0) + 1); }
  const top = [...seen].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (top === undefined) return solid;
  const plate = [((top >> 8) & 15) * 16 + 8, ((top >> 4) & 15) * 16 + 8, (top & 15) * 16 + 8];
  const mark = solid.map((v, i) => (v && rim[i] < -0.006 && gap(rgba, i * 4, plate) > 110 ? 1 : 0));
  const left = mark.reduce((a, b) => a + b, 0);
  if (left < area * 0.03 || left > area * 0.9) return solid;
  // A mark has an edge against its plate. A plate that only fades from color to color has none, and is its own shape.
  const d = Math.max(1, Math.round(n / 256));
  let sharp = 0, edges = 0;
  for (let i = d * (n + 1); i < n * (n - d) - d; i++) for (const s of [d, d * n]) if (mark[i] !== mark[i + 1] && s === d || mark[i] !== mark[i + n] && s !== d) {
    if (!solid[i - s] || !solid[i + s]) continue;
    edges++;
    if (gap(rgba, (i - s) * 4, [rgba[(i + s) * 4], rgba[(i + s) * 4 + 1], rgba[(i + s) * 4 + 2]]) > 80) sharp++;
  }
  return sharp > edges / 2 ? mark : solid;
}

/** The box around a shape, squared off: its middle and its longer side, in cells. */
export function boxOf(mask: Uint8Array, n: number) {
  let x0 = n, y0 = n, x1 = -1, y1 = -1;
  mask.forEach((v, i) => { if (!v) return; const x = i % n, y = (i / n) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
  return { cx: (x0 + x1 + 1) / 2, cy: (y0 + y1 + 1) / 2, side: Math.max(x1 - x0, y1 - y0) + 1 };
}

const VERT = `#version 300 es
void main() { vec2 v = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(v * 2.0 - 1.0, 0.0, 1.0); }`;

const FRAG = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uShape, uSkin; uniform vec2 uSize; uniform vec3 uGround, uAccent, uExtra; uniform float uAt, uLight, uDeep, uRound;
out vec4 color;
const float BUMP = 0.019, SCALE = 0.62, WALL = -0.4;
mat3 turn;
float shape(vec2 p) {
  vec2 q = vec2(p.x, -p.y) + 0.5, n = vec2(${FIELD}.0);
  // Cubic, so the edge has no steps when the light runs along it.
  vec2 u = q * n - 0.5, f = fract(u); u -= f;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, w3 = f * f * f / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0, w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3, a = (u - 0.5 + w1 / g0) / n, b = (u + 1.5 + w3 / g1) / n;
  float d = g0.y * (g0.x * texture(uShape, a).r + g1.x * texture(uShape, vec2(b.x, a.y)).r) + g1.y * (g0.x * texture(uShape, vec2(a.x, b.y)).r + g1.x * texture(uShape, b).r);
  vec2 o = max(abs(p) - 0.5, 0.0);
  return d + length(o);
}
float solid(vec3 p) {
  vec2 w = vec2(shape(p.xy) + uRound, abs(p.z) - uDeep + uRound);
  return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)) - uRound;
}
float skin(vec2 q) { return texture(uSkin, q).r; }
/** The surface wrapped around the object: each side takes it from its own direction. */
float wrap(vec3 p, vec3 n) {
  vec3 w = pow(abs(n), vec3(8.0)); w /= w.x + w.y + w.z;
  return w.z * skin(p.xy * SCALE + 0.5) + w.x * skin(p.zy * SCALE + 0.31) + w.y * skin(p.xz * SCALE + 0.73);
}
vec3 normalAt(vec3 p) {
  vec2 e = vec2(0.0016, -0.0016);
  return normalize(e.xyy * solid(p + e.xyy) + e.yyx * solid(p + e.yyx) + e.yxy * solid(p + e.yxy) + e.xxx * solid(p + e.xxx));
}
float march(vec3 o, vec3 d, float from, float to) {
  float t = from;
  for (int i = 0; i < 90; i++) { float s = solid(o + d * t); if (s < 0.0005) return t; t += s * 0.9; if (t > to) break; }
  return -1.0;
}
/** A studio around the object: one long softbox above, a narrow one at the side, a dim floor. */
float studio(vec3 d, vec3 key) {
  float box = smoothstep(0.55, 0.97, dot(d, key)), side = smoothstep(0.2, 0.03, abs(d.x - 0.6)) * smoothstep(-0.6, 0.3, d.y);
  return box + side * 0.28 + 0.1 * smoothstep(-0.3, 1.0, d.y);
}
/** How much of the lamp reaches a point, with a soft edge. */
float reach(vec3 o, vec3 d, float to) {
  float lit = 1.0, t = 0.01;
  for (int i = 0; i < 48; i++) { float s = solid(o + d * t); if (s < 0.0006) return 0.0; lit = min(lit, 11.0 * s / t); t += clamp(s, 0.008, 0.12); if (t > to) break; }
  return smoothstep(0.0, 1.0, lit);
}
vec3 look(vec2 px) {
  // The camera and the wall stand still; the object turns, so its side of the work is done in its own space.
  vec2 uv = (px - 0.5 * uSize) / uSize.y;
  mat3 back = transpose(turn);
  vec3 eye = vec3(0.0, 0.0, 3.4), ray = normalize(vec3(uv * 0.45, -1.0)), ro = back * eye, rd = back * ray;
  vec3 lamp = normalize(vec3(mix(1.7, -0.78, uLight), 0.62, 0.62)), key = back * lamp;
  const vec2 e = vec2(0.0035, 0.0);
  float t = march(ro, rd, 2.4, 3.9);
  vec3 c;
  if (t < 0.0) {
    vec3 q = eye + ray * ((WALL - eye.z) / ray.z);
    vec2 w = q.xy * 0.5 + 0.5; // one picture covers the whole wall
    float h = skin(w), lit = reach(back * q, key, 2.2);
    vec3 b = normalize(vec3(-vec2(skin(w + e.xy) - skin(w - e.xy), skin(w + e.yx) - skin(w - e.yx)) / (2.0 * e.x) * 0.02, 1.0));
    float diff = max(dot(b, lamp), 0.0) / 0.62, away = length(q.xy - lamp.xy * 0.5);
    float v = (0.16 + 0.84 * diff * mix(0.12, 1.0, lit)) * mix(0.6, 1.0, smoothstep(0.0, 0.5, h)) * mix(1.1, 0.55, smoothstep(0.2, 1.5, away));
    float gloss = studio(reflect(ray, b), lamp) * lit;
    c = (uGround * 1.2 + vec3(0.004)) * v + mix(uGround, uAccent, 0.12) * gloss * 0.2;
  } else {
    vec3 p = ro + rd * t, n = normalAt(p);
    // The picture's light and dark are the surface's height.
    float h = wrap(p, n);
    vec3 g = (vec3(wrap(p + e.xyy, n), wrap(p + e.yxy, n), wrap(p + e.yyx, n)) - vec3(wrap(p - e.xyy, n), wrap(p - e.yxy, n), wrap(p - e.yyx, n))) / (2.0 * e.x);
    vec3 b = normalize(n - (g - n * dot(g, n)) * BUMP * mix(0.45, 1.0, abs(n.z)));
    float lit = reach(p + n * 0.006, key, 0.8), near = clamp(0.3 + 0.7 * solid(p + n * 0.07) / 0.07, 0.0, 1.0), pit = mix(0.35, 1.0, smoothstep(0.02, 0.55, h));
    float diff = max(dot(b, key), 0.0) * lit, spec = studio(turn * reflect(rd, b), lamp) * mix(0.35, 1.0, lit), fill = max(dot(turn * mix(n, b, 0.6), normalize(vec3(0.9, -0.1, 0.25))), 0.0);
    c = (uAccent * (0.1 + 0.95 * diff) + mix(uAccent, vec3(1.0), 0.5) * spec * 0.8 + uExtra * fill * 0.4) * pit * near;
  }
  return pow(c / (1.0 + 0.22 * c), vec3(1.0 / 2.2));
}
void main() {
  // It turns from its right side to its left and never shows its back, where a letter would read mirrored.
  float s = 1.0 - uAt; s = s * s * s;
  float y = -0.5 + s * 1.45, x = 0.2 + s * 0.25;
  turn = mat3(1.0, 0.0, 0.0, 0.0, cos(x), sin(x), 0.0, -sin(x), cos(x)) * mat3(cos(y), 0.0, -sin(y), 0.0, 1.0, 0.0, sin(y), 0.0, cos(y));
  vec3 c = vec3(0.0);
  for (int i = 0; i < 4; i++) c += look(gl_FragCoord.xy + vec2(float(i & 1) - 0.5, float(i >> 1) - 0.5) * 0.5 + vec2(float(i >> 1) - 0.5, 0.5 - float(i & 1)) * 0.2);
  color = vec4(c / 4.0, 1.0);
}`;

async function picture(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

/** The logo's distance field, read at twice its size so its edge is smooth, with its empty margins left out. Null when the logo has no shape to cast. */
async function readLogo(src: string): Promise<Float32Array | null> {
  const img = await picture(src), n = FIELD * 2, cut = document.createElement("canvas"), k = (n * FILL) / Math.max(img.naturalWidth || 1, img.naturalHeight || 1);
  cut.width = cut.height = n;
  const ctx = cut.getContext("2d", { willReadFrequently: true })!, w = (img.naturalWidth || 1) * k, h = (img.naturalHeight || 1) * k;
  ctx.drawImage(img, (n - w) / 2, (n - h) / 2, w, h);
  const shape = logoShape(ctx.getImageData(0, 0, n, n).data, n);
  if (!shape) return null;
  const fine = outlineField(shape, n), box = boxOf(shape, n), zoom = box.side / (n * FILL);
  const read = (x: number, y: number) => fine[Math.min(n - 1, Math.max(0, y)) * n + Math.min(n - 1, Math.max(0, x))];
  return Float32Array.from({ length: FIELD * FIELD }, (_, i) => {
    const x = box.cx + ((i % FIELD) + 0.5 - FIELD / 2) * 2 * zoom - 0.5, y = box.cy + (((i / FIELD) | 0) + 0.5 - FIELD / 2) * 2 * zoom - 0.5, a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b;
    return ((read(a, b) * (1 - u) + read(a + 1, b) * u) * (1 - v) + (read(a, b + 1) * (1 - u) + read(a + 1, b + 1) * u) * v) / zoom;
  });
}

/** The cast before a wall of the same surface, `size` pixels square, with the logo in the middle half. `draw(at)`: 0 turned the other way, 1 at rest. Throws when the logo has no shape or WebGL 2 is missing. */
export async function openCast(logo: string, surface: string, palette: string[], size = 1600): Promise<Scene> {
  const [shape, skin] = await Promise.all([readLogo(logo), picture(surface)]);
  if (!shape) throw new Error("This logo has no outline to cast");
  const w = skin.naturalWidth, h = skin.naturalHeight, cut = document.createElement("canvas");
  cut.width = w; cut.height = h;
  const ctx = cut.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(skin, 0, 0);
  const raw = lightField(ctx.getImageData(0, 0, w, h).data), px = (x: number, y: number) => raw[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  // A light blur: the grain of the picture is not part of the surface.
  const height = raw.map((v, i) => { const x = i % w, y = (i / w) | 0; return v * 0.25 + (px(x - 1, y) + px(x + 1, y) + px(x, y - 1) + px(x, y + 1)) * 0.125 + (px(x - 1, y - 1) + px(x + 1, y - 1) + px(x - 1, y + 1) + px(x + 1, y + 1)) * 0.0625; });

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const gl = canvas.getContext("webgl2", { antialias: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error("WebGL 2 is not available");
  const close = () => gl.getExtension("WEBGL_lose_context")?.loseContext();
  try {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.warn("[cast]", gl.getShaderInfoLog(shader));
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("The cast did not compile");
    gl.useProgram(program);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    const at = (name: string) => gl.getUniformLocation(program, name);
    for (const [unit, name, tw, th, values, edge] of [[0, "uShape", FIELD, FIELD, shape, gl.CLAMP_TO_EDGE], [1, "uSkin", w, h, height, gl.MIRRORED_REPEAT]] as const) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, tw, th, 0, gl.RED, gl.FLOAT, values);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, edge], [gl.TEXTURE_WRAP_T, edge]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.uniform1i(at(name), unit);
    }
    gl.uniform2f(at("uSize"), size, size);
    const light = (hex: string) => hexToRgb(hex).map((v) => (v / 255) ** 2.2) as [number, number, number];
    gl.uniform3f(at("uGround"), ...light(palette[0]));
    gl.uniform3f(at("uAccent"), ...light(palette[1] ?? palette[0]));
    gl.uniform3f(at("uExtra"), ...light(palette[3] ?? palette[1] ?? palette[0]));
    // A thin mark gets less depth and a tighter edge, so a wordmark stays readable.
    const thick = -shape.reduce((a, b) => Math.min(a, b), 0);
    gl.uniform1f(at("uDeep"), Math.min(0.085, Math.max(0.025, thick * 2)));
    gl.uniform1f(at("uRound"), Math.min(0.02, thick * 0.4));
    gl.viewport(0, 0, size, size);
    const uAt = at("uAt"), uLight = at("uLight");
    return { canvas, close, draw: (v) => { gl.uniform1f(uAt, v); gl.uniform1f(uLight, v); gl.drawArrays(gl.TRIANGLES, 0, 3); } };
  } catch (e) {
    close();
    throw e;
  }
}

/** The cast at rest, as a file. */
export async function castImage(logo: string, surface: string, palette: string[]): Promise<Blob> {
  const cast = await openCast(logo, surface, palette);
  try {
    cast.draw(1);
    const blob = await new Promise<Blob | null>((ok) => cast.canvas.toBlob(ok, "image/png"));
    if (!blob) throw new Error("The cast could not be saved");
    return blob;
  } finally {
    cast.close();
  }
}
