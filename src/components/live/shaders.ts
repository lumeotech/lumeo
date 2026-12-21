/**
 * The five scenes of /live. Each is one program over the same logo textures and the same sound: bass, middle, highs, 32
 * bands and the beat are uniforms, and every scene gives each of them its own visible job. Colors come in squared
 * (light adds up better that way) and `finish` takes them back.
 */
export const SCENES = [
  { id: "chrome", name: "Chrome", note: "Bass rolls across the metal, and each ring behind it is one band" },
  { id: "pixels", name: "Pixels", note: "Every column of tiles jumps to its own pitch" },
  { id: "glass", name: "Glass", note: "The logo bends the bars, harder on each beat" },
  { id: "tunnel", name: "Tunnel", note: "Rings in the logo's shape, thicker where it is loud" },
  { id: "record", name: "Record", note: "The last few seconds are cut into the grooves" },
] as const;
export type SceneId = (typeof SCENES)[number]["id"];

const SHARED = /* glsl */ `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform vec2 uSize; uniform vec3 uGround, uAccent, uExtra, uPale, uDeep;
uniform float uLight, uTime, uFlow, uLoud, uBass, uMid, uHigh, uSince, uHit, uFlash, uZoom, uDeepness, uBands[32];
uniform sampler2D uShape, uInk, uPast; uniform int uAA;
const float PI = 3.14159265;
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float band(float x) { x = clamp(x, 0.0, 30.999); int i = int(x); return mix(uBands[i], uBands[i + 1], fract(x)); }
// How far the beat's ring has come, as a soft peak at distance r from where it started.
float ring(float r, float speed, float thin) { float f = r - uSince * speed; return uHit * exp(-uSince * 2.6) * exp(-f * f * thin); }
// The outline's distance and how far the logo puffs up there, at a point of the logo.
vec2 shape(vec2 p) {
  // Past the edge of what was measured the outlines go on as circles.
  float far = max(length(p) - 0.49, 0.0); p *= 1.0 - far / max(length(p), 0.49);
  vec2 d = textureLod(uShape, vec2(p.x, -p.y) + 0.5, 0.0).rg;
  return vec2(d.x + far, sqrt(max(d.y, 0.0)));
}
// The same, cubic, so light running along an edge shows no steps.
vec2 shapeFine(vec2 p) {
  float far = max(length(p) - 0.49, 0.0); p *= 1.0 - far / max(length(p), 0.49);
  vec2 q = vec2(p.x, -p.y) + 0.5, n = vec2(512.0), u = q * n - 0.5, f = fract(u); u -= f;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, w3 = f * f * f / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0, w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3, a = (u - 0.5 + w1 / g0) / n, b = (u + 1.5 + w3 / g1) / n;
  vec2 d = g0.y * (g0.x * textureLod(uShape, a, 0.0).rg + g1.x * textureLod(uShape, vec2(b.x, a.y), 0.0).rg) + g1.y * (g0.x * textureLod(uShape, vec2(a.x, b.y), 0.0).rg + g1.x * textureLod(uShape, b, 0.0).rg);
  return vec2(d.x + far, sqrt(max(d.y, 0.0)));
}
vec2 slope(vec2 p) { const vec2 e = vec2(0.004, 0.0); return vec2(shapeFine(p + e.xy).x - shapeFine(p - e.xy).x, shapeFine(p + e.yx).x - shapeFine(p - e.yx).x) / (2.0 * e.x); }
vec3 tone(float t) { t = clamp(t, 0.0, 1.0); return mix(mix(uExtra, uAccent, smoothstep(0.05, 0.6, t)), mix(uAccent, uPale, 0.35), smoothstep(0.72, 1.0, t)); }
float panel(vec3 r, vec3 d, vec3 x, vec2 s, float soft) {
  float k = dot(r, d); if (k <= 0.0) return 0.0;
  vec3 y = cross(d, x); vec2 q = abs(vec2(dot(r, x), dot(r, y)) / k);
  return smoothstep(s.x + soft, s.x - soft, q.x) * smoothstep(s.y + soft, s.y - soft, q.y);
}
// A photo studio: a wide softbox above, a tall strip on the left, a low one on the right.
float studio(vec3 r) {
  return 1.5 * panel(r, normalize(vec3(-0.25, 0.95, 0.35)), vec3(1, 0, 0), vec2(1.1, 0.42), 0.10)
    + 1.2 * panel(r, normalize(vec3(-0.96, 0.15, 0.35)), vec3(0, 1, 0), vec2(1.3, 0.16), 0.05)
    + 0.7 * panel(r, normalize(vec3(0.85, -0.2, 0.5)), vec3(0, 1, 0), vec2(1.1, 0.10), 0.04)
    + 0.05 + 0.10 * smoothstep(-0.4, 1.0, r.y);
}
vec3 gloss(vec3 base, vec3 n, vec3 v, float metal, float occ) {
  vec3 r = reflect(-v, n); float f = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0), e = studio(r), d = clamp(dot(n, normalize(vec3(-0.35, 0.8, 0.55))), -1.0, 1.0) * 0.5 + 0.5;
  vec3 deep = base * 0.3, body = mix(deep, base * 1.12, smoothstep(0.1, 0.95, d)), mirror = mix(deep, base * 1.25, smoothstep(0.0, 1.0, e)) + base * e * 0.35 + uPale * max(e - 0.75, 0.0) * 0.9;
  return mix(body, mirror, metal) * occ + mix(vec3(0.045), vec3(0.0), metal) * e * 6.0 * (0.35 + f) * occ + uPale * f * e * 0.4 * occ;
}
vec3 backdrop() { return uLight > 0.5 ? uGround : uDeep; }
vec4 finish(vec3 c, vec2 at) { return vec4(sqrt(clamp(c, 0.0, 1.0)) + (hash(at) - 0.5) / 160.0, 1.0); }
vec3 roll(vec3 s) { return s / (1.0 + max(max(s.r, s.g), s.b) * 0.22) * 1.16; }
`;

