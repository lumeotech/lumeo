import { hexToRgb, luminance } from "./color.ts";
import type { Scene } from "./finish.ts";

/**
 * Scenes drawn by code: smooth, polished shapes in the kit's own colors, lit like a product photo. Nothing is loaded and
 * no model is asked, so every brand has them at once, at full size. A scene's name is its address, "shader:silk:27", and
 * goes wherever a picture's address goes (finish.ts opens both). Same name and kit: same picture.
 */
export const SHADER_LOOKS = ["orbit", "twist", "silk", "glass", "pillars", "tiles", "pixels"] as const;
export type ShaderLook = (typeof SHADER_LOOKS)[number];
/** The order a kit meets them in; each kit starts at its own place in it. Pillars, Tiles and Pixels are picked, never dealt, so kits keep their first scenes. */
const TURNS: ShaderLook[] = ["silk", "twist", "glass", "orbit"];
const ADDRESS = /^shader:(\w+):(\d{1,2})$/;

/** The scene a kit's post number `turn` (from 0) stands on. With its own scene a kit starts there and keeps to that look. */
export function shaderScene(palette: string[], turn: number, own?: string | null) {
  const mine = own ? parseShader(own) : null;
  if (mine) return { look: mine.look, src: `shader:${mine.look}:${(Math.round(mine.seed * 100) + turn * 37) % 100}` };
  const brand = [...palette.join()].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
  const look = TURNS[(brand + turn) % TURNS.length], take = (brand % 83) + turn * 37;
  return { look, src: `shader:${look}:${take % 100}` };
}
export function parseShader(src: string): { look: ShaderLook; seed: number } | null {
  const m = ADDRESS.exec(src), look = SHADER_LOOKS.find((l) => l === m?.[1]);
  return look ? { look, seed: +m![2] / 100 } : null;
}

