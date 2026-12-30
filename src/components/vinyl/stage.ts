"use client";

import { BLOCK, DISC, HOLE, LABEL, loudOf, POST, RIM, STYLES, TURN, type Side, type Style } from "@/lib/vinyl";
import { cross, linear, pipes, unit, type V3 } from "./shots";

/**
 * The record deck, drawn in WebGL 2 by a few small shaders, one for each kind of thing, that follow each pixel's ray to it: the
 * paper, the sleeves and discs over it from the lowest up, then the tonearm. The groove is not a texture: for every pixel the shader finds the
 * nearest turn of the spiral, reads the samples pressed there and tilts the groove's walls by them. Far away, where a
 * turn is thinner than a pixel, the same walls are averaged, which is what makes the still, bow-tie light of a record.
 * Lengths in mm, z up, the light and the lamps stand still.
 */
export type Vinyl = { style: Style; colors: [string, string, string] };
export type Disc = { kind: "disc"; slot: number; x: number; y: number; z: number; spin: number };
export type Cover = { kind: "sleeve"; slot: number; x: number; y: number; z: number; turn: number };
export type View = {
  eye: [number, number, number]; at: [number, number, number]; up?: [number, number, number]; /** Up and down, in degrees. */ fov: number;
  things: (Disc | Cover)[];
  /** Moves the lamps, in mm. */
  lamps?: [number, number];
  /** The needle's tip, and how far the arm's post is moved aside. Null: no arm. */
  needle: { x: number; y: number; z: number; ox?: number; oy?: number } | null;
};
/** What a picture needs: the vinyl styles in it, and whether a sleeve is. */
export type Need = { styles: Style[]; sleeves: boolean };
export type Stage = {
  /** Whether the graphics programs for this are there; the first question starts building them, beside the page. */
  ready: (n: Need) => boolean;
  prepare: (n: Need) => Promise<void>;
  /** Lays a side down. Without `waves` its grooves are still smooth, and `wave` cuts one track after another. */
  press: (slot: number, side: Side, waves: Float32Array[] | null, v: Vinyl, label: HTMLCanvasElement) => void;
  wave: (slot: number, track: number, wave: Float32Array, loud: Float32Array) => void;
  look: (slot: number, v: Vinyl) => void;
  label: (slot: number, art: HTMLCanvasElement) => void;
  /** What is printed on the spine of sleeve 0, read from the head of the sleeve down. */
  spine: (art: HTMLCanvasElement) => void;
  sleeve: (slot: number, art: HTMLCanvasElement) => void;
  /** The paper under it all: a color, and a picture `w` mm wide centered on a point of it. */
  table: (color: string, art?: HTMLCanvasElement | null, w?: number, x?: number, y?: number) => void;
  size: (w: number, h: number) => void;
  /** Draws the mean of `n` views, each a hair aside: one for the live page, more for files. Holds everything up while a program it needs is still being built. */
  draw: (view: (i: number) => View, n?: number) => void;
  close: () => void;
};
/** A sleeve is 12⅜ in square; it and a disc are this thick. */
export const SLEEVE = 314.3, THICK = 3.2, DISC_THICK = 1.9;
const SEGS = 10, W = 2048;
/** Where a track may start in the sheet of samples: at the head of a row, there and in the sheet of loudness. */
const ROOM = W * BLOCK;

const VERT = `#version 300 es
void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 0., 1.); }`;
/** Hands one picture on: a part of the mean, or the mean in the screen's own values. */
const LAST = `#version 300 es
precision highp float; uniform sampler2D uA; uniform float uShare, uTone; out vec4 O;
void main() { vec3 c = texelFetch(uA, ivec2(gl_FragCoord.xy), 0).rgb * uShare; if (uTone > .5) { c = clamp(c, 0., 1.); c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); } O = vec4(c, 1.); }`;

/** What every program knows: the eye, the things from the top down, the light, the arm and its shadow. */
const SHARED = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray;
out vec4 O;
uniform vec2 uRes, uJit; uniform float uFoc; uniform mat3 uCam; uniform vec3 uEye; uniform vec2 uSoft, uLamps;
/* uHue: the light a thing lets through, and 1 for a disc, 0 for a sleeve. uI is the one being drawn. */
uniform int uN, uI; uniform vec4 uObj[8], uHue[8]; uniform vec3 uPaper, uShell;
uniform vec3 uTip, uPost; uniform float uArm; uniform int uPipes, uBricks; uniform vec4 uFrom[8], uTo[8];
const float TAU = 6.28318530718, DISC = ${DISC}, LABEL = ${LABEL.toFixed(1)}, HOLE = ${HOLE}, HALF_S = ${SLEEVE / 2}, FAR = 1e9, RIM = ${RIM}, THICK = ${THICK};
const vec3 SUN = normalize(vec3(-.42, .5, 1.05));

float box(vec2 p, vec2 c, vec2 h, float a, float w) { float s = sin(a), k = cos(a); p -= c; p = vec2(k * p.x + s * p.y, k * p.y - s * p.x); vec2 d = abs(p) - h; vec2 e = smoothstep(vec2(w), vec2(-w), d); return e.x * e.y; }
/* The lamps: hard-edged panels on a dark ceiling 900 mm up. */
vec3 lamps(vec3 p, vec3 R, float w) {
  if (R.z < .02) return uPaper * .5;
  vec2 q = p.xy + R.xy * ((900. - p.z) / R.z) - uLamps;
  w += 2.;
  float l = box(q, vec2(-560., 620.), vec2(330., 120.), .5, w) + box(q, vec2(-350., 940.), vec2(330., 26.), .5, w) + .8 * box(q, vec2(860., 60.), vec2(70., 520.), -.12, w) + .55 * box(q, vec2(300., -980.), vec2(560., 60.), .1, w);
  return vec3(.035, .033, .036) + vec3(1., .97, .92) * l;
}
vec3 metal(vec3 p, vec3 R) {
  float up = R.z;
  vec3 c = mix(vec3(.06, .055, .06), vec3(.62, .62, .65), smoothstep(-.05, .02, up) * (1. - smoothstep(.02, .55, up)));
  c = mix(uPaper * .55, c, smoothstep(-.3, -.04, up));
  c += vec3(1.05) * smoothstep(.62, .66, up) * (1. - smoothstep(.86, .9, up)) + vec3(.35) * smoothstep(.97, .99, up);
  return c;
}