/** Scenes drawn per pixel share this ending: `shade` gets the point from the middle, 1 at the shorter edge. */
const PER_PIXEL = /* glsl */ `
out vec4 color;
void main() {
  vec3 c = vec3(0); float n = float(uAA), m = min(uSize.x, uSize.y);
  for (int y = 0; y < uAA; y++) for (int x = 0; x < uAA; x++) c += roll(shade((2.0 * (gl_FragCoord.xy - 0.5 + (vec2(x, y) + 0.5) / n) - uSize) / m, 2.0 / m));
  color = finish(c / (n * n), gl_FragCoord.xy);
}`;

const CHROME = /* glsl */ `
const float PUFF = 0.11, ROUND = 0.02;
mat3 turn;
// What the sound does to the metal: bass rolls out from the middle, highs shiver, a beat sends one ring across.
float wave(vec2 p) {
  float r = length(p);
  return sin(r * 26.0 - uFlow * 7.0) * uBass * 0.009 + ring(r, 1.3, 160.0) * 0.040 + sin(p.x * 48.0 + uTime * 8.0) * sin(p.y * 48.0 - uTime * 6.0) * uHigh * 0.0012;
}
float solidOf(vec3 p, vec2 s) {
  float deep = uDeepness + PUFF * (1.0 - exp(-s.y / PUFF)) + wave(p.xy) * smoothstep(0.0, 0.05, s.y);
  float edge = min(ROUND, uDeepness * 0.8); vec2 w = vec2(s.x, abs(p.z) - deep) + edge;
  return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)) - edge;
}
// What the metal mirrors: a bright sky, a dark horizon, and a floor lit by the song, lows in the middle and highs at the sides.
vec3 room(vec3 r) {
  float y = r.y + 0.10 * sin(r.x * 2.4 + uFlow * 0.8) + 0.05, v = band(min(abs(r.x) * 1.1, 1.0) * 26.0);
  vec3 sky = mix(vec3(0.92, 0.93, 0.96), vec3(0.10, 0.10, 0.13), smoothstep(0.05, 0.85, y)) * mix(vec3(1), tone(0.8), 0.12);
  vec3 ground = mix(tone(0.85 - 0.8 * abs(r.x)) * (0.30 + 1.25 * v), uDeep * 0.5, smoothstep(-0.25, -0.02, y));
  return mix(ground, sky, smoothstep(-0.02, 0.05, y)) + 0.9 * panel(r, normalize(vec3(-0.3, 0.75, 0.6)), vec3(1, 0, 0), vec2(0.8, 0.13), 0.05);
}
vec3 wall(vec2 q, float px) {
  vec2 p = q * uZoom * 1.12; float d = shape(p).x, gap = 0.052, k = (d - 0.03) / gap, i = floor(k), f = abs(fract(k) - 0.5);
  vec3 c = backdrop() * (1.0 - 0.35 * smoothstep(0.5, 1.9, length(q)));
  if (d < 0.03) return c * 0.5;
  // Rings in the logo's own shape: the lowest band sits against the logo, the highest furthest out.
  float v = band(i * 2.2), thick = 0.05 + 0.38 * v * v, w = px * uZoom * 1.12 / gap, on = smoothstep(thick + w, thick - w, f);
  float lit = 0.17 + 1.7 * v * v + 2.4 * ring(d, 1.3, 90.0);
  vec3 ink = uLight > 0.5 ? mix(c, tone(0.15 + i * 0.06), clamp(lit, 0.0, 1.0)) : c + tone(0.15 + i * 0.06) * lit;
  return mix(c, ink, on * exp(-d * 0.9));
}
vec3 shade(vec2 q, float px) {
  // The camera stands still; the logo sways, swells with the bass and jumps on a beat.
  float beat = uHit * exp(-uSince * 7.0), size = 1.0 + 0.05 * uBass + 0.06 * beat;
  float y = 0.5 * sin(uFlow * 0.42) + 0.10 * beat, x = 0.14 + 0.10 * sin(uFlow * 0.31);
  turn = mat3(1.0, 0.0, 0.0, 0.0, cos(x), sin(x), 0.0, -sin(x), cos(x)) * mat3(cos(y), 0.0, -sin(y), 0.0, 1.0, 0.0, sin(y), 0.0, cos(y));
  mat3 back = transpose(turn);
  vec3 eye = vec3(0, 0, 3.0), at = vec3(q * uZoom, 0.0), ro = back * eye / size, rd = back * normalize(at - eye);
  // Only the box the logo lives in is walked through.
  vec3 inv = 1.0 / rd, box = vec3(0.40, 0.40, uDeepness + PUFF + 0.05), t0 = (-box - ro) * inv, t1 = (box - ro) * inv, lo = min(t0, t1), hi = max(t0, t1);
  float t = max(max(lo.x, lo.y), lo.z), end = min(min(hi.x, hi.y), hi.z); bool hit = false;
  if (t < end) {
    for (int i = 0; i < STEPS; i++) {
      vec3 p = ro + rd * t; float s = solidOf(p, shape(p.xy));
      if (s < 0.0012) { hit = true; break; }
      t += s * 0.62; if (t > end) break;
    }
  }
  if (!hit) return wall(q, px);
  vec3 p = ro + rd * t; const vec2 e = vec2(0.0035, -0.0035);
  #define AT(o) solidOf(p + o, shapeFine((p + o).xy))
  vec3 n = normalize(e.xyy * AT(e.xyy) + e.yyx * AT(e.yyx) + e.yxy * AT(e.yxy) + e.xxx * AT(e.xxx)), w = turn * n, v = turn * rd;
  float f = pow(1.0 - clamp(-dot(v, w), 0.0, 1.0), 4.0);
  vec3 m = room(reflect(v, w)) + mix(uAccent, uExtra, smoothstep(-0.6, 0.6, w.x)) * f * (0.5 + 0.9 * uMid);
  return m * (1.0 + 0.35 * uFlash);
}`;

