"use client";

import type { Img } from "@/lib/embroider";
import { DRAFT, sheet, type Jelly } from "@/lib/jelly";
import { ACROSS, eyeOf, PLATE, type Table, type View } from "./view";

/**
 * The table the jelly stands on, drawn by following light. A ray from the eye bends into the jelly, loses color with
 * every millimeter, may bounce off the inside, and comes out onto the checks of the plate. The sun's rays are traced the
 * same way, from a fine sheet of them, and where the jelly gathers them the plate gets brighter: that is the pattern of
 * light in its shadow. The shape is the logo's exact outline, bent by the simulated lattice.
 */
export type JellyStage = {
  /** Puts a jelly on the plate; `strength` is how deep its color runs. */
  serve: (j: Jelly, ink: Img, strength?: number) => void;
  set: (t: Table) => void;
  size: (w: number, h: number) => void;
  view: (v: View) => void;
  /** Draws the jelly as it is now, `samples` rays to a pixel. */
  draw: (samples?: number) => void;
  /** Settles when the graphics programs are built, off the page's thread where the browser can. Until then nothing may be drawn. */
  ready: () => Promise<void>;
  /** Settles when what was drawn last is really there to be seen. */
  drawn: () => Promise<void>;
  close: () => void;
};

/**
 * Loops run to a count times uOnce: it is always 1, but the Windows compiler does not know that, so it leaves them as
 * loops instead of writing every round out. With that, and each costly function called from one place only, the program
 * is ready in a quarter of the time.
 */
const SHARED = `#version 300 es
precision highp float; precision highp sampler3D; uniform int uOnce;
uniform sampler2D uField, uInk; uniform sampler3D uMove;
uniform vec3 uFrom, uSpan, uCount, uBoxC, uBoxH, uSun; uniform float uTall, uRound, uSlack;
uniform vec4 uCoin; uniform mat3 uTurn; uniform float uHalf;
const float IOR = 1.38, FAR = 40.;
vec3 shift(vec3 q) { return textureLod(uMove, (clamp((q - uFrom) / uSpan, 0., 1.) * (uCount - 1.) + .5) / uCount, 0.).xyz; }
vec3 back(vec3 p) { vec3 q = p; for (int i = 0; i < 3 * uOnce; i++) q = p - shift(q); return q; }
/* The same, with the corners between the sheet's cells rounded off: a mirror shows every one of them. */
vec3 smoother(vec3 p) {
  vec3 q = p, c = uSpan / (uCount - 1.) * .5, s = vec3(0.);
  for (int i = 0; i < 2 * uOnce; i++) q = p - shift(q);
  for (int i = 0; i < 8 * uOnce; i++) s += shift(q + c * (vec3(i & 1, (i >> 1) & 1, i >> 2) * 2. - 1.));
  return p - s / 8.;
}
float still(vec3 q) {
  vec2 w = vec2(textureLod(uField, q.xz * .8 + .5, 0.).r - (uTall - q.y) * ${DRAFT.toFixed(3)} + uRound, q.y - uTall + uRound);
  return min(max(w.x, w.y), 0.) + length(max(w, 0.)) - uRound;
}
float jelly(vec3 p) {
  vec3 d = abs(p - uBoxC) - uBoxH; float b = length(max(d, 0.));
  return b > .03 ? b : still(back(p)) * uSlack;
}
/* The four corners of a tetrahedron, to feel out a slope with. */
vec3 corner(int i) { return vec3(i == 0 || i == 3 ? 1. : -1., i > 1 ? 1. : -1., i == 1 || i == 3 ? 1. : -1.); }
vec3 skin(vec3 p) {
  vec3 n = vec3(0.);
  for (int i = 0; i < 4 * uOnce; i++) { vec3 e = corner(i); n += e * still(smoother(p + e * .006)); }
  return normalize(n);
}
float stick(vec3 p, float h, float r) { p.y -= clamp(p.y, -h, h); return length(p) - r; }
/* The Lumeo coin: x its distance, y which part (0 body, 1 rays and rim). */
vec2 coin(vec3 p) {
  if (uCoin.w <= 0.) return vec2(FAR, 0.);
  vec3 o = p - uCoin.xyz; float s = uCoin.w / 3.45, far = length(o) - uCoin.w * 1.05;
  if (far > .06) return vec2(far, 0.);
  vec3 q = (o * uTurn) / s; q.z = abs(q.z); float r = length(q.xy), a = atan(q.y, q.x), H = uHalf / s;
  vec2 w = vec2(r - 3.27, q.z - H + .12); float body = min(max(w.x, w.y), 0.) + length(max(w, 0.)) - .04;
  w = vec2(abs(r - 3.07) - .1, q.z - H + .06); body = min(body, min(max(w.x, w.y), 0.) + length(max(w, 0.)) - .06);
  float k = 6.2831853 / 12., b = a - k * round(a / k); vec3 u = vec3(r * sin(b), r * cos(b) - 1.63, q.z - H + .02);
  float ray = stick(u, .56, .235);
  k = 6.2831853 / 72.; b = a - k * round(a / k); u = vec3(r * sin(b), q.z, r * cos(b) - 3.35);
  ray = min(ray, stick(u, H - .22, .125));
  return vec2(min(body, ray) * s * .9, ray < body ? 1. : 0.);
}
/* Along a ray: out in the open to the jelly (1), the coin (2) or as far as it may go (0); or inside, to its skin or its plate, with the color lost on the way. */
int march(vec3 o, vec3 d, bool in_, float far, inout vec3 lost, out float t) {
  t = in_ ? .004 : .002;
  for (int i = 0; i < 110 * uOnce; i++) {
    vec3 p = o + d * t, q = p, b = abs(p - uBoxC) - uBoxH; float j = length(max(b, 0.));
    if (j <= .03) { q = back(p); j = still(q) * uSlack; }
    if (in_) {
      if (j > -.0006 && i > 0) return 1;
      float s = clamp(far - t, 0., max(-j, .0008));
      lost += textureLod(uInk, q.xz * .8 + .5, 0.).rgb * s; t += s;
      if (t >= far) return 0;
    } else {
      float c = coin(p).x;
      if (j < .0007 && p.y > 0.) return 1;
      if (c < .0007) return 2;
      t += max(min(j, c), .0008);
      if (t > far) { t = far; return 0; }
    }
  }
  return in_ ? 1 : 0;
}
float fresnel(float c, float e) { float r = (1. - e) / (1. + e); r *= r; return r + (1. - r) * pow(1. - clamp(c, 0., 1.), 5.); }`;

