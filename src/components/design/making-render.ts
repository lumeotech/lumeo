"use client";

import { kitPalette } from "@/lib/design/flatten";
import { makingAt, type Making, type Moment } from "@/lib/design/making";
import type { Kit } from "@/lib/kit";
import { drawLayout, loadAssets, type Background } from "../render";
import type { Player } from "./video-render";

/** What shows around a frame while its size changes: the editor's desk. */
const DESK = "#141312", MARK = "#FF8A4C";

/** The design's own size, at most 1920 on the long side; H.264 needs even sides. */
export function makingSize(m: Making) {
  const { width: w, height: h } = m.finals[m.finals.length - 1].layout, k = Math.min(1, 1920 / Math.max(w, h));
  const even = (n: number) => Math.max(2, Math.round((n * k) / 2) * 2);
  return { width: even(w), height: even(h) };
}

/** Draws the making-of at any time, as the same Player the video export encodes. `pointer` can be switched while it plays. */
export async function openMaking(m: Making, kit: Kit, pointer: boolean): Promise<Player & { pointer: boolean }> {
  const bg: Background = { imageUrl: null, palette: kitPalette(kit), seed: 1 };
  // Every picture and typeface of every step, loaded once: one layout that holds the layers of them all.
  const end = m.finals[m.finals.length - 1].layout, layers = [...m.finals.map((f) => f.layout), ...m.steps.flatMap((s) => [s.from, s.to].flatMap((x) => x?.flat?.layout ?? []))].flatMap((l) => l.layers);
  const assets = await loadAssets({ ...end, layers }, kit.logo.src, bg);

  /** The frame at one moment, fitted in the picture and moved `dx` pictures aside. */
  function paint(ctx: CanvasRenderingContext2D, now: Moment, dx: number, over?: () => void) {
    const { width: W, height: H } = ctx.canvas, l = now.layout, k = Math.min(W / l.width, H / l.height);
    ctx.save();
    ctx.setTransform(k, 0, 0, k, (W - l.width * k) / 2 + dx * W, (H - l.height * k) / 2);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, l.width, l.height); ctx.clip();
    drawLayout(ctx, l, assets, bg, now.motion);
    ctx.restore();
    over?.();
    ctx.restore();
  }

  const player: Player & { pointer: boolean } = {
    scenes: [], total: m.total, ...makingSize(m), pointer,
    draw(ctx, t) {
      const { width: W, height: H } = ctx.canvas, s = makingAt(m, kit, t), p = s.pointer;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = DESK;
      ctx.fillRect(0, 0, W, H);
      if (s.before) paint(ctx, s.before, -s.slide);
      paint(ctx, s.now, 1 - s.slide, () => {
        if (!player.pointer || !p) return;
        const l = s.now.layout, u = Math.min(l.width, l.height) / 1000, a = s.now.area;
        // An outline around the whole frame would say nothing.
        if (a && s.mark > 0 && a.w * a.h < l.width * l.height * 0.8) {
          ctx.globalAlpha = s.mark;
          ctx.strokeStyle = MARK; ctx.lineWidth = 3 * u;
          ctx.strokeRect(a.x - 5 * u, a.y - 5 * u, a.w + 10 * u, a.h + 10 * u);
          ctx.fillStyle = "#fff"; ctx.lineWidth = 2.5 * u;
          for (const x of [a.x - 5 * u, a.x + a.w + 5 * u]) for (const y of [a.y - 5 * u, a.y + a.h + 5 * u]) { ctx.beginPath(); ctx.rect(x - 6 * u, y - 6 * u, 12 * u, 12 * u); ctx.fill(); ctx.stroke(); }
          ctx.globalAlpha = 1;
        }
        drawPointer(ctx, p.x, p.y, u * (p.down ? 1.75 : 1.95));
      });
    },
  };
  return player;
}

function drawPointer(ctx: CanvasRenderingContext2D, x: number, y: number, k: number) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(k, k);
  const arrow = new Path2D("M0 0 L0 27 L6.6 21.2 L10.9 31 L15.6 29 L11.4 19.4 L20 18.6 Z");
  ctx.lineJoin = "round";
  ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = 8 * k; ctx.shadowOffsetY = 3 * k;
  ctx.strokeStyle = "#fff"; ctx.lineWidth = 4; ctx.stroke(arrow);
  ctx.shadowColor = "transparent";
  ctx.fillStyle = "#111"; ctx.fill(arrow);
  ctx.restore();
}
