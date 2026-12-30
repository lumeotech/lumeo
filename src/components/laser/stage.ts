import { hexToRgb } from "@/lib/color";
import { WALLS, type Scan, type Wall } from "@/lib/laser";

/**
 * The street of /laser at dusk, drawn in WebGL 2: a wall, wet ground, a projector and one beam. The buildings are walked
 * through ray by ray and kept while the camera stands still; the beam is geometry on top: a line on the wall for every
 * lit step of the scan, a thin plane through the air back to the projector, and all of it again upside down for the wet
 * ground. Lengths are feet, x right, y up, the wall at z = 0 and the street toward +z.
 */
export type V3 = [number, number, number];
/** `lens` is the focal length in half picture heights; `shift` slides the picture like an architect's camera, so walls stay upright. */
export type View = { eye: V3; at: V3; lens: number; shift: [number, number] };
export type Shot = {
  wall: Wall; scan: Scan; view: View; time?: number;
  /** The moment the river stands at. It is part of the kept picture, so only a film that can wait moves it. */
  flow?: number;
  /** How bright each point's line on the wall and its light in the air are. All on when left out. */
  line?: (i: number) => number; air?: (i: number) => number;
  /** Where the dot itself is, as a point of the scan. */
  dot?: number | null;
  /** How strong the dot and its one ray are, 1 when left out. */
  ray?: number;
  /** Averaged passes for the buildings, and how many of them one draw may add: a page adds one a frame, so it never stalls. */
  passes?: number; step?: number;
  projector?: V3; beams?: number; thick?: number;
  /** Middle and half height of the mark, when not the wall's own. */
  place?: { x: number; y: number; r: number };
};
/** Where the mark sits on each wall and how tall half of it is: 40 feet on the tower. */
export const PLACE: Record<Wall, { x: number; y: number; r: number }> = { tower: { x: 0, y: 35, r: 20 }, brick: { x: 0, y: 28, r: 18 }, water: { x: 0, y: 32, r: 18 } };
export const PROJECTOR: V3 = [27, 4.2, 52];

const VERT = `#version 300 es
void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 0., 1.); }`;

