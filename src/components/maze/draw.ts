"use client";

import { blur, logoShape } from "@/lib/cast";
import { contrast, rgbToHex, type RGB } from "@/lib/color";
import type { Pixels } from "@/lib/game/link";
import { logoBox, wallsOf, type Maze } from "@/lib/maze";
import { openLogo } from "../play/piece";

/** The logo cut out of its file: its shape, cropped to its edges, and its picture in the same crop. */
export type Art = { pic: HTMLCanvasElement; shape: Uint8Array; w: number; h: number; tone: string };

const sheet = (w: number, h: number, read = false) => {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return [c, c.getContext("2d", { willReadFrequently: read })!] as const;
};

export async function openArt(logo: string | Pixels): Promise<Art | null> {
  const src = await openLogo(logo), n = 1024, [c, ctx] = sheet(n, n, true), k = (n * 0.92) / Math.max(src.w, src.h);
  ctx.imageSmoothingQuality = "high";
  const draw = (x = 0, y = 0) => ctx.drawImage(src.pic, (n - src.w * k) / 2 + x, (n - src.h * k) / 2 + y, src.w * k, src.h * k);
  draw();
  // A small copy out of a link is drawn many times its size: its outline is smoothed over a pixel of the copy and pulled
  // tight again, on top of its own colors carried a little past its edge.
  if (k > 2) {
    const px = ctx.getImageData(0, 0, n, n).data, edge = blur(Float32Array.from({ length: n * n }, (_, i) => px[i * 4 + 3]), n, n, Math.max(1, Math.round(k * 0.55)));
    ctx.globalCompositeOperation = "destination-over";
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) draw(x * k, y * k);
    const wide = ctx.getImageData(0, 0, n, n);
    for (let i = 0; i < n * n; i++) wide.data[i * 4 + 3] = Math.max(0, Math.min(255, (edge[i] - 127) * k + 127));
    ctx.putImageData(wide, 0, 0);
  }
  const img = ctx.getImageData(0, 0, n, n), d = img.data, shape = logoShape(d, n);
  if (!shape) return null;
  let x0 = n, y0 = n, x1 = -1, y1 = -1, count = 0;
  const sum = [0, 0, 0];
  for (let i = 0; i < n * n; i++) {
    // What logoShape leaves out (a plate behind the mark) goes; one pixel of soft edge stays.
    if (!shape[i]) { if (!(shape[i - 1] || shape[i + 1] || shape[i - n] || shape[i + n])) d[i * 4 + 3] = 0; continue; }
    const x = i % n, y = (i / n) | 0;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    count++; for (let j = 0; j < 3; j++) sum[j] += d[i * 4 + j];
  }
  if (x1 - x0 < 8 || y1 - y0 < 8) return null;
  ctx.putImageData(img, 0, 0);
  const w = x1 - x0 + 1, h = y1 - y0 + 1, [pic, p] = sheet(w, h), cut = new Uint8Array(w * h);
  p.drawImage(c, -x0, -y0);
  for (let y = 0; y < h; y++) cut.set(shape.subarray((y + y0) * n + x0, (y + y0) * n + x0 + w), y * w);
  c.width = 0;
  return { pic, shape: cut, w, h, tone: rgbToHex(sum.map((v) => Math.round(v / count)) as RGB) };
}

/** The color behind the finished logo: the kit's own ground, unless the logo would be lost on it. */
export const groundFor = (colors: string[], tone: string) =>
  contrast(colors[0], tone) >= 1.7 ? colors[0] : [...colors, "#FFFFFF", "#111111"].reduce((a, b) => (contrast(b, tone) > contrast(a, tone) ? b : a));

/** Where the maze sits in a W × H box: a whole number of pixels to the cell, so every wall is as sharp as the next. */
export type Fit = { u: number; x: number; y: number; w: number; h: number };
export function fitMaze(m: Maze, W: number, H: number, edge = 0.9): Fit {
  const u = Math.max(2, Math.floor(Math.min(W / (m.w + edge * 2), H / (m.h + edge * 2)))), w = u * m.w, h = u * m.h;
  return { u, w, h, x: Math.round((W - w) / 2), y: Math.round((H - h) / 2) };
}

const LINE = "#FF5B3D", BRASS = ["#FFF6D2", "#E9BE62", "#9A6A1E", "#F6DA8F", "#B98431", "#FFEFB8", "#A87423", "#E7BC60"];
/** Polished brass: bright and dark bands lying across the whole board, so neighbouring walls catch the light together. */
function brass(ctx: CanvasRenderingContext2D, f: Fit) {
  const g = ctx.createLinearGradient(f.x, f.y, f.x + f.w * 0.92, f.y + f.h);
  BRASS.forEach((c, i) => g.addColorStop(i / (BRASS.length - 1), c));
  return g;
}