/* ---- the arm ---- */
bool tube(vec3 ro, vec3 rd, vec3 a, vec3 b, float ra, float rb, inout float t, inout vec3 nor) {
  vec3 ba = b - a, oa = ro - a, ob = ro - b; float m0 = dot(ba, ba), m1 = dot(oa, ba), m2 = dot(rd, ba), m3 = dot(rd, oa), m5 = dot(oa, oa), m9 = dot(ob, ba);
  bool hit = false;
  if (m1 < 0.) { vec3 k = oa * m2 - rd * m1; if (dot(k, k) < ra * ra * m2 * m2) { float s = -m1 / m2; if (s > 0. && s < t) { t = s; nor = -ba / sqrt(m0); hit = true; } } }
  else if (m9 > 0.) { float s = -m9 / m2; vec3 k = ob + rd * s; if (dot(k, k) < rb * rb && s > 0. && s < t) { t = s; nor = ba / sqrt(m0); hit = true; } }
  float rr = ra - rb, hy = m0 + rr * rr, k2 = m0 * m0 - m2 * m2 * hy, k1 = m0 * m0 * m3 - m1 * m2 * hy + m0 * ra * rr * m2, k0 = m0 * m0 * m5 - m1 * m1 * hy + m0 * ra * (rr * m1 * 2. - m0 * ra), h = k1 * k1 - k2 * k0;
  if (h < 0.) return hit;
  float s = (-k1 - sqrt(h)) / k2, y = m1 + s * m2;
  if (y > 0. && y < m0 && s > 0. && s < t) { t = s; nor = normalize(m0 * (m0 * (oa + s * rd) + rr * ba * ra) - ba * hy * y); hit = true; }
  return hit;
}
bool brick(vec3 ro, vec3 rd, vec3 c, vec3 X, vec3 Y, vec3 Z, vec3 h, inout float t, inout vec3 nor) {
  vec3 o = vec3(dot(ro - c, X), dot(ro - c, Y), dot(ro - c, Z)), d = vec3(dot(rd, X), dot(rd, Y), dot(rd, Z)), m = 1. / d, n = m * o, k = abs(m) * h, t1 = -n - k, t2 = -n + k;
  float a = max(max(t1.x, t1.y), t1.z), b = min(min(t2.x, t2.y), t2.z);
  if (a > b || a < 0. || a >= t) return false;
  t = a; vec3 q = -sign(d) * step(t1.yzx, t1.xyz) * step(t1.zxy, t1.xyz); nor = normalize(X * q.x + Y * q.y + Z * q.z); return true;
}
/* What the ray meets of the arm: 1 chrome, 2 the shell, 3 the needle, 4 the cantilever, 5 the foot, 6 the cartridge.
   Loops over lists, because Windows needs half a minute to compile the same shapes written out one by one. */
int arm(vec3 ro, vec3 rd, inout float t, inout vec3 nor) {
  if (uArm < .5) return 0;
  vec3 d = normalize(vec3(uPost.xy - uTip.xy, 0.)); int m = 0;
  for (int i = 0; i < uPipes; i++) if (tube(ro, rd, uFrom[i].xyz, uTo[i].xyz, uFrom[i].w, uTo[i].w, t, nor)) m = i == 0 ? 3 : i == 1 ? 4 : i == 7 ? 5 : 1;
  for (int i = 0; i < uBricks; i++) if (brick(ro, rd, uTip + d * (i == 0 ? 17. : 20.) + vec3(0., 0., i == 0 ? 6.6 : 11.), d, vec3(-d.y, d.x, 0.), vec3(0., 0., 1.), i == 0 ? vec3(9.5, 7.5, 3.4) : vec3(15., 9.2, 1.1), t, nor)) m = i == 0 ? 6 : 2;
  return m;
}
vec3 armColor(int m, vec3 p, vec3 rd, vec3 n) {
  vec3 R = reflect(rd, n); float f = pow(1. - max(0., -dot(rd, n)), 4.), l = max(0., dot(n, SUN));
  if (m == 1) return metal(p, R) * vec3(.98, .97, .95);
  if (m == 5) return vec3(.035) + lamps(p, R, 60.) * .35 + vec3(.04) * l + .25 * smoothstep(1.2, .4, abs(length(p.xy - uPost.xy) - 25.)) * step(.9, n.z);
  if (m == 2 || m == 6) return (m == 2 ? vec3(.012) + vec3(.02) * l + metal(p, R) * .03 : uShell * (.25 + .75 * l)) + lamps(p, R, m == 2 ? 8. : 40.) * (m == 2 ? .22 + .6 * f : .1 + .6 * f);
  if (m == 4) return metal(p, R) * vec3(1., .8, .5);
  return vec3(.55, .62, .68) * (.35 + .65 * l) + metal(p, R) * (.35 + .6 * f);
}