/** The sun's rays, a sheet of them laid out by where each would land if nothing stood in its way. */
const RAY_FRAG = `
uniform vec3 uSheet; uniform int uRays; layout(location = 0) out vec4 oLand; layout(location = 1) out vec4 oLight; layout(location = 2) out vec4 oThrough;
void main() {
  vec3 first = vec3(-1.); vec2 s = (floor(gl_FragCoord.xy) / float(uRays) * 2. - 1.) * uSheet.z + uSheet.xy;
  float top = uBoxC.y + uBoxH.y + 1.4; vec3 d = uSun, o = vec3(s.x, 0., s.y) - d * (top / -d.y), lost = vec3(0.); float left = 1.;
  bool in_ = false;
  for (int i = 0; i < 8 * uOnce; i++) {
    float t, far = d.y < -.02 ? -o.y / d.y : FAR; int hit = march(o, d, in_, far, lost, t);
    o += d * t;
    if (!in_ && (hit == 2 || far >= FAR && hit == 0)) { left = 0.; break; }
    if (in_ && first.x < 0.) first = lost;
    if (hit == 0 || in_ && o.y < .002) break;
    vec3 n = skin(o) * (in_ ? -1. : 1.), r = refract(d, n, in_ ? IOR : 1. / IOR);
    if (dot(r, r) < .1) { d = reflect(d, n); o += n * .003; } else { left *= 1. - fresnel(-dot(d, n), IOR); d = r; o -= n * .003; in_ = !in_; }
  }
  /* Gelatin lets a part of the light straight on, softly dyed: without it the shadow of a red jelly would be gray. */
  bool dyed = first.x >= 0.; oLand = vec4(o.xz, 0., 1.); oLight = vec4(exp(-lost) * left * (dyed ? .85 : 1.), 1.); oThrough = vec4(dyed ? exp(-first * .8) * .55 : vec3(0.), 1.);
}`;
/** The traced sheet laid on the plate: two triangles between every four rays, where they landed. */
const LIGHT_VERT = `#version 300 es
precision highp float; uniform sampler2D uLand, uRay; uniform vec3 uSheet; uniform int uRays; uniform bool uThrough; out vec2 vWas; out vec3 vLight;
void main() {
  int k = gl_VertexID / 6, c = gl_VertexID % 6; ivec2 at = ivec2(k % uRays, k / uRays) + ivec2(c == 1 || c == 2 || c == 4 ? 1 : 0, c == 2 || c == 4 || c == 5 ? 1 : 0);
  vWas = (vec2(at) / float(uRays) * 2. - 1.) * uSheet.z + uSheet.xy; vLight = texelFetch(uRay, at, 0).rgb;
  gl_Position = vec4(((uThrough ? vWas : texelFetch(uLand, at, 0).xy) - uSheet.xy) / uSheet.z, 0., 1.);
}`;
const LIGHT_FRAG = `#version 300 es
precision highp float; in vec2 vWas; in vec3 vLight; out vec4 O; uniform float uTexel;
void main() { vec2 a = dFdx(vWas), b = dFdy(vWas); O = vec4(vLight * min(abs(a.x * b.y - a.y * b.x) / (uTexel * uTexel), 30.), 1.); }`;

