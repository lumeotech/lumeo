"use client";

import { hexToRgb } from "@/lib/color";
import type { Img } from "@/lib/embroider";
import { FLATS, SPAN, type Block, type Moment } from "@/lib/ice";
import type { Wall } from "./scene";

/**
 * The studio the ice stands in, traced ray by ray: one hot color on the floor and the wall, a hard sun from behind on
 * the right, cool lamps around the camera. A ray bends into the ice, runs until it meets a crack, the logo or the far
 * side, and bends out again, so the wall and whatever is written on it are seen through the block. The ice itself is
 * lib/ice's field, melted up to the moment's level.
 */
export type View = { eye: [number, number, number]; at: [number, number, number]; fov: number; /** A lens this wide, sharp this far away; none is sharp everywhere. */ lens?: [number, number] };
export type Shot = Moment & {
  /** Seconds, for the water that runs. */
  time: number;
  /** How wet the skin is, 0 to 1. */
  wet: number;
  /** A drop in the air: where, and its radius. `long` stretches it as it lets go. */
  drop?: { x: number; y: number; z: number; r: number; long: number } | null;
  /** How far the block is turned to the camera, in radians. */
  turn?: number;
  /** Rings on the puddle: where, and how old in seconds. */
  rings?: { x: number; z: number; age: number }[];
};
export type Stage = {
  wear: (b: Block, print: Img) => void;
  /** The room's color, and what is written on its wall: a sheet whose alpha is the ink, `wide` units across, its middle at x, y. */
  look: (back: string, wall?: Omit<Wall, "ink"> & { ink?: string }) => void;
  size: (w: number, h: number) => void;
  view: (v: View) => void;
  /** `passes`: rays a pixel. A big picture can be gathered in parts, `from` one ray `to` another; it is shown once all are in. */
  draw: (s: Shot, passes?: number, from?: number, to?: number) => void;
  close: () => void;
};

