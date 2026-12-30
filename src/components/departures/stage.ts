import { CHARS, type Board } from "../../lib/departures.ts";

/**
 * The board drawn by one shader: a dark housing, and in every cell four half leaves of glossy black plastic, one of them
 * falling, folded about the axle in true perspective. The terminal's lamps are straight tubes with hard edges, and each
 * leaf mirrors them where it faces. Nothing moves by itself: `draw` makes one frame of the state it is given.
 */
export type Stage = {
  /** `face` is the CSS font the letters are printed in. */
  show: (b: Board, colors: string[], width: number, height: number, face: string) => void;
  /** `lamp` slides the lamps' reflection over the board. `jitter` is for adding passes up to a blur. */
  draw: (state: Float32Array, lamp?: number, jitter?: [number, number]) => void;
  close: () => void;
};
const VERT = `#version 300 es
void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D uState, uType; uniform vec2 uSize, uJit; uniform vec4 uBoard; /* cols, rows, cell width over height, colors */
uniform vec4 uAtlas; /* columns, rows, chars, level */ uniform vec3 uInk[6]; uniform float uLamp;
out vec4 O;
const float PI = 3.14159265, EYE = 4.6, GAP = .021;
float px; vec2 H; /* half a leaf's width, and its height */
float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
vec3 lin(vec3 c) { return c * c * (c * .305306 + .6821711) + c * .0125228; }
float inside(float d) { return clamp(.5 - d / px, 0., 1.); }
float slab(vec2 p, vec2 a, vec2 b, float r) { vec2 c = (a + b) * .5, q = abs(p - c) - (b - a) * .5 + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
/* The lamps a leaf sees: two tubes and a thin one, leaning, with hard edges. */
float lamps(vec2 at, float tilt, float soft) {
  float v = at.x * .62 + at.y * .9 + tilt + uLamp, s = 0.;
  s += .75 * smoothstep(-soft, soft, .085 - abs(fract(v * .5) - .5) );
  s += .42 * smoothstep(-soft, soft, .012 - abs(fract(v * .5 + .16) - .5));
  return s;
}
/* What is printed on flap k at p: x across the middle, y up from the axle. rgb and how much of it is paint. */
vec4 print(float k, vec2 p) {
  if (k >= uAtlas.z) { float n = uBoard.w, i = k - uAtlas.z; return vec4(uInk[int(p.y > 0. ? floor(i / n) : mod(i, n))], 1.); }
  vec2 uv = (vec2(mod(k, uAtlas.x), floor(k / uAtlas.x)) + vec2(p.x / uBoard.z + .5, .5 - p.y)) / uAtlas.xy;
  return vec4(vec3(.93, .93, .9), textureLod(uType, uv, uAtlas.w).a);
}
/* One half leaf. p: on the leaf, y up from the axle as printed. n: how it leans (sine of its angle). */
vec3 leaf(float k, vec2 p, float n, vec2 at, float id) {
  vec4 ink = print(k, p); float y = abs(p.y) / H.y, own = h1(id + k * 7.) - .5;
  float up = step(0., p.y);
  vec3 base = mix(vec3(.0098, .0106, .0125), ink.rgb, ink.a);
  /* A slight bow across the leaf, and light from above. */
  float shade = mix(.86, 1.06, up) + .16 * (p.y / H.y) * (up * 2. - 1.) - n * .42;
  vec3 c = base * max(shade, .05);
  float bow = p.x * p.x * .03, gloss = lamps(at + own * .035, n * 2.3 + bow + up * .07, .002 + px * .05);
  c += (.052 + .3 * dot(base, vec3(.33))) * gloss;
  c += .012 * smoothstep(.55, 0., abs(y - .5));
  /* A rounded edge catches the light along the top and falls dark along the bottom. */
  float e = up > .5 ? H.y - p.y : p.y + H.y; c += (up > .5 ? .13 : .02) * inside(e - .009) * (1. - n); c *= 1. - .35 * inside(-p.y * (up * 2. - 1.) * -1. - .012);
  return c;
}
/* Everything in the cell whose middle is m, laid over c. */
void cell(inout vec3 c, vec2 q, vec2 m, vec2 id, bool own) {
  if (id.x < 0. || id.x >= uBoard.x || id.y < 0. || id.y >= uBoard.y) return;
  vec4 s = texelFetch(uState, ivec2(id), 0); vec2 p = q - m, at = vec2(q.x, m.y - p.y) / uBoard.y;
  float seed = id.x * 31. + id.y * 57., a = s.z * PI, sn = sin(a), cs = cos(a);
  if (own) {
    float back = inside(slab(p, vec2(-H.x, -H.y - .001) - .012, vec2(H.x, H.y) + .012, .03)); c = mix(c, vec3(.0016), back);
    /* The stack of leaves that already fell shows under the bottom one. */
    for (float i = 2.; i > 0.; i--) { float d = slab(p, vec2(-H.x + .004 * i, -H.y - .0075 * i), vec2(H.x - .004 * i, 0.), .022); c = mix(c, vec3(.03) / i + .03 * inside(abs(p.y + H.y + .0075 * i) - .002), inside(d)); }
    float top = inside(slab(p, vec2(-H.x, .004), H, .03)), low = inside(slab(p, vec2(-H.x, -H.y), vec2(H.x, -.004), .03));
    vec3 u = leaf(s.z > .0005 ? s.y : s.x, p, 0., at, seed), l = leaf(s.x, p, 0., at, seed);
    /* The falling leaf keeps the light off what is behind it. */
    float lift = sn * step(.001, s.z); u *= 1. - .55 * lift * step(a, PI * .5) * smoothstep(H.y, 0., p.y); l *= 1. - .72 * smoothstep(0., .5, lift) * smoothstep(-H.y * (.35 + 1.1 * lift), 0., p.y) ;
    c = mix(c, u, top); c = mix(c, l, low);
  }
  if (s.z > .0005) {
    float d = EYE * cs + p.y * sn, r = p.y * EYE / (abs(d) < 1e-4 ? 1e-4 : d); /* how far down the leaf this point is */
    if (d > 0. && r > 0. || cs < 0. && p.y < 0. && r > 0.) {
      float k = (EYE - r * sn) / EYE, x = p.x * k, front = step(0., cs), edge = px / max(.06, abs(cs));
      float w = clamp(.5 - (slab(vec2(x, 0.), vec2(-H.x, -1.), vec2(H.x, 1.), 0.)) / px, 0., 1.) * clamp(.5 + (H.y - r) / edge, 0., 1.);
      vec2 on = vec2(x, front > .5 ? r : -r); float round_ = inside(slab(on, vec2(-H.x, front > .5 ? .004 : -H.y), vec2(H.x, front > .5 ? H.y : -.004), .03));
      vec3 f = leaf(front > .5 ? s.x : s.y, on, front > .5 ? sn : -sn * .55, at, seed + 3.);
      f += .3 * smoothstep(.022, 0., H.y - r) * sn; /* the lip of the leaf, seen edge on */
      c = mix(c, f, min(w, mix(1., round_, step(.2, abs(cs)))));
    }
  }
}
void main() {
  vec2 f = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y) + uJit; px = uBoard.y / uSize.y;
  vec2 q = f * px; q.x += (uBoard.x * uBoard.z - uSize.x * px) * .5; /* cells high, from the top left */
  H = vec2(uBoard.z * .5 - GAP, .5 - GAP * 1.25);
  vec2 id = floor(q / vec2(uBoard.z, 1.)), m = (id + .5) * vec2(uBoard.z, 1.); q.y = 2. * m.y - q.y; /* y up inside the row */
  vec3 c = vec3(.0065, .007, .008); vec2 p = q - m;
  cell(c, q, m, id, true);
  /* A leaf that comes toward you is a little wider than its cell. */
  float side = p.x > 0. ? 1. : -1.; cell(c, q, m + vec2(side * uBoard.z, 0.), id + vec2(side, 0.), false);
  /* The axle, and the two pins it turns in. */
  c = mix(c, vec3(.0008), inside(abs(p.y) - .0055) * inside(abs(p.x) - H.x - .004));
  float pin = slab(vec2(abs(p.x), p.y), vec2(H.x - .012, -.052), vec2(H.x + .016, .052), .008);
  c = mix(c, vec3(.0015), inside(pin - .007)); c = mix(c, vec3(.2, .205, .215) * (.22 + 1.1 * smoothstep(.03, .034, p.y + .012) + .5 * smoothstep(-.02, -.05, p.y)), inside(pin));
  c = min(c, 1.); O = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)), 1.);
}`;
const rgb = (h: string) => [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });

export function openStage(canvas: HTMLCanvasElement): Stage {
  const g = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: true });
  if (!g) throw new Error("This browser cannot draw the board. WebGL 2 is off.");
  const p = g.createProgram()!;
  for (const [kind, src] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, FRAG]] as const) { const s = g.createShader(kind)!; g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s) ?? "shader"); g.attachShader(p, s); }
  g.linkProgram(p); g.useProgram(p);
  const at = (n: string) => g.getUniformLocation(p, n), state = g.createTexture(), type = g.createTexture();
  let board: Board = { cols: 1, rows: 1, cell: 0.7 }, printed = "";
  const texture = (unit: number, t: WebGLTexture, min: number, mag: number) => { g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, t); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, min], [g.TEXTURE_MAG_FILTER, mag], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); };
  texture(0, state, g.NEAREST, g.NEAREST);
  texture(1, type, g.LINEAR_MIPMAP_LINEAR, g.LINEAR);
  g.uniform1i(at("uState"), 0); g.uniform1i(at("uType"), 1);

  /** The letters, white on nothing, one a cell. */
  function letters(cell: number, high: number, face: string) {
    const nx = 8, ny = Math.ceil(CHARS.length / nx), h = Math.min(high, Math.floor(g!.getParameter(g!.MAX_TEXTURE_SIZE) / ny), 820), w = Math.round(h * cell), key = `${w} ${h} ${face}`;
    if (key !== printed) {
      printed = key;
      const c = document.createElement("canvas"), x = c.getContext("2d")!; c.width = nx * w; c.height = ny * h; x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "alphabetic";
      const size = h * 0.98; x.font = `600 ${size}px ${face}`;
      const cap = x.measureText("H").actualBoundingBoxAscent, most = w * 0.8;
      [...CHARS].forEach((s, i) => { const wide = x.measureText(s).width, k = Math.min(1, most / wide); x.setTransform(k, 0, 0, 1, (i % nx + 0.5) * w, (Math.floor(i / nx) + 0.5) * h + cap / 2); x.fillText(s, 0, 0); });
      g!.activeTexture(g!.TEXTURE1); g!.texImage2D(g!.TEXTURE_2D, 0, g!.RGBA, g!.RGBA, g!.UNSIGNED_BYTE, c); g!.generateMipmap(g!.TEXTURE_2D);
    }
    return { nx, ny, h };
  }
  return {
    show(b, colors, width, height, face) {
      board = b; canvas.width = width; canvas.height = height; g.viewport(0, 0, width, height);
      const high = height / b.rows, a = letters(b.cell, Math.ceil(high * 1.25), face);
      g.uniform2f(at("uSize"), width, height); g.uniform4f(at("uBoard"), b.cols, b.rows, b.cell, colors.length);
      g.uniform4f(at("uAtlas"), a.nx, a.ny, CHARS.length, Math.max(0, Math.log2(a.h / high)));
      g.uniform3fv(at("uInk"), Array.from({ length: 6 }, (_, i) => rgb(colors[i] ?? "#000000")).flat());
    },
    draw(s, lamp = 0, jitter = [0, 0]) {
      g.activeTexture(g.TEXTURE0); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA32F, board.cols, board.rows, 0, g.RGBA, g.FLOAT, s);
      g.uniform1f(at("uLamp"), lamp); g.uniform2f(at("uJit"), ...jitter);
      g.drawArrays(g.TRIANGLES, 0, 3);
    },
    close: () => g.getExtension("WEBGL_lose_context")?.loseContext(),
  };
}
