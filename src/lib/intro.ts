/**
 * The logo intro: three seconds to put before any video. The kit's logo, as the solid object Cast makes of it, turns in
 * from its side close to the camera, settles before the kit's scene, and the name comes up under it.
 */
export const INTRO_SECONDS = 3;

const out = (t: number, p = 4) => 1 - (1 - Math.max(0, Math.min(1, t))) ** p;

/** How far the object has turned at time t (seconds), for the cast's draw(). It rests from 2 s on. */
export const introTurn = (t: number) => Math.min(1, Math.max(0, t) / 2);

/** How much smaller the logo stands in a wide frame, where the name needs room under it. */
export const introFar = ({ w, h }: { w: number; h: number }) => (w > h ? 1.6 : 1.1);

/** One frame, complete from the first: that one is the thumbnail. `cast` is square with the logo in its middle half. `font` is the CSS family for the name; without a name the logo stands in the middle. */
export function drawIntro(ctx: CanvasRenderingContext2D, w: number, h: number, cast: CanvasImageSource, t: number, name: string | null, font: string) {
  const short = Math.min(w, h), long = Math.max(w, h), near = 1 + 0.75 * (1 - out(t / 1.5)) - 0.04 * Math.min(1, t / INTRO_SECONDS), lift = name ? short * 0.085 * out((t - 0.5) / 1.1) : 0;
  // Lifted for the name, the picture still reaches the bottom edge of a square or upright frame.
  const side = long * 1.045 * near + (w > h ? 0 : 2 * lift);
  ctx.drawImage(cast, (w - side) / 2, (h - side) / 2 - lift, side, side);
  if (name) {
    const size = fitName(ctx, name, font, short * 0.12, w * 0.84), letters = [...name], at = (t - 0.95) / 0.75;
    ctx.save();
    ctx.font = `800 ${size}px ${font}`;
    ctx.letterSpacing = `${-size * 0.035}px`;
    ctx.fillStyle = "#fff";
    ctx.textBaseline = "alphabetic";
    const base = h / 2 - short * 0.085 + (long * 0.215) / introFar({ w, h }) + short * 0.05 + size * 0.78, left = (w - ctx.measureText(name).width) / 2;
    // Each letter rises out of the line it stands on.
    ctx.beginPath(); ctx.rect(0, base - size * 1.05, w, size * 1.4); ctx.clip();
    letters.forEach((c, i) => { const k = out(at - (i / Math.max(letters.length, 6)) * 0.45, 4); if (k > 0) ctx.fillText(c, left + ctx.measureText(letters.slice(0, i).join("")).width, base + size * 1.2 * (1 - k)); });
    ctx.restore();
  }
}

function fitName(ctx: CanvasRenderingContext2D, name: string, font: string, size: number, most: number) {
  ctx.font = `800 ${size}px ${font}`;
  return Math.min(size, (size * most) / Math.max(1, ctx.measureText(name).width));
}