const GLASS = /* glsl */ `
const float PUFF = 0.10;
// The song as bars: low in the middle, high at the edges, rounded and polished.
vec3 bars(vec2 p, float px) {
  // The same size on screen for a square mark and a wide one.
  p *= 0.64 / uZoom; px *= 0.64 / uZoom;
  p *= rot(-0.16 - 0.10 * sin(uFlow * 0.2));
  float w = 0.118, u = p.x / w, i = floor(u), x = (fract(u) - 0.5) * w, side = abs(i + 0.5) - 0.5, v = band(side * 2.1);
  float tall = 0.05 + 0.60 * v + 0.05 * uHit * exp(-uSince * 8.0), wide = 0.047, d = length(vec2(x, max(abs(p.y) - tall + wide, 0.0))) - wide;
  float cap = clamp((abs(p.y) - tall + wide) / wide, 0.0, 1.0);
  vec3 n = normalize(vec3(x / wide, sign(p.y) * cap, 0.55));
  vec3 base = tone(0.95 - side * 0.085 + 0.25 * (abs(p.y) / 0.7 - 0.3) + 0.15 * uMid);
  vec3 k = gloss(base, n, vec3(0, 0, 1), 0.30, 1.0) * (0.55 + 0.75 * v);
  // Faint slots where a bar could reach, so silence still has a shape.
  vec3 c = mix(backdrop(), uLight > 0.5 ? uExtra : uPale, smoothstep(px, -px, abs(x) - wide) * 0.003);
  return mix(c, k, smoothstep(px, -px, d));
}
float lens(vec2 p) { vec2 s = shapeFine(p); return PUFF * (1.0 - exp(-s.y / PUFF)); }
vec3 shade(vec2 q, float px) {
  vec2 p = q * uZoom; px *= uZoom;
  float beat = uHit * exp(-uSince * 5.0), r = length(p);
  // A beat bends the whole picture once, in a ring that runs out from the logo.
  vec2 push = normalize(p + 1e-5) * ring(r, 1.5, 130.0) * 0.055;
  vec2 g = p / (1.0 + 0.045 * uBass + 0.05 * beat); float d = shapeFine(g).x;
  vec3 c = bars(p + push, px);
  // The logo's shadow, thrown down and right.
  c *= 1.0 - 0.45 * smoothstep(0.05, -0.05, shape(g - vec2(0.022, -0.035)).x);
  if (d < px * 1.5) {
    const vec2 e = vec2(0.0045, 0.0);
    vec2 h = vec2(lens(g + e.xy) - lens(g - e.xy), lens(g + e.yx) - lens(g - e.yx)) / (2.0 * e.x);
    h += sin(r * 60.0 - uFlow * 10.0) * uBass * 0.05 * normalize(p + 1e-5);
    vec3 n = normalize(vec3(-h * 1.15, 1.0));
    float power = 0.17 + 0.16 * beat + 0.05 * uBass, split = 0.05 + 0.20 * beat + 0.06 * uHigh;
    vec2 at = g * 0.80 + push, off = -n.xy * power;
    vec3 k = vec3(bars(at + off * (1.0 - split), px).r, bars(at + off, px).g, bars(at + off * (1.0 + split), px).b);
    vec3 v = reflect(vec3(0, 0, -1), n); float f = pow(1.0 - n.z, 2.0), s = studio(normalize(v + vec3(0.25 * sin(uFlow * 0.5), 0.0, 0.0)));
    k = k * 1.12 + mix(uPale, vec3(1), 0.6) * (0.05 + s * (0.10 + 0.55 * f)) + mix(uAccent, uExtra, 0.5 + 0.5 * n.x) * f * 0.5;
    // Highs glint along the bevel.
    k += vec3(1) * smoothstep(0.985, 1.0, sin(atan(n.y, n.x) * 3.0 + uTime * 2.0)) * uHigh * f * 3.0;
    k = mix(k, uLight > 0.5 ? k * 0.55 : k + uPale * 0.5, smoothstep(-0.010, -0.001, d) * 0.7);
    c = mix(c, k, smoothstep(px, -px, d));
  }
  return c * (1.0 + 0.25 * uFlash);
}`;