/** The two layers that do not change while someone plays: the enamel floor in its brass tray, and the walls with their shadow. */
export type Layers = { fit: Fit; floor: HTMLCanvasElement; walls: HTMLCanvasElement };
export function makeLayers(m: Maze, W: number, H: number): Layers {
  const f = fitMaze(m, W, H), { u } = f, [floor, a] = sheet(W, H), [walls, b] = sheet(W, H), rim = Math.max(3, u * 0.34);
  const tray = (ctx: CanvasRenderingContext2D, out: number, r: number) => { ctx.beginPath(); ctx.roundRect(f.x - out, f.y - out, f.w + out * 2, f.h + out * 2, r); };
  // The tray stands on the page with one hard shadow, its rim cut at an angle.
  a.fillStyle = "rgba(0,0,0,.42)"; a.beginPath(); a.roundRect(f.x - rim + u * 0.35, f.y - rim + u * 0.45, f.w + rim * 2, f.h + rim * 2, rim); a.fill();
  tray(a, rim, rim); a.fillStyle = brass(a, f); a.fill();
  a.lineWidth = Math.max(1, u * 0.05); a.strokeStyle = "rgba(255,250,225,.75)"; tray(a, rim - a.lineWidth, rim); a.stroke();
  // Emerald enamel under hard window light: two clean bands of reflection, the pane's edges sharp.
  a.save(); a.beginPath(); a.rect(f.x, f.y, f.w, f.h); a.clip();
  const g = a.createLinearGradient(f.x, f.y, f.x + f.w, f.y + f.h);
  g.addColorStop(0, "#12805F"); g.addColorStop(0.5, "#0A5B45"); g.addColorStop(1, "#063B2F");
  a.fillStyle = g; a.fillRect(f.x, f.y, f.w, f.h);
  for (const [at, wide, light] of [[0.16, 0.2, 0.1], [0.42, 0.06, 0.08], [0.86, 0.13, 0.06]]) {
    const x = f.x + f.w * at, lean = f.h * 0.34;
    a.fillStyle = `rgba(220,255,240,${light})`;
    a.beginPath(); a.moveTo(x + lean, f.y); a.lineTo(x + lean + f.w * wide, f.y); a.lineTo(x + f.w * wide - lean, f.y + f.h); a.lineTo(x - lean, f.y + f.h); a.fill();
  }
  a.restore();

  const lines = wallsOf(m), wide = Math.max(1.5, u * 0.2);
  const stroke = (color: string | CanvasGradient, width: number, d: number) => {
    b.strokeStyle = color; b.lineWidth = width; b.lineCap = "round"; b.beginPath();
    for (const [x0, y0, x1, y1] of lines) { b.moveTo(f.x + x0 * u + d, f.y + y0 * u + d); b.lineTo(f.x + x1 * u + d, f.y + y1 * u + d); }
    b.stroke();
  };
  b.save(); b.beginPath(); b.rect(f.x, f.y, f.w, f.h); b.clip();
  stroke("rgba(0,18,13,.5)", wide * 1.05, wide * 0.75); // the shadow each wall throws, away from the window
  b.restore();
  stroke("#5E3D0C", wide, 0);
  stroke(brass(b, f), wide * 0.8, -wide * 0.06);
  stroke("rgba(255,253,236,.8)", Math.max(0.6, wide * 0.18), -wide * 0.2);
  return { fit: f, floor, walls };
}

const ease = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
/** Seconds from the last step until the logo stands finished. */
export const FINISH = 2.6;

