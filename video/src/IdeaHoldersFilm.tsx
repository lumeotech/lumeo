import React, { useLayoutEffect, useRef } from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from "remotion";
import { DISPLAY, TEXT, io } from "./Ad";
import { pop } from "./Finish";
import { Coin, lin } from "./RealShared";
import map from "./map-takes.json";

/**
 * The Lumeo mark drawn by the projects that have a page on Lumeo. 15 s at 30 frames a second, 100 beats a minute.
 * Real: one stud per project on the live map (lumeo.technology/map), no more and no fewer, as
 * the site's /api/map returned them on 2026-12-23 ("hubs" in map-takes.json): in the site's own order, but for the one the pull back starts on, which has a page its team
 * has not claimed. A stud wears the project's own kit: accent on
 * the face, the lighter of ground and text on the rim. Where the site found no accent the face is the kit's ground, and
 * where it found no colors at all the stud is plain steel. The studs stand on the twelve rays of the site's own mark
 * (public/lumeo-icon.svg); until a project's stud lands its place is an empty, colorless socket. No names, no logos, no count: the pages are made from public data, and the film does not say
 * these teams work with Lumeo.
 * Its look is "minted wall": coin blanks with a rim and a mint's cartwheel lustre, pressed into aubergine lacquer over
 * an engraved sunburst (in the pull back, into one great struck medal), all drawn by the shaders below; every cut is a coin-press strike. The glossy coin is the only 3D.
 */
export const HOLDERS_FRAMES = 450, HOLDERS_CUTS = [0, 72, 306, 378];
const CREAM = "#FFF3E6", GOLD = "#FFB54D", LEAD = 5;

/* ---------------- the projects' places ---------------- */
type Rgb = [number, number, number];
const rgb = (h: string): Rgb => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2) as Rgb;
const lum = (c: Rgb) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const HUBS = map.hubs, N = HUBS.length, RAD = 15, STEEL = rgb("#A9B0BC");
/** The site's stand-ins for a color it did not find (src/lib of the Hub): not a project's own. */
const NEUTRAL = ["#1b1715", "#d9d2c7", "#f5f1ea"], own = (h: string) => !NEUTRAL.includes(h.toLowerCase());
/** The project the pull back starts on: unclaimed, and bright. */
const FIRST = HUBS.findIndex((h) => !h.claimed && h.c[1] === "#55F2E7");
const INKS = [HUBS[FIRST], ...HUBS.filter((_, i) => i !== FIRST)].map(({ c: [ground, accent, text] }) => {
  const [a, b] = [ground, text].map((h) => (own(h) ? rgb(h) : null));
  if (!own(accent) && !a && !b) return { face: STEEL, rim: STEEL };
  const face = own(accent) ? rgb(accent) : a ?? b!, rims = [a, b].filter((c) => c !== null).sort((p, q) => lum(q) - lum(p));
  return { face, rim: rims[0] ?? face };
});
/** Columns of one and two studs in turn along every ray, ending inside its round ends; nearest to the first stud first, so the picture grows out from it. */
const AT = Array.from({ length: 12 }, (_, ray) => {
  const n = Math.floor(N / 12) + (Math.floor(((ray + 1) * (N % 12)) / 12) > Math.floor((ray * (N % 12)) / 12) ? 1 : 0), cols: number[] = [];
  for (let left = n, one = n % 3 !== 2; left > 0; one = !one) { cols.push(one ? 1 : 2); left -= one ? 1 : 2; }
  const end = (c: number) => (c === 1 ? 36.5 - RAD : 7), from = 172 - end(cols[0]), to = 369.8 + end(cols[cols.length - 1]), a = ((ray + 6) * Math.PI) / 6;
  return cols.flatMap((c, col) => (c === 1 ? [0] : [-20.4, 20.4]).map((side) => { const r = from + ((to - from) * col) / (cols.length - 1); return { col, ray, x: 512 + r * Math.cos(a) - side * Math.sin(a), y: 512 + r * Math.sin(a) + side * Math.cos(a) }; }));
}).flat();
const START = { ...AT.find((p) => p.ray === 1 && p.col === 4)! }, far = (p: { x: number; y: number }) => Math.hypot(p.x - START.x, p.y - START.y);
AT.sort((p, q) => far(p) - far(q));
if (AT.length !== N) throw new Error(`${AT.length} places for ${N} projects`);
/** The frame each stud lands on: the first few on the beat (the music has the same list), then a steady rush. */
const EARLY = [117, 122, 126, 131, 135, 140, 144], FLOOD = 250;
const LANDS = AT.map((_, i) => (i === 0 ? -99 : i <= EARLY.length ? EARLY[i - 1] : 144 + ((FLOOD - 144) * (i - EARLY.length)) / (N - 1 - EARLY.length)));