const EYE_VERT = `#version 300 es
void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 0., 1.); }`;
const EYE_FRAG = `
uniform sampler2D uLight; uniform vec3 uSheet; uniform float uShare, uPlate, uCheck; uniform vec2 uSize, uJitter, uSlide; uniform float uLens;
uniform vec3 uEye; uniform mat3 uLook; uniform vec3 uCloth, uOne, uTwo, uRim, uGlass; out vec4 O;
const float LOW = -.075;
float box(vec2 p, vec2 h) { vec2 d = abs(p) - h; return step(max(d.x, d.y), 0.); }
/* A window of the room, its glass h wide and high on each side of the middle, with two bars and a dark frame. */
vec3 window(vec3 c, vec3 p, vec3 d, vec3 at, vec3 n, vec2 h, float bright) {
  float t = dot(at - p, n) / dot(d, n); if (t <= 0.) return c;
  vec3 r = p + d * t - at, u = normalize(cross(vec3(0., 1., 0.), n)); vec2 q = vec2(dot(r, u), dot(r, cross(n, u)));
  if (box(q, h + .09) > 0.) c = vec3(.1);
  return box(q, h) > 0. && abs(q.x) > .035 && abs(q.y) > .035 ? vec3(bright) : c;
}
/* The room above the table: the colored wall, the ceiling, and two windows, one to run along the edges and one to lie on top. */
vec3 room(vec3 p, vec3 d) {
  vec3 c = mix(uCloth * .5, vec3(.42), smoothstep(.27, .30, d.y));
  c = window(c, p, d, vec3(-1.75, 2.35, -1.9), normalize(vec3(.55, -.75, .62)), vec2(.76, .94), 20.);
  return window(c, p, d, uGlass, normalize(vec3(.12, -.72, .68)), vec2(.36, .46), 17.);
}
float lip(vec3 p) { return length(vec2(length(p.xz) - uPlate, p.y + .006)) - .032; }
vec3 lamp(vec3 p) {
  vec2 q = p.xz - uSun.xz * (p.y / uSun.y);
  if (p.y < -.03 && length(q) < uPlate + .02) return vec3(0.);
  q = (q - uSheet.xy) / uSheet.z; return max(abs(q.x), abs(q.y)) > .995 ? vec3(1.) : min(textureLod(uLight, q * .5 + .5, 0.).rgb, p.y < -.03 ? 1. : 30.);

}
/* What a ray sees that has left the jelly behind: the room, or the plate, its raised lip and the cloth in the sun. "under": it stands on the plate, inside the jelly. */
vec3 scene(vec3 o, vec3 d, bool under) {
  vec3 seen = vec3(0.); float kept = 1.;
  if (under || d.y < -.001) {
    vec3 p = under ? o : o - d * (o.y / d.y), c = uOne; float r = length(p.xz), shade = 1., gain = 1.;
    kept = 0.;
    if (!under && r < uPlate + .05) {
      float t = -o.y / d.y, s = max(0., t - .12);
      for (int i = 0; i < 40 * uOnce; i++) {
        float l = lip(o + d * s);
        if (l < .0005) {
          p = o + d * s; vec3 n = normalize(vec3(p.xz / length(p.xz) * (length(p.xz) - uPlate), p.y + .006).xzy);
          gain = .35 + .65 * max(0., -dot(n, uSun) * 1.3); kept = fresnel(-dot(d, n), 1.5); d = reflect(d, n); break;
        }
        s += l; if (s > t + .12) break;
      }
    }
    if (kept > 0.) { if (d.y <= 0.) { seen = uCloth * kept; kept = 0.; } }
    else if (r < uPlate) {
      vec2 k = floor(p.xz / uCheck + .5 * step(.5, fract(uPlate / uCheck)));
      c = mod(k.x + k.y, 2.) < .5 ? uOne : uTwo;
      if (r > uPlate - .112) c = uOne; if (abs(r - uPlate + .105) < .014) c = uRim;
      if (!under) shade = mix(.55, 1., clamp(jelly(p + vec3(0., .02, 0.)) / .09, 0., 1.));
    } else { p = o + d * ((LOW - o.y) / d.y); c = uCloth; shade = mix(.45, 1., clamp((length(p.xz) - uPlate) / .12, 0., 1.)); }
    /* The sun that reaches it, and the light of the room, less of it close under things. */
    seen += c * (lamp(p) * .84 + vec3(.25, .26, .285) * shade) * gain; o = p;
  }
  return kept > 0. ? seen + kept * min(room(o, d), under || kept < 1. ? 8. : 99.) : seen;
}
const vec3 SUNSET[4] = vec3[4](vec3(1., .468, .02), vec3(1., .147, .036), vec3(.745, .034, .262), vec3(.198, .05, .775));
vec3 look(vec3 o, vec3 d) {
  /* Three rays go on from the jelly to the scene: the shine of the first two faces they meet, and the one that comes out at last. */
  vec3 sum = vec3(0.), left = vec3(1.), oa = o, da = d, wa = vec3(0.), ob = o, db = d, wb = vec3(0.), oc = o, dc = d, wc = vec3(0.), sun = vec3(0.);
  bool in_ = false, dark = false, under = false; float cap = 99.;
  for (int i = 0; i < 10 * uOnce; i++) {
    float t; vec3 lost = vec3(0.);
    int hit = march(o, d, in_, dark ? 1.5 : in_ ? (d.y < 0. ? -o.y / d.y : FAR) : d.y < 0. ? -o.y / d.y : 9., lost, t);
    if (dark) { if (hit == 0) sum += sun; break; }
    if (!in_ && hit == 0) { oc = o; dc = d; wc = left; break; }
    o += d * t;
    if (hit == 2) {
      vec3 n = vec3(0.); float part = 0.;
      for (int k = 0; k < 5 * uOnce; k++) { vec3 e = k > 3 ? vec3(0.) : corner(k); vec2 c = coin(o + e * .0006); n += e * c.x; if (k > 3) part = c.y; }
      n = normalize(n); vec3 q = (o - uCoin.xyz) * uTurn, r = reflect(d, n);
      float k = clamp(q.x * sign(q.z) / uCoin.w * 1.2 * .5 + .5, 0., .999) * 3.; int j = int(k);
      vec3 c = part > .5 ? mix(SUNSET[j], SUNSET[j + 1], fract(k)) : vec3(.013, .010, .009), w = left * fresnel(-dot(d, n), 1.5) * (part > .5 ? .7 : 1.1);
      sum += left * c * (.42 + .2 * n.y); sun = left * c * max(0., -dot(n, uSun)) * .95;
      if (r.y > 0.) { oc = o; dc = r; wc = w; cap = 6.; } else sum += w * mix(uCloth, uOne, .4) * .7;
      /* Two slanted lamps over the camera, there only to run across the polished face. */
      if (r.z > 0.) { vec3 h = o + r * ((2.6 - o.z + uCoin.z) / r.z) - uCoin.xyz; float s = h.x + .35 * (h.y - 1.8); if (abs(h.y - 1.8) < 1.1 && (abs(s + .13) < .1 || abs(s - .06) < .035 || abs(s + 1.1) < .16)) sum += w * 4.2; }
      /* One more round, towards the sun. */
      dark = true; o += n * .006; d = -uSun; continue;
    }
    if (in_) {
      /* A little of the sun stays in the gelatin and gives it body: its own color, never white. */
      sum += left * (1. - exp(-max(t, 0.) * 1.1)) * exp(-lost / max(t, .004) * .3)
 * .26; left *= exp(-lost);
      if (o.y < .002) { oc = vec3(o.x, 0., o.z); wc = left; under = true; break; }
    }
    vec3 n = skin(o) * (in_ ? -1. : 1.); float e = in_ ? .01 : .02;
    if (dot(n, d) > -e) n = normalize(n - d * (dot(n, d) + e));
    vec3 r = refract(d, n, in_ ? IOR : 1. / IOR); float f = fresnel(-dot(d, n), IOR);
    if (dot(r, r) < .1) { d = reflect(d, n); o += n * .003; continue; }
    if (!in_) { vec3 g = reflect(d, n), at = o + n * .004; if (wa.x + wa.y + wa.z <= 0.) { oa = at; da = g; wa = left * f; } else { ob = at; db = g; wb = left * f; } }
    left *= 1. - f; d = r; o -= n * .003; in_ = !in_;
  }
  for (int i = 0; i < 3 * uOnce; i++) {
    vec3 w = i == 0 ? wa : i == 1 ? wb : wc;
    if (w.x + w.y + w.z > .0005) sum += w * min(scene(i == 0 ? oa : i == 1 ? ob : oc, i == 0 ? da : i == 1 ? db : dc, i == 2 && under), i == 2 ? cap : 99.);
  }
  return sum;
}
void main() {
  vec2 s = ((gl_FragCoord.xy + uJitter) / uSize - .5) * 2. - uSlide; s.x *= uSize.x / uSize.y;
  vec3 c = look(uEye, uLook * normalize(vec3(s * uLens, -1.)));
  O = vec4(min(c, vec3(9.)) * uShare, uShare);
}`;
/** The sheet of light, its hairline gaps between two rays closed and its steps smoothed over the width of one: the sun is a disc, so no shadow is sharper than that. */
const TIDY = `#version 300 es
precision highp float; uniform sampler2D uRaw; uniform float uCell; out vec4 O;
vec3 at(vec2 p) { return texelFetch(uRaw, clamp(ivec2(p), ivec2(0), textureSize(uRaw, 0) - 1), 0).rgb; }
void main() {
  vec3 s = vec3(0.); float r = uCell * 1.6 + 1.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 p = gl_FragCoord.xy + vec2(i, j) * uCell * .8;
    vec3 c = max(at(p), max(min(at(p + vec2(r, 0.)), at(p - vec2(r, 0.))), min(at(p + vec2(0., r)), at(p - vec2(0., r)))));
    s += c * (i == 0 ? 2. : 1.) * (j == 0 ? 2. : 1.) / 16.;
  }
  O = vec4(s, 1.);
}`;
/** Bright light rolls off to white, colors stay full. */
const LAST = `#version 300 es
precision highp float; uniform sampler2D uSum; out vec4 O;
void main() { vec3 c = texelFetch(uSum, ivec2(gl_FragCoord.xy), 0).rgb; c = mix(c, 1. - exp(-(c - .7) / .3) * .3, step(.7, c)); O = vec4(mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)), 1.); }`;