type Look = { trail: number[]; art: Art; colors: string[]; /** Seconds since it was solved, or -1 while it is not. */ since: number };
/** One frame: the floor, the line so far, the walls over it, and after the last step the walls going and the logo filling in. */
export function paintMaze(ctx: CanvasRenderingContext2D, m: Maze, l: Layers, look: Look) {
  const { fit: f, floor, walls } = l, { u } = f, { trail, art, since } = look, W = floor.width, H = floor.height;
  const at = (c: number) => [f.x + ((c % m.w) + 0.5) * u, f.y + (Math.floor(c / m.w) + 0.5) * u] as const;
  const gone = ease(since / 0.9), full = ease((since - 0.7) / 0.6), sweep = (since - 1.35) / 1.1;
  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(floor, 0, 0);
  if (gone) {
    ctx.save(); ctx.beginPath(); ctx.rect(f.x, f.y, f.w, f.h); ctx.clip();
    ctx.globalAlpha = gone; ctx.fillStyle = groundFor(look.colors, art.tone); ctx.fillRect(f.x, f.y, f.w, f.h);
    ctx.restore();
  }
  const line = (color: string, width: number, d = 0) => {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = gone > 0.5 ? "square" : "round"; ctx.lineJoin = gone > 0.5 ? "miter" : "round";
    ctx.beginPath(); trail.forEach((c, i) => { const [x, y] = at(c); if (i) ctx.lineTo(x + d, y + d); else ctx.moveTo(x + d, y + d); }); ctx.stroke();
  };
  if (full < 1) {
    // The line swells until neighbouring runs meet: the logo's own cells, filled in.
    ctx.globalAlpha = 1 - full;
    const width = u * (0.5 + 0.52 * gone);
    if (trail.length > 1) {
      if (!gone) line("rgba(0,18,13,.45)", width, u * 0.09);
      line(LINE, width);
      if (gone) { ctx.globalAlpha = gone * (1 - full); line(art.tone, width); ctx.globalAlpha = 1 - full; }
      else line("rgba(255,226,205,.75)", Math.max(0.8, u * 0.08), -u * 0.13);
    }
    ctx.globalAlpha = 1 - gone;
    ctx.drawImage(walls, 0, 0);
    // The start is a dot, the end a ring.
    const [sx, sy] = at(m.start), [ex, ey] = at(m.end), [hx, hy] = at(trail[trail.length - 1]);
    const ball = (x: number, y: number, r: number, color: string) => {
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.beginPath(); ctx.ellipse(x - r * 0.3, y - r * 0.38, r * 0.34, r * 0.22, -0.6, 0, Math.PI * 2); ctx.fill();
    };
    ctx.strokeStyle = "rgba(0,18,13,.6)"; ctx.lineWidth = u * 0.26; ctx.beginPath(); ctx.arc(ex, ey, u * 0.27, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "#FFF4DF"; ctx.lineWidth = u * 0.17; ctx.beginPath(); ctx.arc(ex, ey, u * 0.27, 0, Math.PI * 2); ctx.stroke();
    if (trail.length > 1) ball(sx, sy, u * 0.2, "#FFF4DF");
    ball(hx, hy, u * 0.37, LINE);
  }
  if (full) {
    const b = logoBox(m.w, m.h, art.w / art.h), x = f.x + b.x * u, y = f.y + b.y * u, w = b.w * u, h = b.h * u;
    ctx.globalAlpha = full; ctx.imageSmoothingQuality = "high";
    ctx.drawImage(art.pic, x, y, w, h);
    if (sweep > 0) {
      // Lacquer: a lit upper edge that stays, and one hard bar of light that crosses.
      const [gloss, g] = sheet(w, h), top = g.createLinearGradient(0, 0, w * 0.3, h), px = (sweep * 1.5 - 0.25) * w;
      top.addColorStop(0, "rgba(255,255,255,.3)"); top.addColorStop(0.42, "rgba(255,255,255,.07)"); top.addColorStop(0.425, "rgba(255,255,255,0)");
      g.globalAlpha = ease(sweep * 1.6); g.fillStyle = top; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
      if (sweep < 1) for (const [d, wide, light] of [[0, 0.13, 0.6], [0.18, 0.035, 0.4]]) {
        g.fillStyle = `rgba(255,255,255,${light})`; g.beginPath();
        const a = px + d * w, lean = h * 0.22; g.moveTo(a + lean, 0); g.lineTo(a + lean + wide * w, 0); g.lineTo(a - lean + wide * w, h); g.lineTo(a - lean, h); g.fill();
      }
      g.globalCompositeOperation = "destination-in"; g.drawImage(art.pic, 0, 0, w, h);
      ctx.globalAlpha = 1; ctx.drawImage(gloss, x, y); gloss.width = 0;
    }
  }
  ctx.globalAlpha = 1;
}

/** The picture to post: the maze on a dark table with the question over it. It never shows whose logo it is. */
export function paintPost(ctx: CanvasRenderingContext2D, m: Maze, art: Art, colors: string[], font: string, W: number, H: number) {
  const top = H * 0.15, l = makeLayers(m, W * 0.94, H - top - W * 0.05), [c, x] = sheet(l.floor.width, l.floor.height);
  ctx.fillStyle = "#0B1714"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(255,255,255,.035)"; ctx.beginPath(); ctx.moveTo(W * 0.62, 0); ctx.lineTo(W, 0); ctx.lineTo(W, H * 0.2); ctx.lineTo(W * 0.2, H); ctx.lineTo(0, H); ctx.lineTo(0, H * 0.86); ctx.fill();
  paintMaze(x, m, l, { trail: [m.start], art, colors, since: -1 });
  ctx.drawImage(c, W * 0.03, top);
  c.width = l.floor.width = l.walls.width = 0;
  const left = W * 0.03 + l.fit.x;
  ctx.textBaseline = "alphabetic"; ctx.fillStyle = "#FFF7E8"; ctx.font = `800 ${W * 0.062}px ${font}`; ctx.letterSpacing = `${-W * 0.0018}px`;
  ctx.fillText("Whose logo is this?", left, H * 0.084);
  ctx.letterSpacing = "0px"; ctx.fillStyle = "rgba(255,247,232,.76)"; ctx.font = `500 ${W * 0.023}px ${font}`;
  ctx.fillText("Draw from the dot to the ring. The line fills in the logo.", left, H * 0.125);
}

