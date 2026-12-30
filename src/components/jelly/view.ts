import type { Img } from "@/lib/embroider";
import type { Vec } from "@/lib/jelly";

export type Table = { /** The cloth, the plate's two checks, its rim. */ cloth: string; checks: [string, string]; rim: string; /** How many checks across the plate. */ across?: number; plate?: number };
export type View = { yaw?: number; pitch?: number; /** How much of the jelly's length fills the picture's height. */ zoom?: number; /** What the camera looks at. */ x?: number; y?: number; z?: number; /** Slides the picture on the screen, in heights. */ left?: number; up?: number; /** Field of view in degrees. */ lens?: number; /** Where the window hangs that lies on the jelly's top. */ glass?: [number, number, number]; /** The part of the plate whose light is worked out: its middle and half its width. */ sheet?: [number, number, number] };
export const PLATE = 0.86, ACROSS = 11;

const GAZE = { yaw: 0, pitch: 0.75, zoom: 1, x: 0, y: 0.1, z: 0, left: 0, up: 0, lens: 24 };
/** Where the camera stands, the way each point of the picture looks (`px` and `py` run from 0 to 1, from its bottom left), and where a point of the room is seen (from its top left). */
export function eyeOf(v: View, aspect: number): { eye: Vec; look: number[]; tan: number; ray: (px: number, py: number) => Vec; seen: (x: number, y: number, z: number) => [number, number] } {
  const { yaw, pitch, zoom, x, y, z, left, up, lens } = { ...GAZE, ...v }, tan = Math.tan((lens * Math.PI) / 360), away = 0.62 / tan / zoom, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const m = [cy, 0, -sy, -sy * sp, cp, -cy * sp, sy * cp, sp, cy * cp], eye: Vec = [x + sy * cp * away, y + sp * away, z + cy * cp * away];
  return {
    eye, look: m, tan,
    ray(px, py) { const a = ((px - 0.5) * 2 * aspect - left * 2) * tan, b = ((py - 0.5) * 2 - up * 2) * tan, d = [0, 1, 2].map((i) => m[i] * a + m[3 + i] * b - m[6 + i]), l = Math.hypot(...d); return [d[0] / l, d[1] / l, d[2] / l]; },
    seen(px, py, pz) { const d = [px - eye[0], py - eye[1], pz - eye[2]], on = (r: number) => d[0] * m[r] + d[1] * m[r + 1] + d[2] * m[r + 2], k = -1 / (on(6) * tan); return [0.5 + (on(0) * k + left * 2) / (2 * aspect), 0.5 - (on(3) * k + up * 2) / 2]; },
  };
}

/** The empty table as flat shapes, one over the other, in a picture `W` by `H`. The checks reach past the ring around them: `inside` cuts them off. */
export function flatTable(view: View, W: number, H: number, { checks, rim, across = ACROSS, plate = PLATE }: Table) {
  const { seen } = eyeOf(view, W / H), at = (x: number, y: number, z: number) => { const [a, b] = seen(x, y, z); return `${(a * W).toFixed(1)} ${(b * H).toFixed(1)}`; };
  const ring = (r: number, y = 0, x = 0, z = 0) => `M${Array.from({ length: 72 }, (_, i) => at(x + Math.cos((i * Math.PI) / 36) * r, y, z + Math.sin((i * Math.PI) / 36) * r)).join("L")}Z`;
  const step = (2 * plate) / across, half = Math.ceil(across / 2), shift = (plate / step) % 1 >= 0.5 ? 0.5 : 0;
  let squares = "";
  for (let i = -half; i <= half; i++) for (let k = -half; k <= half; k++) {
    const x = (i - shift) * step, z = (k - shift) * step;
    if ((i + k) & 1 && Math.hypot(x + step / 2, z + step / 2) < plate) squares += `M${at(x, 0, z)}L${at(x + step, 0, z)}L${at(x + step, 0, z + step)}L${at(x, 0, z + step)}Z`;
  }
  return {
    // The sun stands at the back left, as in the real picture.
    under: [[ring(plate + 0.02, -0.075, 0.07, 0.05), "rgb(0 0 0 / .45)"], [ring(plate + 0.03), "#DDE0E4"], [ring(plate - 0.02), "#F4F4F5"]] as [string, string][],
    squares, inside: ring(plate - 0.105), check: checks[1], rim, line: 0.028 * (seen(1, 0, 0)[0] - seen(0, 0, 0)[0]) * W,
    /** Lays a picture `w` by `h` down at a height, as a matrix: so near to flat-on that three corners place it. */
    lay(w: number, h: number, y: number, x = 0, z = 0): [number, number, number, number, number, number] {
      const a = w / Math.max(w, h) / 2, b = h / Math.max(w, h) / 2, [o, p, q] = [[x - a, z - b], [x + a, z - b], [x - a, z + b]].map(([i, k]) => { const at = seen(i, y, k); return [at[0] * W, at[1] * H]; });
      return [(p[0] - o[0]) / w, (p[1] - o[1]) / w, (q[0] - o[0]) / h, (q[1] - o[1]) / h, o[0], o[1]];
    },
  };
}

/** The same scene drawn flat in a few milliseconds, to look at while the graphics card gets the real one ready. */
export function drawFlat(canvas: HTMLCanvasElement, view: View, table: Table, img: Img, tall: number, clear: boolean) {
  const { width: W, height: H } = canvas, g = canvas.getContext("2d")!, t = flatTable(view, W, H, table), inside = new Path2D(t.inside);
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = table.cloth; g.fillRect(0, 0, W, H);
  for (const [d, fill] of t.under) { g.fillStyle = fill; g.fill(new Path2D(d)); }
  g.save(); g.clip(inside); g.fillStyle = t.check; g.fill(new Path2D(t.squares)); g.restore();
  g.strokeStyle = t.rim; g.lineWidth = t.line; g.stroke(inside);

  const logo = document.createElement("canvas"), dark = document.createElement("canvas"), { w, h } = img;
  for (const c of [logo, dark]) { c.width = w; c.height = h; }
  logo.getContext("2d")!.putImageData(new ImageData(clear ? Uint8ClampedArray.from(img.rgba, (v, i) => (i % 4 < 3 ? 255 : v * 0.8)) : Uint8ClampedArray.from(img.rgba), w, h), 0, 0);
  const d = dark.getContext("2d")!; d.drawImage(logo, 0, 0); d.globalCompositeOperation = "source-atop"; d.fillStyle = clear ? "rgb(40 50 70 / .3)" : "rgb(0 0 0 / .16)"; d.fillRect(0, 0, w, h);
  const slice = (c: HTMLCanvasElement, y: number, x = 0, z = 0) => { g.setTransform(...t.lay(w, h, y, x, z)); g.drawImage(c, 0, 0); };
  g.globalAlpha = 0.25; slice(dark, 0, 0.14, 0.1); g.globalAlpha = clear ? 0.12 : 0.4;
  for (let i = 0; i < 24; i++) slice(dark, (tall * i) / 24);
  g.globalAlpha = clear ? 0.8 : 0.95; slice(logo, tall);
  g.globalAlpha = 1; g.setTransform(1, 0, 0, 1, 0, 0);
}