/* ---------------- the wall ---------------- */
type Cam = { x: number; y: number; k: number };
const COMMON = `#version 300 es
precision highp float;
uniform vec3 cam; uniform float t;
const vec2 SUN = vec2(.62, .78);           // where shadows fall
vec3 lin3(vec3 c){ return pow(c, vec3(2.2)); }
vec3 tone(vec3 c){ c = c * (1. + c * .12) / (1. + c * .42); return pow(clamp(c * 1.12, 0., 1.), vec3(1. / 2.2)); }
float box(vec2 p, vec2 c, vec2 h, float e){ vec2 d = abs(p - c) - h; return smoothstep(e, -e, max(d.x, d.y)); }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
// the window light: hard bars lying across everything, moving less than the wall does
float window(vec2 scr){ vec2 s = rot(.42) * (scr - vec2(960., 540.) + vec2(cam.x - 960., 0.) * .06); float m = t * 4.2;
  float g = 0.; for (int i = -1; i <= 1; i++) { float x = mod(m, 1700.) + float(i) * 1700.; g += box(s, vec2(-560. + x, 0.), vec2(120., 3000.), 1.5) + .8 * box(s, vec2(-400. + x, 0.), vec2(16., 3000.), 1.5); } return g; }
// the room the metal mirrors: one big hard softbox, a thin strip, a warm floor
float env(vec3 d){
  vec2 p = rot(-.5) * d.xy; float m = sin(t * .021) * .22;
  return .12 + .34 * smoothstep(.5, -.9, d.y) + 2.3 * box(p, vec2(-.1 + m, -.5), vec2(.62, .17), .02) + 1.1 * box(p, vec2(.2 + m, -.13), vec2(.7, .025), .012) + .75 * box(p, vec2(-.05 - m, .62), vec2(.6, .07), .03); }
`;
const WALL_VERT = `#version 300 es
void main(){ gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }`;
const WALL_FRAG = `${COMMON}
out vec4 o; uniform float medal;
// one weight of the engraving: a dark cut with a bright lip, n waved rays around the heart
float cutline(float a, float r, float n){ float q = fract((a / 6.28318 + .0045 * sin(r * .045) + .0016 * sin(r * .31)) * n); return smoothstep(.22, .0, abs(q - .5)) - .75 * smoothstep(.16, .0, abs(q - .78)); }
vec3 wall(vec2 scr){
  vec2 p = (scr - cam.xy) / cam.z - 512.; float r = max(length(p), .5), a = atan(p.y, p.x);
  // an engraved sunburst under the lacquer, turned on a rose engine; closer up, finer lines are found between the lines
  float lod = log2(r * 6.28318 / 90. * cam.z / 15.), lo = clamp(floor(lod), 0., 12.), n = 90. * exp2(lo), fr = clamp(lod - lo, 0., 1.);
  float g = mix(cutline(a, r, n), cutline(a, r, n * 2.), smoothstep(.55, 1., fr)) * smoothstep(-1.2, .2, lod);
  float la = -.75 + t * .011, wedge = pow(abs(cos(a - la)), 6.) + .7 * pow(abs(cos(a - la - 1.35)), 16.);
  vec3 deep = lin3(vec3(.105, .03, .115)), lit = lin3(vec3(.36, .085, .29));
  vec3 c = mix(deep, lit, .12 + .55 * wedge) * (1. + g * (.38 + .3 * wedge)) + vec3(.5, .17, .36) * .05 * window(scr);
  float vg = length((scr - vec2(960., 500.)) / vec2(1250., 860.)); return c * (1. - .55 * smoothstep(.55, 1.25, vg)); }
// how far a point is from the nearest of the mark's rays, and which way
vec3 ray(vec2 p){ float k = round(atan(p.y, p.x) / .5235988) * .5235988; vec2 d = vec2(cos(k), sin(k)), q = p - clamp(dot(p, d), 172., 369.8) * d; float l = max(length(q), .01); return vec3(l - 36.55, q / l); }
float band(float x, float a, float b, float w){ return smoothstep(a - w, a + w, x) - smoothstep(b - w, b + w, x); }
// the wall as one great struck medal: polished petals between the rays, a heart, and rims that run off the frame
vec3 struck(vec2 scr){
  vec2 p = (scr - cam.xy) / cam.z - 512.; float r = max(length(p), .5), a = atan(p.y, p.x), w = max(.35, .6 / cam.z); vec2 out2 = p / r, side = vec2(-out2.y, out2.x); vec3 rd = ray(p);
  float lod = log2(r * 6.28318 / 90. * cam.z / 13.), lo = clamp(floor(lod), 0., 12.), g = mix(cutline(a, r, 90. * exp2(lo)), cutline(a, r, 180. * exp2(lo)), smoothstep(.55, 1., lod - lo));
  float petal = smoothstep(3. - w, 3. + w, rd.x) * band(r, 150., 416., w), wallc = petal * (1. - smoothstep(8. - w, 8. + w, rd.x)), heart = 1. - smoothstep(136. - w, 136. + w, r);
  vec2 n = -rd.yz * 1.05 * wallc; n += petal * (1. - wallc) * (-out2 * band(r, 149., 155., w) + out2 * band(r, 410., 417., w) + side * .05 * g);
  n += heart * (out2 * (.3 * r / 136. + band(r, 129., 137., w)) - out2 * band(r, 96., 101., w) + out2 * band(r, 101., 106., w));
  // rims: a reeded one, then a plain one, and so on outward
  float q = r - 424., id = floor(q / 62.), m = q - id * 62., rim = step(0., q) * band(m, 2., 55., w), reed = step(.5, mod(id + 1., 2.));
  float reeds = floor(150. * (1. + id * .14)), rs = sin(a * reeds);
  n += rim * (-out2 * band(m, 1., 7., w) + out2 * band(m, 50., 56., w) + band(m, 7., 50., w) * (out2 * (m - 28.) / 21. * .34 * (1. - reed) + side * rs * .7 * reed * band(m, 13., 44., w)));
  float top = max(max(petal, heart), rim);
  float e = env(reflect(-normalize(vec3(-(scr - vec2(960., 540.)) / 1500., 1.)), normalize(vec3(n, 1.))));
  float la = -.95 + t * .013, wheel = pow(abs(cos(a - la)), 5.) + .8 * pow(abs(cos(a - la - 1.2)), 14.);
  vec3 base = mix(vec3(.125, .022, .062), vec3(.2, .05, .042) * max(.4, 1. - .13 * max(id, 0.)), rim);
  vec3 c = base * (.2 + .75 * e + .8 * wheel * (1. + .3 * g) * (1. - .6 * rim) + .25 * window(scr)) * (1. + .22 * g * (1. - rim)) + vec3(1., .72, .55) * max(0., e - 1.1) * .1;
  // the floor the studs stand in: dark lacquer, with the petals' crisp shadow on it
  vec2 sp = p - SUN * 7.; float under = smoothstep(2. - w, 4. + w, ray(sp).x) * step(150., length(sp));
  return mix(lin3(vec3(.13, .035, .125)) * (1. - .55 * under), c, top); }
void main(){
  vec2 s = vec2(gl_FragCoord.x, 1080. - gl_FragCoord.y); vec3 c = vec3(0.);
  if (medal > .5) { for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++) c += tone(struck(s + (vec2(i, j) - 1.) / 3.)); o = vec4(c / 9., 1.); return; }
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) c += tone(wall(s + vec2(i, j) * .5 - .25));
  o = vec4(c / 4., 1.); }`;