const SCENE = `#version 300 es
precision highp float; precision highp int;
uniform vec2 uRes, uJit, uShift; uniform vec3 uEye, uX, uY, uZ, uBox; uniform float uLens, uShare, uTime; uniform int uWall;
out vec4 O;
const vec3 SUNLIT = vec3(1., .225, .03) * 2.2;
float box(vec3 p, vec3 b) { vec3 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rep(float v, float s, float a, float b) { return v - s * clamp(round(v / s), a, b); }
vec3 sun() { return uWall == 0 ? normalize(vec3(-.9, .3, -.16)) : uWall == 1 ? normalize(vec3(-.9, .34, -.12)) : normalize(vec3(-.55, .1, -.8)); }
/** The city behind: a few slabs, each its own height. */
float city(vec3 p) {
  vec3 b[7] = vec3[7](vec3(118., 58., -150.), vec3(176., 92., -210.), vec3(66., 40., -190.), vec3(-150., 70., -230.), vec3(250., 60., -260.), vec3(-70., 104., -330.), vec3(24., 66., -330.));
  float e = 1e5; for (int i = 0; i < 7; i++) e = min(e, box(p - vec3(b[i].x, b[i].y * .5, b[i].z), vec3(i % 2 == 0 ? 17. : 24., b[i].y * .5, 16.)));
  // the low blocks in front of them, one to every 27 feet; the nearer neighbour is looked at too
  float i = floor(p.x / 27.), s = fract(p.x / 27.) > .5 ? 1. : -1.;
  for (int k = 0; k < 2; k++) { float j = i + float(k) * s, h = 12. + 24. * hash(vec2(j, 3.1)); e = min(e, box(p - vec3((j + .5) * 27., h * .5, -118. - 9. * hash(vec2(j, 8.))), vec3(13.4, h * .5, 12.))); }
  return e;
}
float map(vec3 p) {
  float d = city(p);
  // the projector on its stand
  vec3 q = p - uBox; d = min(d, box(q - vec3(0., -.1, 1.5), vec3(1.15, .75, 1.6)) - .06); d = min(d, box(q - vec3(0., -2.6, 1.5), vec3(.8, .12, .9))); d = min(d, box(vec3(abs(q.x) - .8, q.y + 2.4, q.z - 1.5), vec3(.09, 1.8, .7)));
  if (uWall == 0) {
    d = min(d, box(p - vec3(0., 62., -26.), vec3(26., 62., 26.)));
    float z = p.z + 26.; // sun fins and floors on the lit side
    d = min(d, box(vec3(p.x + 28.2, p.y - 62., rep(z, 6.5, -3., 3.)), vec3(2.3, 62., .55)));
    d = min(d, box(vec3(p.x + 27.4, rep(p.y - 6., 12., 0., 9.), z), vec3(1.5, .7, 25.)));
    d = min(d, box(p - vec3(52., 7.5, -20.), vec3(25.5, 1.1, 18.))); // the low wing: roof, glass, posts
    d = min(d, box(p - vec3(52., 3.5, -22.), vec3(25., 3.6, 15.)));
    d = min(d, box(vec3(rep(p.x - 52., 8.3, -3., 3.), p.y - 3.4, p.z + 3.5), vec3(.4, 3.4, .5)));
    d = min(d, box(p - vec3(0., .2, -2.), vec3(130., .28, 13.)));
  } else if (uWall == 1) {
    d = min(d, box(p - vec3(0., 30., -20.), vec3(74., 30., 20.)));
    float a = abs(p.x); // piers, plinth and cornice
    d = min(d, box(vec3(min(abs(a - 27.), abs(a - 72.)), p.y - 29., p.z), vec3(2., 29., 1.5)));
    d = min(d, box(p - vec3(0., 58.6, 0.), vec3(75.5, 1.5, 3.))); d = min(d, box(p - vec3(0., 55.6, 0.), vec3(74.8, .6, 2.)));
    d = min(d, box(p - vec3(0., 1.6, 0.), vec3(74.6, 1.6, .9)));
    vec3 w = vec3(rep(a - 49.5, 13., -1., 1.), p.y - 23., p.z);
    d = max(d, -box(w, vec3(4.6, 17., 1.4)));
    d = min(d, box(p - vec3(0., .2, -2.), vec3(130., .28, 11.)));
  } else {
    d = min(d, box(p - vec3(0., 1.2, 64.), vec3(200., 1.3, 9.)) - .1); // the quay the viewer stands on
    d = min(d, box(vec3(rep(p.x, 14., -8., 8.), p.y - 4., p.z - 56.5), vec3(.12, 1.6, .12)));
    d = min(d, box(p - vec3(0., 5.5, 56.5), vec3(140., .13, .13)));
    d = min(d, box(p - vec3(0., .3, 0.), vec3(9., .7, 1.6)));
  }
  return d;
}
vec3 normal(vec3 p, float t) { vec2 e = vec2(1., -1.) * max(.002, t * 4e-5); return normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx)); }
float march(vec3 o, vec3 d, float far) { float t = .02; for (int i = 0; i < 150; i++) { float h = map(o + d * t); if (h < .0004 * t + .0008) return t; t += h; if (t > far) break; } return 1e5; }
float shade(vec3 o, vec3 d) { float t = .06; for (int i = 0; i < 70; i++) { float h = map(o + d * t); if (h < .002) return 0.; t += max(h, .02); if (t > 260.) break; } return 1.; }
vec3 sky(vec3 d) {
  float h = max(d.y, 0.), w = pow(max(0., .5 - .5 * d.x), 1.5);
  vec3 c = mix(vec3(.008, .115, .145), vec3(.002, .024, .04), smoothstep(0., .6, h));
  c = mix(c, vec3(.95, .27, .05), exp(-h * mix(15., 7., w)) * (.12 + .9 * w));
  // two long cirrus blades, cut hard on their lower edge
  float y = h * 9. + d.x * 1.3, k = fract(y); c += vec3(.5, .15, .03) * .22 * w * smoothstep(.0, .02, k) * smoothstep(.34, .02, k) * step(1., y) * step(y, 4.) * smoothstep(.7, .1, h);
  return c;
}
/** A hard line every s, w wide, drawn no thinner than a pixel. */
float seam(float v, float s, float w, float px) { float d = abs(fract(v / s + .5) - .5) * s; return 1. - smoothstep(w, w + px, d); }
vec3 windows(vec2 p, vec2 cell, float lit, float px, vec3 wall) {
  vec2 i = floor(p / cell), f = abs(fract(p / cell) - .5) * cell, g = cell * vec2(.36, .34);
  float in_ = smoothstep(px, -px, max(f.x - g.x, f.y - g.y)), r = hash(i + 7.3);
  vec3 c = r < lit ? vec3(1., .3, .05) * (.2 + .8 * hash(i + 1.7)) : vec3(.006, .045, .055);
  return mix(wall, c, in_);
}
/** Color of what a ray meets, lit; g gives back how much of a mirror it is. */
vec3 surface(vec3 p, vec3 n, vec3 d, float t, out float g) {
  float px = t / (uLens * uRes.y * .5) * .9; vec3 L = sun(), a = vec3(.3, .29, .275), glow = vec3(0.); g = 0.;
  float wedge = 0.;
  if (length(p - uBox - vec3(0., -1.2, 1.5)) < 4.2 && p.y > .55) a = vec3(.012);
  else if (p.z < -70. || (uWall == 2 && p.z < -20.)) {
    a = vec3(.13, .12, .115); vec2 q = abs(n.x) > .5 ? p.zy : p.xy;
    if (abs(n.y) < .5) { vec3 w = windows(q, vec2(4.2, 6.), .15, px, vec3(-1.)); if (w.x >= 0.) glow = w * .8; }
  } else if (uWall == 0) {
    if (p.x < 26.5 && p.y > .6) {
      vec2 q = abs(n.x) > .5 ? p.zy : p.xy;
      if (n.z > .5 && p.z > -.1) { // poured in bays: joints, tie holes, each bay its own tone
        vec2 b = vec2(8.667, 10.), i = floor(q / b + vec2(0., .5)); a *= .84 + .3 * hash(i);
        a *= 1. - .72 * max(seam(q.x, b.x, .06, px), seam(q.y + 5., b.y, .06, px));
        vec2 f = abs(fract(q / b + vec2(0., .5)) - .5) * b; a *= 1. - .6 * (1. - smoothstep(.16, .16 + px, length(f - b * vec2(.3, .32))));
        wedge = smoothstep(-px, px, p.y - 78. - p.x * 1.02);
      } else a *= 1. - .35 * seam(q.y, 4., .04, px);
    } else if (p.y < 6.4 && p.y > .6 && n.z > .5 && p.z < -6.) { glow = vec3(1., .27, .04) * (.32 + .5 * hash(floor(vec2(p.x / 4.15, 0.)))) * (1. - .85 * seam(p.x, 4.15, .1, px)); a = vec3(.02); }
    else if (p.y < .6) a = vec3(.1, .105, .11) * (1. - .5 * max(seam(p.x, 6., .05, px), seam(p.z, 6., .05, px)));
  } else if (uWall == 1) {
    if (p.y > .6) {
      bool deep = p.z < -.7 && n.z > .5 && p.y < 42.;
      if (deep) { float r = hash(floor(vec2((p.x + 200.) / 13., p.y / 11.))); glow = (r < .55 ? vec3(1., .32, .06) * (.4 + r * .9) : vec3(.01, .06, .07)) * (1. - .92 * max(seam(p.x - 1.3, 2.3, .1, px), seam(p.y - 1., 3.6, .1, px))); a = vec3(.02); }
      else if (p.y > 54.8 || p.y < 3.3) a = vec3(.3, .27, .24);
      else {
        vec2 q = abs(n.x) > .5 ? p.zy : p.xy; vec2 b = vec2(1.9, .62); float row = floor(q.y / b.y); q.x += .5 * b.x * mod(row, 2.); float r = hash(vec2(floor(q.x / b.x), row));
        a = mix(vec3(.2, .062, .036), vec3(.4, .135, .07), r * r); vec2 f = abs(fract(q / b) - .5) * b; float k = max(f.x - b.x * .5, f.y - b.y * .5) + .07;
        a = mix(a, vec3(.075, .07, .066), smoothstep(-px * .5, px * .5 + .005, k)); a *= .9 + .2 * smoothstep(b.y, 0., fract(q.y / b.y) * b.y);
        if (n.z > .5) wedge = smoothstep(-px, px, p.y - 60. - p.x * .72);
      }
    } else a = vec3(.1, .105, .11) * (1. - .5 * max(seam(p.x, 6., .05, px), seam(p.z, 6., .05, px)));
  } else a = p.z > 50. ? vec3(.09, .1, .105) * (1. - .6 * seam(p.x, 8., .05, px)) : vec3(.04);
  float ao = clamp(.35 + map(p + n * .7) * .5 + map(p + n * 2.4) * .125, 0., 1.);
  float s = max(dot(n, L), 0.); if (s > 0.) s *= shade(p + n * .03, L);
  vec3 up = mix(vec3(.08, .09, .085), vec3(.045, .2, .245), .5 + .5 * n.y) * .85;
  if (p.z < -70.) s *= .3; // the city lies in the tower's evening shade
  if (wedge > 0.) s = max(s, wedge * .5);
  if (abs(n.y) > .5 && p.y < 1.2) g = .35;
  return a * (SUNLIT * s * 1.35 + up * ao) + glow;
}
vec3 look(vec3 o, vec3 d, out float t, out vec3 n, out vec3 p) {
  float gt = d.y < 0. ? -o.y / d.y : 1e5; t = march(o, d, min(gt + 1., 700.)); float g;
  if (t < gt && t < 900.) { p = o + d * t; n = normal(p, t); return surface(p, n, d, t, g); }
  t = gt; n = vec3(0., 1., 0.); p = o + d * t; return gt < 1e4 ? vec3(-1.) : sky(d);
}
void main() {
  vec2 q = (gl_FragCoord.xy + uJit) / uRes * 2. - 1.; vec3 d = normalize(uX * (q.x * uRes.x / uRes.y + uShift.x) + uY * (q.y + uShift.y) + uZ * uLens), o = uEye, n, p; float t;
  vec3 c = look(o, d, t, n, p); float mirror = 0.;
  if (c.x < 0. || (p.y < 1.4 && n.y > .9 && t < 1e4)) {
    bool street = c.x < 0.; float px = t / (uLens * uRes.y * .5) * 1.2, wet = 0., paint = 0.; vec3 a = vec3(.017, .021, .023), m = vec3(0., 1., 0.);
    if (street) c = vec3(0.);
    if (uWall == 2 && street) { wet = 1.; m = normalize(vec3(.012 * sin(p.x * .7 + p.z * .9 + uTime) + .01 * sin(p.x * .31 - p.z * 1.7), 1., .02 * sin(p.z * 1.3 + p.x * .2 + uTime * 1.3) + .014 * sin(p.z * 2.9 - p.x * .5))); a = vec3(.002, .012, .015); }
    else if (street) {
      float w = sin(p.x * .11 + 1.3 * sin(p.z * .07 + 1.)) + sin(p.z * .16 + 1.1 * sin(p.x * .09)) + .35 * sin(p.x * .37 + p.z * .29); wet = smoothstep(-.12, -.12 + .06 + px * .2, w - .1);
      m = normalize(vec3((1. - wet) * .012 * sin(p.x * 3.1 + 2. * sin(p.z * 1.7)), 1., (1. - wet) * .02 * sin(p.z * 4.3 + 2. * sin(p.x * 1.1))));
      if (p.z > 17. && p.z < 31.) paint = 1. - smoothstep(1.45, 1.45 + px, abs(fract(p.x / 6.) - .5) * 6.);
      paint = max(paint, (1. - smoothstep(.22, .22 + px, abs(p.z - 40.))) * step(.45, fract(p.x / 16.)));
      a = mix(a, vec3(.5, .52, .5), paint * (1. - .35 * wet));
    } else wet = .45;
    vec3 L = sun(); vec3 light = SUNLIT * max(L.y, 0.) * .8 * shade(p + vec3(0., .05, 0.), L) + vec3(.06, .23, .27) * .9; if (street) c = a * light;
    float f = mix(.05, 1., pow(1. - max(dot(-d, m), 0.), 4.)); mirror = f * mix(.45, 1., wet);
    vec3 r = reflect(d, m), n2, p2; r.y = max(r.y, .001); float t2; vec3 s = look(p + vec3(0., .04, 0.), r, t2, n2, p2);
    c = mix(c, max(s, 0.), mirror * (1. - .4 * paint));
  }
  // what stands in front of the water screen is marked, since the screen itself is laid over the kept picture
  if (uWall == 2 && t * d.z > -o.z) mirror = mirror > 0. ? mirror : -1.;
  O = vec4(c, mirror) * uShare;
}`;

