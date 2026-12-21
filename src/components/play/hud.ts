"use client";

import { contrast } from "@/lib/color";
import type { Game } from "@/lib/game/link";
import type { Look } from "@/lib/game/look";
import { multiplier, RUN, STEP, TICK, type Run } from "@/lib/game/rules";
import type { FontKey } from "@/lib/kit";
import { FONT_VAR } from "../render";

/** The words over the game, on a flat canvas: the same drawing on the page, in the clip and on the score card. */

export type Words = { game: Game; look: Look; font: (f: FontKey) => string };

/** The kit's fonts, loaded with the words they have to draw. */
export async function readWords(game: Game, look: Look): Promise<Words> {
  const css = getComputedStyle(document.documentElement), font = (f: FontKey) => css.getPropertyValue(FONT_VAR[f]).trim() || "sans-serif";
  await Promise.all([document.fonts.load(`800 40px ${font(game.display)}`, `${game.title}0123456789`), document.fonts.load(`500 20px ${font(game.body)}`, game.message)]).catch(() => null);
  return { game, look, font };
}

const alpha = (hex: string, a: number) => hex + Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, "0");
const WORD = { perfect: "Perfect", clean: "Clean", shape: "Wrong shape", edge: "Missed" } as const;
const count = (n: number) => n.toLocaleString("en-US");

type Ctx = CanvasRenderingContext2D;
/** Sets the largest size up to `size` at which the text fits in `most`. */
function fit(ctx: Ctx, text: string, font: (px: number) => string, size: number, most: number) {
  ctx.font = font(size);
  const w = ctx.measureText(text).width;
  if (w > most) { size *= most / w; ctx.font = font(size); }
  return size;
}
/** Words over at most `rows` lines. */
function wrap(ctx: Ctx, text: string, most: number, rows: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(" ")) { const last = lines[lines.length - 1]; if (last !== undefined && (ctx.measureText(`${last} ${word}`).width <= most || lines.length === rows)) lines[lines.length - 1] = `${last} ${word}`; else lines.push(word); }
  return lines;
}

/** Score, time and what the last tap did. `u`: one unit is a 720th of the picture's shorter side. */
export function drawHud(ctx: Ctx, w: number, h: number, r: Run, { game, look, font }: Words, opts: { hint?: boolean; title?: boolean } = {}) {
  const u = Math.max(Math.min(w, h) / 720, 0.6), pad = 34 * u, ink = look.text, big = (px: number) => `800 ${px}px ${font(game.display)}`, small = (px: number) => `500 ${px}px ${font(game.body)}`;
  ctx.clearRect(0, 0, w, h);
  const veil = ctx.createLinearGradient(0, 0, 0, 190 * u);
  for (const [at, a] of [[0, 0.8], [0.35, 0.55], [0.7, 0.16], [1, 0]]) veil.addColorStop(at, alpha(look.ground, a));
  ctx.fillStyle = veil; ctx.fillRect(0, 0, w, 190 * u);

  // The time runs along the top edge.
  const left = Math.max(0, 1 - r.tick / RUN), bar = 7 * u, low = left < 0.2;
  ctx.fillStyle = alpha(ink, 0.18); ctx.fillRect(0, 0, w, bar);
  ctx.fillStyle = low && Math.floor(r.tick / (TICK / 4)) % 2 ? ink : look.walls[0]; ctx.fillRect(0, 0, w * left, bar);

  const since = r.hit ? (r.tick - r.hit.tick) / TICK : 9, good = r.hit && r.hit.points > 0, bounce = good ? 1 + 0.16 * Math.exp(-since * 9) : 1;
  ctx.textBaseline = "alphabetic"; ctx.fillStyle = ink; ctx.textAlign = "left";
  ctx.font = big(76 * u * bounce); ctx.fillText(count(r.score), pad, 92 * u);
  ctx.textAlign = "right"; ctx.font = big(46 * u); ctx.fillText(`${Math.ceil((left * RUN) / TICK)}`, w - pad, 74 * u);
  if (opts.title) { ctx.textAlign = "center"; fit(ctx, game.title, big, 34 * u, w * 0.36); ctx.fillText(game.title, w / 2, 70 * u); }

  // How far the streak is to the next multiplier.
  ctx.textAlign = "left"; ctx.font = big(30 * u); ctx.fillText(`×${multiplier(r.streak)}`, pad, 134 * u);
  const from = pad + ctx.measureText(`×${multiplier(r.streak)}`).width + 14 * u, full = multiplier(r.streak) === multiplier(r.streak + STEP) ? STEP : r.streak % STEP;
  for (let i = 0; i < STEP; i++) { ctx.fillStyle = i < full ? look.walls[0] : alpha(ink, 0.25); ctx.fillRect(from + i * 26 * u, 118 * u, 20 * u, 8 * u); }

  // On the floor, where it hides no wall.
  if (r.hit && since < 0.95) {
    const t = Math.min(1, since / 0.12), y = h * 0.86 - (1 - (1 - t) ** 3) * 22 * u, fade = since < 0.6 ? 1 : 1 - (since - 0.6) / 0.35;
    const size = (r.hit.fit === "perfect" ? 92 : 64) * u * (0.7 + 0.3 * t);
    ctx.textAlign = "center"; ctx.globalAlpha = Math.max(0, fade);
    ctx.font = big(size); ctx.lineJoin = "round"; ctx.lineWidth = size * 0.16; ctx.strokeStyle = look.ground;
    ctx.strokeText(WORD[r.hit.fit], w / 2, y); ctx.fillStyle = ink; ctx.fillText(WORD[r.hit.fit], w / 2, y);
    if (good) { ctx.font = big(40 * u); ctx.lineWidth = 8 * u; ctx.strokeText(`+${r.hit.points}`, w / 2, y + 50 * u); ctx.fillText(`+${r.hit.points}`, w / 2, y + 50 * u); }
    ctx.globalAlpha = 1;
  }
  if (opts.hint && r.wall < 2 && r.mode === "aim" && since > 0.95) {
    const text = r.crashes ? "Wait until it sits in the opening" : "Tap when the logo fits the opening", size = Math.max(17, 30 * u);
    ctx.textAlign = "center"; ctx.font = small(size); ctx.lineJoin = "round"; ctx.lineWidth = size * 0.35; ctx.strokeStyle = look.ground;
    ctx.strokeText(text, w / 2, h - Math.max(48 * u, 40)); ctx.fillStyle = ink; ctx.fillText(text, w / 2, h - Math.max(48 * u, 40));
  }
}

