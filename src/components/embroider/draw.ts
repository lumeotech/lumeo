import { hexToRgb } from "@/lib/color";
import { SIZE, type Design, type Fabric } from "@/lib/embroider";

/** A seeded random source, so the fabric and the thread grain look the same on every redraw. */
const seeded = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

/**
 * Fibre noise (a few cells about 0.15 mm wide a step lighter or darker) and soft light from the top left, the light the
 * thread sheen comes from, in 24 bands too fine to see on cloth. Free per-pixel noise and a dithered canvas gradient made
 * a saved PNG 5 MB.
 */
function grain(ctx: CanvasRenderingContext2D, W: number, H: number, amount: number, rand: () => number, s: number) {
  const img = ctx.getImageData(0, 0, W, H), d = img.data, cell = Math.max(1, Math.round(s * 0.15)), noise = new Float32Array(Math.ceil(W / cell)), B = 24;
  const lift = Float32Array.from({ length: B + 1 }, (_, i) => 0.07 * (1 - i / B)), keep = lift.map((l, i) => 1 - l - (0.22 * i) / B);
  for (let y = 0; y < H; y++) {
    if (y % cell === 0) for (let c = 0; c < noise.length; c++) { const r = rand(); noise[c] = r < 0.15 ? -amount / 2 : r > 0.85 ? amount / 2 : 0; }
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4, n = noise[(x / cell) | 0], band = Math.round(((x / W + y / H) / 2) * B), k = keep[band], l = 255 * lift[band];
      d[i] = (d[i] + n) * k + l; d[i + 1] = (d[i + 1] + n) * k + l; d[i + 2] = (d[i + 2] + n) * k + l;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** Short straight fibres at random angles, light and dark. */
function fibres(ctx: CanvasRenderingContext2D, W: number, H: number, count: number, len: [number, number], alpha: number, rand: () => number) {
  ctx.lineCap = "round";
  for (let i = 0; i < count; i++) {
    const x = rand() * W, y = rand() * H, a = rand() * Math.PI, l = len[0] + rand() * (len[1] - len[0]);
    ctx.strokeStyle = rand() < 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha * 1.3})`;
    ctx.lineWidth = Math.max(0.6, l / 6);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
  }
}

/** The garment under the stitches, s pixels to the mm: cap twill (fine diagonal ribs), hoodie fleece or patch felt. */
export function paintFabric(ctx: CanvasRenderingContext2D, fabric: Fabric, color: string, W: number, H: number, s: number, grainy = true) {
  const rand = seeded(7);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, W, H);
  if (fabric === "twill") {
    // Whole pixels, so the ribs repeat exactly (and a saved PNG packs them small).
    const step = Math.max(2, Math.round(0.55 * s));
    ctx.lineWidth = Math.max(0.5, step * 0.42);
    for (let k = -H; k < W + H; k += step) {
      ctx.strokeStyle = (Math.round(k / step) & 1) ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.16)";
      ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k + H, H); ctx.stroke();
    }
    grain(ctx, W, H, grainy ? 14 : 0, rand, s);
  } else if (fabric === "fleece") {
    fibres(ctx, W, H, Math.round((W * H) / (s * s) / 4), [0.3 * s, 0.9 * s], 0.07, rand);
    grain(ctx, W, H, 0, rand, s);
  } else {
    fibres(ctx, W, H, Math.round((W * H) / (s * s) / 2), [0.6 * s, 1.8 * s], 0.06, rand);
    grain(ctx, W, H, 0, rand, s);
  }
}

const LIGHT = -Math.PI / 4;

/**
 * Every stitch as a short glossy thread: a shadow under it, the thread body shaded by how it lies to the light, and a
 * thin sheen along its length. Jumps and trims leave nothing (the shop trims them). (cx, cy): the design's middle.
 */
export function paintStitches(ctx: CanvasRenderingContext2D, d: Design, s: number, cx: number, cy: number) {
  const rand = seeded(11), tw = Math.max(1, 0.42 * s), cut = 0.1 * s, rgb = d.threads.map(hexToRgb);
  let thread = 0, prev: { x: number; y: number } | null = null;
  ctx.lineCap = "round";
  for (const o of d.ops) {
    if (o.cmd === "color") { thread++; prev = null; continue; }
    if (o.cmd !== "stitch") { prev = null; continue; }
    const p = { x: cx + (o.x / 10) * s, y: cy + (o.y / 10) * s };
    if (prev) {
      const dx = p.x - prev.x, dy = p.y - prev.y, L = Math.hypot(dx, dy);
      if (L > 0.5) {
        const ux = dx / L, uy = dy / L, k = Math.abs(Math.sin(Math.atan2(dy, dx) - LIGHT)), e = L > cut * 4 ? cut : 0;
        const a = { x: prev.x + ux * e, y: prev.y + uy * e }, b = { x: p.x - ux * e, y: p.y - uy * e };
        const line = (ox: number, oy: number) => { ctx.beginPath(); ctx.moveTo(a.x + ox, a.y + oy); ctx.lineTo(b.x + ox, b.y + oy); ctx.stroke(); };
        ctx.strokeStyle = "rgba(0,0,0,0.38)"; ctx.lineWidth = tw * 1.3; line(0.09 * s, 0.13 * s);
        const shade = (0.68 + 0.3 * k) * (0.95 + Math.floor(rand() * 4) * 0.033), [r, g, bl] = rgb[Math.min(thread, rgb.length - 1)];
        ctx.strokeStyle = `rgb(${Math.min(255, r * shade)},${Math.min(255, g * shade)},${Math.min(255, bl * shade)})`; ctx.lineWidth = tw; line(0, 0);
        // The sheen sits on the side the light comes from.
        const nx = -uy, ny = ux, side = nx * Math.cos(LIGHT) + ny * Math.sin(LIGHT) < 0 ? -1 : 1;
        ctx.strokeStyle = `rgba(255,255,255,${0.12 + 0.42 * k * k})`; ctx.lineWidth = tw * 0.3; line(side * nx * tw * 0.2, side * ny * tw * 0.2);
      }
    }
    prev = p;
  }
}

/** The whole preview in a W × H canvas: the fabric (a felt disc on a table for a patch) and the stitches, as big as fits. */
export function paintPreview(ctx: CanvasRenderingContext2D, d: Design, fabric: string, W: number, H: number, room = 1.3) {
  const size = SIZE[d.size], s = Math.min(W / (d.w * room), H / (d.h * room)), cx = W / 2, cy = H / 2;
  if (size.round) {
    // The table under a patch: plain ribs, so the felt and its border carry the detail (and the PNG stays small).
    paintFabric(ctx, "twill", "#1A1A1E", W, H, s, false);
    const R = (size.w / 2 + 0.4) * s;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.55)"; ctx.shadowBlur = 1.6 * s; ctx.shadowOffsetY = 0.8 * s;
    ctx.fillStyle = fabric; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
    const felt = document.createElement("canvas"), f = felt.getContext("2d", { willReadFrequently: true })!, n = Math.ceil(R * 2);
    felt.width = felt.height = n;
    paintFabric(f, "felt", fabric, n, n, s);
    ctx.drawImage(felt, cx - n / 2, cy - n / 2);
    ctx.restore();
  } else paintFabric(ctx, size.fabric, fabric, W, H, s);
  paintStitches(ctx, d, s, cx, cy);
}
