/**
 * The Gather intro (2026-12-17): crisp square dots fly in from outside the frame and settle into the logo, the logo
 * itself comes up over them, then the name rises under it. Three seconds, like the chrome intro (intro.ts), over a
 * moving shader scene (the Pixels look by default). Learned from tech launch films where particles gather into a mark.
 */
export type Dot = { x: number; y: number; fx: number; fy: number; color: string; delay: number };
/** How long one dot flies, and the latest a dot starts: every dot has landed by FLY + LAST_START seconds. */
export const FLY = 1.1, LAST_START = 0.55;

const out = (t: number, p = 3) => 1 - (1 - Math.max(0, Math.min(1, t))) ** p;

/** Where a dot stands at time t (seconds): at its start until its delay, then eased into its place. */
export function dotAt(d: Dot, t: number): [number, number] {
  const k = out((t - d.delay) / FLY);
  return [d.fx + (d.x - d.fx) * (1 - k), d.fy + (d.y - d.fy) * (1 - k)];
}

/** The logo's square in the frame: centered, lifted when a name goes under it. */
export function gatherBox(w: number, h: number, named: boolean) {
  const short = Math.min(w, h), side = short * (w > h ? 0.36 : 0.42);
  return { x: (w - side) / 2, y: (h - side) / 2 - (named ? short * 0.07 : 0), side };
}

/**
 * Dots from the logo's own pixels (`rgba` of a `size` square canvas the logo was drawn in), one per `step` pixels where
 * the logo is solid, each starting on a ring outside the frame. `random` is injected so a test can fix it.
 */
export function dotsOf(rgba: Uint8ClampedArray, size: number, step: number, box: { x: number; y: number; side: number }, w: number, h: number, random = Math.random): Dot[] {
  const dots: Dot[] = [], k = box.side / size, far = Math.hypot(w, h) * 0.6;
  for (let y = step / 2; y < size; y += step) for (let x = step / 2; x < size; x += step) {
    const i = (Math.floor(y) * size + Math.floor(x)) * 4;
    if (rgba[i + 3] < 140) continue;
    const a = random() * Math.PI * 2, r = far * (1 + random() * 0.5);
    dots.push({ x: w / 2 + Math.cos(a) * r, y: h / 2 + Math.sin(a) * r, fx: box.x + x * k, fy: box.y + y * k, color: `rgb(${rgba[i]},${rgba[i + 1]},${rgba[i + 2]})`, delay: random() * LAST_START });
  }
  return dots;
}

/** One frame over whatever is already on `ctx` (the scene). `logo` is the square canvas the dots were read from. */
export function drawGather(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, dots: Dot[], dot: number, logo: CanvasImageSource, name: string | null, font: string) {
  const box = gatherBox(w, h, !!name), land = FLY + LAST_START, fade = 1 - out((t - land) / 0.4, 2);
  if (fade > 0) {
    ctx.globalAlpha = fade;
    for (const d of dots) { const [x, y] = dotAt(d, t); ctx.fillStyle = d.color; ctx.fillRect(x - dot / 2, y - dot / 2, dot, dot); }
  }
  ctx.globalAlpha = out((t - land + 0.2) / 0.45, 2);
  if (ctx.globalAlpha > 0) ctx.drawImage(logo, box.x, box.y, box.side, box.side);
  ctx.globalAlpha = 1;
  if (!name) return;
  const short = Math.min(w, h);
  let size = short * 0.1;
  ctx.font = `800 ${size}px ${font}`;
  size = Math.min(size, (size * w * 0.84) / Math.max(1, ctx.measureText(name).width));
  ctx.save();
  ctx.font = `800 ${size}px ${font}`;
  ctx.letterSpacing = `${-size * 0.035}px`;
  ctx.fillStyle = "#fff";
  const base = box.y + box.side + short * 0.06 + size * 0.78, left = (w - ctx.measureText(name).width) / 2, at = out((t - land) / 0.6, 4);
  // The name rises out of the line it stands on, all at once.
  ctx.beginPath(); ctx.rect(0, base - size * 1.05, w, size * 1.4); ctx.clip();
  ctx.fillText(name, left, base + size * 1.2 * (1 - at));
  ctx.restore();
}
