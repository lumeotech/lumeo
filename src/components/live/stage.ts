import { FIELD, readLogo, type outlineOf } from "@/lib/cast";
import { contrast, hexToRgb, hsl, luminance, type RGB } from "@/lib/color";
import { palette, type Kit } from "@/lib/kit";
import { BANDS, BASS, FLASH, FLOW, HIGH, HISTORY, HIT, LOUD, MID, SINCE } from "@/lib/live/sound";
import { ask } from "./player";
import { sources, type SceneId } from "./shaders";

/** The canvas of /live: one WebGL context, the kit's logo and colors on it, and the scenes, each compiled when it is first asked for. */

const breath = (ms = 0) => new Promise((ok) => setTimeout(ok, ms));
const blend = (a: RGB, b: RGB, t: number): RGB => a.map((v, i) => v + (b[i] - v) * t) as RGB;

/** A kit's logo and colors, ready for every scene. `box`: the logo's width and height in its field. */
export type Mark = { shapes: Float32Array; ink: HTMLCanvasElement; pixels: Uint8ClampedArray; box: [number, number]; thick: number; light: boolean; colors: Record<"uGround" | "uAccent" | "uExtra" | "uPale" | "uDeep", RGB> };

/** A second color for a kit of three: the logo's own, when it has one that is clearly not the accent. */
function second(px: Uint8ClampedArray, accent: RGB): RGB | null {
  const seen = new Map<number, number>(), [h0] = hsl(accent);
  let all = 0;
  for (let i = 0; i < px.length; i += 28) {
    if (px[i + 3] < 200) continue;
    all++;
    const [h, s, l] = hsl([px[i], px[i + 1], px[i + 2]]), off = Math.abs(((h - h0 + 540) % 360) - 180);
    if (s < 0.4 || l < 0.2 || l > 0.8 || off < 45) continue;
    const k = ((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4);
    seen.set(k, (seen.get(k) ?? 0) + 1);
  }
  const far = [...seen].sort((a, b) => b[1] - a[1]), total = far.reduce((a, b) => a + b[1], 0);
  if (!far.length || total < all * 0.06) return null;
  return [((far[0][0] >> 8) & 15) * 17, ((far[0][0] >> 4) & 15) * 17, (far[0][0] & 15) * 17];
}

export async function readMark(kit: Kit): Promise<Mark> {
  let puff = new Float32Array(0);
  const read = await readLogo(kit.logo.src, async (pixels, n, grain) => {
    const out = await ask<{ read: ReturnType<typeof outlineOf>; puff: Float32Array<ArrayBuffer> | null }>({ pixels, n, grain }, [pixels.buffer as ArrayBuffer]);
    if (out.puff) puff = out.puff;
    return out.read;
  });
  if (!read) throw new Error("This kit's logo has no outline to play with. Add a logo with a clear background in Studio.");
  const shapes = Float32Array.from({ length: FIELD * FIELD * 2 }, (_, i) => (i % 2 ? puff : read.field)[i >> 1]);
  let x0 = FIELD, y0 = FIELD, x1 = 0, y1 = 0, thick = 0;
  read.field.forEach((d, i) => { if (d >= 0) return; const x = i % FIELD, y = (i / FIELD) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); thick = Math.max(thick, -d); });
  const pixels = read.ink.getContext("2d")!.getImageData(0, 0, FIELD, FIELD).data;
  const p = palette(kit), ground = hexToRgb(p[0]), accent = hexToRgb(p[1] ?? p[0]), light = luminance(ground) > 0.4;
  const extra = p[3] ? hexToRgb(p[3]) : second(pixels, accent) ?? blend(accent, [0, 0, 0], 0.5);
  return {
    shapes, ink: read.ink, pixels, thick, light, box: [Math.max(0.05, (x1 - x0) / FIELD), Math.max(0.05, (y1 - y0) / FIELD)],
    colors: { uGround: ground, uAccent: accent, uExtra: extra, uPale: blend(accent, [255, 255, 255], 0.82), uDeep: light ? blend(extra, [0, 0, 0], 0.55) : blend(ground, extra, 0.06) },
  };
}

