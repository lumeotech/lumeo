"use client";

import { useEffect, useRef, useState } from "react";
import { LuPause, LuPlay } from "react-icons/lu";
import type { Layout } from "@/lib/layout";
import { frameAt, type MotionPreset } from "@/lib/motion";
import { drawLayout, loadAssets, type Assets, type Background } from "./render";

/**
 * Live preview of the video export: the same drawing and the same timeline as the encoder, played in a loop on a
 * small canvas. With reduced motion it starts paused on the settled frame.
 */
export default function MotionPreview({ layout: l, logoSrc, bg, preset, seconds }: { layout: Layout; logoSrc: string; bg: Background; preset: MotionPreset; seconds: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [assets, setAssets] = useState<Assets | null>(null);
  const [playing, setPlaying] = useState(() => typeof window === "undefined" || !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [t, setT] = useState(0);

  useEffect(() => {
    let live = true;
    loadAssets(l, logoSrc, bg).then((a) => live && setAssets(a)).catch(() => null);
    return () => { live = false; };
  }, [l, logoSrc, bg]);

  useEffect(() => {
    const c = ref.current;
    if (!c || !assets) return;
    const ctx = c.getContext("2d")!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = c.clientWidth * dpr;
    c.width = W;
    c.height = Math.round((W * l.height) / l.width);
    const draw = (time: number) => {
      ctx.setTransform(c.width / l.width, 0, 0, c.height / l.height, 0, 0);
      ctx.clearRect(0, 0, l.width, l.height);
      drawLayout(ctx, l, assets, bg, frameAt(l, preset, time, seconds));
    };
    if (!playing) { draw(seconds); return; }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const time = ((now - t0) / 1000) % seconds;
      draw(time);
      setT(time);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [assets, l, bg, preset, seconds, playing]);

  return (
    <div className="overflow-hidden rounded-xl bg-black/40 ring-1 ring-white/10">
      <canvas ref={ref} className="block w-full" style={{ aspectRatio: `${l.width} / ${l.height}` }} aria-label={`Video preview, ${seconds} seconds`} role="img" />
      <div className="flex items-center gap-2 px-2 py-1.5">
        <button type="button" onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pause preview" : "Play preview"} className="grid size-6 place-items-center rounded-full bg-white/15 text-white transition hover:bg-white/25">
          {playing ? <LuPause className="size-3" /> : <LuPlay className="size-3" />}
        </button>
        <div className="h-0.5 flex-1 overflow-hidden rounded bg-white/20"><div className="h-full bg-orange-400" style={{ width: `${((playing ? t : seconds) / seconds) * 100}%` }} /></div>
        <span className="font-mono text-[10px] text-white/80">{(playing ? t : seconds).toFixed(1)}s</span>
      </div>
    </div>
  );
}