const VERT = `#version 300 es
void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 0., 1.); }`;
const LAST = `#version 300 es
precision highp float; uniform sampler2D uA; out vec4 O;
void main() {
  vec3 c = texelFetch(uA, ivec2(gl_FragCoord.xy), 0).rgb;
  /* The film's shoulder: lamps go white, colors stay full. */
  c = clamp(c * (1. + c / 9.) / (1. + c * .24), 0., 1.);
  O = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)), 1.);
}`;
const n1 = (v: number) => v.toFixed(5);
const FRAG = (fine: boolean, drop: boolean) => `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uField, uInk, uWall;
uniform vec2 uSize, uJit; uniform vec3 uSunJit; uniform vec3 uEye, uAt, uBack, uWallInk, uHalf; uniform vec2 uLogo; uniform vec4 uWallBox, uDrop; uniform vec3 uRing[4];
uniform vec2 uLens, uTurn; uniform float uFov, uShare, uLevel, uSunk, uPuddle, uTime, uWet, uDeep, uLong;
out vec4 O;
#define EVENTS ${fine ? 12 : 7}
#define STEPS ${fine ? 90 : 44}
const float SPAN = ${n1(SPAN)}, ICE = 1.31, WATER = 1.333, BACK = -2.6, SIDE = 4.2, TOP = 4.4, FRONT = 6.5;
const vec3 SUN = normalize(vec3(.50, 1.42, -.60));
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

/* ---- the ice: lib/ice's toLogo, toAir and lastsAt, p in the block's own space ---- */
float logo2(vec2 p) { return textureLod(uField, vec2(p.x, -(p.y - uLogo.y)) / SPAN + .5, 0.).r; }
float logo(vec3 p) { vec2 w = vec2(logo2(p.xy), abs(p.z) - uDeep) + .010; return min(max(w.x, w.y), 0.) + length(max(w, 0.)) - .010; }
float air(vec3 p) {
  vec3 a = vec3(uHalf.x - abs(p.x), uHalf.y - p.y, uHalf.z - abs(p.z)), b = vec3(uHalf.x + abs(p.x), 1e3, uHalf.z + abs(p.z));
  float least = min(a.x, min(a.y, a.z)); vec3 s = 1. / (a * a) + 1. / (b * b); float sum = s.x + s.y + s.z, f;
  ${FLATS.map(([p, q, r, cut]) => `f = dot(vec3(${n1(Math.abs(p))}, ${n1(Math.max(0, q))}, ${n1(Math.abs(r))}), uHalf) - ${n1(cut)} - dot(vec3(${n1(p)}, ${n1(q)}, ${n1(r)}), p); least = min(least, f); sum += 1. / (f * f);`).join("\n  ")}
  return least <= 0. ? least : 1. / sqrt(sum);
}
/** Below zero in the ice that is left; b is how far the logo is. */
float ice(vec3 p, float b) { return max(uLevel * max(b, 0.) - (1. - uLevel) * air(p), uSunk - p.y); }
/* Four looks, in a loop: written out they would be four copies of the field for the compiler to chew. */
vec3 corner(int i) { return vec3(i == 0 || i == 3 ? 1. : -1., i > 1 ? 1. : -1., i == 1 || i == 3 ? 1. : -1.); }
vec3 faceN(vec3 p, bool core) { vec3 n = vec3(0.); for (int i = 0; i < 4; i++) { vec3 e = corner(i), q = p + e * (core ? .0020 : .0014); float b = logo(q); n += e * (core ? b : ice(q, b)); } return normalize(n); }

/* ---- water on it: beads that sit, and rills whose heads slide down ---- */
float dome(float d) { return d < 1. ? sqrt(1. - d * d) : 0.; }
float skin(vec2 u) {
  float h = 0.;
  for (int i = 0; i < 2; i++) { float m = i == 0 ? 11. : 27.; vec2 c = floor(u * m), f = u * m - c; float r = hash(c + m), z = .10 + .55 * r; if (r < (i == 0 ? .26 : .40)) h = max(h, .16 * z / m * dome(length((f - .5 - (1. - 2. * z) * (vec2(hash(c + 7.), hash(c + 13.)) - .5)) * vec2(1., .88)) / z)); }
  float k = floor(u.x * 8.), q = hash(vec2(k, 3.)), x = (k + .5 + .24 * sin(u.y * (9. + 5. * q) + q * 40.)) / 8., head = 1.5 * (1. - fract(uTime * (.10 + .22 * q) + q * 7.)) - .15, d = u.y - head;
  h = max(h, .0085 * dome(length(vec2(u.x - x, d * .62)) / .0135));
  if (d > 0.) h = max(h, .0042 * dome(abs(u.x - x) / (.0072 * exp(-d * 2.2))) * step(d, .7));
  return h;
}
vec3 wetN(vec3 p, vec3 n, float much) {
  if (much <= 0.) return n;
  bool side = abs(n.x) > abs(n.z); vec2 u = side ? vec2(p.z + 3.3, p.y) : vec2(p.x, p.y);
  if (abs(n.y) > .8) u = p.xz + 5.;
  vec2 g = vec2(0.); for (int i = 0; i < 3; i++) { vec2 o = vec2(i == 1, i == 2); g += skin(u + o * .0014) * (i == 0 ? vec2(-1.) : o); } g *= much / .0014;
  g = clamp(g, -.9, .9);
  return normalize(n - (abs(n.y) > .8 ? vec3(g.x, 0., g.y) : side ? vec3(0., g.y, g.x) : vec3(g, 0.)));
}

/* ---- the room ---- */
float box(vec2 p, vec2 c, vec2 h, float w) { vec2 d = abs(p - c) - h, s = smoothstep(vec2(w), vec2(-w), d); return s.x * s.y; }
float puddle(vec2 q) { float a = atan(q.y, q.x); return length(q) / (1.1 + .13 * sin(3. * a + .7) + .08 * sin(5. * a + 2.1) + .24 * cos(2. * a)); }
vec3 ground(vec2 q) { return uBack * (1.02 - .055 * length(q - vec2(.3, .2))); }
/* The block is turned in the room, and everything but the room is worked out in the block's own frame. */
vec3 turned(vec3 p) { return vec3(uTurn.x * p.x + uTurn.y * p.z, p.y, uTurn.x * p.z - uTurn.y * p.x); }
vec3 back(vec3 p) { return vec3(uTurn.x * p.x - uTurn.y * p.z, p.y, uTurn.x * p.z + uTurn.y * p.x); }
/** What a ray sees once it has left everything: floor, wall and lamps. */
vec3 room(vec3 p, vec3 d, float cold) {
  p = turned(p); d = turned(d);
  vec3 t3 = (mix(vec3(-SIDE, 0., BACK), vec3(SIDE, TOP, FRONT), step(0., d)) - p) / d; float t = min(t3.x, min(t3.y, t3.z)); vec3 q = p + d * t; const vec3 K = vec3(.90, .97, 1.);
  if (t == t3.y && d.y < 0.) return mix(ground(q.xz) * .96, vec3(.46, .84, 1.), cold * .60);
  if (t == t3.z && d.z < 0.) {
    /* A hard-edged patch of sun lies over the wall. */
    vec3 c = uBack * (.80 + .24 * step(q.x * .55 + 1.05, q.y + .35) * step(q.y - 3.3, q.x * .55)) * mix(.90, 1.06, clamp(q.y / 3., 0., 1.));
    /* Behind the block, where only a ray through the ice can see it, leans a cool card, as in any picture of a cold drink. */
    c = mix(c, vec3(.46, .86, 1.) * (.90 + .75 * step(abs(q.x * .8 + q.y - 1.25), .34)), cold * .84);
    vec2 u = (q.xy - uWallBox.xy) / uWallBox.zw + .5;
    if (all(greaterThan(u, vec2(0.))) && all(lessThan(u, vec2(1.)))) c = mix(c, uWallInk, textureLod(uWall, vec2(u.x, 1. - u.y), 0.).a);
    return c;
  }
  if (t == t3.y) return mix(vec3(.62, .70, .76), K * 5.5, box(q.xz, vec2(-.4, 1.1), vec2(2.1, .62), .02) + box(q.xz, vec2(.6, -1.1), vec2(1.5, .16), .02));
  float up = q.y / TOP;
  if (t == t3.x) { vec3 c = mix(uBack * .55, vec3(.60, .72, .80), smoothstep(.04, .5, up)); c = mix(c, vec3(.03, .05, .07), box(q.zy, vec2(.9, 1.9), vec2(1.25, 1.75), .02)); return mix(c, K * (d.x > 0. ? 4.6 : 5.2), box(q.zy, vec2(.9, 2.), vec2(d.x > 0. ? .42 : .78, 1.45), .02)); }
  vec3 c = mix(uBack * .4, vec3(.34, .42, .48), smoothstep(0., .5, up));
  c = mix(c, K * 5., box(q.xy, vec2(-2.3, 2.5), vec2(.86, 1.05), .02) * (1. - box(q.xy, vec2(-2.3, 2.5), vec2(.035, 1.1), .01)));
  return mix(c, K * 4., box(q.xy, vec2(2.7, 2.2), vec2(.16, 1.5), .02));
}

/* ---- marching ---- */
/** Where the ray runs through the block's box, or x > y. */
vec2 through(vec3 p, vec3 d) { vec3 lo = vec3(-uHalf.x, uSunk, -uHalf.z) - .004, hi = uHalf + .004, a = (lo - p) / d, b = (hi - p) / d, s = min(a, b), l = max(a, b); return vec2(max(max(s.x, s.y), max(s.z, 0.)), min(l.x, min(l.y, l.z))); }
${drop ? `float dropAt(vec3 p) { vec3 q = p - uDrop.xyz; float s = clamp(q.y / uDrop.w, -1., 4.); q.y /= q.y > 0. ? 1. + uLong : 1.; float neck = 1. - .62 * uLong * smoothstep(0., 1., s * .5); return (length(q / vec3(neck, 1., neck)) - uDrop.w) * .5; }
vec3 dropN(vec3 p) { vec3 n = vec3(0.); for (int i = 0; i < 4; i++) { vec3 e = corner(i); n += e * dropAt(p + e * uDrop.w * .01); } return normalize(n); }` : ""}
/* The loops below, and trace's, leave by their condition and never return from inside: Direct3D's compiler gets that wrong. Textures are read with textureLod for the same reason: a plain read in a loop makes it unroll the lot. */
/** Walks p on to where the ice or the logo starts, or, within the ice, to where it ends. 1 for the ice's face, 2 for the logo, 0 for neither before t. */
int meet(vec3 p, vec3 d, bool within, inout float t) {
  vec2 s = through(p, d); float far = within ? 1e3 : min(s.y, t), at = within ? .002 : s.x; int got = 0;
  for (int i = 0; i < STEPS && got == 0 && at <= far; i++) {
    vec3 q = p + d * at; float b = logo(q), a = within || uLevel < 1. ? ice(q, b) : 1e3; if (within) a = -a;
    if (b < (within ? .0005 : .0004) && (within || b < a + .0002)) got = 2; else if (a < (within ? .0003 : .0004)) got = 1; else at += min(a, b) * (within ? .95 : .92);
  }
  if (within && got == 0) got = 1;
  if (got > 0) t = at;
  return got;
}

vec3 paint(vec3 p) { return textureLod(uInk, vec2(p.x, -(p.y - uLogo.y)) / SPAN + .5, 0.).rgb; }
/** Cracks: flat, thin and jagged at the rim. xyz the way it faces, w how far out; and its middle and size. */
const vec4 CR[3] = vec4[3](vec4(.52, .30, .80, .0), vec4(-.62, .45, .64, .0), vec4(.30, -.80, .52, .0));
float crack(int i, vec3 p, vec3 d, float far, out vec3 n) {
  n = normalize(CR[i].xyz); vec3 c = i == 0 ? vec3(uHalf.x * .74, uHalf.y * .74, uHalf.z * .1) : i == 1 ? vec3(-uHalf.x * .80, uHalf.y * .30, uHalf.z * .25) : vec3(uHalf.x * .62, uHalf.y * .16, -uHalf.z * .3);
  float t = dot(c - p, n) / dot(d, n); if (t < .003 || t > far) return -1.;
  vec3 q = p + d * t - c, u = normalize(cross(n, vec3(0., 1., 0.))), v = cross(n, u); vec2 w = vec2(dot(q, u), dot(q, v)) / min(1., uHalf.y * .9);
  /* A shard: six straight cuts, none the same, smaller in a low block. */
  float cutBy = 0.; for (int k = 0; k < 6; k++) { float a = (float(k) + .75 * hash(vec2(float(k), float(i)))) * 1.0471976; cutBy = max(cutBy, dot(w, vec2(cos(a), sin(a))) / (.045 + .115 * hash(vec2(float(i) + 9., float(k))))); }
  return cutBy < 1. ? t : -1.;
}

${drop ? `/** How far to the drop, or 1e6 when the ray misses it or meets something sooner. */
float meetDrop(vec3 p, vec3 d, float most) {
  vec3 o = p - uDrop.xyz; float R = uDrop.w * (1.05 + uLong * 1.6), b = dot(o, d), h = b * b - dot(o, o) + R * R, got = 1e6;
  if (h > 0.) {
    float s = max(0., -b - sqrt(h)), end = min(most, -b + sqrt(h));
    for (int i = 0; i < 48 && got > 1e5 && s < end; i++) { float a = dropAt(p + d * s); if (a < uDrop.w * .0008) got = s; else s += a; }
  }
  return got;
}
/** Bends the ray into the drop, runs it to the far side and bends it out. False when the light stays in. */
bool pastDrop(inout vec3 p, inout vec3 d, vec3 n) {
  d = refract(d, n, 1. / WATER); p -= n * uDrop.w * .01; float s = uDrop.w * .02; bool on = true;
  for (int i = 0; i < 48 && on; i++) { float a = -dropAt(p + d * s); if (a < uDrop.w * .0005) on = false; else s += a; }
  p += d * s; vec3 m = dropN(p), r = refract(d, -m, WATER); bool goes = dot(r, r) > .5;
  d = goes ? r : reflect(d, -m); p += m * uDrop.w * .012; return goes;
}` : ""}

const vec3 EAT = vec3(1.05, .30, .17), GLOW = vec3(.40, .86, 1.), LEFT = normalize(vec3(-.5, .55, .8));
/* A ray on its way: where, which way, what it has gathered, what still gets through, and where it is: 0 air, 1 ice, 2 done. q, e and w: a look at the room it asks for, and what that counts. */
struct Ray { vec3 p, d, col, thr, q, e, w; int med; float cold; };
void add(inout Ray r, vec3 light) { r.col += r.thr * light; r.med = 2; }
void look(inout Ray r, vec3 p, vec3 d, float much) { r.q = p; r.e = d; r.w = r.thr * much; }

/* One loop for everything a ray can do, so that the march, the normals, the water and the room are each in the program once: written out per case they made it three times as slow to build.
   Where a ray lands on the floor it owes the sun's share and sends a second ray up to ask for it. Half the passes look straight at the sun: lit, or in shade. The others look a little to one side, and light that the ice then bends toward the sun is a bright line of its own. */
vec3 trace(vec3 p0, vec3 d0) {
  /* The drop and the room live in the room's space, the ice in the block's: they differ by how far the foot has melted. */
  vec3 LIFT = vec3(0., uSunk, 0.), up = vec3(0.), upD = vec3(0.), owed = vec3(0.); Ray r = Ray(p0, d0, vec3(0.), vec3(1.), p0, d0, vec3(0.), 0, 0.);
  /* sun: 0 for no second ray, 1 for one in the air, 2 and up for one in the ice. */
  int sun = 0, ev = 0;
  for (int i = 0; i < EVENTS + 8 && (r.med < 2 || sun > 0); i++) {
    bool eye = sun == 0, within = eye ? r.med == 1 : sun > 1; vec3 p = eye ? r.p : up, d = eye ? r.d : upD; r.w = vec3(0.);
    float down = eye && !within && d.y < 0. ? (uSunk - p.y) / d.y : 1e3, t = down; vec3 f = p - LIFT + d * down, n = vec3(0.), g = vec3(0.);
    int got = meet(p, d, within, t);
    if (eye && within) {
      for (int k = 0; k < 3; k++) { vec3 m; float s = crack(k, p, d, t, m); if (s > 0.) { t = s; n = m; got = 3; } }
      vec3 keep = exp(-EAT * t); r.col += r.thr * (1. - keep) * GLOW * .46; r.thr *= keep; r.cold = 1.;
    }
    if (got > 0) p += d * t;
    if (got == 1 || got == 2) { g = faceN(p, got == 2); n = g; if (eye && (got == 1 || !within)) n = wetN(p, g, uWet); }
    if (!eye) {
      float lit = -1.;
      if (!within && uSunJit.z < .5) lit = got == 0 ? uSunJit.z < -.5 ? 1. : 2. : uSunJit.z < -.5 && got == 1 ? .5 : 0.;
      else if (got != 1) lit = 0.;
      else {
        vec3 b = within ? refract(d, -g, ICE) : refract(d, g, 1. / ICE);
        if (within && dot(b, b) > .5) lit = dot(b, SUN) > .982 ? 7. : .3;
        else { upD = within ? reflect(d, -g) : b; up = p - g * .002; sun++; if (sun > 4) lit = 0.; }
      }
      if (lit >= 0.) { r.col += owed * mix(vec3(.40, .33, .38), vec3(1.), lit); sun = 0; }
    } else {
      ${drop ? "float fall = !within && uDrop.y < 90. ? meetDrop(r.p - LIFT, d, t) : 1e6;" : ""}
      if (got == 3) {
        if (dot(n, d) > 0.) n = -n;
        float R = min(.92, .16 + .84 * pow(1. + dot(n, d), 2.6)); look(r, p - LIFT, reflect(d, n), R); r.thr *= 1. - R; r.p = p + d * .002;
      } ${drop ? `else if (fall < 1e5) {
        vec3 q = r.p - LIFT + d * fall, e = d, m = dropN(q); float F = .02 + .98 * pow(clamp(1. + dot(d, m), 0., 1.), 5.);
        look(r, q, reflect(d, m), F); r.thr *= 1. - F;
        if (pastDrop(q, e, m)) { r.p = q + LIFT; r.d = e; } else add(r, GLOW * .6);
      } ` : ""}else if (got == 2) {
        vec3 k = paint(p);
        if (within) add(r, k * (.70 + .28 * g.y + .55 * max(0., dot(g, LEFT)) + 1.1 * max(0., dot(g, SUN))));
        else {
          if (dot(n, d) > -.02) n = g;
          float F = .04 + .96 * pow(1. - min(1., abs(dot(d, n))), 5.);
          look(r, p - LIFT, reflect(d, n), F * 1.15); add(r, k * (.62 + .30 * g.y + .5 * max(0., dot(n, LEFT)) + 1.25 * max(0., dot(n, SUN))));
        }
      } else if (got == 1 && within) {
        vec3 b = refract(d, -n, ICE);
        if (dot(b, b) < .5) { r.d = reflect(d, -n); if (dot(r.d, g) > 0.) r.d = reflect(r.d, g); r.p = p - g * .0022; }
        else if (p.y < uSunk + .004) add(r, ground(p.xz) * .55);
        else { r.d = b; r.p = p + g * .0022; r.med = 0; }
      } else if (got == 1) {
        if (dot(n, d) > -.02) n = g;
        float F = .055 + .945 * pow(1. - min(1., abs(dot(d, n))), 5.); vec3 b = reflect(d, n); if (dot(b, g) < 0.) b = reflect(d, g);
        look(r, p - LIFT, b, F); r.thr *= 1. - F; r.d = refract(d, n, 1. / ICE); r.p = p - g * .0022; r.med = 1;
      } else if (d.y < 0. && all(lessThan(abs(turned(f) - vec3(0., 0., (FRONT + BACK) * .5)), vec3(SIDE, 9., (FRONT - BACK) * .5)))) {
        float P = puddle(f.xz), rim = (uPuddle - P) * 1.1; vec3 u = normalize(cross(SUN, vec3(0., 0., 1.))), v = cross(SUN, u);
        owed = r.thr * mix(ground(f.xz), vec3(.46, .84, 1.), r.cold * .60); sun = 1; up = vec3(f.x, .003, f.z) + LIFT; upD = uSunJit.z > .5 ? normalize(SUN + (u * uSunJit.x + v * uSunJit.y) * .34) : SUN;
        if (rim < 0. || uPuddle <= 0.) r.med = 2;
        else {
          /* The water's face: level, rounded at its edge, ringed where drops land. */
          n = vec3(0., 1., 0.); vec2 e = vec2(.004, 0.), away = normalize(vec2(puddle(f.xz + e) - P, puddle(f.xz + e.yx) - P)); const float RIM = .05;
          if (rim < RIM) { float s = 1. - rim / RIM; n.xz += away * s * s * s * 1.5; }
          for (int k = 0; k < 4; k++) if (uRing[k].z >= 0.) { vec2 o = f.xz - uRing[k].xy; float l = length(o), a = l - uRing[k].z * .62; n.xz += o / max(l, 1e-3) * sin(a * 74.) * exp(-a * a * 160.) * .16 * exp(-uRing[k].z * 1.7); }
          n = normalize(n); if (dot(n, d) > -.02) n = vec3(0., 1., 0.);
          float F = .16 + .84 * pow(1. - max(0., -dot(d, n)), 2.2);
          owed *= (1. - F) * vec3(.86, .84, .88); r.thr *= F; r.d = reflect(d, n); r.d.y = abs(r.d.y) + 1e-4; r.p = f + LIFT + vec3(0., .002, 0.);
        }
      } else { look(r, r.p - LIFT, d, 1.); r.med = 2; }
      ev++;
      if (ev == EVENTS && r.med < 2) { if (r.med == 0) look(r, r.p - LIFT, r.d, 1.); else r.col += r.thr * GLOW * .5; r.med = 2; }
      if (r.w.x + r.w.y + r.w.z > 0.) r.col += r.w * room(r.q, r.e, r.cold);
    }
  }
  return r.col;
}

void main() {
  vec2 s = (gl_FragCoord.xy + uJit - uSize * .5) / uSize.y * 2.; vec3 f = normalize(uAt - uEye), r = normalize(cross(f, vec3(0., 1., 0.))), u = cross(r, f);
  vec3 d = f + (r * s.x + u * s.y) * tan(uFov * .5), o = (r * uSunJit.x + u * uSunJit.y) * uLens.x;
  vec3 c = trace(back(uEye + o) + vec3(0., uSunk, 0.), back(normalize(d * uLens.y - o)));
  O = vec4(min(c, 9.) * uShare, uShare);
}`;

