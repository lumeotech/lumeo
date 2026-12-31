import { COLUMNS, CRITICAL, HIGH, INNER, lensOf, LOW, PATHS, pathsOf, ROWS, SWEEP, WEAK } from "@/lib/gravity";

/** What stands behind the hole: a picture (alpha: how far inside the shape a cell is, colors premultiplied) and where it hangs. Lengths here are free; y runs down. */
export type Panel = { pixels: TexImageSource | { w: number; h: number; rgba: Uint8Array }; x: number; y: number; w: number; h: number; /** The length over which the alpha goes from 0 to 1. */ soft: number };
export type Look = { ground: string; line: string; /** The disc, dim to bright. */ disc: [string, string, string] };
export type View = {
  /** The middle of the picture and how much of the scene its height shows. */
  at: [number, number]; tall: number;
  hole: [number, number]; /** GM/c². */ m: number; /** From the hole to the panel, in GM/c². */ far: number;
  /** Space between the lines of the grid, 0 for none, and how strong they are. The origin is in the middle of a cell. */
  grid?: number; lines?: number;
  /** The disc of matter: where it starts and ends in GM/c², how far its axis leans from the eye, how it is rolled. */
  disc?: { from: number; to: number; lean: number; roll: number; show?: number } | null;
};
export type Stage = { panel: (p: Panel) => void; look: (l: Look) => void; size: (w: number, h: number) => void; draw: (v: View, samples?: number) => void; close: (lose?: boolean) => void };