const STUD_VERT = `#version 300 es
precision highp float;
uniform vec3 cam; uniform float rad;
layout(location = 0) in vec3 place; layout(location = 1) in vec3 face; layout(location = 2) in vec3 rim;
flat out float age, z, size; flat out vec3 fc, rc; out vec2 q;
void main(){
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  // how far above the wall a stud still is: 1 when it appears, 0 when struck
  age = place.z; z = age >= 0. ? 0. : pow(clamp(-age / 6., 0., 1.), 1.6); fc = face; rc = rim; size = rad * cam.z * (1. + .75 * z);
  q = corner * 2.4; vec2 s = place.xy * cam.z + cam.xy + q * size;
  gl_Position = age < -6. ? vec4(2., 2., 2., 1.) : vec4(s.x / 960. - 1., 1. - s.y / 540., 0., 1.); }`;
const STUD_FRAG = `${COMMON}
uniform int pass;   // 0 the stud, 1 its shadow, 2 an empty socket
flat in float age, z, size; flat in vec3 fc, rc; in vec2 q; out vec4 o;
float band2(float x, float a, float b, float w){ return smoothstep(a - w, a + w, x) - smoothstep(b - w, b + w, x); }
vec3 metal(vec2 q, float px, vec2 scr, float glint){
  float r = length(q); vec2 dir = r > 1e-4 ? q / r : vec2(0.); float a = atan(q.y, q.x);
  float fine = smoothstep(.02, .004, px), mid = smoothstep(.09, .025, px), w = max(px, .006), rim = smoothstep(.795 - w, .795 + w, r);
  float tilt = mix(.2 * r, -1.05, rim);
  tilt = mix(tilt, mix(-.55, .55, clamp((r - .835) / .105, 0., 1.)), smoothstep(.835 - w, .835 + w, r));
  tilt = mix(tilt, 1.35, smoothstep(.95 - w, .95 + w, r));
  vec3 n = vec3(dir * tilt, 1.);
  // a ring of struck beads inside the rim, only where the eye can see them
  float k = 64., ba = (fract(a / 6.28318 * k) - .5) / k * 6.28318 * .73; vec2 b = vec2(ba, r - .73) / .027;
  if (length(b) < 1.) n.xy = mix(n.xy, (vec2(-dir.y, dir.x) * b.x + dir * b.y) * 1.1, fine);
  n = normalize(n);
  float e = env(reflect(-normalize(vec3(-(scr - vec2(960., 540.)) / 2100., 1.)), n)), field = 1. - rim;
  // cartwheel lustre: the metal's radial flow lines light up in two opposite wedges that turn with the light
  float la = -2.25 + t * .012 + dot(scr, vec2(.00055, .00035));
  float flow = .82 + .18 * sin(a * 173. + 4. * sin(a * 31.)) * fine + .1 * sin(a * 61. + 1.3) * mid;
  float wheel = pow(abs(dot(dir, vec2(cos(la), sin(la)))), 7.) * smoothstep(.0, .3, r) * flow;
  float l = mix(e, .3 + e * .42 + 1.1 * wheel, field) * (1. + .05 * sin(r * 230.) * fine);
  l *= (1. - .45 * smoothstep(.72, .795, r) * field) * mix(1.15, 1., mid); l += .45 * window(scr);
  vec3 base = max(mix(fc, rc, rim), vec3(.012));
  vec3 c = base * l * 1.2 + vec3(1., .95, .88) * max(0., l - .95) * mix(.34, .55, rim);
  return c * (1. + glint * 1.2) + glint * .14; }
void main(){
  float px = 1. / size, r = length(q);
  if (pass == 2) {   // nobody here yet: a hole pressed in the floor, no color of anyone's
    vec2 d = q / max(r, .001); float w = px * .8, lip = band2(r, .8, .97, w), lit = dot(d, SUN) * (r < .885 ? 1. : -1.);
    vec3 c = mix(vec3(.004, .0015, .004) + vec3(.03, .012, .024) * smoothstep(-.2, 1., dot(q, SUN)), vec3(.13, .075, .11) * (.55 + 1.1 * max(0., lit) + .5 * window(vec2(gl_FragCoord.x, 1080. - gl_FragCoord.y))), lip);
    o = vec4(tone(c), 1.) * smoothstep(.97 + w, .97 - w, r); return; }
  if (pass == 1) {
    float soft = px + .03 + .3 * z, s = smoothstep(soft, -soft, length(q - SUN * (.25 + z)) - 1.) * (.8 - .35 * z); s = max(s, smoothstep(.2, 0., r - 1.) * .5 * (1. - z));
    o = vec4(vec3(1. - s * .72), 1.); return; }
  vec2 scr = vec2(gl_FragCoord.x, 1080. - gl_FragCoord.y); vec4 sum = vec4(0.); float glint = age < 0. ? .08 : exp(-age * .32);
  // four by four samples a pixel, so a glint does not flicker
  for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) { vec2 d = (vec2(i, j) - 1.5) / 4., p = q + d * px; if (length(p) < 1.) sum += vec4(tone(metal(p, px, scr + d, glint)), 1.); }
  sum /= 16.;
  if (age >= 0. && age < 9.) { float ring = smoothstep(.07 + px, 0., abs(r - 1. - age * .11)) * (1. - age / 9.) * (1. - sum.a) * .9; sum += vec4(tone(max(fc, vec3(.2))), 1.) * ring; }
  o = sum; }`;