/** One step of the scan as geometry: uKind 0 its plane through the air, 1 its line on the wall, 2 the ray to a corner. */
const BEAM_V = `#version 300 es
precision highp float; precision highp int;
layout(location = 0) in vec4 aAB; layout(location = 1) in vec4 aRgb;
uniform vec2 uRes, uShift; uniform vec3 uEye, uX, uY, uZ, uBox, uPlace; uniform float uLens, uFlip, uThick; uniform int uKind;
out vec3 vP; flat out vec3 vN; flat out vec4 vRgb; out vec2 vQ; flat out vec2 vR; flat out float vL;
vec3 cam(vec3 p) { p.y *= uFlip; p -= uEye; return vec3(dot(p, uX), dot(p, uY), dot(p, uZ)); }
vec4 clip(vec3 c) { return vec4((uLens * c.x - uShift.x * c.z) / (uRes.x / uRes.y), uLens * c.y - uShift.y * c.z, c.z - 1., c.z); }
void main() {
  vec3 a = vec3(uPlace.xy + aAB.xy * uPlace.z, .03), b = vec3(uPlace.xy + aAB.zw * uPlace.z, .03); vRgb = aRgb; vR = vec2(0.); vL = 0.; vQ = vec2(0.); vN = vec3(0.);
  int k = gl_VertexID;
  if (uKind == 0) {
    vec3 p = k == 0 ? uBox : k == 1 ? a : b; vP = p; vN = cross(a - uBox, b - uBox); vN /= max(length(vN), 1e-6);
    gl_Position = length(b - a) < 1e-4 ? vec4(2., 2., 2., 1.) : clip(cam(p)); return;
  }
  vec3 A = cam(uKind == 2 ? uBox : a), B = cam(uKind == 2 ? a : b); if (A.z < .5 && B.z < .5) { gl_Position = vec4(2., 2., 2., 1.); return; }
  if (A.z < .5) A = mix(A, B, (.5 - A.z) / (B.z - A.z)); if (B.z < .5) B = mix(B, A, (.5 - B.z) / (A.z - B.z));
  vec4 ca = clip(A), cb = clip(B); vec2 half_ = uRes * .5, sa = ca.xy / ca.w * half_, sb = cb.xy / cb.w * half_, u = sb - sa; float L = length(u); u = L > 1e-4 ? u / L : vec2(1., 0.); vec2 v = vec2(-u.y, u.x);
  float s = uLens * half_.y, w = uKind == 2 ? .035 : .1 * uThick * max(1., aRgb.a); vR = vec2(max(w * s / A.z, .75), max(w * s / B.z, .75)); float grow = (uKind == 2 ? 3. : 6.) * max(vR.x, vR.y) + 1.5;
  vec2 c = vec2(k == 0 || k == 2 || k == 3 ? 0. : 1., k == 0 || k == 1 || k == 4 ? -1. : 1.);
  vec2 at = mix(sa - u * grow, sb + u * grow, c.x) + v * grow * c.y; vQ = vec2(mix(-grow, L + grow, c.x), grow * c.y); vL = L; vP = vec3(0.);
  gl_Position = vec4(at / half_, 0., 1.);
}`;
const BEAM_F = `#version 300 es
precision highp float; precision highp int;
in vec3 vP; flat in vec3 vN; flat in vec4 vRgb; in vec2 vQ; flat in vec2 vR; flat in float vL;
uniform vec3 uEye, uBox; uniform float uFlip, uAir; uniform int uKind; out vec4 O;
void main() {
  if (uKind == 0) {
    vec3 e = uEye; e.y *= uFlip; float far = length(vP - uBox), edge = abs(dot(vN, normalize(vP - e)));
    O = vec4(vRgb.rgb * vRgb.a * uAir * min(2.2, 26. / (far + 7.)) * .03 / max(edge, .04), 1.); return;
  }
  float x = clamp(vQ.x, 0., vL), r = mix(vR.x, vR.y, vL > 0. ? x / vL : 0.), d = length(vQ - vec2(x, 0.)) , core = 1. - smoothstep(r * .62 - .6, r * .62 + .6, d);
  if (uKind == 2) { float k = vL > 0. ? x / vL : 0.; O = vec4((vRgb.rgb * (1. - smoothstep(r, r * 2.4 + .8, d)) * .5 + (vRgb.rgb * .6 + .4) * core * .8) * vRgb.a * uAir * mix(1.5, .5, k), 1.); return; }
  float rim = 1. - smoothstep(r * 1.7, r * 2.5 + .7, d), skirt = .05 * exp(-max(d - r * 2., 0.) / (r * 1.6)) * smoothstep(r * 6., r * 4., d);
  O = vec4((vRgb.rgb * (rim * 2.2 + skirt) + vec3(1.) * core * 3.) * min(vRgb.a, 1.5), 1.);
}`;