const TUNNEL = /* glsl */ `
vec3 shade(vec2 q, float px) {
  const float STEP = 0.215, END = 8.0, NEAR = 0.40;
  // The song moves it: faster when it is loud, but never more than three rings a second past any point, which would flicker.
  float go = uFlow * 0.72, part = fract(go), whole = floor(go), beat = uHit * exp(-uSince * 6.0);
  vec3 c = backdrop() * (1.0 - 0.55 * smoothstep(1.5, 0.0, length(q))), sum = vec3(0); float left = 1.0, room = 1.0;
  vec2 lean = 0.05 * vec2(sin(uFlow * 0.37), cos(uFlow * 0.29));
  {
    // The logo floats in the middle, with room around it: the only thing that never leaves.
    float k = 1.75 / (1.0 + 0.12 * uBass + 0.14 * beat); vec2 p = q * uZoom * k; float s = px * uZoom * k, d = shape(p).x;
    room = smoothstep(0.05, 0.13, d);
    if (d < 0.05) {
      vec2 g = slope(p); float on = smoothstep(s, -s, d);
      vec3 n = normalize(vec3(g * smoothstep(-0.05, 0.0, d) * 1.3, 1.0)), base = uLight > 0.5 ? uDeep : mix(uPale, vec3(1), 0.5);
      sum += on * gloss(base, n, vec3(0, 0, 1), 0.25, 1.0) * (0.95 + 0.35 * uFlash); left = (1.0 - on) * (1.0 - 0.97 * smoothstep(0.036 + s, 0.036 - s, d));
      c = mix(c, uLight > 0.5 ? uGround : uDeep * 0.5, 1.0); sum += (1.0 - on) * (0.97 * smoothstep(0.036 + s, 0.036 - s, d)) * c;
    }
  }
  for (int i = 0; i < RINGS; i++) {
    float z = float(i) - part; if (z > END) break;
    float k = exp(z * STEP) * NEAR * (1.0 - 0.03 * beat), a = (z - END) * 0.045 * sin(uFlow * 0.23);
    vec2 p = (q + lean * (END - z) * 0.25) * rot(a) * uZoom * k; float s = px * uZoom * k, d = shape(p).x;
    // Near rings carry the bass, far ones the highs. They swell only a little: together they fill the picture, and a big change would flicker.
    float v = band(clamp(z, 0.0, 8.0) * 3.4), w = 0.019 + 0.014 * v, t = (d - 0.045) / w;
    float on = smoothstep(1.0 + s / w, 1.0 - s / w, abs(t)) * smoothstep(-1.0, -0.2, z) * mix(room, 1.0, smoothstep(1.5, 3.0, z));
    if (on > 0.0) {
      t = clamp(t, -1.0, 1.0);
      vec2 g = slope(p) * rot(-a); vec3 n = normalize(vec3(g * t, sqrt(max(1.0 - t * t, 0.02))));
      float id = mod(whole + float(i), 3.0); vec3 base = id < 0.5 ? uAccent : id < 1.5 ? uExtra : mix(uAccent, uPale, 0.55) * 1.15;
      vec3 m = gloss(base, n, normalize(vec3(-q * 0.5, 1.0)), 0.45, 1.0) * (0.95 + 0.30 * v) * exp(-max(z, 0.0) * 0.11);
      sum += left * on * m; left *= 1.0 - on;
    }
    if (left < 0.02) break;
  }
  return sum + left * c;
}`;

