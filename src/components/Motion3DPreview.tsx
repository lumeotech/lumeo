"use client";

import { useEffect, useRef, useState } from "react";
import { LuPause, LuPlay } from "react-icons/lu";
import type { Layout } from "@/lib/layout";
import type { MotionPreset } from "@/lib/motion";
import { STAGE } from "@/lib/motion3d";
import { loadAssets, type Assets, type Background } from "./render";
import type { Stage3D } from "./stage3d";

/**
 * Live preview of the 3D video export: the same stage and the same timeline as the encoder (three.js, loaded only
 * when this preview opens), played in a loop at the preview's size. With reduced motion it starts paused at rest.
 */
export default function Motion3DPreview({ layout: l, logoSrc, bg, preset, seconds, className }: { layout: Layout; logoSrc: string; bg: Background; preset: MotionPreset; seconds: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [assets, setAssets] = useState<Assets | null>(null);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(() => typeof window === "undefined" || !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [t, setT] = useState(0);

  useEffect(() => {
    let live = true;
    loadAssets(l, logoSrc, bg).then((a) => live && setAssets(a)).catch(() => null);
    return () => { live = false; };
  }, [l, logoSrc, bg]);

  useEffect(() => {
    const box = ref.current;
    if (!box || !assets) return;
    // A fresh canvas per stage: a canvas keeps its (disposed) WebGL context for good.
    const c = document.createElement("canvas");
    c.className = "block h-full w-full";
    c.setAttribute("role", "img");
    c.setAttribute("aria-label", `3D video preview, ${seconds} seconds`);
    box.appendChild(c);
    let stage: Stage3D | null = null;
    let raf = 0;
    let live = true;
    import("./stage3d").then(({ createStage3D }) => {
      if (!live) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const width = Math.min(STAGE.width, Math.max(320, Math.round((box.clientWidth * dpr) / 2) * 2));
      try {
        stage = createStage3D(c, l, assets, bg, { width, height: Math.round((width * STAGE.height) / STAGE.width), preset, seconds });
      } catch {
        setFailed(true);
        return;
      }
      if (!playing) { stage.render(seconds); return; }
      const t0 = performance.now();
      const tick = (now: number) => {
        const time = ((now - t0) / 1000) % seconds;
        stage?.render(time);
        setT(time);
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }).catch(() => setFailed(true));
    return () => {
      live = false;
      cancelAnimationFrame(raf);
      stage?.dispose();
      c.remove();
    };
  }, [assets, l, bg, preset, seconds, playing]);

  if (failed) return <p className="rounded-xl bg-black/40 p-3 text-[11px] text-muted-foreground ring-1 ring-white/10">This browser cannot draw the 3D preview (WebGL 2).</p>;

  return (
    <div className={className ?? "overflow-hidden rounded-xl bg-black/40 ring-1 ring-white/10"}>
      <div ref={ref} className="w-full" style={{ aspectRatio: `${STAGE.width} / ${STAGE.height}` }} />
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