const LAST = `#version 300 es
precision highp float; uniform sampler2D uScene, uBeam, uMirror; uniform vec2 uRes, uShift; uniform vec3 uEye, uX, uY, uZ; uniform float uTime, uLens, uShare; uniform int uWall; out vec4 O;
float sheet(vec3 p) { // the water screen: a half round fan of fine jets
  vec2 q = p.xy - vec2(0., -1.); float r = length(q), a = atan(q.x, q.y);
  if (abs(a) > 1.2 || r > 60. || p.y < 0.) return 0.;
  float j = .55 + .45 * sin(a * 210. + sin(r * .11 + uTime * 2.)) * sin(a * 77. + 1.3), k = .6 + .4 * sin(a * 460. + r * .35 - uTime * 9.);
  return smoothstep(1.2, 1.17, abs(a)) * smoothstep(60., 59.2, r + 1.2 * sin(a * 90.) + .8 * sin(a * 37.)) * (.35 + .65 * j * k) * (1. - .55 * r / 60.);
}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); vec4 s = texelFetch(uScene, at, 0) * uShare; vec3 c = s.rgb;
  if (uWall == 2) {
    vec2 q = gl_FragCoord.xy / uRes * 2. - 1.; vec3 d = uX * (q.x * uRes.x / uRes.y + uShift.x) + uY * (q.y + uShift.y) + uZ * uLens;
    if (d.z < 0.) { float w = sheet(uEye - d * uEye.z / d.z) * clamp(1. + min(s.a, 0.), 0., 1.); c = mix(c, vec3(.004, .035, .045), min(1., w * 2.2) * .8) + vec3(.05, .3, .36) * w * w * .75; }
  }
  c += texelFetch(uBeam, at, 0).rgb;
  if (s.a > .004) {
    vec2 u = gl_FragCoord.xy / uRes; float rough = mix(.028, .004, smoothstep(.15, .75, s.a)), y = u.y * 60.; vec3 m = vec3(0.);
    float bend = (sin(y * 5. + sin(y * 1.7) * 2. + uTime * 1.5) * .6 + sin(y * 11.3) * .4) * .0011;
    for (int i = 0; i < 9; i++) { float k = float(i) / 4. - 1.; m += texture(uMirror, u + vec2(bend * (1. + k), k * rough)).rgb * (1. - k * k * .7); }
    c += m / 6.9 * s.a * 1.15;
  }
  c = 1. - exp(-c * 1.35); c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
  O = vec4(c + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255., 1.);
}`;