/* ---- flat things ---- */
/* Light that reaches a point through what lies above it. */
vec3 sun(vec3 p, int below, float px) {
  vec3 L = normalize(SUN + vec3(uSoft, 0.)), c = vec3(1.);
  for (int i = 0; i < below; i++) {
    vec4 o = uObj[i]; float h = o.z - p.z; if (h < .05) continue;
    vec2 q = p.xy + L.xy * h / L.z - o.xy; float w = px + h * .01;
    if (uHue[i].w > .5) { float d = length(q); c *= mix(vec3(1.), d > LABEL ? uHue[i].rgb : vec3(0.), smoothstep(DISC + w, DISC - w, d)); }
    else { float s = sin(o.w), k = cos(o.w); q = vec2(k * q.x + s * q.y, k * q.y - s * q.x); vec2 e = smoothstep(vec2(HALF_S + w), vec2(HALF_S - w), abs(q)); c *= 1. - e.x * e.y; }
  }
  /* The arm's shadow lies within a hand's width of it. */
  vec2 to = uPost.xy - uTip.xy, d = to / max(1., length(to)), k = p.xy - uTip.xy; float on = dot(k, d);
  if (uArm > .5 && abs(d.x * k.y - d.y * k.x) < 80. && on > -60. && on < length(to) + 130.) { float t = FAR; vec3 n; if (arm(p + L * .02, L, t, n) != 0) c *= 0.; }
  return c;
}
const vec3 SHADE = vec3(.34, .30, .36);
vec3 lit(vec3 c, vec3 s) { return c * mix(SHADE, vec3(1.), s); }
vec3 ray() { return normalize(uCam * vec3((gl_FragCoord.xy + uJit - .5 * uRes) / uRes.y, uFoc)); }
float pixel() { return 1. / (uRes.y * uFoc); }
`;

const PAPER = `${SHARED}
uniform sampler2D uArt; uniform vec4 uArtAt;
void main() {
  vec3 V = ray(); float t = V.z < 0. ? -uEye.z / V.z : FAR, px = t * pixel(); vec3 p = uEye + V * min(t, 1e5), c = uPaper;
  if (uArtAt.z > 0.) { vec2 k = (p.xy - uArtAt.xy) / uArtAt.zw * vec2(1., -1.) + .5; if (all(greaterThan(k, vec2(0.))) && all(lessThan(k, vec2(1.)))) c = textureLod(uArt, k, log2(max(1e-4, px * float(textureSize(uArt, 0).x) / uArtAt.z)) - .6).rgb; }
  O = vec4(lit(c, sun(p, uN, px)), 1.);
}`;

const COVER = `${SHARED}
uniform sampler2DArray uSleeve; uniform sampler2D uSpine; uniform float uBack; uniform int uSlot;
vec3 print(vec2 e, float lod) { return textureLod(uSleeve, vec3(e / (HALF_S * 2.) * vec2(1., -1.) + .5, float(uSlot)), lod).rgb; }
void main() {
  vec3 V = ray(), c = vec3(0.); vec4 o = uObj[uI]; float t = (o.z - uEye.z) / V.z, px = t * pixel(), sn = sin(o.w), cs = cos(o.w); bool hit = false;
  if (V.z < 0. && t >= 0.) {
    vec3 p = uEye + V * t; vec2 q = p.xy - o.xy, e = vec2(cs * q.x + sn * q.y, cs * q.y - sn * q.x);
    if (max(abs(e.x), abs(e.y)) < HALF_S) {
      c = lit(print(e, log2(max(1e-4, px * float(textureSize(uSleeve, 0).x) / (HALF_S * 2.))) - .6), sun(p, uI, px)) + lamps(p, reflect(V, normalize(vec3(.004 * sin(e.y * .03), .004 * sin(e.x * .025), 1.))), 6.) * .10; hit = true;
    } else {
      vec2 d2 = vec2(cs * V.x + sn * V.y, cs * V.y - sn * V.x), iv = 1. / d2, t1 = -iv * e - abs(iv) * HALF_S, t2 = -iv * e + abs(iv) * HALF_S; float a = max(t1.x, t1.y), b = min(t2.x, t2.y);
      if (a < b && a > 0. && V.z * a > -THICK) {
        vec2 w = e + d2 * a; c = print(clamp(w, -.499 * HALF_S * 2., .499 * HALF_S * 2.), 2.);
        if (uBack > .5 && uSlot == 0 && t1.x > t1.y && d2.x > 0.) c = textureLod(uSpine, vec2(.5 - w.y / (HALF_S * 2.), -V.z * a / THICK), log2(max(1e-4, px * float(textureSize(uSpine, 0).x) / (HALF_S * 2.))) - .6).rgb;
        c *= t1.x > t1.y ? .72 : .5; hit = true;
      }
    }
  }
  if (!hit) discard;
  O = vec4(c, 1.);
}`;

/* The vinyl's own color at a point of the disc, and how much light goes through it. A program for each style: only the chosen one is waited for. */
const STUFF: Record<Style, string> = {
  solid: "return vec4(A, 0.);", clear: "return vec4(A, .8);", black: "return vec4(.012, .011, .013, 0.);",
  split: "return vec4(mix(A, B, smoothstep(-px, px, p.y)), 0.);",
  splatter: `vec3 c = A;
  /* Thrown from the middle: drops that stretch outward, with a hard edge each. */
  for (int n = 0; n < uDrops; n++) {
    float f = float(n / 9), rays = 17. + f * 14., tall = 46. - f * 9.; vec2 q = vec2(turn * rays, r / tall + f * .37);
    vec2 c0 = floor(q) + vec2(n % 3 - 1, (n / 3) % 3 - 1), id = vec2(mod(c0.x, rays), c0.y + f * 31.); float h = hash(id + 7.3), h2 = hash(id + 91.7), h3 = hash(id + 17.1);
    if (h < .42) continue;
    vec2 d = vec2((q.x - c0.x - .2 - .6 * h2) * TAU * r / rays, (q.y - c0.y - .2 - .6 * h3) * tall);
    float w = mix(1.1, 7.2 - f * 1.3, h2 * h2) * (r / 150. + .35), len = w * mix(1.3, 4.6, h3), t = clamp(d.y / len, -1., 1.);
    float e = length(vec2(d.x, max(0., abs(d.y) - len + w))) - w * mix(1., .38, smoothstep(-1., 1., t));
    c = mix(c, h3 > .55 ? C : B, smoothstep(px, -px, e));
  }
  return vec4(c, 0.);`,
};
const discOf = (style: Style) => `${SHARED}
uniform sampler2DArray uWave, uLoud, uLabel; uniform int uSlot, uSegs, uDrops; uniform vec4 uSeg[${SEGS}], uCut; uniform float uLen[${SEGS}], uTint; uniform vec3 uInk[3];
/* ---- the groove ---- */
float at(int i) { return texelFetch(uWave, ivec3(i % ${W}, i / ${W}, uSlot), 0).r; }
struct Groove { float d; float slope; float loud; float hw; float pitch; float dark; };
/* The groove nearest to a point of the disc: how far off it is, how its line leans, how loud it is there. */
Groove groove(float r, float turn, float along) {
  int g = 0;
  for (int i = 0; i < uSegs; i++) if (r <= uSeg[i].y) g = i;
  float u0 = uSeg[g].x / ${TURN}. + (uSeg[g].y - r) / uSeg[g].z, k = max(0., floor(u0 - turn + .5));
  float off = turn * ${TURN}., fr = fract(off); int s = int(k) * ${TURN} + int(floor(off));
  g = 0; for (int i = 0; i < uSegs; i++) if (s >= int(uSeg[i].x)) g = i;
  int rel = s - int(uSeg[g].x); float per = TAU * r / ${TURN}.;
  Groove o; o.hw = uCut.y; o.pitch = uSeg[g].z; o.loud = 0.; o.slope = 0.;
  float w = 0., big = uCut.x;
  if (uSeg[g].w >= 0.) {
    int m = int(uLen[g]), base = int(uSeg[g].w), i = rel % m;
    float x0 = at(base + (i + m - 1) % m), x1 = at(base + i), x2 = at(base + (i + 1) % m), x3 = at(base + (i + 2) % m);
    w = x1 + .5 * fr * (x2 - x0 + fr * (2. * x0 - 5. * x1 + 4. * x2 - x3 + fr * (3. * (x1 - x2) + x3 - x0)));
    o.slope = big * .5 * (x2 - x0 + fr * (x3 - x1 - x2 + x0)) / per;
    int b = (base + i) / ${BLOCK}; o.loud = texelFetch(uLoud, ivec3(b % ${W}, b / ${W}, uSlot), 0).r;
  }
  /* A pixel that covers many samples sees the groove's band, not its line. */
  float blur = smoothstep(3., 30., along / per);
  o.d = r - (uSeg[g].y - uSeg[g].z * (float(rel) + fr) / ${TURN}.) - big * w * (1. - blur);
  o.slope *= 1. - blur; o.dark = 1. - blur * smoothstep(0., .5, o.loud) * .5; o.hw *= 1. + blur * o.loud * 1.6;
  return o;
}

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec4 stuff(vec2 p, float r, float turn, float px) {
  vec3 A = uInk[0], B = uInk[1], C = uInk[2];
  ${STUFF[style]}
}
vec3 edge(float a) { return ${style === "black" ? "vec3(.012, .011, .013)" : style === "split" ? "sin(a) > 0. ? uInk[1] : uInk[0]" : "uInk[0]"}; }