/** The wall seen by a camera: world point 0,0 (the mark's own 1024 square) sits at cam.x, cam.y, `k` pixels to the unit. */
const Wall: React.FC<{ t: number; cam: Cam; age?: (i: number) => number; medal?: boolean }> = ({ t, cam, age = () => 999, medal = false }) => {
  const ref = useRef<HTMLCanvasElement>(null), kept = useRef<{ gl: WebGL2RenderingContext; wall: WebGLProgram; stud: WebGLProgram } | null>(null);
  useLayoutEffect(() => {
    if (!kept.current) {
      const gl = ref.current!.getContext("webgl2", { preserveDrawingBuffer: true, antialias: false })!; // not alpha: false, or Chrome drops the shot behind the strike as hidden
      const make = (...src: string[]) => { const p = gl.createProgram()!; src.forEach((c, i) => { const s = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER)!; gl.shaderSource(s, c); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader"); gl.attachShader(p, s); }); gl.linkProgram(p); return p; };
      kept.current = { gl, wall: make(WALL_VERT, WALL_FRAG), stud: make(STUD_VERT, STUD_FRAG) };
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    }
    const { gl, wall, stud } = kept.current;
    const set = (p: WebGLProgram) => { gl.useProgram(p); gl.uniform3f(gl.getUniformLocation(p, "cam"), cam.x, cam.y, cam.k); gl.uniform1f(gl.getUniformLocation(p, "t"), t); };
    [0, 1, 2].forEach((i) => gl.disableVertexAttribArray(i)); gl.disable(gl.BLEND); set(wall); gl.uniform1f(gl.getUniformLocation(wall, "medal"), Number(medal)); gl.drawArrays(gl.TRIANGLES, 0, 3);
    set(stud); gl.uniform1f(gl.getUniformLocation(stud, "rad"), RAD); gl.enable(gl.BLEND);
    const draw = (list: number[][], passes: number[]) => {
      if (!list.length) return;
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list.flat()), gl.DYNAMIC_DRAW);
      [0, 1, 2].forEach((i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12); gl.vertexAttribDivisor(i, 1); });
      for (const pass of passes) { gl.uniform1i(gl.getUniformLocation(stud, "pass"), pass); if (pass === 1) gl.blendFunc(gl.ZERO, gl.SRC_COLOR); else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, list.length); }
    };
    const all = AT.map((p, i) => [p.x, p.y, age(i), ...INKS[i].face, ...INKS[i].rim]);
    draw(all.filter((s) => s[2] < 0).map(([x, y, , ...ink]) => [x, y, 999, ...ink]), [2]);
    // the studs in the wall first, then the ones still falling, so a falling one throws its shadow on the rest
    draw(all.filter((s) => s[2] >= 0), [1, 0]); draw(all.filter((s) => s[2] >= -6 && s[2] < 0), [1, 0]);
    gl.finish();
  });
  return <canvas ref={ref} width={1920} height={1080} style={{ position: "absolute", inset: 0 }} />;
};
/** The camera that puts a world point at a place on the screen. */
const look = (w: { x: number; y: number }, x: number, y: number, k: number): Cam => ({ x: x - w.x * k, y: y - w.y * k, k });
const HEART = { x: 512, y: 512 };