const RECORD = /* glsl */ `
vec3 shade(vec2 q, float px) {
  float beat = uHit * exp(-uSince * 5.0); const float R = 0.80, LABEL = 0.285;
  float tx = -0.80 + 0.10 * sin(uFlow * 0.33) + 0.10 * beat, ty = 0.24 * sin(uFlow * 0.21);
  mat3 turn = mat3(1.0, 0.0, 0.0, 0.0, cos(tx), sin(tx), 0.0, -sin(tx), cos(tx)) * mat3(cos(ty), 0.0, -sin(ty), 0.0, 1.0, 0.0, sin(ty), 0.0, cos(ty));
  mat3 back = transpose(turn); vec3 eye = vec3(0, 0, 3.2), rd = normalize(vec3(q, 0) - eye), o = back * eye, d = back * rd;
  vec3 bg = backdrop() * (1.0 - 0.3 * smoothstep(0.4, 1.8, length(q)));
  vec2 p = (o - d * (o.z / d.z)).xy / (1.0 + 0.035 * uBass); float r = length(p), a = atan(p.y, p.x), s = px * 1.6;
  // Around the disc the spectrum stands as blocks, low at the front and high at the back.
  if (r > R) {
    float n = 72.0, u = (a / (2.0 * PI) + 0.25) * n, i = floor(u), m = abs(fract((i + 0.5) / n + 0.5) - 0.5) * 2.0, v = band(m * 31.0);
    float len = 0.012 + 0.26 * v * v, x = abs(fract(u) - 0.5), w = s * n / (2.0 * PI * r), y = r - R - 0.035;
    float on = smoothstep(0.32 + w, 0.32 - w, x) * smoothstep(-s, s, y) * smoothstep(len + s, len - s, y);
    // The disc's own edge, thin and bright.
    return mix(bg, tone(0.25 + 0.75 * v) * (0.55 + 0.6 * v), on) + mix(uPale, vec3(1), 0.4) * smoothstep(s * 1.5, 0.0, r - R) * 0.5;
  }
  float spin = -uFlow * 0.85; vec3 mirror = turn * reflect(d, vec3(0, 0, 1));
  if (r < LABEL) {
    // The label wears the logo as the kit has it, on the kit's own ground.
    vec2 l = p * rot(spin); vec4 ink = textureLod(uInk, vec2(l.x, -l.y) / LABEL * 0.46 + 0.5, 0.0); vec3 own = ink.rgb / max(ink.a, 0.01);
    vec3 c = mix(uGround, own * own, ink.a);
    return mix(c * 0.92, uAccent * (0.8 + 0.8 * beat), smoothstep(LABEL - 0.016 - s, LABEL - 0.016 + s, r)) + vec3(1) * studio(mirror) * 0.010;
  }
  // Grooves: outward from the label is back in time, so each hit travels to the rim.
  float t = (r - LABEL) / (R - LABEL); vec2 past = textureLod(uPast, vec2(t * 0.92 + 0.002, 0.5), 0.0).rg, older = textureLod(uPast, vec2(t * 0.92 + 0.022, 0.5), 0.0).rg;
  float loud = past.x, cut = (past.y - older.y) * 1.1, lines = 58.0, fine = sin(r * lines * 2.0 * PI) * smoothstep(0.35, 0.05, s * lines);
  vec3 radial = vec3(p / r, 0.0), along = vec3(-p.y, p.x, 0.0) / r, tip = radial * (cut + fine * (0.05 + 0.16 * loud));
  vec3 c = uDeep * 0.35 + 0.002;
  // Light on a grooved disc makes spokes: bright where the groove runs across the lamp's half angle.
  for (int i = 0; i < 3; i++) {
    vec3 lamp = i == 0 ? vec3(-0.5, 0.75, 0.55) : i == 1 ? vec3(0.8, 0.25, 0.6) : vec3(0.1, -0.9, 0.5), h = normalize(back * normalize(lamp) - d);
    float x = dot(h, along), y = dot(h, radial + tip), spoke = exp(-x * x * (150.0 - 95.0 * loud));
    // The colors of the light change with the angle and run outward with the sound.
    float m = y * 2.6 + r * 1.7 - uFlow * 0.12 + float(i) * 0.33, w = 0.5 + 0.5 * cos(m * 2.0 * PI), g = 0.5 + 0.5 * cos((m + 0.38) * 2.0 * PI);
    c += mix(mix(uExtra, uAccent, w), uPale, g * g * 0.65) * spoke * (0.45 + 1.0 * loud * loud) * (0.75 + 0.5 * fine) * (i == 0 ? 1.0 : 0.7);
  }
  // Highs run round the grooves as thin arcs of light; they turn with the disc.
  float lane = floor(r * lines), arc = fract((a - spin) / (2.0 * PI) + hash(vec2(lane, 3.0)));
  c += mix(uPale, vec3(1), 0.5) * step(0.72, hash(vec2(lane, 9.0))) * smoothstep(0.90, 1.0, arc) * uHigh * 0.9 * (0.5 + 0.5 * fine);
  c += mix(uAccent, uPale, 0.5) * ring(r - LABEL, 1.1, 500.0) * 0.55;
  c *= 1.0 - 0.6 * smoothstep(s * 2.0, 0.0, abs(r - LABEL - 0.004));
  return c + vec3(1) * studio(mirror) * 0.012;
}`;

