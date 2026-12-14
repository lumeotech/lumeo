"use client";

import { useEffect, useRef, useState } from "react";
import { LuPause, LuPlay } from "react-icons/lu";
import type { Layout } from "@/lib/layout";
import { frameAt, type MotionPreset } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { drawLayout, loadAssets, type Assets, type Background } from "./render";
import { movingAssets } from "./video";

/** The preview's scene is this many pixels on a side. A machine that needs longer than SLOW ms for one frame gets the still scene. */
const SIZE = 720, SLOW = 40;

/**
 * Live preview of the video export: the same drawing and the same timeline as the encoder, scene included, played in a
 * loop on a small canvas. With reduced motion it starts paused on the settled frame. `bare`: without the bar, for a
 * place that has its own frame; the button then lies on the picture.
 */
export default function MotionPreview({ layout: l, logoSrc, bg, preset, seconds, bare }: { layout: Layout; logoSrc: string; bg: Background; preset: MotionPreset; seconds: number; bare?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [assets, setAssets] = useState<Assets | null>(null);
  const [playing, setPlaying] = useState(() => typeof window === "undefined" || !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [t, setT] = useState(0);

  useEffect(() => {
    let live = true, close = () => {};
    void (async () => {
      const still = await loadAssets(l, logoSrc, bg).catch(() => null);
      if (!live || !still) return;
      setAssets(still);
      const m = await movingAssets(l, logoSrc, bg, seconds - 0.5, SIZE).catch(() => null);
      if (!m?.assets.scene) return m?.close();
      if (!live) return m.close();
      const probe = document.createElement("canvas").getContext("2d")!, scene = [...(m.assets.images?.values() ?? []), m.assets.bgImage].find((x): x is HTMLCanvasElement => x instanceof HTMLCanvasElement)!;
      let ms = 0;
      for (const at of [0, 0.5]) { const start = performance.now(); m.assets.scene(at); probe.drawImage(scene, 0, 0, 1, 1); probe.getImageData(0, 0, 1, 1); ms = performance.now() - start; }
      if (ms > SLOW) return m.close();
      close = m.close;
      setAssets(m.assets);
    })();
    return () => { live = false; close(); };
  }, [l, logoSrc, bg, seconds]);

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
      assets.scene?.(time);
      drawLayout(ctx, l, assets, bg, frameAt(l, preset, time, seconds));
    };
    if (!playing) { draw(seconds); return; }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const time = Math.max(0, (now - t0) / 1000) % seconds;
      draw(time);
      setT(time);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [assets, l, bg, preset, seconds, playing]);

  const canvas = <canvas ref={ref} className="block w-full" style={{ aspectRatio: `${l.width} / ${l.height}` }} aria-label={`Video preview, ${seconds} seconds`} role="img" />;
  const button = (
    <button type="button" onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pause preview" : "Play preview"} className={cn("grid place-items-center rounded-full text-white transition", bare ? "absolute right-2.5 bottom-2.5 size-9 bg-black/55 hover:bg-black/75" : "size-6 bg-white/15 hover:bg-white/25")}>
      {playing ? <LuPause className="size-3" /> : <LuPlay className="size-3" />}
    </button>
  );
  if (bare) return <div className="relative">{canvas}{button}</div>;
  return (
    <div className="overflow-hidden rounded-xl bg-black/40 ring-1 ring-white/10">
      {canvas}
      <div className="flex items-center gap-2 px-2 py-1.5">
        {button}
        <div className="h-0.5 flex-1 overflow-hidden rounded bg-white/20"><div className="h-full bg-orange-400" style={{ width: `${((playing ? t : seconds) / seconds) * 100}%` }} /></div>
        <span className="font-mono text-[10px] text-white/80">{(playing ? t : seconds).toFixed(1)}s</span>
      </div>
    </div>
  );
}