/* ---------------- type ---------------- */
const Two: React.FC<{ f: number; lines: [string, string]; size: number; from?: number; out?: number }> = ({ f, lines, size, from, out }) => (
  <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.04, letterSpacing: "-0.045em", whiteSpace: "nowrap", opacity: out === undefined ? 1 : 1 - lin(f, out, out + 7) }}>
    {lines.map((l, k) => (
      <div key={k} style={{ overflow: "hidden", padding: `0 ${size * 0.1}px ${size * 0.14}px 0`, marginBottom: -size * 0.12 }}>
        <div style={{ transform: from === undefined ? undefined : `translateY(${(1 - io(f, from + k * 4, from + k * 4 + 14)) * 118}%)`, color: k ? GOLD : CREAM, textShadow: "0 5px 0 rgba(20,3,26,.55)" }}>{l}</div>
      </div>
    ))}
  </div>
);
const Small: React.FC<{ children: React.ReactNode; size?: number }> = ({ children, size = 36 }) => <div style={{ fontFamily: TEXT, fontWeight: 600, fontSize: size, lineHeight: 1.32, color: "#F5DCEA", whiteSpace: "nowrap" }}>{children}</div>;
/** A lacquer plate with a copper edge, screwed over the studs so the words stand clear of them. */
const Plate: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <div style={{ position: "absolute", left: 60, padding: "30px 40px 34px 50px", borderRadius: 26, background: "linear-gradient(168deg, #4A1748, #260A2B 46%, #1A061F)", boxShadow: "inset 0 0 0 3px #F0A45E, inset 0 0 0 5px rgba(20,3,26,.8), inset 0 9px 0 -4px rgba(255,214,235,.35), 20px 26px 0 rgba(14,2,18,.62)", ...style }}>{children}</div>
);
/** The glossy coin in the mark's empty heart, with its hard shadow on the wall. */
const Heart: React.FC<{ x: number; y: number; size: number; f: number }> = ({ x, y, size, f }) => (
  <>
    <div style={{ position: "absolute", left: x - size * 0.87, top: y - size * 0.84, width: size * 2, height: size * 2, borderRadius: "50%", background: "rgba(14,2,18,.72)" }} />
    <Coin x={x} y={y} size={size} turn={[0.16 + Math.sin(f / 26) * 0.04, -0.5 + f * 0.009]} />
  </>
);