/** Tiles over the whole picture, one box each. The logo's tiles rise with their column's band; the rest are the floor it stands on. */
const TILE_VERT = /* glsl */ `
in vec3 aBox; in vec3 aNormal; in vec2 aCell; in vec4 aInk; uniform float uCell;
out vec3 vNormal, vAt, vView; out vec2 vFace; flat out vec2 vCell; out vec4 vInk; out float vTop, vBand, vFar;
void main() {
  float on = aInk.a, r = length(aCell), h = hash(aCell * 91.7 + 3.1), beat = uHit * exp(-uSince * 6.0);
  float x = clamp(aCell.x / 0.72 + 0.5, 0.0, 1.0), v = band(x * 30.0);
  float top = ring(r, 1.35, 60.0) * 0.075 + sin(r * 24.0 - uFlow * 7.0) * uBass * 0.010 + on * (0.035 + 0.15 * v * v * (0.8 + 0.2 * h) + 0.03 * beat) + (1.0 - on) * h * 0.010;
  vec3 p = vec3(aCell + aBox.xy * uCell * 0.43, mix(-0.12, top, aBox.z)), n = aNormal;
  float tx = -0.46 + 0.06 * sin(uFlow * 0.27), tz = 0.30 * sin(uFlow * 0.19) - 0.12;
  // Every tile lies a little askew, so each catches the light at its own moment.
  if (n.z > 0.5) n = normalize(n + vec3(h - 0.5, hash(aCell * 37.1 + 9.0) - 0.5, 0.0) * mix(0.16, 0.25, on));
  p.xy = p.xy * rot(tz); n.xy = n.xy * rot(tz);
  p.yz = p.yz * rot(-tx); n.yz = n.yz * rot(-tx);
  vec3 eye = vec3(0, 0, 2.6); vec2 q = p.xy * eye.z / (eye.z - p.z) / uZoom * 1.16 - vec2(0.0, 0.07);
  gl_Position = vec4(q * min(uSize.x, uSize.y) / uSize, -p.z * 0.25, 1.0);
  vNormal = n; vView = eye - p; vAt = vec3(aCell, mix(-0.12, top, aBox.z)); vFace = aBox.xy; vInk = aInk; vTop = aNormal.z; vBand = on * v; vFar = shape(aCell).x; vCell = aCell;
}`;
const TILE_FRAG = /* glsl */ `
in vec3 vNormal, vAt, vView; in vec2 vFace; flat in vec2 vCell; in vec4 vInk; in float vTop, vBand, vFar; out vec4 color;
void main() {
  vec3 n = normalize(vNormal);
  // A small bevel on the top face catches the light at its rim.
  if (vTop > 0.5) { vec2 b = smoothstep(0.72, 1.0, abs(vFace)) * sign(vFace); n = normalize(n + vec3(b.x, b.y * 0.8, 0.0) * 0.7); }
  float r = length(vAt.xy);
  vec3 under = uLight > 0.5 ? uGround * 1.25 : uDeep * 1.6 + uExtra * 0.03, base = mix(under, vInk.rgb * (1.3 + 0.9 * vBand), vInk.a);
  // Deep between the tiles, and in the shade of the logo's own towers.
  float occ = mix(smoothstep(-0.06, 0.03, vAt.z), 0.2 + 0.8 * smoothstep(-0.02, 0.16, vAt.z), vInk.a) * (vTop > 0.5 ? 1.0 : 0.42) * mix(uLight > 0.5 ? 1.0 : 0.45, 1.0, vInk.a);
  if (uLight > 0.5) occ = mix(max(occ, vTop > 0.5 ? 0.96 : 0.72), occ, vInk.a);
  vec3 c = gloss(base, n, normalize(vView), mix(0.25, 0.4, vInk.a), max(occ, 0.03));
  c += mix(uAccent, uExtra, 0.5 + 0.5 * sin(r * 5.0)) * ring(r, 1.35, 60.0) * (1.0 - vInk.a) * 0.55 * (vTop > 0.5 ? 1.0 : 0.4);
  // The floor is a dance floor: tiles light up by their distance from the logo, low notes close to it and high ones far out.
  float pick = hash(floor(vCell * 100.0 + 0.5) + floor(uFlow * 1.5)), v = band(vFar * 34.0);
  float lit = v * v * step(0.80, pick) * (1.0 - vInk.a) * smoothstep(0.05, 0.09, vFar) * (vTop > 0.5 ? 1.1 : 0.25);
  c = uLight > 0.5 ? mix(c, tone(0.7 - vFar * 1.1), min(lit * 1.6, 1.0)) : c + tone(0.95 - vFar * 1.1) * lit;
  // Highs light single tiles.
  if (vTop > 0.5) c += mix(uPale, vec3(1), 0.5) * step(0.93, hash(floor(vCell * 100.0 + 0.5) + floor(uTime * 10.0))) * uHigh * vInk.a * 0.7;
  c = mix(backdrop(), c * (1.0 + 0.2 * uFlash), smoothstep(1.9, 0.9, r));
  color = finish(roll(c), gl_FragCoord.xy);
}`;

const FULL_VERT = `#version 300 es
void main() { vec2 v = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(v * 2.0 - 1.0, 0.0, 1.0); }`;
const BODY: Record<Exclude<SceneId, "pixels">, string> = { chrome: CHROME, glass: GLASS, tunnel: TUNNEL, record: RECORD };

/** A scene's vertex and fragment shader. `lite`: fewer steps, for phones. */
export function sources(id: SceneId, lite: boolean): [string, string] {
  if (id === "pixels") return [SHARED + TILE_VERT, SHARED + TILE_FRAG];
  return [FULL_VERT, `${SHARED}#define STEPS ${lite ? 34 : 64}\n#define RINGS 10\n${BODY[id]}${PER_PIXEL}`];
}