export type Stage = {
  canvas: HTMLCanvasElement;
  /** Compiles a scene without holding the page. Resolves when it can be drawn. */
  load: (id: SceneId) => Promise<void>;
  wear: (mark: Mark) => void;
  size: (w: number, h: number) => void;
  /** Draws a scene for one frame of sound. `fine`: smoothed twice as well, for a video. False while the scene is not compiled. */
  draw: (id: SceneId, frame: Float32Array, past: Float32Array, t: number, fine?: boolean) => boolean;
  close: () => void;
};

/** A box from z 0 to 1 without its back: 30 corners, position then normal. */
function boxCorners(): Float32Array {
  const out: number[] = [], face = (n: number[], a: number[], u: number[], v: number[]) => { for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) out.push(...a.map((c, i) => c + u[i] * s + v[i] * t), ...n); };
  face([0, 0, 1], [-1, -1, 1], [2, 0, 0], [0, 2, 0]);
  face([1, 0, 0], [1, -1, 0], [0, 2, 0], [0, 0, 1]);
  face([-1, 0, 0], [-1, 1, 0], [0, -2, 0], [0, 0, 1]);
  face([0, 1, 0], [1, 1, 0], [-2, 0, 0], [0, 0, 1]);
  face([0, -1, 0], [-1, -1, 0], [2, 0, 0], [0, 0, 1]);
  return new Float32Array(out);
}