/* ---------------- 1. the whole picture, close ---------------- */
const Opening: React.FC = () => {
  const f = useCurrentFrame(), x = 1330, y = 400;
  return (
    <AbsoluteFill>
      <Wall t={f} cam={look(HEART, x, y, 2.6 - f * 0.0024)} />
      <Heart x={x} y={y} size={278} f={f} />
      <Plate style={{ top: 634 }}><Two f={f} lines={["Every dot here", "is a real project."]} size={126} /><div style={{ marginTop: 26 }}><Small>All of them on Robinhood Chain</Small></div></Plate>
    </AbsoluteFill>
  );
};

/* ---------------- 2. one project, then all of them ---------------- */
const HERO = { x: 1190, y: 440 }, WORDS: [number, number | undefined, [string, string]][] = [[0, 109, ["This is", "one project."]], [111, 240, ["Each one has", "a page on Lumeo."]], [242, undefined, ["This is Robinhood", "Chain on Lumeo."]]];
/** How close the camera is, as frames and the logarithm of the scale: fast off the first stud, slow along the rays, then out to the whole mark. */
const KF = [92, 138, 222, 258], KL = [250 / RAD, 4.9, 2.75, 1.26].map(Math.log), KS = [0, -0.02, -0.012, 0];
const zoom = (f: number) => {
  if (f <= KF[0]) return KL[0]; if (f >= KF[3]) return KL[3];
  const i = KF.findIndex((k) => f < k) - 1, h = KF[i + 1] - KF[i], u = (f - KF[i]) / h, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * KL[i] + (u3 - 2 * u2 + u) * h * KS[i] + (3 * u2 - 2 * u3) * KL[i + 1] + (u3 - u2) * h * KS[i + 1];
};
const From: React.FC = () => {
  const f = useCurrentFrame() + HOLDERS_CUTS[1] - LEAD, l = zoom(f), p = (KL[0] - l) / (KL[0] - KL[3]), k = Math.exp(l) * (1 + 0.012 * lin(f, 258, 312)) * (1 + 0.03 * lin(f, 67, 92));
  const end = look(HEART, 1350, 540, Math.exp(KL[3])), x = HERO.x + (end.x + START.x * end.k - HERO.x) * p, y = HERO.y + (end.y + START.y * end.k - HERO.y) * p;
  return (
    <AbsoluteFill>
      <Wall t={f} cam={look(START, x, y, k)} age={(i) => f - LANDS[i]} medal />
      <Plate style={{ top: 744, width: 806, height: 276, paddingTop: 40 }}>
        {WORDS.map(([from, out, lines]) => (f >= from && (out === undefined || f < out + 7) ? <div key={from} style={{ position: "absolute", top: from ? 42 : 30 }}><Two f={f} lines={lines} size={from ? 86 : 100} from={from || undefined} out={out} /></div> : null))}
      </Plate>
    </AbsoluteFill>
  );
};

