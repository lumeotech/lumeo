import { SINK, type Latte } from "@/lib/latte";
import { hexToRgb } from "@/lib/color";

/**
 * The picture of /latte: cups on a table under one low morning sun, drawn by marching rays through a cup, a saucer and
 * a handle that are formulas, so every edge is sharp at any size. What lies on the coffee comes from lib/latte: a first
 * pass reads its flow map into a fine sheet, the second lights it. Lengths are in the cup: its lip is about 1 from its
 * middle, the table is at height 0. Each frame is a mean of passes with the pixels shaken, in linear light.
 */
export const LIQUID = { r: 0.9, y: 0.9 };
const FACE = 2048;
const VERT = `#version 300 es
void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 0., 1.); }`;

/** The coffee's surface from above: how far inside the milk (now, and the old one going under), the crema, and how far the threads of milk are drawn out: past what the eye can part, they are one color. */
const FLOW = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D uNow, uOld, uLogo; uniform float uSunk, uSide; out vec4 O;
vec4 cubic(sampler2D t, vec2 u) {
  vec2 n = vec2(textureSize(t, 0)), p = clamp((u * .5 + .5) * n - .5, vec2(1.), n - 2.001), f = fract(p); ivec2 i = ivec2(p); vec4 s = vec4(0.);
  vec4 a = vec4(((-.5 * f.x + 1.) * f.x - .5) * f.x, (1.5 * f.x - 2.5) * f.x * f.x + 1., ((-1.5 * f.x + 2.) * f.x + .5) * f.x, (.5 * f.x - .5) * f.x * f.x);
  vec4 b = vec4(((-.5 * f.y + 1.) * f.y - .5) * f.y, (1.5 * f.y - 2.5) * f.y * f.y + 1., ((-1.5 * f.y + 2.) * f.y + .5) * f.y, (.5 * f.y - .5) * f.y * f.y);
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) s += texelFetch(t, i + ivec2(x, y) - 1, 0) * a[x] * b[y];
  return s;
}
/** The nearer of two edges, with the corner between them filled as a drop would. */
float meet(float a, float b) { float k = .012, h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
vec3 at(vec2 u, out vec2 q) {
  q = cubic(uNow, u).gb; float now = meet(cubic(uNow, q).r, -cubic(uLogo, q).r), old = -1.;
  if (uSunk >= 0.) { vec2 o = cubic(uOld, u).gb; old = cubic(uOld, o).r - uSunk; }
  // What has been stirred keeps off the wall, where the crema clings.
  float far = length(q - u) > .002 ? length(u) : 0.; if (far > 0.) now = min(now, .9 - far);
  float a = atan(q.y, q.x); return vec3(now, old, max(length(q), far) + .007 * sin(a * 3. + 1.) + .005 * sin(a * 7. + 4.));
}
void main() {
  vec2 u = gl_FragCoord.xy / uSide * 2. - 1.; float e = 2. / uSide; vec2 q, qx, qy; vec3 c = at(u, q), x = at(u + vec2(e, 0.), qx), y = at(u + vec2(0., e), qy);
  // A swirl squeezes the map: divided by its slope the depth is a length on the coffee again.
  vec2 g = vec2(length(vec2(x.r - c.r, y.r - c.r)), length(vec2(x.g - c.g, y.g - c.g))) / e;
  O = vec4(clamp(c.rg / max(g, vec2(.35)), -.25, .25), c.b, smoothstep(7., 19., max(length(qx - q), length(qy - q)) / e));
}`;

/**
 * `film`: with the paper stencil, the cocoa, the coin and the words on saucers, which only the film shows. Windows turns
 * every call into a copy of the function, so the room is marched, turned and lit in one place each: it compiles in a
 * second or two instead of most of a minute.
 */
const scene = (cups: number, film: boolean) => `#version 300 es
#define CUPS ${cups}
${film ? "#define FILM" : ""}
precision highp float; precision highp sampler2DArray;
uniform sampler2DArray uSheet, uFace; uniform sampler2D uTable, uCard;
uniform vec3 uEye, uRight, uUp, uFwd, uSun, uWinDir; uniform vec2 uRes, uJit, uTableSpan; uniform float uZoom, uShare, uWinSize, uTime;
uniform vec4 uCup[CUPS]; uniform vec3 uGlaze[CUPS], uInner[CUPS], uDark[CUPS], uCrema[CUPS]; uniform vec4 uSpout[CUPS]; uniform float uPouring; uniform float uPlates; uniform vec3 uFrom;
uniform vec4 uCardAt; uniform float uCardOn, uCocoa, uLocal; uniform vec4 uCoin; out vec4 O;
const float LR = ${LIQUID.r}, LY = ${LIQUID.y};

float curve(vec2 p, vec2 A, vec2 B, vec2 C) {
  vec2 a = B - A, b = A - 2. * B + C, c = a * 2., d = A - p; float kk = 1. / dot(b, b), kx = kk * dot(a, b), ky = kk * (2. * dot(a, a) + dot(d, b)) / 3., kz = kk * dot(d, a), pp = ky - kx * kx, q = kx * (2. * kx * kx - 3. * ky) + kz, h = q * q + 4. * pp * pp * pp;
  if (h >= 0.) { h = sqrt(h); vec2 x = (vec2(h, -h) - q) / 2., uv = sign(x) * pow(abs(x), vec2(1. / 3.)); float t = clamp(uv.x + uv.y - kx, 0., 1.); vec2 r = d + (c + b * t) * t; return length(r); }
  float z = sqrt(-pp), v = acos(q / (pp * z * 2.)) / 3., m = cos(v), n = sin(v) * 1.732050808; vec2 t = clamp(vec2(m + m, -n - m) * z - kx, 0., 1.), r = d + (c + b * t.x) * t.x, s = d + (c + b * t.y) * t.y;
  return sqrt(min(dot(r, r), dot(s, s)));
}
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
#if CUPS > 1
int nearest(vec2 p) { int b = 0; float m = 1e9; for (int i = 0; i < CUPS; i++) { float d = length(p - uCup[i].xy); if (d < m) { m = d; b = i; } } return b; }
#else
#define nearest(p) 0
#endif
vec2 turn(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x + s * p.y, c * p.y - s * p.x); }
/** Distance to the crockery and what it is: 1 saucer, 2 cup, 3 what is in it. */
vec2 map(vec3 w) {
  int i = nearest(w.xz); vec3 p = vec3(turn(w.xz - uCup[i].xy, uCup[i].z), w.y - uCup[i].w).xzy; float r = length(p.xz);
  float saucer = min(curve(vec2(r, p.y), vec2(0., .06), vec2(1.35, .02), vec2(1.86, .21)) - .034, max(abs(length(vec2(r, p.y)) - .66) - .05, p.y - .1));
  float cup = curve(vec2(r, p.y), vec2(.52, .13), vec2(1.02, .2), vec2(.965, 1.02)) - .052; cup = min(cup, max(abs(r - .5) - .04, abs(p.y - .11) - .05));
  vec3 h = p - vec3(1.12, .6, 0.); h.y *= 1.05; vec2 ring = vec2(length(h.xy * vec2(.92, 1.)) - .29, h.z); float grip = (length(ring * vec2(1., .62)) - .058); if (r < .95) grip = max(grip, .955 - r);
  cup = smin(cup, grip, .07);
  float liquid = max(max(r - .93, p.y - LY), .72 - p.y); if (uPlates < .5) saucer = 1e3; vec2 o = vec2(saucer, 1.); if (cup < o.x) o = vec2(cup, 2.); if (liquid < o.x) o = vec2(liquid, 3.);
  return o;
}
/** The jug's stream: from the coffee up and out of the picture. */
float stream(vec3 p, int i, out float along) {
  vec3 A = vec3(uCup[i].x + uSpout[i].x * LR, LY - .03, uCup[i].y + uSpout[i].y * LR), B = A + vec3(uFrom.x * .06, uFrom.y * .82, uFrom.z * .06), C = A + uFrom; float m = 1e9; vec3 last = A; along = 0.;
  // Far from it, how far its box is will do: most points never walk along the curve.
  vec3 z = p - A; float off = length(z - uFrom * clamp(dot(z, uFrom) / dot(uFrom, uFrom), 0., 1.)) - length(A - 2. * B + C) * .25 - .12; if (off > .12) return off;
  for (int k = 1; k <= 20; k++) { float t = float(k) / 20.; vec3 q = mix(mix(A, B, t), mix(B, C, t), t), a = p - last, b = q - last; float h = clamp(dot(a, b) / dot(b, b), 0., 1.), d = length(a - b * h); if (d < m) { m = d; along = (float(k - 1) + h) / 20.; } last = q; }
  float y = p.y - LY; return m - (.034 + .05 * along * along + .006 * sin(along * 26. - uTime * 22.) + .026 * exp(-max(y, 0.) * 15.)) * uSpout[i].z;
}
float pours(vec3 p) { float m = 1e9, a; for (int i = 0; i < CUPS; i++) if (uSpout[i].z > 0.) m = min(m, stream(p, i, a)); return m; }
/** The way a surface faces, of the crockery or of the stream. */
vec3 normalAt(vec3 p, bool white) { vec3 n = vec3(0.); for (int k = 0; k < 4; k++) { vec3 e = vec3(k == 0 || k == 3 ? 1. : -1., k == 2 || k == 3 ? 1. : -1., k == 1 || k == 3 ? 1. : -1.); float d; if (white) d = pours(p + e * .0015); else d = map(p + e * .0012).x; n += e * d; } return normalize(n); }

