import type { Body, Plan } from "../../lib/heal.ts";
import { diceAt } from "../../lib/heal.ts";
import { hexToRgb } from "../../lib/color.ts";

/** One body on the stage: where its middle is and how long the logo's longer side is, in pixels, and how it is turned. */
export type Actor = { body: Body; x: number; y: number; size: number; turn: number };
export type Look = { ground: string; /** What a new cell shines in before it takes its color. */ glow: string; /** The color of the joining cells. */ join: string };
export type Stage = { size(w: number, h: number, scale: number): void; plan(p: Plan): void; look(l: Look): void; draw(actors: Actor[], now: number, lamp?: number): void; close(lose?: boolean): void };

const TILES = 54;
/* A tile is a short six-sided block: 6 triangles on top, 6 walls. The view is a flat one from slightly below the middle, so walls show under each tile. */
const VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec4 aA; layout(location = 1) in vec4 aB; layout(location = 2) in vec4 aC; layout(location = 3) in vec3 aTint; layout(location = 4) in vec4 aSeed; layout(location = 5) in vec4 aLife;
uniform vec2 uView; uniform vec4 uAt; uniform vec2 uTurn; uniform float uNow, uPitch, uCast; uniform vec3 uGlow;
out vec3 vTint, vNormal; out vec2 vPlace, vFrom; out float vRim, vGlow; flat out vec2 vTilt; flat out float vTop;
void main() {
  vec2 c[6] = vec2[6](aA.xy, aA.zw, aB.xy, aB.zw, aC.xy, aC.zw), mid = (c[0] + c[1] + c[2] + c[3] + c[4] + c[5]) / 6.;
  bool here = aLife.w > .5; float age = max(0., uNow - (here ? aLife.x : aLife.y)), gone = here ? 0. : age / (.42 + .3 * aSeed.x);
  gl_Position = vec4(2., 2., 2., 1.); vTint = aTint; vNormal = vec3(0., 0., 1.); vPlace = vec2(0.); vFrom = vec2(0.); vRim = 0.; vGlow = 0.; vTilt = vec2(0.); vTop = 0.;
  /* A cut tile throws only the end of its shadow: it is in the air. */
  if (gone >= 1. || (!here && uCast > 0. && uCast < 2.59)) return;
  /* Which triangle of the block, and which corner of it. */
  int id = gl_VertexID, e, k; bool top = id < 18; e = top ? id / 3 : (id - 18) / 6; k = top ? id % 3 : (id - 18) % 6;
  vec2 a = c[(e + 5) % 6], b = c[e], p; float z = 1.;
  if (top) p = k == 0 ? mid : k == 1 ? a : b; else { p = k == 0 || k == 1 || k == 3 ? a : b; z = k == 0 || k == 2 || k == 5 ? 1. : 0.; }
  vec2 along = b - a, face = length(along) > 1e-6 ? normalize(vec2(along.y, -along.x)) : vec2(1., 0.); if (dot(face, .5 * (a + b) - mid) < 0.) face = -face;
  float deep = abs(dot(.5 * (a + b) - mid, face)); vRim = top && k == 0 ? deep : 0.;
  p = mid + (p - mid) * .95; vFrom = (p - mid) / uPitch;
  float grow = here ? clamp(age / .3, 0., 1.) : 1.; grow = 1. - pow(1. - grow, 3.);
  /* A new tile slides out of the edge it shares with the cell it came from, and stands a little high until it settles. */
  int f = int(aLife.z); vec2 seam = .5 * (c[(f + 5) % 6] + c[f]); p = seam + (p - seam) * grow; float lift = 0.;
  if (!here) { float s = 1. - gone * gone; vec2 way = aSeed.yz; float q = (aSeed.x - .5) * 9. * gone; p -= mid; p = mat2(cos(q), sin(q), -sin(q), cos(q)) * p * s; p += mid + way * uPitch * 5. * gone; lift = (10. * gone * (1. - gone) + .4) * uPitch; z *= s; }
  else lift = .9 * uPitch * sin(3.1416 * clamp(age / .5, 0., 1.)) * step(age, .5);
  z = z * uPitch * .5 * grow + lift;
  vGlow = here ? clamp((age - .16) / .24, 0., 1.) : 1.; vTilt = aSeed.xw - .5; vTop = top ? 1. : 0.; vPlace = p; vNormal = vec3(mat2(uTurn.x, uTurn.y, -uTurn.y, uTurn.x) * face, 0.);
  vec2 s = mat2(uTurn.x, uTurn.y, -uTurn.y, uTurn.x) * p * uAt.z + uAt.xy; z *= uAt.z;
  if (uCast > 0.) { s += vec2(.62, .74) * z * uCast; z = 0.; } else s.y -= z * .62;
  gl_Position = vec4(s.x / uView.x * 2. - 1., 1. - s.y / uView.y * 2., .5 - (s.y * .35 + z * 1.6) / 2e4, 1.);
}`;
const FRAG = `#version 300 es
precision highp float;
in vec3 vTint, vNormal; in vec2 vPlace, vFrom; in float vRim, vGlow; flat in vec2 vTilt; flat in float vTop;
uniform vec3 uGlow, uShade; uniform float uCast, uPitch, uLamp; out vec4 O;
float box(vec2 p, vec2 at, vec2 half_, float soft) { vec2 d = smoothstep(half_ + soft, half_ - soft, abs(p - at)); return d.x * d.y; }
void main() {
  if (uCast > 0.) { O = vec4(uShade, 1.); return; }
  vec3 c = vTint, n; float shine = 0., edge = 0., small = 0.;
  if (vTop > .5) {
    /* A glazed tile: a cut edge all round, a gently domed face, and the same two windows mirrored in every one of them. */
    float r = vRim / uPitch, w = fwidth(r); edge = 1. - smoothstep(.09 - w, .09 + w, r);
    n = normalize(vec3(vNormal.xy * edge * 1.1 + vFrom * .62 + vTilt * .2, 1.));
    vec2 q = n.xy / n.z - vPlace * .22; float s = .02 + .7 * (fwidth(q.x) + fwidth(q.y));
    q += vec2(uLamp * .2, 0.); q.x += q.y * .35;
    shine = (.85 * box(q, vec2(-.19, -.17), vec2(.062, .06), s) + .5 * box(q, vec2(-.07, -.17), vec2(.03, .06), s)) * (1. - edge) + .035 * smoothstep(.5, -.5, q.y);
    /* Tiles a few pixels wide cannot hold a highlight and are mostly cut edge: less shine, more of their own color. */
    small = smoothstep(.05, .16, w); shine *= 1. - .4 * small;
  } else n = vNormal;
  float light = max(0., dot(n, normalize(vec3(-.5, -.75, .8))));
  c *= vTop > .5 ? (.3 + .98 * light) * (1. + .26 * small) : .16 + .3 * light;
  /* A new cell is lit, then its own color opens across it with a clean edge: mixing the two would go grey. */
  float reach = length(vFrom), soft = fwidth(reach) + .01; vec3 lit = uGlow * (vTop > .5 ? .55 + .6 * light : .5);
  c = mix(lit, c, vGlow >= 1. ? 1. : vGlow <= 0. ? 0. : smoothstep(vGlow + soft, vGlow - soft, reach * 1.3)) + shine;
  c = clamp(c, 0., 1.); O = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)), 1.);
}`;

const lin = (hex: string) => hexToRgb(hex).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });

/** Small program, no loops: it is ready within a few frames, and it is not asked about before that. */
export async function openStage(canvas: HTMLCanvasElement): Promise<Stage> {
  const g = canvas.getContext("webgl2", { antialias: true, alpha: false, preserveDrawingBuffer: true });
  if (!g) throw new Error("This browser cannot draw the cells (it needs WebGL 2).");
  const p = g.createProgram()!, aside = g.getExtension("KHR_parallel_shader_compile");
  const parts = ([[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, FRAG]] as const).map(([kind, text]) => { const s = g.createShader(kind)!; g.shaderSource(s, text); g.compileShader(s); g.attachShader(p, s); return s; });
  g.linkProgram(p);
  while (aside && !g.isContextLost() && !g.getProgramParameter(p, aside.COMPLETION_STATUS_KHR)) await new Promise((ok) => setTimeout(ok, 20));
  if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p) || parts.map((s) => g.getShaderInfoLog(s)).join("") || "The cells could not be drawn.");
  parts.forEach((s) => g.deleteShader(s)); g.useProgram(p); g.enable(g.DEPTH_TEST);
  const at = Object.fromEntries(["uView", "uAt", "uTurn", "uNow", "uPitch", "uCast", "uGlow", "uShade", "uLamp"].map((n) => [n, g.getUniformLocation(p, n)]));
  const still = g.createBuffer(), vao = g.createVertexArray();
  /** One buffer per body for what changes, written again only when the body has. */
  let lives = new Map<Body, { buf: WebGLBuffer; rev: number }>(), plan: Plan | null = null, look: Look = { ground: "#FFFFFF", glow: "#FFFFFF", join: "#FFFFFF" }, view = [1, 1];
  g.bindVertexArray(vao);

  function tiles() {
    if (!plan) return;
    const n = plan.places.length, data: Float32Array = new Float32Array(n * 19), paint = [...plan.colors, look.join].map(lin);
    for (let k = 0; k < n; k++) {
      const i = plan.places[k], c = paint[plan.at[i]], a = diceAt(3, i), b = diceAt(4, i), turn = diceAt(5, i) * 6.283, tone = 0.8 + 0.34 * a, o = k * 19;
      for (let j = 0; j < 12; j++) data[o + j] = plan.corners[k * 12 + j];
      // Tiles from the same kiln: each a little lighter or darker than the next.
      for (let j = 0; j < 3; j++) data[o + 12 + j] = Math.min(1, c[j] * tone + 0.02 * b);
      data[o + 15] = a; data[o + 16] = Math.cos(turn); data[o + 17] = Math.sin(turn); data[o + 18] = b;
    }
    g!.bindBuffer(g!.ARRAY_BUFFER, still); g!.bufferData(g!.ARRAY_BUFFER, data, g!.STATIC_DRAW);
    [4, 4, 4, 3, 4].reduce((from, size, k) => { g!.enableVertexAttribArray(k); g!.vertexAttribPointer(k, size, g!.FLOAT, false, 76, from); g!.vertexAttribDivisor(k, 1); return from + size * 4; }, 0);
  }
  function life(b: Body) {
    let had = lives.get(b);
    if (!had) lives.set(b, (had = { buf: g!.createBuffer()!, rev: -1 }));
    g!.bindBuffer(g!.ARRAY_BUFFER, had.buf);
    if (had.rev !== b.rev) {
      const { places } = plan!, data: Float32Array = new Float32Array(places.length * 4);
      for (let k = 0; k < places.length; k++) { const i = places[k]; data[k * 4] = b.born[i]; data[k * 4 + 1] = b.died[i]; data[k * 4 + 2] = b.from[i]; data[k * 4 + 3] = b.cells[i] ? 1 : 0; }
      g!.bufferData(g!.ARRAY_BUFFER, data, g!.DYNAMIC_DRAW); had.rev = b.rev;
    }
    g!.enableVertexAttribArray(5); g!.vertexAttribPointer(5, 4, g!.FLOAT, false, 16, 0); g!.vertexAttribDivisor(5, 1);
  }
  const drop = (keep: Set<Body>) => { for (const [b, l] of lives) if (!keep.has(b)) { g!.deleteBuffer(l.buf); lives.delete(b); } };
  return {
    size(w, h, scale) { const W = Math.round(w * scale), H = Math.round(h * scale); view = [w, h]; if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; } g.viewport(0, 0, W, H); },
    plan(next) { plan = next; drop(new Set()); lives = new Map(); tiles(); g.uniform1f(at.uPitch, next.pitch); },
    look(l) { look = l; tiles(); },
    draw(actors, now, lamp = 0) {
      if (!plan) return;
      drop(new Set(actors.map((a) => a.body)));
      const ground = lin(look.ground), srgb = hexToRgb(look.ground).map((v) => v / 255);
      g.clearColor(srgb[0], srgb[1], srgb[2], 1); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
      g.uniform2f(at.uView, view[0], view[1]); g.uniform1f(at.uNow, now); g.uniform1f(at.uLamp, lamp); g.uniform3f(at.uGlow, ...(lin(look.glow) as [number, number, number]));
      const s = ground.map((v) => { const c = v * 0.5; return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055; }); g.uniform3f(at.uShade, s[0], s[1], s[2]);
      // Shadows first, all in one flat color, then the tiles over them.
      const soft = Math.min(14, Math.max(4, Math.round((Math.max(...actors.map((a) => a.size), 1) * plan.pitch) / 7)));
      for (let k = soft; k >= 0; k--) {
        const cast = (2.6 * k) / soft;
        g.uniform1f(at.uCast, cast); g.depthMask(!cast); if (cast) g.disable(g.DEPTH_TEST); else g.enable(g.DEPTH_TEST);
        for (const a of actors) {
          life(a.body); g.uniform4f(at.uAt, a.x, a.y, a.size, 0); g.uniform2f(at.uTurn, Math.cos(a.turn), Math.sin(a.turn));
          g.drawArraysInstanced(g.TRIANGLES, 0, cast ? 18 : TILES, plan.places.length);
        }
      }
    },
    close(lose) { drop(new Set()); g.deleteBuffer(still); g.deleteVertexArray(vao); g.deleteProgram(p); if (lose) g.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}