const FRAG = /* glsl */ `#version 300 es
precision highp float;
uniform vec2 uSize, uFrom; uniform vec3 uGround, uAccent, uExtra, uPale, uDeep; uniform float uLight, uAt, uSeed; uniform int uLook, uAA;
out vec4 color;
const float PI = 3.14159265;
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 lin(vec3 c) { return c * c; }
// A photo studio: a wide softbox above, a tall strip on the left and a low one on the right, with clean edges.
float panel(vec3 r, vec3 d, vec3 x, vec2 s, float soft) {
  float k = dot(r, d); if (k <= 0.0) return 0.0;
  vec3 y = cross(d, x); vec2 q = abs(vec2(dot(r, x), dot(r, y)) / k);
  return smoothstep(s.x + soft, s.x - soft, q.x) * smoothstep(s.y + soft, s.y - soft, q.y);
}
float studio(vec3 r) {
  return 1.5 * panel(r, normalize(vec3(-0.25, 0.95, 0.35)), vec3(1, 0, 0), vec2(1.1, 0.42), 0.10)
    + 1.2 * panel(r, normalize(vec3(-0.96, 0.15, 0.35)), vec3(0, 1, 0), vec2(1.3, 0.16), 0.05)
    + 0.7 * panel(r, normalize(vec3(0.85, -0.2, 0.5)), vec3(0, 1, 0), vec2(1.1, 0.10), 0.04)
    + 0.05 + 0.10 * smoothstep(-0.4, 1.0, r.y);
}
vec3 gloss(vec3 base, vec3 n, vec3 v, float metal, float occ) {
  vec3 r = reflect(-v, n); float f = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0), e = studio(r);
  float d = clamp(dot(n, normalize(vec3(-0.35, 0.8, 0.55))), -1.0, 1.0) * 0.5 + 0.5;
  vec3 deep = mix(base, lin(uExtra), 0.45) * 0.42, body = mix(deep, base * 1.12, smoothstep(0.1, 0.95, d)), mirror = mix(deep, base * 1.25, smoothstep(0.0, 1.0, e)) + base * e * 0.35 + lin(uPale) * max(e - 0.75, 0.0) * 0.9;
  vec3 rim = mix(lin(uExtra), lin(uAccent), 0.5 + 0.5 * n.x) * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 2.5) * 0.5;
  return (mix(body, mirror, metal) + rim) * occ + mix(vec3(0.045), vec3(0.0), metal) * e * 6.0 * (0.35 + f) * occ + lin(uPale) * f * e * 0.4 * occ;
}
vec3 tone(float t) { t = clamp(t, 0.0, 1.0); return mix(mix(lin(uExtra), lin(uAccent), smoothstep(0.05, 0.6, t)), mix(lin(uAccent), lin(uPale), 0.22), smoothstep(0.72, 1.0, t)); }

// ---- Orbit: nested bands, each turned a little further than the last, round an empty middle.
float bandId(float r) { return clamp(round((r - 1.12) / 0.25), 0.0, 7.0); }
vec3 bandAt(float i, vec3 p) {
  float a = uAt * 2.0 * PI * 0.25 * (mod(i, 2.0) * 2.0 - 1.0);
  p.xy *= rot(0.5 + uSeed); p.yz *= rot(0.30 + i * 0.105 + 0.22 * sin(a * 4.0)); p.xz *= rot(0.06 * i - 0.1); return p;
}
float orbit(vec3 p, out float id) {
  float r = length(p), best = 9.0, c = bandId(r); id = c;
  for (float k = -1.0; k <= 1.0; k++) {
    float i = clamp(c + k, 0.0, 7.0), R = 1.12 + i * 0.25; vec3 q = bandAt(i, p);
    vec2 s = abs(vec2(length(q.xy) - R, q.z)) - vec2(0.082, 0.016);
    float d = length(max(s, 0.0)) + min(max(s.x, s.y), 0.0) - 0.030;
    if (d < best) { best = d; id = i; }
  }
  return best;
}
// ---- Twist: a stack of rounded plates, each turned a little further than the one below.
float twist(vec3 p, out float id) {
  p.xy *= rot(0.62); p.yz *= rot(-0.35);
  float g = 0.205, c = round(p.y / g), best = 9.0; id = c;
  for (float k = -1.0; k <= 1.0; k++) {
    float i = c + k; vec3 q = p; q.y -= i * g; q.xz *= rot(i * 0.115 + uSeed + uAt * PI * 0.5);
    float w = 1.02 + 0.30 * sin(i * 0.33 + 0.8 + uSeed);
    vec2 a = abs(q.xz) - w + 0.42; float flat2 = length(max(a, 0.0)) + min(max(a.x, a.y), 0.0) - 0.42;
    vec2 s = vec2(flat2 + 0.05, abs(q.y) - 0.028); float d = length(max(s, 0.0)) + min(max(s.x, s.y), 0.0) - 0.05;
    if (d < best) { best = d; id = i; }
  }
  return best;
}
// ---- Pillars: a field of polished columns, each its own height, seen from above at an angle.
float column(vec3 p, vec2 c, float g, out float h) {
  h = hash(c + floor(uSeed * 100.0) * 0.731);
  float t = 0.12 + 1.2 * h * h + 0.16 * (sin(uAt * 2.0 * PI + h * 6.0) - sin(h * 6.0));
  vec3 q = vec3(p.x - (c.x + 0.5) * g, p.y - t * 0.5, p.z - (c.y + 0.5) * g), b = vec3(0.155, t * 0.5, 0.155);
  vec3 a = abs(q) - b + 0.05; return length(max(a, 0.0)) + min(max(a.x, max(a.y, a.z)), 0.0) - 0.05;
}
float pillars(vec3 p, out float id) {
  p.yz *= rot(-1.0); p.xz *= rot(0.6 + uSeed * 1.4); p.y += 0.35;
  float g = 0.44, best = p.y, h; vec2 c = floor(p.xz / g), o = sign(fract(p.xz / g) - 0.5); id = -1.0;
  for (int k = 0; k < 4; k++) {
    vec2 n = c + vec2(k & 1, k >> 1) * o; float d = column(p, n, g, h);
    if (d < best) { best = d; id = h; }
  }
  // Only the four nearest cells are measured; a column further off is at least 0.28 away, so never step past that.
  return min(best, 0.27);
}
float map(vec3 p, out float id) { return uLook == 0 ? orbit(p, id) : uLook == 4 ? pillars(p, id) : twist(p, id); }
vec3 march(vec2 q, vec3 bg) {
  vec3 o = vec3(0, 0, uLook == 0 ? 6.2 : 6.0), d = normalize(vec3(q * (uLook == 0 ? 0.37 : uLook == 4 ? 0.36 : 0.33), -1.0)); float t = 3.0, id;
  for (int i = 0; i < 140; i++) {
    float h = map(o + d * t, id) * 0.8; if (h < 0.0006) break; t += h; if (t > 9.5) return bg;
  }
  if (t > 9.5) return bg;
  vec3 p = o + d * t; float k, e = 0.0012; vec2 h = vec2(1, -1);
  float own = id;
  vec3 n = normalize(h.xyy * map(p + h.xyy * e, k) + h.yyx * map(p + h.yyx * e, k) + h.yxy * map(p + h.yxy * e, k) + h.xxx * map(p + h.xxx * e, k));
  float occ = 1.0; for (float i = 1.0; i <= 4.0; i++) occ -= (i * 0.05 - map(p + n * i * 0.05, k)) * 1.5 / i; occ = clamp(occ, 0.06, 1.0);
  // Soft shadow from the light above.
  vec3 l = normalize(vec3(-0.35, 0.8, 0.55)); float s = 1.0, w = 0.03;
  for (int i = 0; i < 22; i++) { float y = map(p + n * 0.01 + l * w, k); s = min(s, 9.0 * y / w); w += clamp(y, 0.02, 0.2); if (s < 0.01 || w > 2.5) break; }
  float a = uLook == 0 ? own / 7.0 : uLook == 4 ? own : 0.5 + 0.5 * sin(own * 0.42 + 1.2);
  // The floor under the pillars is the deep color, matte.
  vec3 base = uLook == 4 && own < 0.0 ? lin(uDeep) * 1.4 : tone(a);
  vec3 c = gloss(base, n, -d, uLook == 0 ? 0.55 : uLook == 4 ? (own < 0.0 ? 0.08 : 0.5) : 0.35, occ * mix(0.35, 1.0, clamp(s, 0.0, 1.0)));
  return mix(bg, c, smoothstep(9.0, 6.6, t) );
}

// ---- Silk: polished folds that lie over each other, each with one clean edge.
vec3 silk(vec2 q) {
  q *= rot(-0.62); q *= 1.15; float m = uAt * 2.0 * PI; vec3 c = lin(uDeep);
  for (float i = 0.0; i < 9.0; i++) {
    float h = hash(vec2(i, uSeed + 3.0)), f = 1.1 + h * 0.9, ph = i * 0.55 + uSeed * 2.0;
    float x = q.x, b = 1.35 - i * 0.34, e = b + 0.26 * sin(x * f + ph + 0.35 * sin(m)) + 0.10 * sin(x * f * 1.9 - ph * 1.3 + 0.3 * cos(m));
    float s = 0.26 * f * cos(x * f + ph + 0.35 * sin(m)) + 0.10 * f * 1.9 * cos(x * f * 1.9 - ph * 1.3 + 0.3 * cos(m));
    float d = (e - q.y) / sqrt(1.0 + s * s), px = 2.2 / uSize.y;
    // The fold above throws its shadow on what lies under it.
    c *= 1.0 - 0.80 * exp(-max(-d, 0.0) / 0.13) * step(d, 0.0);
    float w = 0.16 + 0.05 * h, roll = exp(-d / w * 1.4), wave = 0.55 * sin(d * 7.0 + x * 1.6 + i * 1.7) * smoothstep(0.0, 0.3, d);
    vec2 g = normalize(vec2(-s, 1.0)); vec3 n = normalize(vec3(g * (roll * 1.9 + wave) , 1.0)); n.xy *= rot(0.62); // back to the picture's own up
    float t = 0.5 + 0.5 * sin(i * 1.05 + x * 0.5 + uSeed * 4.0);
    vec3 k = gloss(tone(t), n, vec3(0, 0, 1), 0.45, 0.45 + 0.55 * smoothstep(0.75, 0.0, d));
    c = mix(c, k, smoothstep(-px, px, d));
  }
  return c;
}
// ---- Glass: fluted glass in front of crisp rings of color; every flute bends what stands behind it.
vec3 glass(vec2 q) {
  float m = uAt * 2.0 * PI; vec2 p = q * rot(-0.30); float w = 0.215, u = p.x / w, i = floor(u), k = fract(u) * 2.0 - 1.0;
  vec3 n = normalize(vec3(k * 0.92, 0.0, sqrt(max(1.0 - k * k * 0.72, 0.02))));
  vec2 b = vec2((i + 0.5) * w - k * w * 1.9, p.y) - vec2(-0.75 + 0.12 * sin(m), -1.35 + 0.10 * cos(m));
  float r = length(b) * 1.75 + uSeed - uAt, c = floor(r), f = fract(r), t = hash(vec2(c, 5.0 + uSeed));
  vec3 base = tone(0.5 + 0.5 * sin(c * 2.2 + 0.6)), prev = tone(0.5 + 0.5 * sin((c - 1.0) * 2.2 + 0.6));
  base = mix(prev, base, smoothstep(0.0, 0.02, f)) * mix(0.16, 1.08, smoothstep(0.0, 0.85, f));
  vec3 v = reflect(vec3(0, 0, -1), vec3(rot(-0.30) * n.xy, n.z)); float e = studio(v);
  vec3 col = base * (0.62 + 0.38 * n.z) * (1.0 - 0.75 * smoothstep(0.80, 1.0, abs(k)));
  return col + lin(uPale) * (smoothstep(0.045, 0.0, abs(k + 0.62)) * 0.55 + smoothstep(0.02, 0.0, abs(k - 0.80)) * 0.35) * (0.35 + 0.65 * f) + mix(lin(uPale), vec3(1), 0.3) * e * 0.05;
}
// ---- Tiles: rounded glossy keys in a turned grid, each tipped a little, so each catches the light its own way.
float key(vec2 f) { vec2 a = abs(f) - 0.33; return length(max(a, 0.0)) + min(max(a.x, a.y), 0.0) - 0.09; }
vec3 tiles(vec2 q) {
  float z = 2.6, m = uAt * 2.0 * PI; vec2 p = q * rot(0.45 + uSeed * 0.9) * z, c = floor(p), f = fract(p) - 0.5;
  float h = hash(c + floor(uSeed * 100.0) * 1.37), d = key(f), px = 2.0 * z / uSize.y, e = 0.004;
  vec2 g = vec2(key(f + vec2(e, 0)) - key(f - vec2(e, 0)), key(f + vec2(0, e)) - key(f - vec2(0, e))) / (2.0 * e);
  float bevel = 1.0 - smoothstep(0.0, 0.16, -d);
  vec2 tip = (vec2(hash(c + 7.1), hash(c + 3.3)) - 0.5) * 0.5 * (0.6 + 0.4 * sin(m + h * 6.0));
  vec3 n = normalize(vec3(g * bevel * 1.8 + tip, 1.0));
  float t = clamp(h * 0.7 + 0.3 * (0.5 + 0.5 * sin(dot(n.xy, vec2(4.0, 3.0)) + h * 5.0)), 0.0, 1.0);
  vec3 k = gloss(tone(t), n, vec3(0, 0, 1), 0.55, 0.55 + 0.45 * smoothstep(0.0, 0.2, -d));
  // The gap is the deep color, darker where a key throws its shadow down and right.
  vec3 gap = lin(uDeep) * (1.0 - 0.7 * smoothstep(0.06, -0.04, key(f - vec2(0.05, -0.06))));
  return mix(gap, k, smoothstep(px, -px, d));
}
// ---- Pixels: a grid of crisp square tiles; a few light up in the kit's colors and fade, more of them toward the edges.
vec3 pixels(vec2 q) {
  float z = 9.0 + floor(uSeed * 10.0), px = z * 2.0 / uSize.y; vec2 p = q * z, c = floor(p), f = fract(p) - 0.5;
  float h = hash(c + floor(uSeed * 100.0) * 2.17), edge = smoothstep(0.2, 1.5, length((c + 0.5) / z * vec2(0.7, 1.0))); // per tile, so a tile lights whole
  // Each tile lights at its own moment, fast up and slow down; the still picture (uAt = 1) keeps a few lit.
  float ph = fract(h * 7.31 + uAt * (0.5 + h)), on = step(0.88 - 0.2 * edge, hash(c + 9.7)), pulse = exp(-ph * 4.0) * on;
  vec3 ground = lin(uDeep), base = mix(ground, lin(uPale), 0.008 + 0.014 * h);
  vec3 lit = tone(hash(c + 3.1)) * (1.2 - 0.35 * (f.y + 0.5)) + lin(uPale) * smoothstep(0.30, 0.42, f.y) * 0.25;
  vec3 col = mix(base, lit, pulse * (0.45 + 0.55 * edge));
  return mix(ground, col, smoothstep(0.43 + px, 0.43 - px, max(abs(f.x), abs(f.y))));
}
vec3 shade(vec2 q) {
  vec3 bg = lin(uLight > 0.5 ? uGround : uDeep);
  if (uLook == 2) return silk(q);
  if (uLook == 3) return glass(q);
  if (uLook == 5) return tiles(q);
  if (uLook == 6) return pixels(q);
  return march(q, bg);
}
void main() {
  vec3 c = vec3(0); float n = float(uAA);
  for (int y = 0; y < uAA; y++) for (int x = 0; x < uAA; x++) { vec2 p = gl_FragCoord.xy + uFrom - 0.5 + (vec2(x, y) + 0.5) / n; vec3 s = shade((2.0 * p - uSize) / uSize.y); c += s / (1.0 + max(max(s.r, s.g), s.b) * 0.22) * 1.16; }
  c = sqrt(clamp(c / (n * n), 0.0, 1.0));
  color = vec4(c + (hash(gl_FragCoord.xy) - 0.5) / 160.0, 1.0);
}`;
const VERT = `#version 300 es
void main() { vec2 v = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(v * 2.0 - 1.0, 0.0, 1.0); }`;