/* A disc's face. The last number is what still shows from below. */
vec4 face(vec4 o, vec3 p, vec3 V, float px, vec3 s) {
  vec2 q = p.xy - o.xy; float r = length(q);
  vec3 rhat = vec3(q / max(r, 1e-4), 0.), that = vec3(-rhat.y, rhat.x, 0.);
  float a = atan(q.y, q.x) - o.w, turn = fract(a / TAU + 1.); vec2 own = r * vec2(cos(a), sin(a));
  vec3 up = vec3(0., 0., 1.);
  if (r < LABEL) {
    float lod = log2(max(1e-4, px * float(textureSize(uLabel, 0).x) / ${(LABEL * 2).toFixed(1)})) - .6;
    vec3 c = textureLod(uLabel, vec3(own / ${(LABEL * 2).toFixed(1)} * vec2(1., -1.) + .5, float(uSlot)), lod).rgb;
    c = lit(c, s) + lamps(p, reflect(V, up), 90.) * .05;
    /* The step where the paper is pressed into the vinyl, and the hole. */
    c *= 1. - .45 * smoothstep(LABEL - .5 - px, LABEL - .1, r);
    if (r < 17.) c *= 1. - .16 * smoothstep(.45 + px, .15, abs(r - 16.));
    c = mix(vec3(.05), c, smoothstep(HOLE - px, HOLE + px, r));
    return vec4(c, 0.);
  }
  vec4 m = stuff(own, r, turn, px); vec3 body = lit(m.rgb, s) * (m.a > 0. ? .32 : 1.);
  /* A pressed disc is never quite flat: the light on it breathes as it turns. */
  vec3 N = normalize(up + rhat * .006 * sin(a * 2. + 1.) + that * .010 * cos(a * 3.));
  float grooved = smoothstep(RIM + px, RIM - px, r) , F = .16 + .84 * pow(1. - abs(V.z), 5.);
  vec3 col;
  float lens = px / max(.2, abs(V.z));
  Groove g = groove(r, turn, lens);
  /* Resolved: the walls themselves. */
  float x = abs(g.d) / g.hw, aa = lens / g.hw, near_ = 1. - smoothstep(.22, .55, lens / g.pitch), in_ = smoothstep(1. + aa, 1. - aa, x) * grooved;
  float tilt = pow(max(0., sin(3.14159 * min(1., x))), .7) * in_;
  vec3 across = normalize(rhat - that * g.slope), W = normalize(up - across * sign(g.d) * tilt * 1.25);
  /* A wall that looks down sees the other wall, not the room. */
  vec3 RW = reflect(V, W), dir = mix(body * (.35 + .5 * x), lamps(p, RW, 14.), smoothstep(-.12, .12, RW.z));
  float wall = max(0., dot(W, SUN)) / SUN.z;
  vec3 deep = mix(body, pow(body, vec3(1.25)), in_) * mix(1., (.26 + .62 * wall) * mix(.7, 1., smoothstep(0., .5, x)), in_) + (m.a > 0. ? m.rgb * in_ * .1 : vec3(0.)), shine = lamps(p, reflect(V, N), 3.) * F;
  vec3 close_ = deep + mix(shine, dir * .72, in_);
  /* Too fine to see: the mean of all walls. Light comes back only where the groove runs square to the lamp. */
  float cover = clamp(2. * g.hw / g.pitch, 0., .8) * grooved, spread = .030 + .10 * g.loud, fan = 0.;
  vec3 e = -V; vec3 Ls[3] = vec3[3](normalize(vec3(-560., 620., 900.) - p), normalize(vec3(860., 60., 900.) - p), normalize(vec3(300., -980., 900.) - p)); float P[3] = float[3](1.15, .62, .5);
  for (int j = 0; j < 3; j++) { float h = abs(dot(normalize(e + Ls[j]), that) + .010 * cos(a * 3. + float(j))); fan += P[j] * (smoothstep(spread + .012, spread - .012, h) * .62 + .38 * exp(-h * h / (spread * spread * 7.))); }
  vec3 bow = mix(vec3(1., .97, .93), body, .3) * fan * (.11 + .5 * cover) * grooved;
  vec3 far_ = body * (1. - cover * .42 * g.dark) + shine * (1. - cover) + bow;
  /* The land shows the lathe's own fine lines until the eye is right on it. */
  col = mix(far_, close_ + bow * smoothstep(.02, .10, lens), near_);
  /* The raised bead at the rim. */
  float bead = smoothstep(DISC - 3.2, DISC - .2, r); if (bead > 0.) { vec3 B = normalize(up + rhat * bead * 1.1); col = body * (1. - .25 * bead) + lamps(p, reflect(V, B), 25.) * .5; }
  return vec4(col, m.a > 0. ? m.a : 0.);
}
void main() {
  vec3 V = ray(); vec4 c = vec4(0.), o = uObj[uI]; float t = (o.z - uEye.z) / V.z, px = t * pixel(); bool hit = false;
  if (V.z < 0. && t >= 0.) {
    vec3 p = uEye + V * t; vec2 q = p.xy - o.xy;
    if (length(q) < DISC) { c = face(o, p, V, px, sun(p, uI, px)); hit = true; }
    else {
      float b = dot(q, V.xy), a = dot(V.xy, V.xy), k = dot(q, q) - DISC * DISC, h = b * b - a * k;
      if (h > 0.) { float s = (-b - sqrt(h)) / a; if (s > 0. && V.z * s > -${DISC_THICK}) { vec3 w = p + V * s, N = vec3((w.xy - o.xy) / DISC, 0.); c = vec4(edge(atan(N.y, N.x) - o.w) * (.45 + .4 * max(0., dot(N, SUN))) + lamps(w, reflect(V, normalize(N + vec3(0., 0., .8))), 60.) * .3, 0.); hit = true; } }
    }
  }
  if (!hit) discard;
  O = vec4(uTint > .5 ? uInk[0] * c.a : c.rgb, 1.);
}`;

/** The arm as the eye sees it, or faintly in the mirror of the disc `uI`. */
const ARM = `${SHARED}
uniform float uMirror;
void main() {
  vec3 V = ray(), from = uEye, n; float t = FAR; bool on = true;
  if (uMirror > .5) { vec4 o = uObj[uI]; float d = (o.z - uEye.z) / V.z, r; vec3 p = uEye + V * d; r = length(p.xy - o.xy); on = V.z < 0. && d >= 0. && r > LABEL && r < DISC; V = reflect(V, vec3(0., 0., 1.)); from = p + V * .01; }
  int m = on ? arm(from, V, t, n) : 0;
  if (uMirror > .5) { if (m == 2 || m == 6) m = 0; }
  else if (V.z < 0.) for (int i = 0; i < uN; i++) {
    vec4 o = uObj[i]; float d = (o.z - uEye.z) / V.z; vec2 q = uEye.xy + V.xy * d - o.xy, e = vec2(cos(o.w) * q.x + sin(o.w) * q.y, cos(o.w) * q.y - sin(o.w) * q.x);
    if (d < t && (uHue[i].w > .5 ? length(q) < DISC : max(abs(e.x), abs(e.y)) < HALF_S)) m = 0;
  }
  if (m == 0) discard;
  O = vec4(armColor(m, from + V * t, V, n), uMirror > .5 ? .1 : 1.);
}`;

/** A graphics program that is built beside the page. */
type Program = { p: WebGLProgram; check: () => void; there: () => boolean; u: (name: string) => WebGLUniformLocation | null };
const UNITS = { uWave: 0, uLoud: 1, uLabel: 2, uSleeve: 3, uArt: 4, uA: 5, uSpine: 6 };
type Pressed = { side: Side; from: number[]; data: (Float32Array | null)[]; loud: (Float32Array | null)[]; look: Vinyl };

/** `slots` records and sleeves at most, `art` pixels a side for their pictures. */
export function openStage(canvas: HTMLCanvasElement, slots = 1, art = 1024): Stage {
  const g = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  if (!g) throw new Error("WebGL 2 is needed");
  // Any other question about a program that is still being built makes the page wait for it.
  const beside = g.getExtension("KHR_parallel_shader_compile"), built = new Map<string, Program>();
  const program = (name: string, frag: string): Program => {
    const kept = built.get(name);
    if (kept) return kept;
    const p = g.createProgram()!, known = new Map<string, WebGLUniformLocation | null>(); let good = false;
    const parts = ([[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, frag]] as const).map(([kind, text]) => { const s = g.createShader(kind)!; g.shaderSource(s, text); g.compileShader(s); g.attachShader(p, s); return s; });
    g.linkProgram(p);
    const u = (n: string) => { if (!known.has(n)) known.set(n, g.getUniformLocation(p, n)); return known.get(n)!; };
    const check = () => {
      if (good || g.isContextLost()) return;
      if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p) || parts.map((s) => g.getShaderInfoLog(s)).join("") || "The record could not be drawn.");
      parts.forEach((s) => g.deleteShader(s)); good = true;
      // Every sampler gets its place: two kinds on one unit is what WebGL refuses to draw.
      g.useProgram(p); for (const [n, i] of Object.entries(UNITS)) g.uniform1i(u(n), i);
      g.uniform1i(u("uPipes"), 8); g.uniform1i(u("uBricks"), 2); g.uniform1i(u("uDrops"), 36);
    };
    const made: Program = { p, check, u, there: () => { if (!good && beside && !g.isContextLost() && !g.getProgramParameter(p, beside.COMPLETION_STATUS_KHR)) return false; check(); return true; } };
    built.set(name, made);
    return made;
  };
  const last = () => program("last", LAST), paper = () => program("paper", PAPER), cover = () => program("cover", COVER), arm = () => program("arm", ARM), disc = (s: Style) => program(s, discOf(s));
  const ready = (n: Need) => [last(), paper(), arm(), ...n.styles.map(disc), ...(n.sleeves ? [cover()] : [])].map((p) => p.there()).every(Boolean);

  g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
  const float = !!g.getExtension("EXT_color_buffer_float") || !!g.getExtension("EXT_color_buffer_half_float"), sheets = Array.from({ length: 5 }, () => g.createTexture()), spine = g.createTexture();
  const smooth = (kind: number) => { g.texParameteri(kind, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.texParameteri(kind, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(kind, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(kind, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); };
  const LEVELS = Math.floor(Math.log2(art)) + 1, pressed: (Pressed | null)[] = Array(slots).fill(null);
  for (const [unit, t] of [[UNITS.uSpine, spine], [UNITS.uArt, sheets[4]]] as const) { g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.SRGB8_ALPHA8, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); smooth(g.TEXTURE_2D); }
  for (const i of [2, 3]) { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D_ARRAY, sheets[i]); g.texStorage3D(g.TEXTURE_2D_ARRAY, LEVELS, g.SRGB8_ALPHA8, art, art, slots); smooth(g.TEXTURE_2D_ARRAY); }
  let table: { color: number[]; at: [number, number, number, number] } = { color: [1, 1, 1], at: [0, 0, 0, 0] }, back = false;

  /** All records' samples lie in one array: a layer for each, a row for every ${W} samples, silent until they are put in. */
  function lay() {
    const rows = Math.max(1, ...pressed.map((p) => (p ? (p.from.at(-1)! + ROOM) / W : 1)));
    [0, 1].forEach((i) => {
      g!.activeTexture(g!.TEXTURE0 + i); g!.deleteTexture(sheets[i]); sheets[i] = g!.createTexture(); g!.bindTexture(g!.TEXTURE_2D_ARRAY, sheets[i]);
      g!.texStorage3D(g!.TEXTURE_2D_ARRAY, 1, g!.R16F, W, i ? Math.ceil(rows / BLOCK) : rows, slots);
      for (const f of [g!.TEXTURE_MIN_FILTER, g!.TEXTURE_MAG_FILTER]) g!.texParameteri(g!.TEXTURE_2D_ARRAY, f, g!.NEAREST);
    });
    pressed.forEach((p, s) => p?.data.forEach((_, t) => put(s, t)));
  }
  function put(slot: number, track: number) {
    const p = pressed[slot]!;
    [p.data[track], p.loud[track]].forEach((d, i) => {
      if (!d) return;
      const whole = Math.floor(d.length / W), y = p.from[track] / W / (i ? BLOCK : 1), rest = d.length - whole * W;
      g!.activeTexture(g!.TEXTURE0 + i); g!.bindTexture(g!.TEXTURE_2D_ARRAY, sheets[i]);
      if (whole) g!.texSubImage3D(g!.TEXTURE_2D_ARRAY, 0, 0, y, slot, W, whole, 1, g!.RED, g!.FLOAT, d, 0);
      if (rest) g!.texSubImage3D(g!.TEXTURE_2D_ARRAY, 0, 0, y + whole, slot, rest, 1, 1, g!.RED, g!.FLOAT, d, whole * W);
    });
  }
  const picture = (unit: number, slot: number, c: HTMLCanvasElement) => {
    let from = c;
    if (c.width !== art) { from = document.createElement("canvas"); from.width = from.height = art; const x = from.getContext("2d")!; x.imageSmoothingQuality = "high"; x.drawImage(c, 0, 0, art, art); }
    g.activeTexture(g.TEXTURE0 + unit); g.texSubImage3D(g.TEXTURE_2D_ARRAY, 0, 0, 0, slot, art, art, 1, g.RGBA, g.UNSIGNED_BYTE, from); g.generateMipmap(g.TEXTURE_2D_ARRAY);
  };
  type Target = { tex: WebGLTexture; fb: WebGLFramebuffer };
  let one: Target | null = null, sum: Target | null = null;
  // One view with the light as numbers, not screen values, so that things can be laid over each other; without float colors the screen's own format does that sum.
  const target = (): Target => {
    const tex = g.createTexture()!, fb = g.createFramebuffer()!;
    g.activeTexture(g.TEXTURE5); g.bindTexture(g.TEXTURE_2D, tex); g.texStorage2D(g.TEXTURE_2D, 1, float ? g.RGBA16F : g.SRGB8_ALPHA8, canvas.width, canvas.height);
    for (const f of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, f, g.NEAREST);
    g.bindFramebuffer(g.FRAMEBUFFER, fb); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, tex, 0);
    return { tex, fb };
  };
  const drop = () => { for (const t of [one, sum]) if (t) { g.deleteTexture(t.tex); g.deleteFramebuffer(t.fb); } one = sum = null; };
  const fill = () => g.drawArrays(g.TRIANGLES, 0, 3);

  /** One view, from the paper up. */
  function layer(v: View, jit: [number, number], soft: [number, number]) {
    const w = canvas.width, h = canvas.height, f = unit([v.at[0] - v.eye[0], v.at[1] - v.eye[1], v.at[2] - v.eye[2]]), s = unit(cross(f, v.up ?? [0, 1, 0])), t = cross(s, f), top = [...v.things].sort((a, b) => b.z - a.z).slice(0, 8), foc = 0.5 / Math.tan((v.fov * Math.PI) / 360);
    const inks = pressed.map((p) => p?.look.colors.map(linear) ?? [[0, 0, 0], [0, 0, 0], [0, 0, 0]]), hue = top.flatMap((o) => (o.kind === "sleeve" ? [0, 0, 0, 0] : pressed[o.slot]?.look.style === "clear" ? [...inks[o.slot][0].map((x) => x * 0.9), 1] : [0, 0, 0, 1]));
    const p = v.needle, post: V3 = [POST[0] + (p?.ox ?? 0), POST[1] + (p?.oy ?? 0), 0], tip: V3 = p ? [p.x, p.y, p.z] : [0, 0, 0], list = p ? pipes(tip, post) : null;
    const use = (q: Program) => {
      q.check(); g!.useProgram(q.p);
      g!.uniform2f(q.u("uRes"), w, h); g!.uniform2f(q.u("uJit"), ...jit); g!.uniform2f(q.u("uSoft"), ...soft); g!.uniformMatrix3fv(q.u("uCam"), false, [...s, ...t, ...f]); g!.uniform3f(q.u("uEye"), ...v.eye); g!.uniform1f(q.u("uFoc"), foc);
      g!.uniform2f(q.u("uLamps"), ...(v.lamps ?? [0, 0])); g!.uniform3fv(q.u("uPaper"), table.color); g!.uniform3fv(q.u("uShell"), inks[0][1]);
      g!.uniform1i(q.u("uN"), top.length); if (top.length) { g!.uniform4fv(q.u("uObj[0]"), top.flatMap((o) => [o.x, o.y, o.z, o.kind === "disc" ? o.spin % (Math.PI * 2) : o.turn])); g!.uniform4fv(q.u("uHue[0]"), hue); }
      g!.uniform1f(q.u("uArm"), p ? 1 : 0);
      if (list) { g!.uniform3f(q.u("uTip"), ...tip); g!.uniform3f(q.u("uPost"), ...post); g!.uniform4fv(q.u("uFrom[0]"), list.flatMap((k) => k.slice(0, 4))); g!.uniform4fv(q.u("uTo[0]"), list.flatMap((k) => k.slice(4))); }
      return q;
    };
    /** Only the part of the picture the arm can be in; `over` is the mirror it is seen in. */
    const near = (over?: number) => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [x, y, z, r] of list!.flatMap((k) => [k.slice(0, 4), k.slice(4)]).concat([[...tip.map((c, i) => c + ((post[i] - tip[i]) / Math.hypot(post[0] - tip[0], post[1] - tip[1])) * (i < 2 ? 20 : 0)), 20]])) {
        const d = [x - v.eye[0], y - v.eye[1], (over === undefined ? z : 2 * over - z) - v.eye[2]], far = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
        if (far < r * 1.5 + 1) return g!.scissor(0, 0, w, h);
        const k = (foc * h) / far, cx = w / 2 + (d[0] * s[0] + d[1] * s[1] + d[2] * s[2]) * k, cy = h / 2 + (d[0] * t[0] + d[1] * t[1] + d[2] * t[2]) * k, room = (r * foc * h * 1.1) / (far - r) + 3;
        x0 = Math.min(x0, cx - room); x1 = Math.max(x1, cx + room); y0 = Math.min(y0, cy - room); y1 = Math.max(y1, cy + room);
      }
      x0 = Math.floor(Math.max(0, x0)); y0 = Math.floor(Math.max(0, y0));
      g!.scissor(x0, y0, Math.max(0, Math.ceil(Math.min(w, x1)) - x0), Math.max(0, Math.ceil(Math.min(h, y1)) - y0));
    };
    g!.disable(g!.BLEND);
    const ground = use(paper()); g!.uniform4f(ground.u("uArtAt"), ...table.at); fill();
    for (let i = top.length - 1; i >= 0; i--) {
      const o = top[i];
      if (o.kind === "sleeve") { const q = use(cover()); g!.uniform1i(q.u("uI"), i); g!.uniform1i(q.u("uSlot"), o.slot); g!.uniform1f(q.u("uBack"), back ? 1 : 0); fill(); continue; }
      const d = pressed[o.slot];
      if (!d) continue;
      const q = use(disc(d.look.style)), { segs, total } = d.side, end = segs.at(-1)!;
      g!.uniform1i(q.u("uI"), i); g!.uniform1i(q.u("uSlot"), o.slot); g!.uniform3fv(q.u("uInk[0]"), inks[o.slot].flat()); g!.uniform1i(q.u("uSegs"), segs.length + 1); g!.uniform4f(q.u("uCut"), d.side.swing, d.side.half, d.side.pitch, total);
      // The closed groove at the end: a last stretch that hardly moves in.
      g!.uniform4fv(q.u("uSeg[0]"), [...segs.flatMap((k) => [k.from, k.r, k.pitch, k.track < 0 ? -1 : d.from[k.track]]), total, end.r - (end.samples / TURN) * end.pitch, 60, -1]); g!.uniform1fv(q.u("uLen[0]"), [...segs.map((k) => (k.track < 0 ? 1 : d.side.loops[k.track])), 1]);
      if (d.look.style === "clear") {
        // What lies below is dyed first, then the light on the disc goes over it.
        g!.enable(g!.BLEND); g!.blendFunc(g!.ZERO, g!.SRC_COLOR); g!.uniform1f(q.u("uTint"), 1); fill(); g!.blendFunc(g!.ONE, g!.ONE);
      }
      g!.uniform1f(q.u("uTint"), 0); fill();
      if (p) { const a = use(arm()); g!.enable(g!.BLEND); g!.blendFunc(g!.SRC_ALPHA, g!.ONE_MINUS_SRC_ALPHA); g!.uniform1i(a.u("uI"), i); g!.uniform1f(a.u("uMirror"), 1); g!.enable(g!.SCISSOR_TEST); near(o.z); fill(); g!.disable(g!.SCISSOR_TEST); }
      g!.disable(g!.BLEND);
    }
    if (p) { const a = use(arm()); g!.uniform1f(a.u("uMirror"), 0); g!.enable(g!.SCISSOR_TEST); near(); fill(); g!.disable(g!.SCISSOR_TEST); }
  }
  /** Hands `from` on to `to`, null being the screen. */
  const hand = (from: Target, to: Target | null, share: number) => { const q = last(); q.check(); g.bindFramebuffer(g.FRAMEBUFFER, to?.fb ?? null); g.useProgram(q.p); g.activeTexture(g.TEXTURE5); g.bindTexture(g.TEXTURE_2D, from.tex); g.uniform1f(q.u("uShare"), share); g.uniform1f(q.u("uTone"), to ? 0 : 1); fill(); g.bindTexture(g.TEXTURE_2D, null); };
  return {
    ready,
    prepare: (n) => new Promise((ok, no) => { const ask = () => { try { if (ready(n)) ok(); else setTimeout(ask, 30); } catch (e) { no(e); } }; ask(); }),
    press(slot, side, waves, look, label) {
      let from = 0;
      const p: Pressed = { side, from: side.loops.map((n) => { const at = from; from += Math.ceil(n / ROOM) * ROOM; return at; }), data: side.loops.map((_, i) => waves?.[i] ?? null), loud: side.loops.map((_, i) => (waves ? loudOf(waves[i]) : null)), look };
      pressed[slot] = p; lay(); picture(2, slot, label);
    },
    wave(slot, track, data, loud) { const p = pressed[slot]; if (!p) return; p.data[track] = data; p.loud[track] = loud; put(slot, track); },
    look(slot, v) { const p = pressed[slot]; if (p) p.look = v; }, label: (slot, c) => picture(2, slot, c), sleeve: (slot, c) => picture(3, slot, c),
    spine(c) { back = true; g.activeTexture(g.TEXTURE6); g.bindTexture(g.TEXTURE_2D, spine); g.texImage2D(g.TEXTURE_2D, 0, g.SRGB8_ALPHA8, g.RGBA, g.UNSIGNED_BYTE, c); g.generateMipmap(g.TEXTURE_2D); },
    table(color, c = null, w = 0, x = 0, y = 0) {
      table = { color: linear(color), at: [x, y, c ? w : 0, c ? (w * c.height) / c.width : 0] };
      if (c) { g.activeTexture(g.TEXTURE4); g.bindTexture(g.TEXTURE_2D, sheets[4]); g.texImage2D(g.TEXTURE_2D, 0, g.SRGB8_ALPHA8, g.RGBA, g.UNSIGNED_BYTE, c); g.generateMipmap(g.TEXTURE_2D); }
    },
    size(w, h) { canvas.width = w; canvas.height = h; drop(); },
    draw(view, n = 1) {
      const many = float ? n : 1, j = (i: number, k: number) => ((i * k + 0.5) % 1) - 0.5;
      g.viewport(0, 0, canvas.width, canvas.height);
      one ??= target();
      if (many > 1) { sum ??= target(); g.bindFramebuffer(g.FRAMEBUFFER, sum.fb); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); }
      for (let i = 0; i < many; i++) {
        g.activeTexture(g.TEXTURE5); g.bindTexture(g.TEXTURE_2D, null); g.bindFramebuffer(g.FRAMEBUFFER, one.fb);
        layer(view(i), many > 1 ? [j(i, 0.754878), j(i, 0.56984)] : [0, 0], many > 1 ? [j(i, 0.618034) * 0.03, j(i, 0.4142136) * 0.03] : [0, 0]);
        if (many > 1) { g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); hand(one, sum, 1 / many); g.disable(g.BLEND); }
      }
      hand(many > 1 ? sum! : one, null, 1);
    },
    close() { drop(); sheets.forEach((t) => g.deleteTexture(t)); g.deleteTexture(spine); built.forEach((p) => g.deleteProgram(p.p)); built.clear(); },
  };
}