export function openStage(canvas: HTMLCanvasElement, first: Mark, lite: boolean): Stage {
  const gl = canvas.getContext("webgl2", { antialias: true, preserveDrawingBuffer: true, powerPreference: "high-performance" })!;
  if (!gl) throw new Error("This browser cannot draw the scenes. They need WebGL 2: try a recent Chrome, Edge, Firefox or Safari.");
  const together = gl.getExtension("KHR_parallel_shader_compile"), smooth = gl.getExtension("OES_texture_float_linear");
  const programs = new Map<SceneId, { program: WebGLProgram; at: (name: string) => WebGLUniformLocation | null }>(), loading = new Map<SceneId, Promise<void>>();
  let mark = first, closed = false, zoom = 1, tiles = 0, cell = 1 / 60;

  for (const unit of [0, 1, 2]) {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }
  const empty = gl.createVertexArray(), boxes = gl.createVertexArray(), cells = gl.createBuffer();
  gl.bindVertexArray(boxes);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, boxCorners(), gl.STATIC_DRAW);
  for (const [i, from] of [[0, 0], [1, 12]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, from); }
  gl.bindBuffer(gl.ARRAY_BUFFER, cells);
  for (const [i, n, from] of [[2, 2, 0], [3, 4, 8]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 24, from); gl.vertexAttribDivisor(i, 1); }

  /** Lays tiles over all that the camera sees, and colors the logo's with the logo. */
  function lay() {
    const { width: W, height: H } = canvas, m = Math.min(W, H);
    zoom = m / 2 / Math.min((0.6 * W) / mark.box[0], (0.56 * H) / mark.box[1]);
    // A wordmark is small in its field, so its tiles are smaller too.
    cell = (lite ? 1 / 32 : 1 / 38) * Math.max(0.55, Math.min(1, zoom / 0.7));
    const nx = Math.ceil(Math.min(2.4, ((zoom * W) / m) * 1.7) / cell), ny = Math.ceil(Math.min(2.6, ((zoom * H) / m) * 2.6) / cell), out = new Float32Array((2 * nx + 1) * (2 * ny + 1) * 6);
    const ground = mark.colors.uGround, lin = (v: number) => (v / 255) ** 2, hex = (c: ArrayLike<number>) => `#${[0, 1, 2].map((i) => c[i].toString(16).padStart(2, "0")).join("")}`;
    let k = 0;
    for (let j = -ny; j <= ny; j++) for (let i = -nx; i <= nx; i++) {
      const cx = i * cell, cy = j * cell, fx = Math.floor((cx + 0.5) * FIELD), fy = Math.floor((0.5 - cy) * FIELD), at = fy * FIELD + fx;
      out[k++] = cx; out[k++] = cy;
      if (fx < 0 || fy < 0 || fx >= FIELD || fy >= FIELD || mark.shapes[at * 2] >= cell * 0.08) { k += 4; continue; }
      // The logo's own color, from the nearest solid spot, unless it would be lost on the ground.
      const half = Math.round((cell * FIELD) / 2), inside = [0, 1, -1, FIELD, -FIELD, FIELD + 1, FIELD - 1, 1 - FIELD, -FIELD - 1].map((o) => at + o * half).find((q) => mark.pixels[q * 4 + 3] > 200) ?? at;
      const own = mark.pixels.subarray(inside * 4, inside * 4 + 4), c = own[3] > 200 && contrast(hex(own), hex(ground)) > 1.8 ? own : mark.colors.uAccent;
      out[k++] = lin(c[0]); out[k++] = lin(c[1]); out[k++] = lin(c[2]); out[k++] = 1;
    }
    tiles = out.length / 6;
    gl.bindBuffer(gl.ARRAY_BUFFER, cells);
    gl.bufferData(gl.ARRAY_BUFFER, out, gl.STATIC_DRAW);
  }

  function wear(next: Mark) {
    mark = next;
    gl.activeTexture(gl.TEXTURE0);
    gl.texImage2D(gl.TEXTURE_2D, 0, smooth ? gl.RG32F : gl.RG16F, FIELD, FIELD, 0, gl.RG, gl.FLOAT, next.shapes);
    gl.activeTexture(gl.TEXTURE1);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, next.ink);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    lay();
  }
  wear(first);

  async function compile(id: SceneId) {
    const program = gl.createProgram(), made = sources(id, lite).map((text, i) => {
      const s = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER)!;
      gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(program, s);
      return s;
    });
    ["aBox", "aNormal", "aCell", "aInk"].forEach((n, i) => gl.bindAttribLocation(program, i, n));
    gl.linkProgram(program);
    // Asking for the result too early would wait for it; the driver compiles on its own thread meanwhile.
    while (together && !closed && !gl.isContextLost() && !gl.getProgramParameter(program, together.COMPLETION_STATUS_KHR)) await breath(30);
    if (closed) return;
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn("[live]", id, made.map((s) => gl.getShaderInfoLog(s)).join("\n"), gl.getProgramInfoLog(program));
      throw new Error("This scene did not start on this device's graphics.");
    }
    const known = new Map<string, WebGLUniformLocation | null>();
    programs.set(id, { program, at: (name) => { if (!known.has(name)) known.set(name, gl.getUniformLocation(program, name)); return known.get(name)!; } });
  }

  return {
    canvas, wear,
    load(id) {
      let job = loading.get(id);
      if (!job) { job = compile(id); loading.set(id, job); job.catch(() => loading.delete(id)); }
      return job;
    },
    size(w, h) {
      if (canvas.width === w && canvas.height === h) return;
      canvas.width = w; canvas.height = h;
      lay();
    },
    draw(id, f, past, t, fine = false) {
      const p = programs.get(id);
      if (!p) return false;
      const { width: W, height: H } = canvas, at = p.at;
      gl.viewport(0, 0, W, H);
      gl.useProgram(p.program);
      for (const [name, c] of Object.entries(mark.colors)) gl.uniform3f(at(name), (c[0] / 255) ** 2, (c[1] / 255) ** 2, (c[2] / 255) ** 2);
      const sound = { uLight: mark.light ? 1 : 0, uTime: t % 1000, uFlow: f[FLOW], uLoud: f[LOUD], uBass: f[BASS], uMid: f[MID], uHigh: f[HIGH], uSince: Math.min(9, f[SINCE]), uHit: f[HIT], uFlash: f[FLASH], uZoom: zoom, uCell: cell, uDeepness: Math.min(0.045, Math.max(0.012, mark.thick)) };
      for (const [name, v] of Object.entries(sound)) gl.uniform1f(at(name), v);
      gl.uniform1fv(at("uBands"), f.subarray(8, 8 + BANDS));
      gl.uniform2f(at("uSize"), W, H);
      gl.uniform1i(at("uAA"), fine && !lite ? 2 : 1);
      ["uShape", "uInk", "uPast"].forEach((n, i) => gl.uniform1i(at(n), i));
      if (id === "record") { gl.activeTexture(gl.TEXTURE2); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, HISTORY, 1, 0, gl.RG, gl.FLOAT, past); }
      if (id === "pixels") {
        const g = mark.light ? mark.colors.uGround : mark.colors.uDeep;
        gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE);
        gl.clearColor(g[0] / 255, g[1] / 255, g[2] / 255, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.bindVertexArray(boxes);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 30, tiles);
      } else {
        gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
        gl.bindVertexArray(empty);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      return true;
    },
    close() { closed = true; gl.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}
