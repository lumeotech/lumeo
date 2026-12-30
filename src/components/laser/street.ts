import type { Wall } from "@/lib/laser";

/**
 * The street of /laser, ray by ray, in three short steps that hand over in textures: HIT finds what a ray meets, LIGHT how
 * much sun and sky reach it, COLOR paints it. HIT and LIGHT run twice, for the eye's ray and for its mirror ray off the wet
 * ground. The distance field `map` is what makes a graphics program slow to build (Windows writes it out again at every
 * call and took half a minute over all of it in one), so each step calls it once or twice and each wall has programs of its own.
 */
const HEAD = `precision highp float; precision highp int;
uniform vec2 uRes, uJit, uShift; uniform vec3 uEye, uX, uY, uZ, uBox; uniform float uLens, uTime; uniform int uBounce;
const vec3 SUN = normalize(WALL == 0 ? vec3(-.9, .3, -.16) : WALL == 1 ? vec3(-.9, .34, -.12) : vec3(-.55, .1, -.8));
`;
const FIELD = `float box(vec3 p, vec3 b) { vec3 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rep(float v, float s, float a, float b) { return v - s * clamp(round(v / s), a, b); }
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
#if WALL == 0
    d = min(d, box(p - vec3(0., 62., -26.), vec3(26., 62., 26.)));
    float z = p.z + 26.; // sun fins and floors on the lit side
    d = min(d, box(vec3(p.x + 28.2, p.y - 62., rep(z, 6.5, -3., 3.)), vec3(2.3, 62., .55)));
    d = min(d, box(vec3(p.x + 27.4, rep(p.y - 6., 12., 0., 9.), z), vec3(1.5, .7, 25.)));
    d = min(d, box(p - vec3(52., 7.5, -20.), vec3(25.5, 1.1, 18.))); // the low wing: roof, glass, posts
    d = min(d, box(p - vec3(52., 3.5, -22.), vec3(25., 3.6, 15.)));
    d = min(d, box(vec3(rep(p.x - 52., 8.3, -3., 3.), p.y - 3.4, p.z + 3.5), vec3(.4, 3.4, .5)));
    d = min(d, box(p - vec3(0., .2, -2.), vec3(130., .28, 13.)));
#elif WALL == 1
    d = min(d, box(p - vec3(0., 30., -20.), vec3(74., 30., 20.)));
    float a = abs(p.x); // piers, plinth and cornice
    d = min(d, box(vec3(min(abs(a - 27.), abs(a - 72.)), p.y - 29., p.z), vec3(2., 29., 1.5)));
    d = min(d, box(p - vec3(0., 58.6, 0.), vec3(75.5, 1.5, 3.))); d = min(d, box(p - vec3(0., 55.6, 0.), vec3(74.8, .6, 2.)));
    d = min(d, box(p - vec3(0., 1.6, 0.), vec3(74.6, 1.6, .9)));
    vec3 w = vec3(rep(a - 49.5, 13., -1., 1.), p.y - 23., p.z);
    d = max(d, -box(w, vec3(4.6, 17., 1.4)));
    d = min(d, box(p - vec3(0., .2, -2.), vec3(130., .28, 11.)));
#else
    d = min(d, box(p - vec3(0., 1.2, 64.), vec3(200., 1.3, 9.)) - .1); // the quay the viewer stands on
    d = min(d, box(vec3(rep(p.x, 14., -8., 8.), p.y - 4., p.z - 56.5), vec3(.12, 1.6, .12)));
    d = min(d, box(p - vec3(0., 5.5, 56.5), vec3(140., .13, .13)));
    d = min(d, box(p - vec3(0., .3, 0.), vec3(9., .7, 1.6)));
#endif
  return d;
}
`;
/** The wet ground at p: which way it leans, and how wet it is. */
const GROUND = `vec3 lean(vec3 p, float px, out float wet) {
#if WALL == 2
  wet = 1.; return normalize(vec3(.012 * sin(p.x * .7 + p.z * .9 + uTime) + .01 * sin(p.x * .31 - p.z * 1.7), 1., .02 * sin(p.z * 1.3 + p.x * .2 + uTime * 1.3) + .014 * sin(p.z * 2.9 - p.x * .5)));
#else
  float w = sin(p.x * .11 + 1.3 * sin(p.z * .07 + 1.)) + sin(p.z * .16 + 1.1 * sin(p.x * .09)) + .35 * sin(p.x * .37 + p.z * .29); wet = smoothstep(-.12, -.12 + .06 + px * .2, w - .1);
  return normalize(vec3((1. - wet) * .012 * sin(p.x * 3.1 + 2. * sin(p.z * 1.7)), 1., (1. - wet) * .02 * sin(p.z * 4.3 + 2. * sin(p.x * 1.1))));
#endif
}
`;
/** oAt is the place and how far the ray went (the ray itself when it leaves for the sky), oOn the way the surface faces and what it is: -1 no ray, 0 sky, 1 a body, 2 the ground. Loops start at a uniform so the compiler cannot write them out. */
const HIT = `
uniform sampler2D uAt, uOn; layout(location = 0) out vec4 oAt; layout(location = 1) out vec4 oOn;
void main() {
  vec3 o = uEye, d; int none = min(uBounce, 0);
  if (uBounce == 0) { vec2 q = (gl_FragCoord.xy + uJit) / uRes * 2. - 1.; d = normalize(uX * (q.x * uRes.x / uRes.y + uShift.x) + uY * (q.y + uShift.y) + uZ * uLens); }
  else {
    ivec2 c = ivec2(gl_FragCoord.xy); vec4 a = texelFetch(uAt, c, 0), b = texelFetch(uOn, c, 0);
    if (b.w < .5 || (b.w < 1.5 && (a.y >= 1.4 || b.y <= .9))) { oAt = vec4(0.); oOn = vec4(0., 0., 0., -1.); return; }
    vec3 m = vec3(0., 1., 0.); float wet; if (b.w > 1.5) m = lean(a.xyz, a.w / (uLens * uRes.y * .5) * 1.2, wet);
    d = reflect(normalize(a.xyz - uEye), m); d.y = max(d.y, .001); o = a.xyz + vec3(0., .04, 0.);
  }
  float gt = d.y < 0. ? -o.y / d.y : 1e5, far = min(gt + 1., 700.), t = .02, end = 1e5;
  for (int i = none; i < 150; i++) { float h = map(o + d * t); if (h < .0004 * t + .0008) { end = t; break; } t += h; if (t > far) break; }
  if (end < gt && end < 900.) {
    vec3 p = o + d * end, n = vec3(0.); float e = max(.002, end * 4e-5);
    for (int i = none; i < 4; i++) { vec3 k = vec3(i == 0 || i == 3 ? 1. : -1., i == 2 || i == 3 ? 1. : -1., i == 1 || i == 3 ? 1. : -1.); n += k * map(p + k * e); }
    oAt = vec4(p, end); oOn = vec4(normalize(n), 1.);
  } else if (gt < 1e4) { oAt = vec4(o + d * gt, gt); oOn = vec4(0., 1., 0., 2.); }
  else { oAt = vec4(d, 1e5); oOn = vec4(0.); }
}`;
/** r how much of the sun gets there, g how open the place is to the sky. */
const LIGHT = `
uniform sampler2D uAt, uOn; out vec4 O;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy); vec4 a = texelFetch(uAt, c, 0), b = texelFetch(uOn, c, 0); int none = min(uBounce, 0); O = vec4(1.);
  bool ground = b.w > 1.5; if (b.w < .5 || (ground && uBounce == 1)) return;
  if (ground || dot(b.xyz, SUN) > 0.) { vec3 o = a.xyz + (ground ? vec3(0., .05, 0.) : b.xyz * .03); float t = .06; for (int i = none; i < 70; i++) { float h = map(o + SUN * t); if (h < .002) { O.r = 0.; break; } t += max(h, .02); if (t > 260.) break; } }
  if (!ground) { float s = .35; for (int i = none; i < 2; i++) s += map(a.xyz + b.xyz * (i == 0 ? .7 : 2.4)) * (i == 0 ? .5 : .125); O.g = clamp(s, 0., 1.); }
}`;
const COLOR = `
uniform sampler2D uAt, uOn, uSun, uAt2, uOn2, uSun2; out vec4 O;
const vec3 SUNLIT = vec3(1., .225, .03) * 2.2;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 sun() { return SUN; }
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
/** Color of what a ray meets, lit. */
vec3 surface(vec3 p, vec3 n, float t, float shadow, float ao) {
  float px = t / (uLens * uRes.y * .5) * .9; vec3 L = sun(), a = vec3(.3, .29, .275), glow = vec3(0.);
  float wedge = 0.;
  if (length(p - uBox - vec3(0., -1.2, 1.5)) < 4.2 && p.y > .55) a = vec3(.012);
  else if (p.z < -70. || (WALL == 2 && p.z < -20.)) {
    a = vec3(.13, .12, .115); vec2 q = abs(n.x) > .5 ? p.zy : p.xy;
    if (abs(n.y) < .5) { vec3 w = windows(q, vec2(4.2, 6.), .15, px, vec3(-1.)); if (w.x >= 0.) glow = w * .8; }
  } else if (WALL == 0) {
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
  } else if (WALL == 1) {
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
  float s = max(dot(n, L), 0.) * shadow;
  vec3 up = mix(vec3(.08, .09, .085), vec3(.045, .2, .245), .5 + .5 * n.y) * .85;
  if (p.z < -70.) s *= .3; // the city lies in the tower's evening shade
  if (wedge > 0.) s = max(s, wedge * .5);
  return a * (SUNLIT * s * 1.35 + up * ao) + glow;
}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); vec4 a = texelFetch(uAt, at, 0), b = texelFetch(uOn, at, 0), l = texelFetch(uSun, at, 0), a2 = texelFetch(uAt2, at, 0), b2 = texelFetch(uOn2, at, 0), l2 = texelFetch(uSun2, at, 0);
  vec3 c[2]; c[0] = c[1] = vec3(0.);
  for (int i = min(uBounce, 0); i < 2; i++) { // what the eye meets, then what the ground shows of the rest
    vec4 A = i == 0 ? a : a2, B = i == 0 ? b : b2, S = i == 0 ? l : l2; vec3 v = vec3(0.);
    if (B.w > -.5 && B.w < .5) v = sky(A.xyz); else if (B.w > .5 && B.w < 1.5) v = surface(A.xyz, B.xyz, A.w, S.r, S.g);
    if (i == 0) c[0] = v; else c[1] = v;
  }
  float mirror = 0.; vec3 col = c[0], p = a.xyz;
  if (b2.w > -.5) {
    bool street = b.w > 1.5; float px = a.w / (uLens * uRes.y * .5) * 1.2, wet = .45, paint = 0.; vec3 m = vec3(0., 1., 0.);
    if (street) {
      m = lean(p, px, wet); vec3 g = vec3(.002, .012, .015);
#if WALL != 2
      if (p.z > 17. && p.z < 31.) paint = 1. - smoothstep(1.45, 1.45 + px, abs(fract(p.x / 6.) - .5) * 6.);
      paint = max(paint, (1. - smoothstep(.22, .22 + px, abs(p.z - 40.))) * step(.45, fract(p.x / 16.)));
      g = mix(vec3(.017, .021, .023), vec3(.5, .52, .5), paint * (1. - .35 * wet));
#endif
      col = g * (SUNLIT * max(SUN.y, 0.) * .8 * l.r + vec3(.06, .23, .27) * .9);
    }
    float f = mix(.05, 1., pow(1. - max(dot(normalize(uEye - p), m), 0.), 4.)); mirror = f * mix(.45, 1., wet);
    col = mix(col, c[1], mirror * (1. - .4 * paint));
  }
  // what stands in front of the water screen is marked, since the screen itself is laid over the kept picture
  if (WALL == 2 && b.w > .5 && p.z > 0.) mirror = mirror > 0. ? mirror : -1.;
  O = vec4(col, mirror);
}`;

const KIND: Record<Wall, number> = { tower: 0, brick: 1, water: 2 };
export type Step = "hit" | "light" | "color";
export const street = (wall: Wall): Record<Step, string> => {
  const head = `#version 300 es\n#define WALL ${KIND[wall]}\n${HEAD}`;
  return { hit: head + FIELD + GROUND + HIT, light: head + FIELD + LIGHT, color: head + GROUND + COLOR };
};
