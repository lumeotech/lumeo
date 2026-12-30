import { RIM } from "@/lib/ferro";
import { lightOf, lin, TAN, type Look, type Painter } from "./view";

/**
 * The liquid on a plain 2D canvas, for the seconds before the traced one (stage.ts) is built: the engine's own level map
 * from the same camera, column by column from the front to the back, each slope lit by one look into a small picture of the
 * same studio. No mirror in a mirror. For a view that is not turned, like the page's.
 */
type Three = readonly [number, number, number];
const N = 256, WHITE: Three = [1, 1, 1], UP = 2.2;
const soft = (a: number, b: number, v: number) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
const lamp = (x: number, y: number, cx: number, cy: number, w: number, h: number, b = 0.02) => soft(-b, b, w - Math.abs(x - cx)) * soft(-b, b, h - Math.abs(y - cy));
const SRGB = Uint8Array.from({ length: 4097 }, (_, i) => { const v = i / 4096; return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); });
/** Linear light to one pixel, with the stage's shoulder: bright colors go white late. */
function pixel(r: number, g: number, b: number): number {
  const m = Math.max(r, g, b);
  if (m > 0.8) { const t = 0.8 + 0.2 * (1 - Math.exp((0.8 - m) / 0.55)), k = Math.min(1, Math.max(0, (m - 2.6) / 5)); r = (r * t) / m * (1 - k) + t * k; g = (g * t) / m * (1 - k) + t * k; b = (b * t) / m * (1 - k) + t * k; }
  return ((255 << 24) | (SRGB[(Math.min(1, b) * 4096) | 0] << 16) | (SRGB[(Math.min(1, g) * 4096) | 0] << 8) | SRGB[(Math.min(1, r) * 4096) | 0]) >>> 0;
}