const linear = (hex: string) => hexToRgb(hex).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
/** The logo's colors over the field's square, run out past the outline so the rounded edge has its color too. */
function inkOf({ w, h, rgba }: Img, n: number): Uint8Array<ArrayBuffer> {
  const long = Math.max(w, h), out: Uint8Array<ArrayBuffer> = new Uint8Array(n * n * 4);
  let edge: number[] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = Math.floor(((x + 0.5) / n - 0.5) * SPAN * long + w / 2), v = Math.floor(((y + 0.5) / n - 0.5) * SPAN * long + h / 2), i = y * n + x;
    if (u < 0 || v < 0 || u >= w || v >= h || rgba[(v * w + u) * 4 + 3] < 128) continue;
    for (let c = 0; c < 3; c++) out[i * 4 + c] = rgba[(v * w + u) * 4 + c];
    out[i * 4 + 3] = 255; edge.push(i);
  }
  for (let r = 0; r < 12 && edge.length; r++) { const more: number[] = []; for (const i of edge) for (const j of [i - 1, i + 1, i - n, i + n]) if (j >= 0 && j < n * n && !out[j * 4 + 3]) { out.copyWithin(j * 4, i * 4, i * 4 + 4); more.push(j); } edge = more; }
  return out;
}

/** `fine` for pictures that are saved; `drop` for a drop in the air, which only the film has and which makes the program slower to build. The first build of the program can take a computer many seconds, so it is waited for, not blocked on. */
export async function openStage(canvas: HTMLCanvasElement, fine = false, drop = false): Promise<Stage> {
  const g = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: true });
  if (!g || !g.getExtension("EXT_color_buffer_float") || !g.getExtension("OES_texture_float_linear")) throw new Error("WebGL 2 is needed");
  const program = (src: string) => {
    const p = g.createProgram()!;
    for (const [kind, text] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, src]] as const) { const s = g.createShader(kind)!; g.shaderSource(s, text); g.compileShader(s); g.attachShader(p, s); }
    g.linkProgram(p);
    return p;
  };
  const main = program(FRAG(fine, drop)), last = program(LAST), aside = g.getExtension("KHR_parallel_shader_compile");
  while (aside && !g.getProgramParameter(main, aside.COMPLETION_STATUS_KHR) && !g.isContextLost()) await new Promise((ok) => setTimeout(ok, 30));
  for (const p of [main, last]) if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p) || g.getAttachedShaders(p)?.map((s) => g.getShaderInfoLog(s)).join("") || "link");
  const at = (n: string) => g.getUniformLocation(main, n), [field, ink, wall, sum] = [0, 1, 2, 3].map(() => g.createTexture()), into = g.createFramebuffer();
  const hold = (unit: number, t: WebGLTexture) => { g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, t); };
  const smooth = () => { for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); };
  let now: View = { eye: [0, 0.8, 4], at: [0, 0.5, 0], fov: 0.5 }, w = 1, h = 1;
  g.useProgram(main); g.uniform1i(at("uField"), 0); g.uniform1i(at("uInk"), 1); g.uniform1i(at("uWall"), 2); g.uniform4f(at("uWallBox"), 0, 0, 0, 0);
  hold(2, wall!); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); smooth();
  return {
    wear(b, print) {
      hold(0, field!); g.texImage2D(g.TEXTURE_2D, 0, g.R32F, b.n, b.n, 0, g.RED, g.FLOAT, b.field); smooth();
      hold(1, ink!); g.texImage2D(g.TEXTURE_2D, 0, g.SRGB8_ALPHA8, b.n, b.n, 0, g.RGBA, g.UNSIGNED_BYTE, inkOf(print, b.n)); smooth();
      g.useProgram(main); g.uniform3f(at("uHalf"), b.half, b.tall, b.thick); g.uniform2f(at("uLogo"), 0, b.foot + b.h / 2); g.uniform1f(at("uDeep"), b.deep);
    },
    look(back, on) {
      g.useProgram(main); g.uniform3fv(at("uBack"), linear(back)); g.uniform3fv(at("uWallInk"), linear(on?.ink ?? "#FFFFFF").map((v) => v * 1.25));
      const sheet = on?.sheet; g.uniform4f(at("uWallBox"), on?.x ?? 0, on?.y ?? 0, on?.wide ?? 0, sheet ? (on!.wide * sheet.height) / sheet.width : 0);
      if (sheet) { hold(2, wall!); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, sheet); smooth(); }
    },
    size(a, b) {
      if (a === w && b === h) return;
      w = a; h = b;
      hold(3, sum!); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, w, h, 0, g.RGBA, g.HALF_FLOAT, null);
      for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, g.NEAREST);
      g.bindFramebuffer(g.FRAMEBUFFER, into); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, sum!, 0);
    },
    view(v) { now = v; },
    draw(s, passes = 1, from = 0, to = passes) {
      g.viewport(0, 0, w, h); hold(3, null as unknown as WebGLTexture); hold(0, field!); hold(1, ink!); hold(2, wall!);
      g.useProgram(main); g.bindFramebuffer(g.FRAMEBUFFER, into); if (!from) { g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); } g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE);
      g.uniform2f(at("uSize"), w, h); g.uniform3fv(at("uEye"), now.eye); g.uniform3fv(at("uAt"), now.at); g.uniform1f(at("uFov"), now.fov); g.uniform2f(at("uLens"), now.lens?.[0] ?? 0, now.lens?.[1] ?? 1);
      g.uniform1f(at("uLevel"), s.level); g.uniform1f(at("uSunk"), s.sunk); g.uniform1f(at("uPuddle"), s.puddle); g.uniform1f(at("uTime"), s.time); g.uniform1f(at("uWet"), s.wet);
      const c = Math.cos(s.turn ?? 0), n = Math.sin(s.turn ?? 0); g.uniform2f(at("uTurn"), c, n);
      const d = s.drop; g.uniform4f(at("uDrop"), d?.x ?? 0, d?.y ?? 99, d?.z ?? 0, d?.r ?? 0.01); g.uniform1f(at("uLong"), d?.long ?? 0);
      for (let i = 0; i < 4; i++) { const r = s.rings?.[i]; g.uniform3f(at(`uRing[${i}]`), r?.x ?? 0, r?.z ?? 0, r?.age ?? -1); }
      g.uniform1f(at("uShare"), 1 / passes);
      for (let i = from; i < to; i++) {
        const a = i * 2.39996, r = Math.sqrt((i + 0.5) / passes);
        g.uniform2f(at("uJit"), ((i * 0.754878 + 0.5) % 1) - 0.5, ((i * 0.56984 + 0.5) % 1) - 0.5); g.uniform3f(at("uSunJit"), Math.cos(a) * r, Math.sin(a) * r, passes < 4 ? -1 : i % 2); g.drawArrays(g.TRIANGLES, 0, 3);
      }
      // Reading one pixel waits for the drawing, so whoever calls can time it; finish() alone may return early.
      g.disable(g.BLEND); g.readPixels(0, 0, 1, 1, g.RGBA, g.FLOAT, new Float32Array(4));
      if (to < passes) return;
      // Resizing a canvas empties it, so that waits until there is a picture to put there.
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      g.bindFramebuffer(g.FRAMEBUFFER, null); g.useProgram(last); hold(3, sum!); g.uniform1i(g.getUniformLocation(last, "uA"), 3); g.drawArrays(g.TRIANGLES, 0, 3); g.finish();
    },
    close() { g.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}