/** The score card over its picture (stage.ts, hero). `show`: 0 to 1 as it comes in at the end of a clip. */
export function drawCard(ctx: Ctx, w: number, h: number, picture: CanvasImageSource, score: { score: number; passed: number; perfect: number }, { game, look, font }: Words, show = 1) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(picture, 0, 0, w, h);
  const wide = w > h, u = Math.min(w, h) / 900, pad = (wide ? 84 : 70) * u, most = wide ? w * 0.47 : w - pad * 2, big = (px: number) => `800 ${px}px ${font(game.display)}`, small = (px: number) => `500 ${px}px ${font(game.body)}`;
  const veil = wide ? ctx.createLinearGradient(0, 0, w * 0.66, 0) : ctx.createLinearGradient(0, h, 0, h * 0.36);
  veil.addColorStop(0, alpha(look.ground, 0.96)); veil.addColorStop(0.55, alpha(look.ground, 0.8)); veil.addColorStop(1, alpha(look.ground, 0));
  ctx.fillStyle = veil; ctx.fillRect(0, 0, w, h);
  const accent = [...look.walls].find((c) => contrast(c, look.ground) >= 3) ?? look.text, ease = 1 - (1 - show) ** 3, slide = (1 - ease) * 60 * u;
  ctx.globalAlpha = ease; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";

  const base = wide ? h * 0.56 : h * 0.8;
  ctx.fillStyle = accent;
  const n = fit(ctx, count(score.score), big, (wide ? 270 : 250) * u, most);
  ctx.fillText(count(Math.round(score.score * ease)), pad - n * 0.03, base + slide);
  ctx.fillStyle = look.text;
  ctx.font = big(64 * u);
  let size = 64 * u, lines = wrap(ctx, game.title, most, 2);
  const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
  if (widest > most) { size *= most / widest; ctx.font = big(size); lines = wrap(ctx, game.title, most, 2); }
  lines.forEach((l, i) => ctx.fillText(l, pad, base - n * 0.86 - (lines.length - 1 - i) * size * 1.05 + slide));
  ctx.font = small(34 * u);
  ctx.fillText(`${score.passed} ${score.passed === 1 ? "wall" : "walls"} in 40 seconds, ${score.perfect} perfect`, pad, base + 74 * u + slide);
  ctx.font = small(27 * u); ctx.fillStyle = alpha(look.text, 0.75);
  ctx.fillText("Made with Lumeo", pad, h - pad * 0.85);
  ctx.globalAlpha = 1;
}
