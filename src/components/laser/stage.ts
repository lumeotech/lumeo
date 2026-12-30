import { hexToRgb } from "@/lib/color";
import { WALLS, type Wall } from "@/lib/laser";
import { street, type Step } from "./street";
import { PLACE, PROJECTOR, type Shot, type View } from "./views";

export * from "./views";

/**
 * The street of /laser at dusk, drawn in WebGL 2: a wall, wet ground, a projector and one beam. The buildings are walked
 * through ray by ray and kept while the camera stands still; the beam is geometry on top: a line on the wall for every
 * lit step of the scan, a thin plane through the air back to the projector, and all of it again upside down for the wet
 * ground. Lengths are feet, x right, y up, the wall at z = 0 and the street toward +z.
 */
const VERT = `#version 300 es
void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 0., 1.); }`;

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
    for (int i = 0; i < 9; i++) { float k = float(i) / 4. - 1.; m += textureLod(uMirror, u + vec2(bend * (1. + k), k * rough), 0.).rgb * (1. - k * k * .7); }
    c += m / 6.9 * s.a * 1.15;
  }
  c = 1. - exp(-c * 1.35); c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
  O = vec4(c + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255., 1.);
}`;

/**
 * The graphics programs are built beside the page. `ready` asks for a wall's and says whether they are there, `prepare` waits
 * for them; a `draw` before that holds everything up until they are, which only a film may do. `draw` says whether the
 * buildings have had all their passes.
 */
export type Stage = { ready: (wall: Wall) => boolean; prepare: (wall: Wall) => Promise<void>; draw: (s: Shot) => boolean; close: (forGood?: boolean) => void };
const linear = (hex: string) => hexToRgb(hex).map((v) => ((v / 255 + 0.055) / 1.055) ** 2.4);

export function openStage(canvas: HTMLCanvasElement): Stage {
  const g = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  if (!g || !g.getExtension("EXT_color_buffer_float")) throw new Error("This browser cannot draw the street (it needs WebGL 2).");
  // Any question about a program that is still being built makes the page wait for it, so this is the only one asked before.
  const beside = g.getExtension("KHR_parallel_shader_compile");
  const program = (vert: string, frag: string) => {
    const p = g.createProgram()!, known = new Map<string, WebGLUniformLocation | null>(); let good = false;
    const parts = ([[g.VERTEX_SHADER, vert], [g.FRAGMENT_SHADER, frag]] as const).map(([kind, text]) => { const s = g.createShader(kind)!; g.shaderSource(s, text); g.compileShader(s); g.attachShader(p, s); return s; });
    g.linkProgram(p);
    const check = () => { if (good) return; if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p) || parts.map((s) => g.getShaderInfoLog(s)).join("") || "The street could not be drawn."); parts.forEach((s) => g.deleteShader(s)); good = true; };
    return { p, check, there: () => { if (!good && beside && !g.isContextLost() && !g.getProgramParameter(p, beside.COMPLETION_STATUS_KHR)) return false; check(); return true; }, u: (n: string) => { if (!known.has(n)) known.set(n, g.getUniformLocation(p, n)); return known.get(n)!; } };
  };
  type Program = ReturnType<typeof program>;
  const beam = program(BEAM_V, BEAM_F), last = program(VERT, LAST), built = new Map<Wall, Record<Step, Program>>(), empty = g.createVertexArray(), geo = g.createVertexArray(), dots = g.createVertexArray(), data = g.createBuffer(), dotData = g.createBuffer();
  const buildings = (wall: Wall) => { let b = built.get(wall); if (!b) { const src = street(wall); b = { hit: program(VERT, src.hit), light: program(VERT, src.light), color: program(VERT, src.color) }; built.set(wall, b); } return b; };
  const all = (wall: Wall): Program[] => [beam, last, ...Object.values(buildings(wall))];
  const ready = (wall: Wall) => all(wall).map((p) => p.there()).every(Boolean);
  for (const [vao, buf] of [[geo, data], [dots, dotData]] as const) { g.bindVertexArray(vao); g.bindBuffer(g.ARRAY_BUFFER, buf); for (const i of [0, 1]) { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, 4, g.FLOAT, false, 32, i * 16); g.vertexAttribDivisor(i, 1); } }
  type Target = { tex: WebGLTexture; fb: WebGLFramebuffer; many: WebGLFramebuffer | null; rb: WebGLRenderbuffer | null };
  /** What the eye's ray and its mirror ray met: the place, the way it faces, the light there. */
  type Hits = { fb: WebGLFramebuffer; lit: WebGLFramebuffer; at: WebGLTexture; on: WebGLTexture; sun: WebGLTexture };
  let W = 0, H = 0, targets: Target[] = [], hits: Hits[] = [], kept = "", done = 0;
  const texture = (format: number, filter: number) => { const tex = g.createTexture()!; g.bindTexture(g.TEXTURE_2D, tex); g.texStorage2D(g.TEXTURE_2D, 1, format, W, H); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, filter], [g.TEXTURE_MAG_FILTER, filter], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); return tex; };
  const onto = (...tex: WebGLTexture[]) => { const fb = g.createFramebuffer()!; g.bindFramebuffer(g.FRAMEBUFFER, fb); tex.forEach((t, i) => g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0 + i, g.TEXTURE_2D, t, 0)); g.drawBuffers(tex.map((_, i) => g.COLOR_ATTACHMENT0 + i)); return fb; };
  const clearHits = () => { for (const h of hits) { [h.at, h.on, h.sun].forEach((t) => g.deleteTexture(t)); g.deleteFramebuffer(h.fb); g.deleteFramebuffer(h.lit); } hits = []; };
  const drop = () => { clearHits(); for (const t of targets) { g.deleteTexture(t.tex); g.deleteFramebuffer(t.fb); g.deleteFramebuffer(t.many); g.deleteRenderbuffer(t.rb); } targets = []; };
  const size = () => {
    if (W === canvas.width && H === canvas.height && targets.length) return;
    W = canvas.width; H = canvas.height; drop(); kept = "";
    const samples = Math.min(4, g.getParameter(g.MAX_SAMPLES) as number);
    targets = [false, true, true].map((many) => {
      const tex = texture(g.RGBA16F, g.LINEAR), fb = onto(tex);
      if (!many) return { tex, fb, many: null, rb: null };
      const rb = g.createRenderbuffer()!, mfb = g.createFramebuffer()!; g.bindRenderbuffer(g.RENDERBUFFER, rb); g.renderbufferStorageMultisample(g.RENDERBUFFER, samples, g.RGBA16F, W, H);
      g.bindFramebuffer(g.FRAMEBUFFER, mfb); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.RENDERBUFFER, rb); return { tex, fb, many: mfb, rb };
    });
  };
  const basis = ({ eye, at }: View) => {
    const f = at.map((v, i) => v - eye[i]), l = Math.hypot(...f), z = f.map((v) => v / l), h = Math.hypot(z[0], z[2]) || 1, x = h > 1e-4 ? [-z[2] / h, 0, z[0] / h] : [1, 0, 0];
    return { x, y: [x[1] * z[2] - x[2] * z[1], x[2] * z[0] - x[0] * z[2], x[0] * z[1] - x[1] * z[0]], z };
  };
  const feed = (p: Program, tex: Record<string, WebGLTexture>) => Object.entries(tex).forEach(([n, t], i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); g.uniform1i(p.u(n), i); });
  const set = (p: Program, s: Shot) => {
    const b = basis(s.view), box = s.projector ?? PROJECTOR; g.useProgram(p.p);
    g.uniform2f(p.u("uRes"), W, H); g.uniform2f(p.u("uShift"), ...s.view.shift); g.uniform3f(p.u("uEye"), ...s.view.eye); g.uniform1f(p.u("uLens"), s.view.lens); g.uniform3f(p.u("uBox"), ...box); g.uniform1f(p.u("uTime"), s.time ?? 0); g.uniform1i(p.u("uWall"), WALLS.indexOf(s.wall));
    for (const [n, v] of [["uX", b.x], ["uY", b.y], ["uZ", b.z]] as const) g.uniform3f(p.u(n), v[0], v[1], v[2]);
  };
  /** One more look at the buildings, each through a slightly shifted pixel, added to the kept picture. */
  const pass = (s: Shot, i: number) => {
    const { hit, light, color } = buildings(s.wall), jit = [((i * 0.754878) % 1) - 0.5, ((i * 0.56984) % 1) - 0.5] as const;
    if (!hits.length) hits = [0, 1].map(() => { const at = texture(g.RGBA32F, g.NEAREST), on = texture(g.RGBA16F, g.NEAREST), sun = texture(g.RGBA8, g.NEAREST); return { at, on, sun, fb: onto(at, on), lit: onto(sun) }; });
    const [eye, mirror] = hits, run = (p: Program, fb: WebGLFramebuffer, bounce: number, tex: Record<string, WebGLTexture>) => { set(p, s); g.uniform1f(p.u("uTime"), s.flow ?? 0); g.uniform2f(p.u("uJit"), ...jit); g.uniform1i(p.u("uBounce"), bounce); feed(p, tex); g.bindFramebuffer(g.FRAMEBUFFER, fb); g.drawArrays(g.TRIANGLES, 0, 3); };
    g.disable(g.BLEND); run(hit, eye.fb, 0, { uAt: mirror.at, uOn: mirror.on }); run(hit, mirror.fb, 1, { uAt: eye.at, uOn: eye.on });
    run(light, eye.lit, 0, { uAt: eye.at, uOn: eye.on }); run(light, mirror.lit, 1, { uAt: mirror.at, uOn: mirror.on });
    g.enable(g.BLEND); g.blendEquation(g.FUNC_ADD); g.blendFunc(g.ONE, g.ONE);
    run(color, targets[0].fb, 0, { uAt: eye.at, uOn: eye.on, uSun: eye.sun, uAt2: mirror.at, uOn2: mirror.on, uSun2: mirror.sun });
  };
  return {
    ready,
    prepare: (wall) => new Promise((ok, no) => { const look = () => { try { if (ready(wall)) ok(); else setTimeout(look, 30); } catch (e) { no(e); } }; look(); }),
    draw(s) {
      all(s.wall).forEach((p) => p.check());
      size();
      const passes = s.passes ?? 4, now = JSON.stringify([s.wall, s.view, s.projector, s.flow ?? 0]);
      g.bindVertexArray(empty); g.viewport(0, 0, W, H);
      if (now !== kept || done < passes) {
        if (now !== kept) { g.bindFramebuffer(g.FRAMEBUFFER, targets[0].fb); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); done = 0; kept = now; }
        for (const end = Math.min(passes, done + (s.step ?? passes)); done < end; done++) { pass(s, done); g.flush(); }
        if (done >= passes) clearHits();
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
      const at = s.place ?? PLACE[s.wall], parts = [rows, air, rays], rowsOf = new Float32Array(parts.flat());
      g.bindBuffer(g.ARRAY_BUFFER, data); g.bufferData(g.ARRAY_BUFFER, rowsOf, g.DYNAMIC_DRAW);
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
      feed(last, { uScene: targets[0].tex, uBeam: targets[1].tex, uMirror: targets[2].tex });
      g.drawArrays(g.TRIANGLES, 0, 3);
      g.activeTexture(g.TEXTURE0);
      return done >= passes;
    },
    close(forGood) { drop(); [beam, last, ...[...built.values()].flatMap((b) => Object.values(b))].forEach((p) => g.deleteProgram(p.p)); [data, dotData].forEach((b) => g.deleteBuffer(b)); if (forGood) g.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}