#ifdef FILM
/** The paper stencil: a flat sheet whose cut parts let light and cocoa through. */
bool card(vec3 o, vec3 d, float y, out float t, out vec4 c) {
  t = (y - o.y) / d.y; c = vec4(0.); if (uCardOn < .5 || t < 1e-3) return false;
  vec2 u = turn((o + d * t).xz - uCardAt.xz, uCardAt.w) / 1.6 * .5 + .5; if (any(lessThan(u, vec2(0.))) || any(greaterThan(u, vec2(1.)))) return false;
  c = textureLod(uCard, u, 0.); return c.a > .5;
}
#endif
float lit(vec3 p) {
  float t = .012;
#ifdef FILM
  float ct; vec4 cc; if (card(p, uSun, uCardAt.y, ct, cc)) return 0.;
#endif
  for (int k = 0; k < 44; k++) {
    vec3 q = p + uSun * t; if (q.y > 1.12 && uPouring <= 0. || q.y > 3.) break;
    float d = map(q).x; if (uPouring > 0.) d = min(d, pours(q));
#ifdef FILM
    if (uCoin.w > 0.) { vec3 e = q - uCoin.xyz; d = min(d, max(length(e.xz) - uCoin.w, abs(e.y) - .035)); }
#endif
    if (d < .0015) return 0.; t += clamp(d, .008, .3);
  }
  return 1.;
}
float open(vec3 p, vec3 n) { float s = 0.; for (int k = 1; k <= 4; k++) { float h = .045 * float(k * k); s += max(0., h - map(p + n * h).x) / h * .3; } return clamp(1. - s * .8, 0., 1.); }