/** `draw` says whether the buildings have had all their passes. */
export type Stage = { draw: (s: Shot) => boolean; close: (forGood?: boolean) => void };
const linear = (hex: string) => hexToRgb(hex).map((v) => ((v / 255 + 0.055) / 1.055) ** 2.4);

export function openStage(canvas: HTMLCanvasElement): Stage {
  const g = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  if (!g || !g.getExtension("EXT_color_buffer_float")) throw new Error("This browser cannot draw the street (it needs WebGL 2).");
  const program = (vert: string, frag: string) => {
    const p = g.createProgram()!;
    for (const [kind, text] of [[g.VERTEX_SHADER, vert], [g.FRAGMENT_SHADER, frag]] as const) { const s = g.createShader(kind)!; g.shaderSource(s, text); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s) ?? "shader"); g.attachShader(p, s); g.deleteShader(s); }
    g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p) ?? "link");
    const known = new Map<string, WebGLUniformLocation | null>();
    return { p, u: (n: string) => { if (!known.has(n)) known.set(n, g.getUniformLocation(p, n)); return known.get(n)!; } };
  };
  const scene = program(VERT, SCENE), beam = program(BEAM_V, BEAM_F), last = program(VERT, LAST), empty = g.createVertexArray(), geo = g.createVertexArray(), dots = g.createVertexArray(), data = g.createBuffer(), dotData = g.createBuffer();
  for (const [vao, buf] of [[geo, data], [dots, dotData]] as const) { g.bindVertexArray(vao); g.bindBuffer(g.ARRAY_BUFFER, buf); for (const i of [0, 1]) { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, 4, g.FLOAT, false, 32, i * 16); g.vertexAttribDivisor(i, 1); } }
  type Target = { tex: WebGLTexture; fb: WebGLFramebuffer; many: WebGLFramebuffer | null; rb: WebGLRenderbuffer | null };
  let W = 0, H = 0, targets: Target[] = [], kept = "", done = 0;
  const drop = () => { for (const t of targets) { g.deleteTexture(t.tex); g.deleteFramebuffer(t.fb); g.deleteFramebuffer(t.many); g.deleteRenderbuffer(t.rb); } targets = []; };
  const size = () => {
    if (W === canvas.width && H === canvas.height && targets.length) return;
    W = canvas.width; H = canvas.height; drop(); kept = "";
    const samples = Math.min(4, g.getParameter(g.MAX_SAMPLES) as number);
    targets = [false, true, true].map((many) => {
      const tex = g.createTexture()!, fb = g.createFramebuffer()!; g.bindTexture(g.TEXTURE_2D, tex); g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA16F, W, H);
      for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v);
      g.bindFramebuffer(g.FRAMEBUFFER, fb); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, tex, 0);
      if (!many) return { tex, fb, many: null, rb: null };
      const rb = g.createRenderbuffer()!, mfb = g.createFramebuffer()!; g.bindRenderbuffer(g.RENDERBUFFER, rb); g.renderbufferStorageMultisample(g.RENDERBUFFER, samples, g.RGBA16F, W, H);
      g.bindFramebuffer(g.FRAMEBUFFER, mfb); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.RENDERBUFFER, rb); return { tex, fb, many: mfb, rb };
    });
  };
  const basis = ({ eye, at }: View) => {
    const f = at.map((v, i) => v - eye[i]), l = Math.hypot(...f), z = f.map((v) => v / l), h = Math.hypot(z[0], z[2]) || 1, x = h > 1e-4 ? [-z[2] / h, 0, z[0] / h] : [1, 0, 0];
    return { x, y: [x[1] * z[2] - x[2] * z[1], x[2] * z[0] - x[0] * z[2], x[0] * z[1] - x[1] * z[0]], z };
  };
  const set = (p: typeof scene, s: Shot) => {
    const b = basis(s.view), box = s.projector ?? PROJECTOR; g.useProgram(p.p);
    g.uniform2f(p.u("uRes"), W, H); g.uniform2f(p.u("uShift"), ...s.view.shift); g.uniform3f(p.u("uEye"), ...s.view.eye); g.uniform1f(p.u("uLens"), s.view.lens); g.uniform3f(p.u("uBox"), ...box); g.uniform1f(p.u("uTime"), s.time ?? 0); g.uniform1i(p.u("uWall"), WALLS.indexOf(s.wall));
    for (const [n, v] of [["uX", b.x], ["uY", b.y], ["uZ", b.z]] as const) g.uniform3f(p.u(n), v[0], v[1], v[2]);
  };
  return {
    draw(s) {
      size();
      const passes = s.passes ?? 4, now = JSON.stringify([s.wall, s.view, s.projector, s.flow ?? 0]);
      g.bindVertexArray(empty); g.viewport(0, 0, W, H);
      if (now !== kept || done < passes) {
        set(scene, s); g.uniform1f(scene.u("uTime"), s.flow ?? 0); g.uniform1f(scene.u("uShare"), 1);
        g.bindFramebuffer(g.FRAMEBUFFER, targets[0].fb); if (now !== kept) { g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); done = 0; kept = now; } g.enable(g.BLEND); g.blendEquation(g.FUNC_ADD); g.blendFunc(g.ONE, g.ONE);
        for (const end = Math.min(passes, done + (s.step ?? passes)); done < end; done++) { g.uniform2f(scene.u("uJit"), ((done * 0.754878) % 1) - 0.5, ((done * 0.56984) % 1) - 0.5); g.drawArrays(g.TRIANGLES, 0, 3); g.flush(); }
      }
      // ---- the beam
      const { scan } = s, rgb = scan.colors.map(linear), rows: number[] = [], air: number[] = [], rays: number[] = [];
      for (let i = 1; i < scan.n; i++) {
        const ink = scan.ink[i];
        if (ink < 0 || scan.ink[i - 1] < 0) continue;
        const l = s.line ? s.line(i) : 1, a = s.air ? s.air(i) : 1, ab = [scan.x[i - 1], scan.y[i - 1], scan.x[i], scan.y[i]], still = ab[0] === ab[2] && ab[1] === ab[3];
        if (l > 0.004 && !still) rows.push(...ab, ...rgb[ink], l);
        if (a > 0.004) { if (!still) air.push(...ab, ...rgb[ink], a); else if (!scan.corner[i - 2] || scan.ink[i - 2] < 0) rays.push(...ab, ...rgb[ink], a * 0.55); }
      }
      if (s.dot !== undefined && s.dot !== null) {
        const i = Math.min(scan.n - 2, Math.floor(s.dot)), u = s.dot - i, x = scan.x[i] + (scan.x[i + 1] - scan.x[i]) * u, y = scan.y[i] + (scan.y[i + 1] - scan.y[i]) * u, ink = scan.ink[Math.min(scan.n - 1, i + 1)];
        if (ink >= 0) { rays.push(x, y, x, y, ...rgb[ink], 2.6 * (s.ray ?? 1)); rows.push(x, y, x, y, ...rgb[ink], 2.4 * (s.ray ?? 1)); }
      }
      const at = s.place ?? PLACE[s.wall], parts = [rows, air, rays], all = new Float32Array(parts.flat());
      g.bindBuffer(g.ARRAY_BUFFER, data); g.bufferData(g.ARRAY_BUFFER, all, g.DYNAMIC_DRAW);
      set(beam, s); g.uniform3f(beam.u("uPlace"), at.x, at.y, at.r); g.uniform1f(beam.u("uAir"), s.beams ?? 1); g.uniform1f(beam.u("uThick"), s.thick ?? 1); g.bindVertexArray(geo); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE);
      const start = (row: number) => { for (const i of [0, 1]) g.vertexAttribPointer(i, 4, g.FLOAT, false, 32, row * 32 + i * 16); };
      for (const [k, flip] of [[1, 1], [2, -1]] as const) {
        g.bindFramebuffer(g.FRAMEBUFFER, targets[k].many); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.uniform1f(beam.u("uFlip"), flip);
        let row = 0;
        // lines overlap at every joint, so the brighter one counts; light in the air adds up
        parts.forEach((p, i) => { const n = p.length / 8; if (n) { g.blendEquation(i ? g.FUNC_ADD : g.MAX); g.uniform1i(beam.u("uKind"), [1, 0, 2][i]); start(row); g.drawArraysInstanced(g.TRIANGLES, 0, i === 1 ? 3 : 6, n); } row += n; });
        g.bindFramebuffer(g.READ_FRAMEBUFFER, targets[k].many); g.bindFramebuffer(g.DRAW_FRAMEBUFFER, targets[k].fb); g.blitFramebuffer(0, 0, W, H, 0, 0, W, H, g.COLOR_BUFFER_BIT, g.NEAREST);
      }
      g.disable(g.BLEND); g.blendEquation(g.FUNC_ADD); g.bindFramebuffer(g.FRAMEBUFFER, null); g.bindVertexArray(empty); set(last, s); g.uniform1f(last.u("uShare"), 1 / done);
      ["uScene", "uBeam", "uMirror"].forEach((n, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, targets[i].tex); g.uniform1i(last.u(n), i); });
      g.drawArrays(g.TRIANGLES, 0, 3);
      g.activeTexture(g.TEXTURE0);
      return done >= passes;
    },
    close(forGood) { drop(); [scene, beam, last].forEach((p) => g.deleteProgram(p.p)); [data, dotData].forEach((b) => g.deleteBuffer(b)); if (forGood) g.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}

/** The street seen from across the road for a picture of any shape: the mark whole, walls upright, the projector low in the right corner. */
export function frameFor(wall: Wall, aspect: number): Pick<Shot, "view" | "projector"> {
  const [eye, middle]: [V3, number] = wall === "tower" ? [[-24, 6, 92], 29.5] : wall === "brick" ? [[-20, 6, 90], 26] : [[10, 9, 97], 27];
  const lens = Math.min(2.7, 2.15 * Math.max(0.5, aspect)), far = eye[2], sx = (-eye[0] / far) * lens + Math.max(0, aspect - 1) * 0.2, sy = ((middle - eye[1]) / far) * lens, near = 26;
  return { view: { eye, at: [eye[0], eye[1], eye[2] - 10], lens, shift: [sx, sy] }, projector: [eye[0] + ((0.78 * aspect + sx) * near) / lens, Math.max(3.4, eye[1] + ((-0.86 + sy) * near) / lens), far - near] };
}
