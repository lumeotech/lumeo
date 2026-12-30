import { hexToRgb } from "@/lib/color";
import { LEAD, type Frame, type Glass, type Pt, type Room, type V3 } from "@/lib/glass";

/**
 * The room the window hangs in: a white wall with the window, a side wall at an angle, a polished floor. Everything is
 * plain planes, so the shader follows each view ray to the surface it hits and from there back along the sun to the
 * glass it came through: the patches of light are the window itself, laid flat by the sun. The floor mirrors the room.
 */
export type View = { eye: V3; at: V3; fov: number; /** Moves the picture on the lens, in picture heights, so upright lines stay upright. */ shift?: [number, number] };
export type Scene = {
  room: Room; sun: V3;
  /** Turns the lamps that the lead and the glass mirror. */
  lamps?: number;
  /** A round thing standing in the light: its middle, its radius, and the way it faces. */
  disc?: { at: V3; r: number; turn: number } | null;
};
export type Stage = {
  wear: (g: Glass) => void;
  /** Ink on the side wall: x from its corner, y from the floor, in logo lengths. */
  print: (art: HTMLCanvasElement | null, box?: [number, number, number, number]) => void;
  /** Light laid on the floor from a second, unseen window: x0, z0 (the far edge), x1, z1. */
  throwLight: (art: HTMLCanvasElement | null, box?: [number, number, number, number]) => void;
  size: (w: number, h: number) => void;
  draw: (v: View | ((k: number) => View), s: Scene | ((k: number) => Scene), passes?: number) => void;
  close: () => void;
};