const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), rgb = (hex: string) => [1, 3, 5].map((i) => linear(parseInt(hex.slice(i, i + 2), 16) / 255));

/** What the gelatin takes out of the light at every point of the logo, run out past its outline so an edge never shows an empty one. */
function dyeOf({ w, h, rgba }: Img, strength: number): Float32Array {
  const n = 256, long = Math.max(w, h), k = long / (n * 0.8), out: Float32Array = new Float32Array(n * n * 4);
  let edge: number[] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = Math.floor((x + 0.5 - n / 2) * k + w / 2), v = Math.floor((y + 0.5 - n / 2) * k + h / 2), o = (v * w + u) * 4;
    if (u < 0 || v < 0 || u >= w || v >= h || rgba[o + 3] < 128) continue;
    const c = [0, 1, 2].map((i) => linear(rgba[o + i] / 255)), top = Math.max(...c), dark = 1 - Math.min(1, top / 0.5), i = (y * n + x) * 4;
    // Dark logos stay see-through: a color is taken as its hue, and black as smoke.
    for (let a = 0; a < 3; a++) out[i + a] = (-Math.log(Math.min(0.97, Math.max(0.012, ((c[a] + dark * 0.06) / (top + dark * 0.06)) * 0.97))) + dark * 1.5) * strength;
    out[i + 3] = 1; edge.push(i / 4);
  }
  for (let r = 0; r < 60 && edge.length; r++) { const more: number[] = []; for (const i of edge) for (const j of [i - 1, i + 1, i - n, i + n]) if (j >= 0 && j < n * n && !out[j * 4 + 3]) { out.copyWithin(j * 4, i * 4, i * 4 + 4); more.push(j); } edge = more; }
  return out;
}