export function openSketch(canvas: HTMLCanvasElement): Painter {
  // Kept off the graphics card, which is busy building the real thing.
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  let look: Look | null = null, level: Float32Array = new Float32Array(0), pool: Parameters<Painter["pour"]>[1] | null = null, image: ImageData | null = null, out = new Uint32Array(0), lit = "";
  /** The room by the way a ray leaves, upward ones first; the liquid's color by the same; and the pixels of the bare tray and of the flat liquid. */
  const room = new Float32Array(N * N * 2 * 3), shine = new Uint32Array(N * N * 2);
  let tray = new Uint32Array(0), flat = new Uint32Array(0), top = new Float32Array(0), last = new Float32Array(0), high = new Float32Array(0);

  /** What stage.ts's room shows from the middle of the tray. Most rays that go down meet other spikes first: those see some of the tray and some of the room. */
  function lights(l: Look, lamps: number): (x: number, y: number, z: number, c: number[]) => void {
    const { fill, floor, key, f0, deep } = lightOf(l), a = lin(l.glow[0]), b = lin(l.glow[1]), below = lin(l.tray).map((v, i) => 0.4 * v * floor + 0.6 * f0[i] * deep * fill), cos = Math.cos(0.34), sin = Math.sin(0.34);
    return (x, y, z, c) => {
      const add = (k: Three, much: number) => { if (much) { much *= key; c[0] += k[0] * much; c[1] += k[1] * much; c[2] += k[2] * much; } };
      if (z < 0) { const m = Math.max(0.25, 1 - 0.8 * x + 0.5 * y); c[0] = below[0] * m; c[1] = below[1] * m; c[2] = below[2] * m; } else c[0] = c[1] = c[2] = (0.1 + 0.9 * soft(0.4, 0.46, z)) * fill;
      if (z > 0.02) { const p = (x * UP) / z, q = (y * UP) / z, u = p * cos - q * sin + lamps, v = p * sin + q * cos, e = 0.03 / z; add(WHITE, 5.6 * lamp(u, v, -1.15, 0.9, 0.13, 2.6, e)); add(a, 4.2 * lamp(u, v, 0.62, 1.1, 0.2, 2.3, e)); add(b, 4.2 * lamp(u, v, -2.35, 0.4, 0.26, 2.4, e)); }
      if (z > 0 && y > 0.05) { const p = (x * 4.2) / y, q = (z * 4.2) / y; add(WHITE, 3.2 * lamp(p, q, -0.4 + lamps * 0.5, 1.25, 1.5, 0.07)); add(a, 2.6 * lamp(p, q, 0.9 + lamps * 0.5, 0.62, 1.9, 0.13)); }
      if (z > 0 && z < 0.6 && Math.abs(x) > 0.05) add(x < 0 ? WHITE : a, (x < 0 ? 4.2 : 4.6) * lamp((y * 3.4) / Math.abs(x), (z * 3.4) / Math.abs(x), 0.35 + lamps * 0.6, 1.6, 0.42, 1.7));
      if (y < -0.08) { const p = x / -y, q = z / -y; add(WHITE, 4 * lamp(p, q, -0.42 + lamps * 0.3, -0.26, 0.3, 0.13)); add(a, 4 * lamp(p, q, 0.72 + lamps * 0.3, -0.2, 0.12, 0.34)); }
    };
  }
  /** The room between four of its readings, for a ray from x, y on the tray. */
  function seen(rx: number, ry: number, rz: number, x: number, y: number, to: number[]) {
    const a = rx + (x * rz) / UP, b = ry + (y * rz) / UP, k = N / 2 / Math.hypot(a, b, rz), u = Math.min(N - 2, Math.max(0, a * k + N / 2 - 0.5)), v = Math.min(N - 2, Math.max(0, b * k + N / 2 - 0.5)), i = u | 0, j = v | 0, s = u - i, t = v - j, o = (j * N + i) * 3;
    for (let c = 0; c < 3; c++) to[c] = (room[o + c] * (1 - s) + room[o + 3 + c] * s) * (1 - t) + (room[o + N * 3 + c] * (1 - s) + room[o + N * 3 + 3 + c] * s) * t;
  }
  /** Everything that stays the same until the size, the camera or the colors change. */
  function prepare(l: Look, W: number, H: number, D: number, pitch: number, tan: number, lamps: number, sy: number) {
    const { f0, body } = lightOf(l), c = Math.cos(pitch), s = Math.sin(pitch), paint = lin(l.tray), to = [0, 0, 0], light = lights(l, lamps), e = [0, 0, 0];
    for (let j = 0, i = 0; j < 2 * N; j++) for (let k = 0; k < N; k++, i++) {
      const x = ((k + 0.5) / N) * 2 - 1, y = (((j % N) + 0.5) / N) * 2 - 1, z = Math.sqrt(Math.max(1e-4, 1 - x * x - y * y)) * (j < N ? 1 : -1);
      light(x, y, z, e);
      // The slope that sends the middle of the picture this way.
      const nx = x, ny = y - c, nz = z + s, m = Math.hypot(nx, ny, nz) || 1, f = (1 - Math.max(0, (s * nz - c * ny) / m)) ** 5, own = 0.3 + 0.8 * Math.max(0, (-0.55 * nx + 0.3 * ny + 0.8 * nz) / m / 1.016);
      const F = (q: number) => e[q] * (f0[q] + (1 - f0[q]) * f) + body[q] * own;
      for (let q = 0; q < 3; q++) room[i * 3 + q] = e[q];
      shine[i] = pixel(F(0), F(1), F(2));
    }
    tray = new Uint32Array(W * H); flat = new Uint32Array(W * H);
    for (let j = 0, i = 0; j < H; j++) for (let k = 0; k < W; k++, i++) {
      const a = ((2 * k + 1 - W) / H) * tan, b = (1 - (2 * j + 1) / H - sy) * tan, m = Math.hypot(1, a, b), dx = a / m, dy = (c + s * b) / m, dz = Math.min(-1e-3, (c * b - s) / m), t = (s * D) / -dz, f = (1 + dz) ** 5, g = 0.045 + 0.955 * f;
      seen(dx, dy, -dz, dx * t, dy * t - c * D, to);
      const on = (q: number) => 1.04 * paint[q] * (1 - g * 0.4) + Math.min(to[q], 3) * 0.7 * g * 0.9, wet = (q: number) => to[q] * (f0[q] + (1 - f0[q]) * f) + body[q] * 1.02;
      tray[i] = pixel(on(0), on(1), on(2)); flat[i] = pixel(wet(0), wet(1), wet(2));
    }
  }

  return {
    look(l) { look = l; lit = ""; },
    size(w, h) { if (image && canvas.width === w && canvas.height === h) return; canvas.width = w; canvas.height = h; image = ctx.createImageData(w, h); out = new Uint32Array(image.data.buffer); top = new Float32Array(w); last = new Float32Array(w); high = new Float32Array(w); lit = ""; },
    pour(l, p) { level = l; pool = { n: p.n, half: p.half, top: p.top, wide: p.wide, deep: p.deep }; },
    draw({ pitch = 1, dist: D = 3.2, tan = TAN, lamps = 0, shift = [0, 0] }) {
      if (!look || !pool || !image) return;
      const W = canvas.width, H = canvas.height, { n, half } = pool, cell = (2 * half) / n, c = Math.cos(pitch), s = Math.sin(pitch), sy = shift[1], key = [D, pitch, tan, lamps, sy].join();
      if (key !== lit) { prepare(look, W, H, D, pitch, tan, lamps, sy); lit = key; }
      out.set(tray); top.fill(H); last.fill(H); high.fill(0);
      const row = (y: number, h: number) => (H / 2) * (1 - sy - (s * y + c * h) / (D + c * y - s * h) / tan);
      for (let j = n - 2; j > 0; j--) {
        const Y = half - (j + 0.5) * cell, deep = D + c * Y, ground = row(Y, 0), o = j * n;
        for (let i = 0; i < W; i++) {
          const a = ((2 * i + 1 - W) / H) * tan, X = a * (deep - s * high[i]), u = (X / (2 * half) + 0.5) * n - 0.5, k = u | 0;
          if (u < 1 || k > n - 3) { last[i] = ground; continue; }
          const q = o + k, l = level[q] + (level[q + 1] - level[q]) * (u - k);
          if (l <= 0) {
            // The key light's shadow, from what stands up to the left and behind.
            let dark = 0; for (let t = 1; t < 4; t++) { const far = t * 0.045, e = (j - Math.round((far * 0.55) / cell)) * n + k - Math.round((far * 0.75) / cell); if (e >= 0 && level[e] > far * 0.85) dark++; }
            if (dark) for (let y = Math.max(0, Math.ceil(ground)), end = Math.min(last[i], top[i]); y < end; y++) { const v = tray[y * W + i], z = 256 - dark * 38; out[y * W + i] = ((255 << 24) | ((((v >> 16) & 255) * z) >> 8 << 16) | ((((v >> 8) & 255) * z) >> 8 << 8) | (((v & 255) * z) >> 8)) >>> 0; }
            last[i] = ground; high[i] = 0; continue;
          }
          const h = Math.sqrt(l * l + 2 * l * RIM), y0 = (H / 2) * (1 - sy - (s * Y + c * h) / (deep - s * h) / tan), end = Math.min(last[i], top[i]);
          last[i] = y0; high[i] = h;
          if (y0 >= top[i]) continue;
          top[i] = y0;
          const steep = Math.min(20, (l + RIM) / h) / (2 * cell), gx = (level[q + 1] - level[q - 1]) * steep, gy = (level[q - n] - level[q + n]) * steep, from = Math.max(0, Math.ceil(y0));
          if (Math.abs(gx) + Math.abs(gy) < 0.004) { for (let y = from; y < end; y++) out[y * W + i] = flat[y * W + i]; continue; }
          // The eye's ray off this slope, and where in the room it ends up.
          const b = (1 - (2 * y0) / H - sy) * tan, vy = c + s * b, vz = c * b - s, m = (2 * (vz - a * gx - vy * gy)) / (1 + gx * gx + gy * gy);
          let rx = a + m * gx, ry = vy + m * gy; const rz = vz - m;
          if (rz > 0) { rx += (X * rz) / UP; ry += (Y * rz) / UP; }
          const w = N / 2 / Math.sqrt(rx * rx + ry * ry + rz * rz), ink = shine[(rz > 0 ? 0 : N * N) + Math.min(N - 1, (ry * w + N / 2) | 0) * N + Math.min(N - 1, (rx * w + N / 2) | 0)];
          for (let y = from; y < end; y++) out[y * W + i] = ink;
        }
      }
      ctx.putImageData(image, 0, 0);
    },
  };
}