/** The room in the gloss: pale walls, a dark ceiling edge and a window of four panes. */
vec3 room(vec3 d) {
  vec3 c = mix(vec3(.42, .38, .34), vec3(.13, .13, .15), smoothstep(.1, .95, d.y)); c = mix(c, vec3(.10, .08, .08), smoothstep(.02, 0., abs(d.y - .32)) * .7);
  vec3 r = normalize(cross(vec3(0., 0., -1.), uWinDir)), u = cross(uWinDir, r); float f = dot(d, uWinDir);
  if (f > 0.) { vec2 q = vec2(dot(d, r), dot(d, u)) / f / uWinSize; vec2 a = abs(q); if (a.x < 1. && a.y < .8 && a.x > .055 && a.y > .055) c += vec3(9.5, 9.2, 8.6); }
  // A tall side window, for the curves of the glaze.
  vec3 W = normalize(vec3(-.85, .55, .25)), R = normalize(cross(vec3(0., 1., 0.), W)), U = cross(W, R); f = dot(d, W);
  if (f > 0.) { vec2 q = abs(vec2(dot(d, R) / .34, dot(d, U) / .5) / f); if (q.x < 1. && q.y < 1. && q.x > .06 && abs(q.y - .33) > .03) c += vec3(6.); }
  return c;
}
float ggx(vec3 n, vec3 v, vec3 l, float a) { vec3 h = normalize(v + l); float k = max(dot(n, h), 0.), d = k * k * (a - 1.) + 1.; return a / (3.14159 * d * d) * .25; }
const vec3 SUN = vec3(1.06, .98, .83), SKY = vec3(.25, .285, .36);
/** A lacquered surface: its color under the sun and the sky, and the room in its coat, seen along r. */
vec3 glazed(vec3 col, vec3 p, vec3 n, vec3 v, float shade, float gloss, vec3 r) {
  float s = shade * max(dot(n, uSun), 0.), ao = open(p, n), f = .045 + .955 * pow(1. - max(dot(n, v), 0.), 5.);
  vec3 c = col * (SUN * s + SKY * ao * (.6 + .4 * n.y) + vec3(.05, .04, .03)); c += f * gloss * room(r) * mix(.35, 1., ao); c += SUN * shade * ggx(n, v, uSun, .0016) * f * .9 * gloss; return c;
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

/** What the sun and the room fall on at a point. */
struct Face { vec3 col, n, r; float gloss; bool milk; };
Face drink(vec3 p, vec3 v, int i) {
  vec2 c = p.xz - uCup[i].xy, u = c / LR; float e = 2.4 / float(textureSize(uSheet, 0).x); vec3 q = vec3(u * .5 + .5, float(i));
  vec4 s = textureLod(uSheet, q, 0.), sx = textureLod(uSheet, q + vec3(e, 0., 0.), 0.), sy = textureLod(uSheet, q + vec3(0., e, 0.), 0.);
  // The milk stands a hair proud of the coffee, with a round edge.
  #define TALL(d) (.0105 * (1. - pow(1. - clamp((d) / .03 + .15, 0., 1.), 2.6)))
  vec2 g = vec2(TALL(sx.r) - TALL(s.r), TALL(sy.r) - TALL(s.r)) / (e * 2. * LR); float r = length(c);
  vec3 n = vec3(-g.x, 1., -g.y); n.xz -= normalize(c + 1e-5) * smoothstep(.865, .915, r) * .55;
  if (uSpout[i].z > 0. || uSpout[i].w > 0.) { vec2 k = u - uSpout[i].xy; float a = length(k), w = .10 * uSpout[i].w * exp(-a * 5.) * smoothstep(.03, .10, a); n.xz += normalize(k + 1e-5) * w * cos(a * 62. - uTime * 14.); }
  n = normalize(n);
  bool milk = s.r > 0.; vec3 col = uDark[i]; float d = -max(s.r, s.g);
  // Crema: a gold ring at the wall, dragged along by every stir, and a hem of it round the milk.
  float ring = s.b; col = mix(uDark[i] * mix(.78, 1.12, smoothstep(.0, .85, r)), uCrema[i], max(smoothstep(.865, .915, ring), max(.85 * exp(-max(d - .003, 0.) / .0045), .22 * exp(-max(d, 0.) / .03))));
  if (s.g > 0.) col = mix(vec3(.93, .84, .72), uCrema[i], .25 + .5 * uCup[i].w);
  if (milk) col = vec3(.955, .915, .84);
  milk = milk && s.a < .5; n = normalize(mix(n, vec3(0., 1., 0.), s.a * .9)); col = mix(col, mix(uCrema[i], vec3(.9, .68, .36), .35), s.a);
  float gloss = 1.;
#ifdef FILM
  if (uCocoa > 0.) {
    vec2 w = turn(p.xz - uCup[i].xy, uCardAt.w) / 1.6 * .5 + .5; float through = 1. - textureLod(uCard, w, 0.).a; vec2 k = p.xz / .0085, b = floor(k); float in_ = 0.;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 h = b + vec2(x, y), o = vec2(hash(h), hash(h + 7.)); float a = uCocoa * 1.95 - hash(h + 3.) * .75; if (length(k - h - o) < a * .95) in_ = 1.; }
    if (in_ > .5 && through > .5) { col = vec3(.115, .036, .014); gloss = .12; n = vec3(0., 1., 0.); milk = false; }
  }
#endif
  return Face(col, n, uLocal > 0. ? normalize(vec3(u.x * uLocal + 2. * n.x, 1., u.y * uLocal + 2. * n.z)) : reflect(-v, n), gloss, milk);
}