const SIZE = 1600;

/** Opens a scene by its address, square or as the middle of the square that covers [width, height]. In a clip it moves and comes to rest on the still picture. Throws where WebGL 2 is missing. `only`: compiles this one look, the same picture several times sooner on Windows; show() then stays in it. */
export function openShader(src: string, palette: string[], size: number | [number, number] = SIZE, only = false): Scene & { show: (src: string) => void } {
  const canvas = document.createElement("canvas"), [w, h] = typeof size === "number" ? [size, size] : size, side = Math.max(w, h);
  canvas.width = w; canvas.height = h;
  const gl = canvas.getContext("webgl2", { antialias: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error("WebGL 2 is not available");
  const close = () => gl.getExtension("WEBGL_lose_context")?.loseContext();
  try {
    const program = gl.createProgram(), look = only ? parseShader(src)?.look : undefined;
    const frag = look ? FRAG.replace("uniform int uLook, uAA;", `uniform int uAA; const int uLook = ${SHADER_LOOKS.indexOf(look)};`) : FRAG;
    for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("The scene did not compile");
    gl.useProgram(program);
    const at = (name: string) => gl.getUniformLocation(program, name), mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
    const ground = hexToRgb(palette[0]).map((v) => v / 255), accent = palette[1] ? hexToRgb(palette[1]).map((v) => v / 255) : ground;
    const light = luminance(hexToRgb(palette[0])) > 0.4, extra = palette[3] ? hexToRgb(palette[3]).map((v) => v / 255) : mix(accent, [0, 0, 0], 0.5);
    const colors = { uGround: ground, uAccent: accent, uExtra: extra, uPale: mix(accent, [1, 1, 1], 0.82), uDeep: light ? mix(extra, [0, 0, 0], 0.55) : mix(ground, extra, 0.1) };
    for (const [name, v] of Object.entries(colors)) gl.uniform3fv(at(name), v);
    gl.uniform2f(at("uSize"), side, side);
    gl.uniform2f(at("uFrom"), (side - w) / 2, (side - h) / 2);
    gl.uniform1f(at("uLight"), light ? 1 : 0);
    /** Another scene on the same canvas; the next draw shows it. */
    const show = (next: string) => {
      const s = parseShader(next);
      if (!s) throw new Error("No such scene");
      gl.uniform1f(at("uSeed"), s.seed);
      gl.uniform1i(at("uLook"), SHADER_LOOKS.indexOf(s.look));
    };
    show(src);
    gl.viewport(0, 0, w, h);
    gl.enable(gl.SCISSOR_TEST);
    const uAt = at("uAt"), uAA = at("uAA"), strips = Math.max(16, Math.ceil((w * h) / 160_000));
    return {
      canvas, close, show,
      draw(v, fine = v >= 1) {
        gl.uniform1f(uAt, v);
        gl.uniform1i(uAA, fine ? 2 : 1); // a clip is smaller than the canvas, which smooths its edges already
        // In strips, so a slow GPU never holds the screen long enough for the browser to drop it.
        for (let i = 0; i < strips; i++) { const y = Math.floor((h / strips) * i); gl.scissor(0, y, w, Math.ceil(h / strips) + 1); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.flush(); }
      },
    };
  } catch (e) {
    close();
    throw e;
  }
}