/** The square of the wall the textures cover, in logo lengths from the logo's middle. */
const SPAN = 1.15, KIND: Record<Frame, number> = { arch: 0, round: 1, square: 2 };
const VERT = `#version 300 es
void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 0., 1.); }`;
const LAST = `#version 300 es
precision highp float; uniform sampler2D uA; out vec4 O;
void main() { vec3 c = texelFetch(uA, ivec2(gl_FragCoord.xy), 0).rgb; c = min(c, .8 + .2 * (1. - exp(-(max(c, .8) - .8) * 5.))); O = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)), 1.); }`;
const FRAG = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D uPanes, uNear, uInk, uThrow; uniform vec2 uSize, uJit, uWall, uShift; uniform vec3 uEye, uX, uY, uZ, uSun; uniform vec4 uInkBox, uThrowBox, uDisc; uniform vec3 uFace;
uniform float uShare, uUp, uLamps, uPix; uniform int uKind; uniform bool uHasInk, uHasThrow, uHasDisc;
out vec4 O;
const float LEAD = ${LEAD.toFixed(5)}, DROP = LEAD * 1.02, SPAN = ${SPAN.toFixed(3)}, DEEP = .075, BAR = .026, TOP = 3.3, FAR = 9.;
/* How far a point of the window wall is outside the frame. */
float frame(vec2 p) {
  if (uKind == 1) return length(p) - .86;
  if (uKind == 2) { vec2 d = abs(p) - .79; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
  if (p.y > .24) return length(p - vec2(0., .24)) - .8;
  vec2 d = vec2(abs(p.x) - .8, -.9 - p.y); return length(max(d, 0.)) + min(max(d.x, d.y), 0.);
}
vec2 uvOf(vec2 p) { return p / (2. * SPAN) + .5; }
/* Halfway between two lines the ways to them point against each other and blend to nothing, which would read as lead:
   there the way from the nearest texture point counts. */
vec4 nearest(vec2 p) {
  vec2 q = uvOf(p), size = vec2(textureSize(uNear, 0)); float step1 = 2. * SPAN / size.x;
  vec4 a = texture(uNear, q), b = texelFetch(uNear, ivec2(clamp(q * size, vec2(0.), size - 1.)), 0);
  if (length(a.xy) < length(b.xy) - step1) a.xy = b.xy;
  if (length(a.zw) < length(b.zw) - step1) a.zw = b.zw;
  return a;
}
/* 1 from a to b; softer edges keep the same amount of light, so a line thinner than a pixel dims instead of flickering. */
float band(float v, float a, float b, float soft) { return smoothstep(-soft, soft, v - a) - smoothstep(-soft, soft, v - b); }
/* How far outside the lead a point is; 'way': from the nearest line, and from the nearest joint. */
float leadOf(vec4 way) { return min(length(way.xy) - LEAD, length(way.zw) - DROP); }
float edge(float d, float w) { return smoothstep(-w, w, d); }
/* What the sun is after the window: the glass's color, or nothing behind lead and frame. */
vec3 through(vec2 p, float w) {
  float f = frame(p);
  if (f > -BAR + w) return vec3(0.);
  /* Always the sharp panes: light that grazes a wall would pick the small blurred ones. */
  return textureLod(uPanes, uvOf(p), 0.).rgb * edge(leadOf(nearest(p)), w) * edge(-f - BAR, w);
}
float box(vec2 p, vec2 c, vec2 h, float w) { vec2 s = smoothstep(vec2(w), vec2(-w), abs(p - c) - h); return s.x * s.y; }
/* The rest of the room as a mirror sees it: white, with long lamps overhead and tall ones behind the camera. */
vec3 mirrored(vec3 p, vec3 d, float blur) {
  float c = cos(uLamps), s = sin(uLamps); d.xz = mat2(c, s, -s, c) * d.xz;
  float t = d.y > 0. ? (TOP - p.y) / d.y : p.y / -d.y, back = d.z > 0. ? (FAR - p.z) / d.z : 1e3;
  if (back < t) { vec2 q = (p + d * back).xy; float w = blur * back + .01; return vec3(.34, .36, .4) + vec3(7.) * (box(q, vec2(-1.9, 1.9), vec2(.20, 1.1), w) + box(q, vec2(-1.45, 1.9), vec2(.05, 1.1), w) + box(q, vec2(2.6, 1.7), vec2(.24, .9), w)); }
  if (d.y < 0.) return vec3(.4);
  vec2 q = (p + d * t).xz; float w = blur * t + .01;
  return vec3(.42) + vec3(8.) * box(vec2(mod(q.x + .8, 1.6) - .8, q.y), vec2(0., 4.4), vec2(.12, 3.6), w);
}
/* The same room on something as narrow as lead: one long lamp overhead, one tall one at the side, as clean bands. */
float bands(vec3 d, float soft) {
  float c = cos(uLamps), s = sin(uLamps); d.xz = mat2(c, s, -s, c) * d.xz;
  return .16 + .22 * max(d.y, 0.) + 2.6 * band(d.y, .52, .72, soft) + 2.2 * band(d.x, -.78, -.60, soft) + .7 * band(d.x, .68, .78, soft);
}
/* The light on a surface with this color: the room's own, or inside the window's shadow what the glass lets in. */
vec3 lit(vec3 p, vec3 n, vec3 paint, float room, float w) {
  float face = -dot(uSun, n);
  if (face <= 0. || p.z <= 0.) return paint * room;
  float slant = w / max(.2, sqrt(face));
  vec3 a = p - uSun * (p.z / uSun.z), g = a - uSun * (DEEP / uSun.z);
  vec2 hole = vec2(a.x, a.y - uUp), pane = vec2(g.x, g.y - uUp);
  float open = edge(-frame(hole), slant), dark = open * edge(-frame(pane), slant);
  vec3 sun = through(pane, slant) * open;
  if (uHasDisc) { float k = dot(uDisc.xyz - p, uFace) / dot(-uSun, uFace); if (k > 0.) { float r = length(p - uSun * k - uDisc.xyz) - uDisc.w; sun *= edge(r, w); } }
  float low = clamp(-uSun.y * 2.4, 0., 1.);
  vec3 warm = mix(vec3(1.06, .93, .76), vec3(1.03, 1.01, .97), low);
  return paint * (room * (1. - .93 * dark) + 1.10 * warm * sun * mix(.82, 1., low));
}
vec3 floorPaint(vec3 p, float w) {
  vec2 q = abs(mod(p.xz + vec2(.62, .1), 1.24) - .62);
  float joint = edge(.62 - max(q.x, q.y) - .0026, w * .7);
  return vec3(.80, .795, .785) * mix(.62, 1., joint);
}
struct Hit { vec3 color; vec3 at; vec3 n; int what; float thrown; };
/* The window seen from the room: reveal, frame, glass, lead. */
vec3 window(vec3 p, vec3 d, float w, float wallLight) {
  float into = DEEP / max(1e-4, -d.z);
  vec2 h = vec2(p.x, p.y - uUp), g = (p + d * into).xy - vec2(0., uUp);
  if (frame(g) > 0.) {
    float a = 0., b = into;
    for (int i = 0; i < 12; i++) { float m = (a + b) * .5; if (frame((p + d * m).xy - vec2(0., uUp)) > 0.) b = m; else a = m; }
    vec3 q = p + d * a; vec2 r = q.xy - vec2(0., uUp), e = vec2(.002, 0.), n = -normalize(vec2(frame(r + e.xy) - frame(r - e.xy), frame(r + e.yx) - frame(r - e.yx)));
    /* The reveal takes the sun and the color of the glass beside it. */
    vec3 side = texture(uPanes, uvOf(r + n * .05)).rgb;
    return mix(vec3(.62, .63, .65), side, .34) * (.72 + .3 * n.y);
  }
  vec4 way = nearest(g);
  float f = frame(g), lead = leadOf(way), bar = edge(f + BAR, w);
  vec4 pane = texture(uPanes, uvOf(g));
  vec3 q = vec3(g.x, g.y + uUp, -DEEP);
  /* Drawn glass is never quite flat, and no two panes sit at the same angle. */
  float id = pane.a * 37.; vec2 lean = vec2(sin(id * 5.1), cos(id * 7.7)) * .035 + vec2(sin(g.y * 9. + g.x * 4. + id), cos(g.x * 8. - g.y * 3. + id * 2.)) * .012;
  vec3 n = normalize(vec3(lean, 1.)), n2 = normalize(vec3(lean * .6 + .016, 1.));
  float fres = .045 + .9 * pow(1. - max(0., -dot(d, n)), 5.), sky = 1.0 + .18 * sin(id * 3.3) + .12 * g.y + 2.6 * lean.x;
  vec3 seen = pane.rgb * sky * mix(.50, 1.05, smoothstep(0., .0075, lead)) * (1. + .3 * pow(max(0., dot(d, -uSun)), 6.));
  /* The cut edge of the glass, down in the lead, catches a line of light. */
  seen += pane.rgb * .45 * band(lead, .0062, .0094, max(.0006, w));
  /* A pane has two faces, so every lamp is seen twice, the second time through the color. */
  seen += (mirrored(q, reflect(d, n), .004) + mirrored(q, reflect(d, n2), .004) * pane.rgb * .8) * fres * .55;
  /* The came: a half round of lead, with a drop of solder where lines meet. */
  float hl = sqrt(max(0., 1. - dot(way.xy, way.xy) / (LEAD * LEAD))), hn = 1.04 * sqrt(max(0., 1. - dot(way.zw, way.zw) / (DROP * DROP))), part = smoothstep(-.35, .35, hn - hl);
  vec2 up = mix(way.xy / LEAD, way.zw / DROP * .8, part);
  float steep = min(.995, length(up)); vec3 m = normalize(vec3(up, sqrt(1. - steep * steep)));
  float mf = .30 + .70 * pow(1. - max(0., -dot(d, m)), 5.);
  vec3 came = vec3(.010, .011, .014) + bands(reflect(d, m), max(.02, 2. * w / LEAD)) * mf * vec3(.62, .65, .71) + pane.rgb * .16 * steep * steep;
  vec3 col = mix(came, seen, edge(lead, w * .7));
  /* The frame: slim dark steel with a lit inner lip. */
  float ff = clamp((f + BAR) / BAR, 0., 1.);
  vec3 steel = vec3(.022, .023, .027) + vec3(.30, .32, .36) * smoothstep(.16, .06, abs(ff - .22)) + vec3(.05) * smoothstep(.5, 1., ff);
  return mix(col, steel, bar);
}
Hit look(vec3 o, vec3 d) {
  Hit h; h.what = 0; h.thrown = 0.; h.color = vec3(.9); h.at = o; h.n = vec3(0., 1., 0.);
  vec3 wn = vec3(-cos(uWall.y), 0., sin(uWall.y));
  float tf = d.y < 0. ? -o.y / d.y : 1e4, tb = d.z < 0. ? -o.z / d.z : 1e4, side = dot(d, wn), ts = side < 0. ? (uWall.x * wn.x - dot(o, wn)) / side : 1e4, tc = d.y > 0. ? (TOP - o.y) / d.y : 1e4;
  float t = min(min(tf, tb), min(ts, tc));
  if (t > 999.) return h;
  vec3 p = o + d * t; float w = t * uPix;
  h.at = p;
  /* Rooms are a little darker where surfaces meet. */
  float fromSide = abs(dot(p, wn) - uWall.x * wn.x);
  if (t == tf) {
    h.what = 1; h.n = vec3(0., 1., 0.);
    float room = 1.02 * (1. - .20 * exp(-p.z * 5.)) * (1. - .16 * exp(-fromSide * 5.));
    h.color = lit(p, h.n, floorPaint(p, w / max(.12, -d.y)), room, w / max(.3, sqrt(-d.y)));
    if (uHasThrow) { vec2 q = (p.xz - uThrowBox.xy) / (uThrowBox.zw - uThrowBox.xy); if (all(greaterThan(q, vec2(0.))) && all(lessThan(q, vec2(1.)))) { vec4 a = texture(uThrow, q); vec3 lightOn = floorPaint(p, w / max(.12, -d.y)) * 1.16 * a.rgb; h.color = mix(h.color, lightOn, a.a); h.thrown = a.a; } }
  } else if (t == tb) {
    h.what = 2; h.n = vec3(0., 0., 1.);
    vec2 q = vec2(p.x, p.y - uUp); float f = frame(q);
    float room = (.93 + .06 * p.y / TOP) * (1. - .2 * exp(-fromSide * 5.)) * (1. - .14 * exp(-p.y * 7.));
    vec3 wall = vec3(.90, .905, .915) * room * mix(.03, 1., edge(p.y - .022, w));
    if (f < w) { vec3 win = window(p, d, w / max(.3, -d.z), room); h.color = mix(win, wall, edge(f, w)); if (f < 0.) h.what = 4; } else h.color = wall;
  } else if (t == ts) {
    h.what = 3; h.n = wn;
    float along = dot(p - vec3(uWall.x, 0., 0.), vec3(sin(uWall.y), 0., cos(uWall.y))), room = (.90 + .08 * p.y / TOP) * (1. - .2 * exp(-along * 5.)) * (1. - .14 * exp(-p.y * 7.));
    vec3 paint = vec3(.90, .905, .915) * mix(.03, 1., edge(p.y - .022, w));
    if (uHasInk) { vec2 q = (vec2(along, p.y) - uInkBox.xy) / (uInkBox.zw - uInkBox.xy); if (all(greaterThan(q, vec2(0.))) && all(lessThan(q, vec2(1.)))) { vec4 a = texture(uInk, q); paint = paint * (1. - a.a) + a.rgb * a.a; } }
    h.color = lit(p, wn, paint, room, w / max(.3, sqrt(-side)));
  } else { h.what = 5; h.color = vec3(.88); }
  return h;
}
void main() {
  vec2 q = (gl_FragCoord.xy + uJit - uSize * .5) / uSize.y + uShift; vec3 d = normalize(uZ + uX * q.x + uY * q.y);
  Hit h = look(uEye, d);
  vec3 c = h.color;
  if (h.what == 1) {
    vec3 r = vec3(d.x, -d.y, d.z); float f = (.08 + .85 * pow(1. + d.y, 4.)) * (1. - .7 * h.thrown);
    c = c * (1. - f * .72) + look(h.at + vec3(0., 1e-4, 0.), r).color * f;
  }
  O = vec4(min(c, 4.) * uShare, 1.);
}`;



/**
 * Which glass each point of the wall has, and the way to it from the nearest lead line and the nearest joint: kept as
 * vectors, which stay exact between the points, so the lead is smooth however close one looks. `side` points a side.
 */
export function sheetsOf(g: Glass, side: number): { panes: Uint8Array; near: Float32Array } {
  const c = document.createElement("canvas"), x = c.getContext("2d", { willReadFrequently: true })!, k = side / (2 * SPAN), at = ([a, b]: readonly [number, number]): [number, number] => [(a + SPAN) * k, (b + SPAN) * k];
  c.width = c.height = side;
  // The piece's number is drawn as a color, and every piece a little too large: the seam lies under the lead.
  g.pieces.forEach((p, i) => { x.beginPath(); p.loop.forEach((v, j) => x[j ? "lineTo" : "moveTo"](...at(g.points[v]))); x.closePath(); x.fillStyle = x.strokeStyle = `rgb(${i + 1},0,0)`; x.lineWidth = 2; x.stroke(); x.fill(); });
  const read = x.getImageData(0, 0, side, side).data, panes = new Uint8Array(side * side * 4), rgb = g.pieces.map((p) => hexToRgb(p.color));
  for (let i = 0; i < side * side; i++) { const id = read[i * 4] - 1, q = id >= 0 && id < rgb.length && read[i * 4 + 3] === 255 ? id : -1; if (q < 0) continue; panes[i * 4] = rgb[q][0]; panes[i * 4 + 1] = rgb[q][1]; panes[i * 4 + 2] = rgb[q][2]; panes[i * 4 + 3] = 40 + ((q * 83) % 200); }
  const near: Float32Array = new Float32Array(side * side * 4).fill(1), R = Math.ceil(LEAD * 3.2 * k), ends = new Map<number, number>(), near2 = new Map<number, number[]>();
  const put = (x0: number, y0: number, x1: number, y1: number, slot: number, from: (x: number, y: number) => [number, number]) => {
    for (let y = Math.max(0, Math.floor(y0 - R)); y <= Math.min(side - 1, y1 + R); y++) for (let q = Math.max(0, Math.floor(x0 - R)); q <= Math.min(side - 1, x1 + R); q++) {
      const [dx, dy] = from(q + 0.5, y + 0.5), i = (y * side + q) * 4 + slot, u = dx / k, v = dy / k;
      if (u * u + v * v < near[i] ** 2 + near[i + 1] ** 2) { near[i] = u; near[i + 1] = v; }
    }
  };
  for (const [a, b] of g.lead) { near2.set(a, [...(near2.get(a) ?? []), b]); near2.set(b, [...(near2.get(b) ?? []), a]); }
  /** The way a line runs through a point: on to the neighbour straight across, if there is one. */
  const along = (v: number, to: number): Pt | null => { const p = g.points[v], q = g.points[to], ux = q[0] - p[0], uy = q[1] - p[1], u = Math.hypot(ux, uy); let best = -0.93, out: Pt | null = null; for (const n of near2.get(v)!) { const wx = g.points[n][0] - p[0], wy = g.points[n][1] - p[1], w = Math.hypot(wx, wy), c = (ux * wx + uy * wy) / (u * w); if (n !== to && c < best && w < u * 4 && u < w * 4) { best = c; out = [ux / u - wx / w, uy / u - wy / w]; } } if (!out) return null; const l = Math.hypot(...out); return [(out[0] / l) * u, (out[1] / l) * u]; };
  for (const [a, b] of g.lead) {
    ends.set(a, (ends.get(a) ?? 0) + 1); ends.set(b, (ends.get(b) ?? 0) + 1);
    // Curves come as short straight steps; between them the line bends again, or its gloss would show every step.
    const p = g.points[a], q = g.points[b], flat: Pt = [q[0] - p[0], q[1] - p[1]], s = along(a, b), e = along(b, a), S = s ?? flat, E: Pt = e ? [-e[0], -e[1]] : flat, steps = s || e ? 5 : 1;
    const on = (t: number): Pt => { const t2 = t * t, t3 = t2 * t; return at([0, 1].map((c) => p[c] * (2 * t3 - 3 * t2 + 1) + S[c] * (t3 - 2 * t2 + t) + q[c] * (3 * t2 - 2 * t3) + E[c] * (t3 - t2)) as Pt); };
    for (let i = 0; i < steps; i++) {
      const [ax, ay] = on(i / steps), [bx, by] = on((i + 1) / steps), ex = bx - ax, ey = by - ay, l = ex * ex + ey * ey || 1;
      put(Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by), 0, (x, y) => { const t = Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) / l)); return [x - ax - ex * t, y - ay - ey * t]; });
    }
  }
  for (const [v, n] of ends) if (n > 2) { const [cx, cy] = at(g.points[v]); put(cx, cy, cx, cy, 2, (x, y) => [x - cx, y - cy]); }
  return { panes, near };
}

/** `side`: points a side of the window's textures. */
export function openStage(canvas: HTMLCanvasElement, side = 2048): Stage {
  const g = canvas.getContext("webgl2", { preserveDrawingBuffer: true, antialias: false, alpha: false });
  if (!g || !g.getExtension("EXT_color_buffer_float")) throw new Error("WebGL 2 is needed");
  const wide = g.getExtension("EXT_texture_filter_anisotropic"), room = Math.min(side, g.getParameter(g.MAX_TEXTURE_SIZE) as number);
  const program = (src: string) => {
    const p = g.createProgram()!;
    for (const [kind, text] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, src]] as const) { const s = g.createShader(kind)!; g.shaderSource(s, text); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s) ?? "shader"); g.attachShader(p, s); }
    g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p) ?? "link");
    return p;
  };
  const main = program(FRAG), last = program(LAST), places = new Map<string, WebGLUniformLocation | null>(), u = (n: string) => { if (!places.has(n)) places.set(n, g.getUniformLocation(main, n)); return places.get(n)!; };
  const tex = Array.from({ length: 5 }, () => g.createTexture()!), into = g.createFramebuffer();
  const bind = (unit: number, mips: boolean) => { g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, tex[unit]); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, mips ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR); };
  // Something to read before the first picture is there.
  for (let i = 0; i < 4; i++) { bind(i, false); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); }
  let kind = 0, ink: number[] | null = null, light: number[] | null = null, w = 1, h = 1;
  const art = (unit: number, c: HTMLCanvasElement | null) => { if (!c) return; bind(unit, true); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, unit === 2); g.texImage2D(g.TEXTURE_2D, 0, g.SRGB8_ALPHA8, g.RGBA, g.UNSIGNED_BYTE, c); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false); g.generateMipmap(g.TEXTURE_2D); if (wide) g.texParameterf(g.TEXTURE_2D, wide.TEXTURE_MAX_ANISOTROPY_EXT, 16); };
  return {
    wear(glass) {
      const s = sheetsOf(glass, room);
      kind = KIND[glass.frame];
      bind(0, true); g.texImage2D(g.TEXTURE_2D, 0, g.SRGB8_ALPHA8, room, room, 0, g.RGBA, g.UNSIGNED_BYTE, s.panes); g.generateMipmap(g.TEXTURE_2D);
      if (wide) g.texParameterf(g.TEXTURE_2D, wide.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      bind(1, false); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, room, room, 0, g.RGBA, g.FLOAT, s.near);
    },
    print(c, box = [0, 0, 1, 1]) { art(2, c); ink = c && box; },
    throwLight(c, box = [0, 0, 1, 1]) { art(3, c); light = c && box; },
    size(a, b) {
      w = a; h = b; canvas.width = a; canvas.height = b;
      bind(4, false); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, a, b, 0, g.RGBA, g.HALF_FLOAT, null);
      g.bindFramebuffer(g.FRAMEBUFFER, into); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, tex[4], 0); g.viewport(0, 0, a, b);
    },
    draw(view, scene, passes = 1) {
      g.activeTexture(g.TEXTURE4); g.bindTexture(g.TEXTURE_2D, null);
      g.bindFramebuffer(g.FRAMEBUFFER, into); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); g.useProgram(main);
      ["uPanes", "uNear", "uInk", "uThrow"].forEach((n, i) => g.uniform1i(u(n), i));
      g.uniform2f(u("uSize"), w, h); g.uniform1f(u("uShare"), 1 / passes); g.uniform1i(u("uKind"), kind); g.uniform1i(u("uHasInk"), +!!ink); g.uniform1i(u("uHasThrow"), +!!light);
      if (ink) g.uniform4fv(u("uInkBox"), ink);
      if (light) g.uniform4fv(u("uThrowBox"), light);
      for (let i = 0; i < passes; i++) {
        const k = (i + 0.5) / passes, v = typeof view === "function" ? view(k) : view, s = typeof scene === "function" ? scene(k) : scene;
        const z = v.at.map((a, j) => a - v.eye[j]), l = Math.hypot(...z), Z = z.map((a) => a / l), xl = Math.hypot(Z[0], Z[2]), X = [-Z[2] / xl, 0, Z[0] / xl], Y = [X[1] * Z[2] - X[2] * Z[1], X[2] * Z[0] - X[0] * Z[2], X[0] * Z[1] - X[1] * Z[0]], tan = 2 * Math.tan((v.fov * Math.PI) / 360);
        g.uniform3fv(u("uEye"), v.eye); g.uniform3fv(u("uX"), X.map((a) => a * tan)); g.uniform3fv(u("uY"), Y.map((a) => a * tan)); g.uniform3fv(u("uZ"), Z); g.uniform1f(u("uPix"), (tan / h) * 0.6); g.uniform2f(u("uShift"), ...(v.shift ?? [0, 0]));
        g.uniform2f(u("uJit"), passes > 1 ? ((i * 0.754878 + 0.5) % 1) - 0.5 : 0, passes > 1 ? ((i * 0.56984 + 0.5) % 1) - 0.5 : 0);
        // The sun is a disc half a degree wide, so its edges soften a little with the distance.
        const a = i * 2.39996, r = passes > 1 ? 0.0016 * Math.sqrt(k) : 0;
        g.uniform3f(u("uSun"), s.sun[0] + r * Math.cos(a), s.sun[1] + r * Math.sin(a), s.sun[2]); g.uniform1f(u("uUp"), s.room.up); g.uniform2f(u("uWall"), s.room.wall.x, s.room.wall.turn);
        g.uniform1f(u("uLamps"), s.lamps ?? 0); g.uniform1i(u("uHasDisc"), +!!s.disc);
        if (s.disc) { g.uniform4f(u("uDisc"), ...s.disc.at, s.disc.r); g.uniform3f(u("uFace"), Math.sin(s.disc.turn), 0, Math.cos(s.disc.turn)); }
        g.drawArrays(g.TRIANGLES, 0, 3);
      }
      g.disable(g.BLEND); g.bindFramebuffer(g.FRAMEBUFFER, null); g.useProgram(last); g.activeTexture(g.TEXTURE4); g.bindTexture(g.TEXTURE_2D, tex[4]); g.uniform1i(g.getUniformLocation(last, "uA"), 4); g.drawArrays(g.TRIANGLES, 0, 3);
    },
    close() { tex.forEach((t) => g.deleteTexture(t)); g.deleteFramebuffer(into); g.deleteProgram(main); g.deleteProgram(last); g.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}