/* ---------------- 3. along the wall ---------------- */
const Along: React.FC = () => {
  const f = useCurrentFrame() + HOLDERS_CUTS[2] - LEAD, p = lin(f, 300, 391);
  return (
    <AbsoluteFill>
      <Wall t={f} cam={look({ x: 622 + 44 * p, y: 352 - 26 * p }, 960, 540, 4.4)} />
      <Plate style={{ top: 664 }}><Two f={f} lines={["Is yours", "up here?"]} size={140} from={304} /></Plate>
    </AbsoluteFill>
  );
};

/* ---------------- 4. the end card ---------------- */
const End: React.FC = () => {
  const f = useCurrentFrame() + HOLDERS_CUTS[3] - LEAD, pill = f < 390 ? 0 : pop(f, 390, 30, 170, 15);
  return (
    <AbsoluteFill>
      <Wall t={f + 60} cam={look(HEART, 530, 540, 1.2 + (f - 378) * 0.0003)} />
      <Heart x={530} y={540} size={118} f={f - 378} />
      <div style={{ position: "absolute", left: 1070, top: 250 }}><Two f={f} lines={["Find yours", "on the map."]} size={136} from={379} /></div>
      <div style={{ position: "absolute", left: 1072, top: 578, opacity: Math.min(1, pill * 2), transform: `translateY(${(1 - pill) * 26}px)`, background: "linear-gradient(172deg, #FFF6EA, #FFD9A6 55%, #F2A65A)", color: "#2A0B2E", fontFamily: DISPLAY, fontWeight: 800, fontSize: 56, letterSpacing: "-0.03em", padding: "18px 38px 24px", borderRadius: 18, boxShadow: "inset 0 3px 0 #fff, inset 0 -4px 0 rgba(140,60,20,.35), 14px 18px 0 rgba(14,2,18,.6)" }}>lumeo.technology/map</div>
      <div style={{ position: "absolute", left: 1074, top: 726, opacity: io(f, 394, 404) }}><Small>Pages drawn from public data<br />until a team claims its own.</Small></div>
    </AbsoluteFill>
  );
};