void main() {
  vec2 px = (gl_FragCoord.xy + uJit - .5 * uRes) / uRes.y; vec3 d = normalize(uFwd + (uRight * px.x + uUp * px.y) * uZoom), o = uEye, c; float t = max(0., (1.16 - o.y) / d.y), end = -o.y / d.y; vec2 m = vec2(1.); bool hit = false;
  for (int k = 0; k < 130; k++) { m = map(o + d * t); if (m.x < .0006 * t * uZoom + .0002) { hit = true; break; } t += m.x * .86; if (t > end) break; }
  if (!hit) t = end;
  // The stream is looked for on its own, from the eye down.
  bool white = false; if (uPouring > 0.) { float s = max(0., (LY + uFrom.y - o.y) / d.y); for (int k = 0; k < 70; k++) { float a = pours(o + d * s); if (a < .001) { white = true; break; } s += a * .85; if (s > t) break; } if (white) t = s; }
  bool top = false, side = false; float shade = 1.;
#ifdef FILM
  float ct; vec4 cc; top = card(o, d, uCardAt.y, ct, cc) && ct < t; if (!top) side = card(o, d, uCardAt.y - .016, ct, cc) && ct < t; if (top || side) t = ct;
#endif
  vec3 p = o + d * t, v = -d, up = vec3(0., 1., 0.); int i = nearest(p.xz); Face f = Face(vec3(1.), up, up, .015, false); vec3 from = p + up * .003;
  if (top) {
#ifdef FILM
    f.col = cc.rgb * cc.rgb * (cc.rgb * .3 + .7);
#endif
  } else if (white || hit && m.y < 2.5) {
    f.n = normalAt(p, white); from = p + f.n * .004;
    if (white) { f.col = vec3(.955, .92, .855); f.gloss = 1.; } else {
      f.col = uGlaze[i]; f.gloss = m.y < 1.5 ? .04 : 1.; vec2 q = turn(p.xz - uCup[i].xy, uCup[i].z); float r = length(q);
#ifdef FILM
      if (m.y < 1.5 && f.n.y > 0.) { vec4 w = textureLod(uFace, vec3((p.xz - uCup[i].xy) / 3.9 + .5, float(i)), 0.); f.col = mix(f.col, pow(w.rgb / max(w.a, .001), vec3(2.2)), w.a); }
#endif
      if (m.y > 1.5 && r < .958 && f.n.x * q.x + f.n.z * q.y < .2 && p.y > .5) f.col = uInner[i];
    }
  } else if (hit) { f = drink(p, v, i); from = p + up * .004; }
  else f.col = pow(textureLod(uTable, p.xz / uTableSpan + .5, 0.).rgb, vec3(2.2));
  if (!hit || m.y < 2.5 || white || top) f.r = reflect(-v, f.n);
  if (!white) shade = lit(from);
  c = glazed(f.col, p, f.n, v, shade, f.gloss, f.r);
  if (white) c = mix(c, vec3(.90, .86, .79), .45);
  // Light goes into milk and comes out beside the shadow's edge.
  if (f.milk) c += vec3(.05, .035, .02) * (1. - shade);
  if (side) c = vec3(.42, .36, .30);
  O = vec4(min(c, vec3(4.)) * uShare, 1.);
}`;
const LAST = `#version 300 es
precision highp float; uniform sampler2D uA; out vec4 O;
void main() { vec3 c = texelFetch(uA, ivec2(gl_FragCoord.xy), 0).rgb; c = mix(c, 1. - .28 * exp(-(c - .72) / .28), step(.72, c)); O = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)), 1.); }`;

export type Cup = { x?: number; z?: number; spin?: number; lift?: number; glaze: string; inner?: string; dark: string; crema: string };
/** The sharp window in the coffee: where it stands in the sky and how wide it looks. */
export type View = { eye: [number, number, number]; look: [number, number, number]; up?: [number, number, number]; zoom: number; window?: [number, number, number]; pane?: number; /** Several cups far from the eye: each gets the window at the same place. */ local?: number; sun?: [number, number, number] };
const linear = (hex: string) => hexToRgb(hex).map((v) => (v / 255) ** 2.2);
const unit = (v: number[]) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); }, cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export type Stage = Awaited<ReturnType<typeof openStage>>;
/** `sheet` is the side of the fine picture of the coffee, `cups` how many there can be, `painted` whether saucers carry words. */
export async function openStage(canvas: HTMLCanvasElement, { sheet: sheetSide = 2048, cups: most = 3, painted = true } = {}) {
  const g = canvas.getContext("webgl2", { preserveDrawingBuffer: true, antialias: false, alpha: false });
  if (!g || !g.getExtension("EXT_color_buffer_float")) throw new Error("This browser can't draw the cup: it needs WebGL 2.");
  g.getExtension("OES_texture_float_linear");
  const wait = g.getExtension("KHR_parallel_shader_compile");
  // All three are started at once, and the page goes on while the graphics driver works.
  const start = (src: string) => { const p = g.createProgram()!; for (const [kind, text] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, src]] as const) { const s = g.createShader(kind)!; g.shaderSource(s, text); g.compileShader(s); g.attachShader(p, s); } g.linkProgram(p); return p; };
  const all = [FLOW, scene(most, painted), LAST].map(start);
  while (wait && !all.every((p) => g.getProgramParameter(p, wait.COMPLETION_STATUS_KHR) || g.isContextLost())) await new Promise((ok) => setTimeout(ok, 30));
  for (const p of all) if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p) || (g.getAttachedShaders(p) ?? []).map((s) => g.getShaderInfoLog(s)).join(" ") || "The cup could not be drawn.");
  const [flow, cupShader, last] = all, at = new Map<string, WebGLUniformLocation | null>(), into = g.createFramebuffer()!;
  const u = (n: string) => { if (!at.has(n)) at.set(n, g.getUniformLocation(cupShader, n)); return at.get(n)!; };
  const tex = (target: number, smooth = true) => { const t = g.createTexture()!; g.bindTexture(target, t); for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(target, k, g.CLAMP_TO_EDGE); for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(target, k, smooth ? g.LINEAR : g.NEAREST); return t; };
  const sheets = tex(g.TEXTURE_2D_ARRAY); g.texStorage3D(g.TEXTURE_2D_ARRAY, 1, g.RGBA16F, sheetSide, sheetSide, most);
  const faces = tex(g.TEXTURE_2D_ARRAY); g.texStorage3D(g.TEXTURE_2D_ARRAY, 1, g.RGBA8, painted ? FACE : 1, painted ? FACE : 1, most);
  const table = tex(g.TEXTURE_2D), paper = tex(g.TEXTURE_2D), sum = tex(g.TEXTURE_2D, false), now = tex(g.TEXTURE_2D, false), old = tex(g.TEXTURE_2D, false), logo = tex(g.TEXTURE_2D, false);
  const bind = (p: WebGLProgram, unit: number, target: number, t: WebGLTexture, name: string) => { g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(target, t); g.uniform1i(g.getUniformLocation(p, name), unit); };
  for (const t of [table, paper]) { g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255])); }
  const cups: Cup[] = [], spouts = [0, 1, 2].map(() => [0, 0, 0, 0]);
  let plates = true, inked: Float32Array | null = null, cells: Float32Array = new Float32Array(0), span: [number, number] = [4, 4], card: { x: number; y: number; z: number; spin: number } | null = null, coin: number[] = [0, 0, 0, 0], view: View = { eye: [0, 7, 0], look: [0, 0, 0], zoom: 0.4 }, time = 0, dust = 0, from = [1.2, 2.6, -1.4];
  const picture = (t: WebGLTexture, c: HTMLCanvasElement) => { g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, c); };
  return {
    size(w: number, h: number) { canvas.width = w; canvas.height = h; g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, sum); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, w, h, 0, g.RGBA, g.HALF_FLOAT, null); },
    /** What is painted on the table, `w` by `h` cup lengths of it round the middle. */
    table(c: HTMLCanvasElement, w: number, h: number) { picture(table, c); span = [w, h]; },
    /** What is painted on a saucer: 2048 px over 3.9 cup lengths. */
    face(i: number, c: HTMLCanvasElement) { g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D_ARRAY, faces); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.texSubImage3D(g.TEXTURE_2D_ARRAY, 0, 0, 0, i, FACE, FACE, 1, g.RGBA, g.UNSIGNED_BYTE, c); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); },
    cups(list: Cup[], saucers = true) { cups.splice(0, cups.length, ...list); plates = saucers; },
    /** The stencil sheet: 1.6 cup lengths from its middle to its edge, see-through where it is cut. */
    paper(c: HTMLCanvasElement) { picture(paper, c); },
    card(p: { x: number; y: number; z: number; spin?: number } | null) { card = p && { spin: 0, ...p }; },
    cocoa(v: number) { dust = v; },
    /** Where a coin drawn by someone else lies, for its shadow. */
    coin(x: number, y: number, z: number, r: number) { coin = [x, y, z, r]; },
    jug(x: number, y: number, z: number) { from = [x, y, z]; },
    /** Reads what lies in cup `i`. `flowing` is how thick the stream is. */
    pour(i: number, l: Latte, flowing = l.spout.on ? 1 : 0) {
      if (cells.length !== l.n * l.n * 4) cells = new Float32Array(l.n * l.n * 4);
      const n = l.n, a = cells, put = (t: WebGLTexture, front: Float32Array, map: Float32Array) => { for (let k = 0; k < n * n; k++) { a[k * 4] = front[k]; a[k * 4 + 1] = map[k * 2]; a[k * 4 + 2] = map[k * 2 + 1]; } g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA32F, n, n, 0, g.RGBA, g.FLOAT, a); };
      put(now, l.front, l.map); if (l.under) put(old, l.under.front, l.under.map);
      if (inked !== l.shape.field) { inked = l.shape.field; g.bindTexture(g.TEXTURE_2D, logo); g.texImage2D(g.TEXTURE_2D, 0, g.R32F, l.shape.n, l.shape.n, 0, g.RED, g.FLOAT, inked); }
      g.useProgram(flow); bind(flow, 1, g.TEXTURE_2D, now, "uNow"); bind(flow, 2, g.TEXTURE_2D, old, "uOld"); bind(flow, 3, g.TEXTURE_2D, logo, "uLogo");
      g.uniform1f(g.getUniformLocation(flow, "uSunk"), l.under ? l.under.sunk : -1); g.uniform1f(g.getUniformLocation(flow, "uSide"), sheetSide);
      g.bindFramebuffer(g.FRAMEBUFFER, into); g.framebufferTextureLayer(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, sheets, 0, i); g.viewport(0, 0, sheetSide, sheetSide); g.disable(g.BLEND); g.drawArrays(g.TRIANGLES, 0, 3); g.bindFramebuffer(g.FRAMEBUFFER, null);
      spouts[i] = [l.spout.x, l.spout.y, flowing, flowing > 0 ? 1 : Math.max(0, spouts[i][3] - 0.04)];
    },
    /** The rings the stream left on cup `i` are still running out. */
    ripples: (i: number) => spouts[i][3] > 0,
    view(v: View) { view = v; },
    close() { g.getExtension("WEBGL_lose_context")?.loseContext(); },
    /** `part`: only this box of the picture is drawn again, x, y (from the bottom), width and height in pixels. */
    draw(samples = 1, clock = 0, part?: [number, number, number, number]) {
      time = clock;
      const w = canvas.width, h = canvas.height, F = unit(view.look.map((v, i) => v - view.eye[i])), R = unit(cross(F, view.up ?? [0, 0, -1])), U = cross(R, F);
      g.useProgram(cupShader); bind(cupShader, 4, g.TEXTURE_2D_ARRAY, sheets, "uSheet"); bind(cupShader, 5, g.TEXTURE_2D_ARRAY, faces, "uFace"); bind(cupShader, 6, g.TEXTURE_2D, table, "uTable"); bind(cupShader, 7, g.TEXTURE_2D, paper, "uCard");
      const three = (n: string, v: number[]) => g.uniform3f(u(n), v[0], v[1], v[2]);
      three("uEye", view.eye); three("uRight", R); three("uUp", U); three("uFwd", F); three("uSun", unit(view.sun ?? [-0.6, 1, -0.1])); three("uWinDir", unit(view.window ?? [-0.075, 1, -0.062])); three("uFrom", from);
      g.uniform1f(u("uWinSize"), view.pane ?? 0.034); g.uniform1f(u("uZoom"), view.zoom); g.uniform1f(u("uLocal"), view.local ?? 0); g.uniform2f(u("uRes"), w, h); g.uniform2f(u("uTableSpan"), ...span); g.uniform1f(u("uTime"), time); g.uniform1f(u("uPouring"), spouts.reduce((a, p, i) => a + (i < cups.length ? p[2] : 0), 0)); g.uniform1f(u("uPlates"), plates ? 1 : 0); g.uniform1f(u("uShare"), 1 / samples);
      cups.forEach((c, i) => { g.uniform4f(u(`uCup[${i}]`), c.x ?? 0, c.z ?? 0, c.spin ?? 0, c.lift ?? 0); three(`uGlaze[${i}]`, linear(c.glaze)); three(`uInner[${i}]`, linear(c.inner ?? c.glaze)); three(`uDark[${i}]`, linear(c.dark)); three(`uCrema[${i}]`, linear(c.crema)); });
      spouts.forEach((s, i) => g.uniform4f(u(`uSpout[${i}]`), s[0], s[1], i < cups.length ? s[2] : 0, s[3]));
      g.uniform1f(u("uCardOn"), card ? 1 : 0); g.uniform4f(u("uCardAt"), card?.x ?? 0, card?.y ?? 9, card?.z ?? 0, card?.spin ?? 0); g.uniform1f(u("uCocoa"), dust); g.uniform4f(u("uCoin"), coin[0], coin[1], coin[2], coin[3]);
      g.bindFramebuffer(g.FRAMEBUFFER, into); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, null); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, sum, 0); g.viewport(0, 0, w, h);
      if (part) { g.enable(g.SCISSOR_TEST); g.scissor(...part); }
      g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE);
      for (let i = 0; i < samples; i++) { g.uniform2f(u("uJit"), samples > 1 ? ((i * 0.754878) % 1) - 0.5 : 0, samples > 1 ? ((i * 0.56984) % 1) - 0.5 : 0); g.drawArrays(g.TRIANGLES, 0, 3); }
      g.disable(g.BLEND); g.bindFramebuffer(g.FRAMEBUFFER, null); g.useProgram(last); bind(last, 0, g.TEXTURE_2D, sum, "uA"); g.drawArrays(g.TRIANGLES, 0, 3); g.disable(g.SCISSOR_TEST); g.finish();
    },
  };
}