const VERT = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }`;
const f = (v: number) => v.toFixed(7);
const FRAG = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D uLens, uPaths, uPanel;
uniform vec2 uRes, uAt, uHole; uniform vec4 uRect, uDisc; uniform vec3 uGround, uLine, uDim, uBody, uHot;
uniform float uTall, uM, uFar, uSoft, uGrid, uLines, uShow; uniform int uSamples;
out vec4 O;
const float BC = ${f(CRITICAL)}, LOW = ${f(LOW)}, SPAN = ${f(HIGH - LOW)}, PI = 3.14159265;
vec3 light(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
float inside(vec2 s) { vec2 q = (s - uRect.xy) / uRect.zw; return all(lessThan(abs(q - .5), vec2(.5))) ? 1. : 0.; }
vec4 cell(vec2 s, vec2 dx, vec2 dy) { return textureGrad(uPanel, (s - uRect.xy) / uRect.zw, dx / uRect.zw, dy / uRect.zw) * inside(s); }
/* How much of a pixel a line of the grid covers. */
float ruled(vec2 s, vec2 dx, vec2 dy, float gap, float wide) {
  vec2 w = vec2(length(vec2(dx.x, dy.x)), length(vec2(dx.y, dy.y))) + 1e-9, d = abs(fract(s / gap - .5) - .5) * gap, k = clamp((wide * .5 + w * .5 - d) / w, 0., 1.) * min(vec2(1.), wide / w);
  k = mix(k, vec2(wide / gap), smoothstep(.35, 1., w / gap)); return max(k.x, k.y);
}
vec3 behind(vec2 s, vec2 dx, vec2 dy) {
  vec3 c = uGround;
  if (uGrid > 0.) c = mix(c, uLine, uLines * max(.55 * ruled(s + uGrid * .5, dx, dy, uGrid, uGrid * .022), ruled(s + uGrid * 2.5, dx, dy, uGrid * 5., uGrid * .05)));
  vec4 t = cell(s, dx, dy); float gx = cell(s + dx * .5, dx, dy).a - cell(s - dx * .5, dx, dy).a, gy = cell(s + dy * .5, dx, dy).a - cell(s - dy * .5, dx, dy).a;
  /* The edge is as sharp as the pixel, however far the hole has stretched the picture. */
  float a = clamp(.5 + (t.a - .5) / max(1e-3, length(vec2(gx, gy))), 0., 1.); a = mix(a, t.a, smoothstep(1.2, 3., max(length(dx), length(dy)) / uSoft));
  return t.a > .002 ? mix(c, light(t.rgb / t.a), a) : c;
}
/* The disc where the ray meets it for the nth time: what it adds, and how much it hides. */
float away(float b, float swept) {
  float row = b < BC ? min(b / BC * ${f(INNER)}, ${f(INNER - 1)}) : ${f(INNER)} + clamp((log(b / BC - 1.) - LOW) / SPAN, 0., 1.) * ${f(PATHS - INNER - 1)};
  return 1. / max(1e-3, textureLod(uPaths, vec2(swept * ${f((COLUMNS - 1) / COLUMNS / SWEEP)} + ${f(0.5 / COLUMNS)}, (row + .5) / ${f(PATHS)}), 0.).r);
}
vec4 matter(float b, vec2 e, int n, float foot) {
  if (n > 0 && b < BC) return vec4(0.);
  float ci = cos(uDisc.z), si = sin(uDisc.z), swept = atan(ci, -si * e.y) + float(n) * PI, r = away(b, swept);
  if (r < uDisc.x * .8 || r > uDisc.y * 1.2) return vec4(0.);
  float w = clamp(length(vec2(away(b + foot, swept) - r, away(b, swept + ci * si * e.x / (ci * ci + si * si * e.y * e.y) * foot / b) - r)), 1e-3, .8);
  float edge = clamp((r - uDisc.x) / w + .5, 0., 1.) * clamp((uDisc.y - r) / w + .5, 0., 1.); if (edge <= 0.) return vec4(0.);
  /* Matter on a circular orbit: how much brighter it looks as it comes, and dimmer as it goes. */
  float g = sqrt(1. - 3. / r) / (1. + b * si * e.x * inversesqrt(r * r * r)), k = g * g * g * 1.25;
  float q = (r - uDisc.x) / (uDisc.y - uDisc.x), groove = abs(fract(q * 9.) - .5) * 2., wq = w * 18. / (uDisc.y - uDisc.x), cut = mix(clamp((groove - .24) / wq + .5, 0., 1.), .76, smoothstep(.5, 1.5, wq));
  vec3 c = k < 1. ? mix(uDim, uBody, k) : mix(uBody, uHot, clamp((k - 1.) / 1.6, 0., 1.));
  return vec4(c, 1.) * edge * cut * uShow;
}
vec3 look(vec2 px) {
  float foot = uTall / uRes.y; vec2 p = uAt + (vec2(px.x, uRes.y - px.y) - uRes * .5) * foot, d = p - uHole; float r = max(length(d), 1e-6), b = r / uM; vec2 e = d / r; vec3 c = vec3(0.);
  if (b > ${f(WEAK)}) {
    float s = sqrt(uFar * uFar + b * b); c = behind(uHole + e * (r - (s + uFar) * (s + uFar) / (s * b) * uM), vec2(foot, 0.), vec2(0., foot));
  } else if (b > BC) {
    float y = clamp((log(b / BC - 1.) - LOW) / SPAN * ${f(ROWS - 1)}, 0., ${f(ROWS - 1.01)}); int i = int(y); float a0 = texelFetch(uLens, ivec2(i, 0), 0).r, a1 = texelFetch(uLens, ivec2(i + 1, 0), 0).r, a = mix(a0, a1, y - float(i));
    if (cos(a) > .004) {
      float t = tan(a), x = -uFar * t, out1 = -uFar * (1. + t * t) * (a1 - a0) * ${f((ROWS - 1) / (HIGH - LOW))} / (b - BC), side = x / b; vec2 q = vec2(-e.y, e.x);
      c = behind(uHole + e * x * uM, foot * (e * out1 * e.x + q * side * q.x), foot * (e * out1 * e.y + q * side * q.y));
    }
  }
  if (uShow > 0.) { float cr = cos(uDisc.w), sr = sin(uDisc.w); vec2 z = vec2(e.x * cr - e.y * sr, -(e.x * sr + e.y * cr)); for (int n = 2; n >= 0; n--) { vec4 m = matter(b, z, n, foot / uM); c = c * (1. - m.a) + m.rgb; } }
  return c;
}
void main() {
  vec3 c = vec3(0.); for (int i = 0; i < uSamples; i++) c += look(gl_FragCoord.xy + fract(vec2(.754878, .56984) * float(i) + .5) - .5);
  c = clamp(c / float(uSamples), 0., 1.); O = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)), 1.);
}`;
const lin = (hex: string) => [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });

/** The program is waited for, never asked about before it is built: any question would stop the page until then. */
export async function openStage(canvas: HTMLCanvasElement): Promise<Stage> {
  const g = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: true });
  if (!g) throw new Error("This browser cannot draw the hole (it needs WebGL 2).");
  const p = g.createProgram()!, aside = g.getExtension("KHR_parallel_shader_compile"), sharp = g.getExtension("EXT_texture_filter_anisotropic");
  const parts = ([[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, FRAG]] as const).map(([kind, text]) => { const s = g.createShader(kind)!; g.shaderSource(s, text); g.compileShader(s); g.attachShader(p, s); return s; });
  g.linkProgram(p);
  while (aside && !g.isContextLost() && !g.getProgramParameter(p, aside.COMPLETION_STATUS_KHR)) await new Promise((ok) => setTimeout(ok, 16));
  if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p) || parts.map((s) => g.getShaderInfoLog(s)).join("") || "The hole could not be drawn.");
  parts.forEach((s) => g.deleteShader(s)); g.useProgram(p);
  const at = (n: string) => g.getUniformLocation(p, n), three = (n: string, hex: string) => { const v = lin(hex); g.uniform3f(at(n), v[0], v[1], v[2]); }, tex = [0, 1, 2].map((i) => { const t = g.createTexture()!; g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); const near = i ? g.LINEAR : g.NEAREST; for (const [k, v] of [[g.TEXTURE_MIN_FILTER, i > 1 ? g.LINEAR_MIPMAP_LINEAR : near], [g.TEXTURE_MAG_FILTER, near], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); return t; });
  if (sharp) g.texParameteri(g.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, g.getParameter(sharp.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  g.uniform1i(at("uLens"), 0); g.uniform1i(at("uPaths"), 1); g.uniform1i(at("uPanel"), 2);
  let far = 0, paths = false; const table = new Float32Array(ROWS);
  return {
    panel(v) {
      g.activeTexture(g.TEXTURE2);
      if ("rgba" in v.pixels) { g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, v.pixels.w, v.pixels.h, 0, g.RGBA, g.UNSIGNED_BYTE, v.pixels.rgba); }
      else { g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, v.pixels); }
      g.generateMipmap(g.TEXTURE_2D); g.uniform4f(at("uRect"), v.x, v.y, v.w, v.h); g.uniform1f(at("uSoft"), v.soft);
    },
    look(l) { three("uGround", l.ground); three("uLine", l.line); three("uDim", l.disc[0]); three("uBody", l.disc[1]); three("uHot", l.disc[2]); },
    size(w, h) { if (canvas.width === w && canvas.height === h) return; canvas.width = w; canvas.height = h; g.viewport(0, 0, w, h); g.uniform2f(at("uRes"), w, h); },
    draw(v, samples = 4) {
      if (v.far !== far) { far = v.far; g.activeTexture(g.TEXTURE0); g.texImage2D(g.TEXTURE_2D, 0, g.R32F, ROWS, 1, 0, g.RED, g.FLOAT, lensOf(far, table).map((a) => a - Math.PI)); }
      if (v.disc && !paths) { paths = true; g.activeTexture(g.TEXTURE1); g.texImage2D(g.TEXTURE_2D, 0, g.R16F, COLUMNS, PATHS, 0, g.RED, g.FLOAT, pathsOf()); }
      g.uniform2f(at("uAt"), ...v.at); g.uniform1f(at("uTall"), v.tall); g.uniform2f(at("uHole"), ...v.hole); g.uniform1f(at("uM"), v.m); g.uniform1f(at("uFar"), v.far);
      g.uniform1f(at("uGrid"), v.grid ?? 0); g.uniform1f(at("uLines"), v.lines ?? 1); g.uniform1f(at("uShow"), v.disc ? v.disc.show ?? 1 : 0); if (v.disc) g.uniform4f(at("uDisc"), v.disc.from, v.disc.to, v.disc.lean, v.disc.roll);
      g.uniform1i(at("uSamples"), samples); g.drawArrays(g.TRIANGLES, 0, 3); g.flush();
    },
    close(lose) { tex.forEach((t) => g.deleteTexture(t)); g.deleteProgram(p); if (lose) g.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}