/** The cut: a coin-press strike. The next shot lands as a struck coin around its own subject, the frame jolts, and the coin opens past the edges. */
const DIES = [[0, 0, 0], [1190, 440, 330], [960, 540, 400], [530, 540, 452]];
const Strike: React.FC<{ shot: number; children: React.ReactNode }> = ({ shot, children }) => {
  const f = useCurrentFrame() - LEAD, [x, y, r0] = DIES[shot];
  if (!shot || f > 13) return <AbsoluteFill>{children}</AbsoluteFill>;
  const fall = f < 0 ? Math.pow(-f / LEAD, 1.5) : 0, open = Math.pow(lin(f, 3, 12), 2.2), r = r0 + 1500 * open, rim = 44 + 60 * open, at = `${x}px ${y}px`, teeth = (r + rim * 0.8) * 0.0262;
  return (
    <AbsoluteFill style={{ opacity: f < -4 ? 0.5 : 1, transform: `scale(${1 + fall * 0.9})`, transformOrigin: at }}>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}><circle cx={x + 30 + fall * 200} cy={y + 40 + fall * 250} r={r + rim} fill="#0E0212" fillOpacity={0.66 - fall * 0.35} /></svg>
      <AbsoluteFill style={{ clipPath: `circle(${r}px at ${at})` }}>{children}</AbsoluteFill>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <defs><linearGradient id="rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFF9EC" /><stop offset=".22" stopColor="#FFC46B" /><stop offset=".45" stopColor="#A8431F" /><stop offset=".6" stopColor="#FFDDA0" /><stop offset=".8" stopColor="#D0467E" /><stop offset="1" stopColor="#5B1E5E" /></linearGradient></defs>
        <circle cx={x} cy={y} r={r + rim / 2} fill="none" stroke="url(#rim)" strokeWidth={rim} />
        <circle cx={x} cy={y} r={r + rim * 0.8} fill="none" stroke="#3A0F33" strokeOpacity={0.55} strokeWidth={rim * 0.34} strokeDasharray={`${teeth} ${teeth}`} />
        <circle cx={x} cy={y} r={r + 2} fill="none" stroke="#FFF6E6" strokeWidth={4} />
        {f >= 0 && f < 5 && <circle cx={x} cy={y} r={r + rim + 14 + f * 70} fill="none" stroke="#FFE3B8" strokeOpacity={1 - f / 5} strokeWidth={14 - f * 2} />}
      </svg>
    </AbsoluteFill>
  );
};

const SHOTS = [Opening, From, Along, End];
export const IdeaHoldersFilm: React.FC = () => {
  const f = useCurrentFrame(), hit = HOLDERS_CUTS.slice(1).map((c) => f - c).find((d) => d >= 0 && d < 6) ?? 9, jolt = hit < 6 ? Math.exp(-hit * 0.75) : 0;
  return (
    <AbsoluteFill style={{ background: "#1A061F", overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: `translate(${jolt * 9}px, ${jolt * (hit % 2 ? -16 : 16)}px) scale(${1 + jolt * 0.03})` }}>
        {SHOTS.map((Shot, i) => {
          const from = HOLDERS_CUTS[i] - (i ? LEAD : 0), to = i < SHOTS.length - 1 ? HOLDERS_CUTS[i + 1] + 13 : HOLDERS_FRAMES;
          return <Sequence key={i} from={from} durationInFrames={to - from}><Strike shot={i}><Shot /></Strike></Sequence>;
        })}
      </AbsoluteFill>
      <Audio src={staticFile("audio/lumeo-idea-holders.wav")} />
    </AbsoluteFill>
  );
};