/** `rays`: how many of the sun's rays cross the light sheet each way. `fine`: how much finer than the lattice the bend is worked out. */
export function openStage(canvas: HTMLCanvasElement, rays = 512, sheetSize = 1024, fine = 4): JellyStage {
  const g = canvas.getContext("webgl2", { preserveDrawingBuffer: true, antialias: false, alpha: false, powerPreference: "high-performance" });
  if (!g || !g.getExtension("EXT_color_buffer_float")) throw new Error("This browser cannot draw the jelly.");
  // Asking a program anything before it is done would hold up the whole page, so all five are only started here and looked at in ready().
  const side = g.getExtension("KHR_parallel_shader_compile"), built: WebGLProgram[] = [], until = (done: () => boolean) => new Promise<void>((ok) => { const look = () => { if (g.isContextLost() || done()) ok(); else setTimeout(look, 25); }; look(); });
  const program = (vert: string, frag: string) => {
    const p = g.createProgram()!;
    for (const [kind, text] of [[g.VERTEX_SHADER, vert], [g.FRAGMENT_SHADER, frag]] as const) { const s = g.createShader(kind)!; g.shaderSource(s, text); g.compileShader(s); g.attachShader(p, s); }
    g.linkProgram(p); built.push(p);
    const seen = new Map<string, WebGLUniformLocation | null>();
    return { p, at: (name: string) => { if (!seen.has(name)) seen.set(name, g.getUniformLocation(p, name)); return seen.get(name)!; } };
  };
  const trace = program(EYE_VERT, SHARED + RAY_FRAG), light = program(LIGHT_VERT, LIGHT_FRAG), eye = program(EYE_VERT, SHARED + EYE_FRAG), tidy = program(EYE_VERT, TIDY), last = program(EYE_VERT, LAST);
  const texture = (unit: number, kind: number, smooth = true) => { const t = g.createTexture(); g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(kind, t); for (const p of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(kind, p, smooth ? g.LINEAR : g.NEAREST); for (const p of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T, g.TEXTURE_WRAP_R]) g.texParameteri(kind, p, g.CLAMP_TO_EDGE); return t; };
  const field = texture(0, g.TEXTURE_2D), ink = texture(1, g.TEXTURE_2D), move = texture(2, g.TEXTURE_3D), lit = texture(3, g.TEXTURE_2D), sum = texture(4, g.TEXTURE_2D, false), raw = texture(5, g.TEXTURE_2D, false), toLight = g.createFramebuffer(), toRaw = g.createFramebuffer(), toSum = g.createFramebuffer();
  for (const [unit, tex, into] of [[3, lit, toLight], [5, raw, toRaw]] as const) { g.activeTexture(g.TEXTURE0 + unit); g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA16F, sheetSize, sheetSize); g.bindFramebuffer(g.FRAMEBUFFER, into); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, tex, 0); }
  const toRays = g.createFramebuffer(), slots = [g.COLOR_ATTACHMENT0, g.COLOR_ATTACHMENT1, g.COLOR_ATTACHMENT2];
  const traced = slots.map((slot, i) => { const t = texture(6 + i, g.TEXTURE_2D, false); g.texStorage2D(g.TEXTURE_2D, 1, i ? g.RGBA16F : g.RGBA32F, rays + 1, rays + 1); g.bindFramebuffer(g.FRAMEBUFFER, toRays); g.framebufferTexture2D(g.FRAMEBUFFER, slot, g.TEXTURE_2D, t, 0); return t; });
  g.drawBuffers(slots);
  const show = (on: boolean) => traced.forEach((t, i) => { g.activeTexture(g.TEXTURE6 + i); g.bindTexture(g.TEXTURE_2D, on ? t : null); });
  g.blendFunc(g.ONE, g.ONE);

  const SUN = [0.6, -0.66, 0.45].map((v) => v / Math.hypot(0.6, 0.66, 0.45));
  let jelly: Jelly | null = null, table: Table = { cloth: "#12B5A6", checks: ["#FFFFFF", "#FFD23F"], rim: "#FFFFFF" }, now: View = {}, W = 1, H = 1, bent: Float32Array | undefined;

  /** The room it takes up now: every lattice point that has jelly near it. */
  const bounds = ({ mould, h, from, pos, rest }: Jelly) => {
    const pad = 0.05, lo = [9, 9, 9], hi = [-9, -9, -9], X = -from[0] - 2.5 * h, Z = -from[2] - 2.5 * h; let slack = 0;
    for (let i = 0; i < pos.length; i += 3) { if (rest[i + 1] > mould.tall + 1e-6 || Math.abs(rest[i]) > X || Math.abs(rest[i + 2]) > Z) continue; for (let a = 0; a < 3; a++) { const v = pos[i + a]; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; slack = Math.max(slack, Math.abs(v - rest[i + a])); } }
    return { lo: lo.map((v) => v - pad), hi: hi.map((v) => v + pad), slack };
  };
  /** The jelly as it is now, for either program. */
  const body = (at: (n: string) => WebGLUniformLocation, j: Jelly, count: number[], { lo, hi, slack }: ReturnType<typeof bounds>) => {
    const { mould, size, h, from, disc } = j;
    [["uField", 0], ["uInk", 1], ["uMove", 2]].forEach(([n, u]) => g.uniform1i(at(n as string), u as number));
    g.uniform3fv(at("uFrom"), from); g.uniform3f(at("uSpan"), (size[0] - 1) * h, (size[1] - 1) * h, (size[2] - 1) * h); g.uniform3fv(at("uCount"), count);
    g.uniform3fv(at("uBoxC"), lo.map((v, a) => (v + hi[a]) / 2)); g.uniform3fv(at("uBoxH"), lo.map((v, a) => (hi[a] - v) / 2)); g.uniform3fv(at("uSun"), SUN);
    // The more it is bent, the shorter the steps through it have to be.
    g.uniform1i(at("uOnce"), 1); g.uniform1f(at("uTall"), mould.tall); g.uniform1f(at("uRound"), mould.round); g.uniform1f(at("uSlack"), 0.93 - Math.min(0.45, slack * 2.2));
    g.uniform4f(at("uCoin"), disc?.at[0] ?? 0, disc?.at[1] ?? 0, disc?.at[2] ?? 0, disc?.r ?? 0); g.uniformMatrix3fv(at("uTurn"), false, disc?.turn ?? [1, 0, 0, 0, 1, 0, 0, 0, 1]); g.uniform1f(at("uHalf"), disc?.half ?? 0);
  };

  return {
    serve(j, img, strength = 3.4) {
      jelly = j; bent = undefined;
      g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, field); g.texImage2D(g.TEXTURE_2D, 0, g.R16F, j.mould.n, j.mould.n, 0, g.RED, g.FLOAT, j.mould.field);
      g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, ink); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, 256, 256, 0, g.RGBA, g.FLOAT, dyeOf(img, strength));
    },
    set(t) { table = t; },
    size(w, h) {
      W = canvas.width = w; H = canvas.height = h;
      g.activeTexture(g.TEXTURE4); g.bindTexture(g.TEXTURE_2D, sum); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, w, h, 0, g.RGBA, g.HALF_FLOAT, null);
      g.bindFramebuffer(g.FRAMEBUFFER, toSum); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, sum, 0);
    },
    view(v) { now = v; },
    draw(samples = 1) {
      if (!jelly) return;
      const { size, data } = sheet(jelly, bent, fine); bent = data;
      g.activeTexture(g.TEXTURE2); g.bindTexture(g.TEXTURE_3D, move); g.texImage3D(g.TEXTURE_3D, 0, g.RGBA16F, ...size, 0, g.RGBA, g.FLOAT, data);

      const box = bounds(jelly), { left = 0, up = 0, glass = [-0.62, 2.6, -2.2], sheet: part = [0.1, 0.1, 1.4] } = now;
      // Every ray once, into a picture of where it lands and with what color.
      show(false); g.bindFramebuffer(g.FRAMEBUFFER, toRays); g.viewport(0, 0, rays + 1, rays + 1); g.useProgram(trace.p);
      body(trace.at, jelly, size, box); g.uniform3fv(trace.at("uSheet"), part); g.uniform1i(trace.at("uRays"), rays); g.drawArrays(g.TRIANGLES, 0, 3); g.flush();

      show(true); g.activeTexture(g.TEXTURE5); g.bindTexture(g.TEXTURE_2D, null);
      g.bindFramebuffer(g.FRAMEBUFFER, toRaw); g.viewport(0, 0, sheetSize, sheetSize); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.enable(g.BLEND); g.useProgram(light.p);
      g.uniform3fv(light.at("uSheet"), part); g.uniform1i(light.at("uRays"), rays); g.uniform1f(light.at("uTexel"), (2 * part[2]) / sheetSize); g.uniform1i(light.at("uLand"), 6);
      for (const through of [0, 1]) { g.uniform1i(light.at("uThrough"), through); g.uniform1i(light.at("uRay"), 7 + through); g.drawArrays(g.TRIANGLES, 0, rays * rays * 6); }
      g.disable(g.BLEND); g.activeTexture(g.TEXTURE5); g.bindTexture(g.TEXTURE_2D, raw); g.activeTexture(g.TEXTURE3); g.bindTexture(g.TEXTURE_2D, null);
      g.bindFramebuffer(g.FRAMEBUFFER, toLight); g.useProgram(tidy.p); g.uniform1i(tidy.at("uRaw"), 5); g.uniform1f(tidy.at("uCell"), sheetSize / rays); g.drawArrays(g.TRIANGLES, 0, 3);
      g.bindTexture(g.TEXTURE_2D, lit); g.enable(g.BLEND);
      const { eye: from, look, tan } = eyeOf(now, W / H), plate = table.plate ?? PLATE;
      g.activeTexture(g.TEXTURE4); g.bindTexture(g.TEXTURE_2D, null);
      g.bindFramebuffer(g.FRAMEBUFFER, toSum); g.viewport(0, 0, W, H); g.clear(g.COLOR_BUFFER_BIT); g.useProgram(eye.p);
      body(eye.at, jelly, size, box); g.uniform1i(eye.at("uLight"), 3); g.uniform3fv(eye.at("uSheet"), part); g.uniform1f(eye.at("uShare"), 1 / samples); g.uniform1f(eye.at("uPlate"), plate); g.uniform1f(eye.at("uCheck"), (2 * plate) / (table.across ?? ACROSS)); g.uniform1f(eye.at("uLens"), tan);
      g.uniform2f(eye.at("uSize"), W, H); g.uniform2f(eye.at("uSlide"), (left * 2 * H) / W, up * 2);
      g.uniform3fv(eye.at("uEye"), from); g.uniformMatrix3fv(eye.at("uLook"), false, look);
      g.uniform3fv(eye.at("uGlass"), glass);
      for (const [n, c] of [["uCloth", table.cloth], ["uOne", table.checks[0]], ["uTwo", table.checks[1]], ["uRim", table.rim]]) g.uniform3fv(eye.at(n), rgb(c));
      for (let i = 0; i < samples; i++) { g.uniform2f(eye.at("uJitter"), ((i * 0.754878 + 0.5) % 1) - 0.5, ((i * 0.56984 + 0.5) % 1) - 0.5); g.drawArrays(g.TRIANGLES, 0, 3); g.flush(); }

      g.disable(g.BLEND); g.bindFramebuffer(g.FRAMEBUFFER, null); g.useProgram(last.p); g.bindTexture(g.TEXTURE_2D, sum); g.uniform1i(last.at("uSum"), 4); g.drawArrays(g.TRIANGLES, 0, 3); g.flush();
    },
    async ready() {
      if (side) await until(() => built.every((p) => g.getProgramParameter(p, side.COMPLETION_STATUS_KHR)));
      for (const p of built) if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getAttachedShaders(p)?.map((s) => g.getShaderInfoLog(s)).join("\n") || g.getProgramInfoLog(p) || "link");
      g.bindFramebuffer(g.FRAMEBUFFER, toRays);
      if (g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE) throw new Error("This browser cannot draw the jelly.");
    },
    async drawn() { const f = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0)!; g.flush(); await until(() => g.getSyncParameter(f, g.SYNC_STATUS) === g.SIGNALED); g.deleteSync(f); },
    close() { g.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}
