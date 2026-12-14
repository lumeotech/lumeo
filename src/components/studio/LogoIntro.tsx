"use client";

import { useEffect, useRef, useState } from "react";
import { LuDownload, LuLoaderCircle, LuRotateCcw } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SURFACES, surfaceSrc, type SurfaceId } from "@/lib/background";
import { openCast, type CastSurface } from "@/lib/cast";
import type { Scene } from "@/lib/finish";
import { drawIntro, INTRO_SECONDS, introFar, introTurn } from "@/lib/intro";
import { palette, type Kit } from "@/lib/kit";
import { cn } from "@/lib/utils";
import { saveBlob, slug } from "../export";
import { FONT_VAR } from "../render";

const SIZES = [{ id: "16x9", label: "16:9", w: 1920, h: 1080 }, { id: "1x1", label: "Square", w: 1080, h: 1080 }, { id: "9x16", label: "9:16", w: 1080, h: 1920 }] as const;
const pill = (on: boolean) => cn("min-h-8 rounded-full px-3 text-[11px] ring-1 transition", on ? "bg-orange-400/15 text-orange-200 ring-orange-400/40" : "text-muted-foreground ring-white/10 hover:text-foreground");

/** A three-second opening for any video: the kit's logo in 3D, settling before the kit's scene (lib/intro.ts). */
export default function LogoIntro({ kit, back }: { kit: Kit; back: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [look, setLook] = useState<SurfaceId>("chrome");
  const [size, setSize] = useState<(typeof SIZES)[number]>(SIZES[0]);
  const [named, setNamed] = useState(true);
  const [scene, setScene] = useState<Scene | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [play, setPlay] = useState(0);
  const [rec, setRec] = useState<number | null>(null);
  const far = introFar(size), colors = palette(kit).join(), logo = kit.logo.src, name = named ? kit.name.trim() || null : null;

  useEffect(() => {
    let off = false, made: Scene | null = null;
    setScene(null); setError(null);
    if (logo) openCast(logo, { src: surfaceSrc(look), look, back }, colors.split(","), 560, far).then((s) => { if (off) return s.close(); made = s; setScene(s); }, (e) => { if (!off) setError((e as Error).message); });
    return () => { off = true; made?.close(); };
  }, [logo, look, back, colors, far]);

  const font = () => getComputedStyle(document.documentElement).getPropertyValue(FONT_VAR[kit.type.display]).trim() || "sans-serif";
  useEffect(() => {
    const c = ref.current;
    if (!c || !scene) return;
    const k = 560 / Math.max(size.w, size.h), ctx = c.getContext("2d")!, family = font();
    c.width = Math.round(size.w * k); c.height = Math.round(size.h * k);
    const draw = (t: number) => { scene.draw(introTurn(t)); drawIntro(ctx, c.width, c.height, scene.canvas, t, name, family); };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches && !play) return draw(INTRO_SECONDS);
    let raf = 0;
    const from = performance.now();
    const tick = (now: number) => { const t = Math.min(INTRO_SECONDS, Math.max(0, now - from) / 1000); draw(t); if (t < INTRO_SECONDS) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `font` only reads the page's styles
  }, [scene, size, name, play, kit.type.display]);

  async function download() {
    setRec(0);
    try {
      const { introToVideo } = await import("../video");
      const surface: CastSurface = { src: surfaceSrc(look), look, back }, v = await introToVideo(logo, surface, colors.split(","), size, name, font(), setRec);
      saveBlob(v.blob, `${slug(kit.name)}-intro-${size.id}.${v.ext}`);
      toast.success("Downloaded", { description: `${v.width} × ${v.height} ${v.ext.toUpperCase()}, ${INTRO_SECONDS} seconds. Put it before any video.` });
    } catch (e) { toast.error((e as Error).message); } finally { setRec(null); }
  }

  if (!logo) return <p className="text-[11px] leading-relaxed text-amber-300">Add a logo to this kit first.</p>;
  return (
    <>
      <p className="text-[11px] leading-relaxed text-muted-foreground">A three-second opening to put before any video: your logo in 3D, landing on your scene.</p>
      {error ? <p className="text-[11px] leading-relaxed text-amber-300">{error}.</p> : (
        <div className="relative grid min-h-36 place-items-center overflow-hidden rounded-xl bg-black/40 ring-1 ring-white/10">
          <canvas ref={ref} role="img" aria-label={`The ${size.label} intro of ${kit.name}`} className={cn("block max-h-72 max-w-full transition-opacity", !scene && "opacity-0")} />
          {!scene && <LuLoaderCircle className="absolute size-5 animate-spin text-muted-foreground" aria-label="Making the intro" />}
          {scene && <button type="button" onClick={() => setPlay((n) => n + 1)} aria-label="Play it again" title="Play it again" className="absolute right-2 bottom-2 grid size-9 place-items-center rounded-full bg-black/55 text-white transition hover:bg-black/75"><LuRotateCcw className="size-3.5" /></button>}
        </div>
      )}
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Intro surface">{SURFACES.map((s) => <button key={s.id} type="button" role="radio" aria-checked={look === s.id} onClick={() => setLook(s.id)} className={pill(look === s.id)}>{s.name}</button>)}</div>
      <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Intro size">{SIZES.map((s) => <button key={s.id} type="button" role="radio" aria-checked={size.id === s.id} onClick={() => setSize(s)} className={pill(size.id === s.id)}>{s.label}</button>)}</div>
      <label className="flex min-h-8 items-center gap-2 text-[11px] text-muted-foreground"><input type="checkbox" checked={named} onChange={(e) => setNamed(e.target.checked)} className="accent-orange-500" />Show the name</label>
      <Button className="h-10 w-full rounded-full text-xs" disabled={!scene || rec !== null} onClick={() => void download()} aria-live="polite"><LuDownload aria-hidden />{rec === null ? "Download the intro" : `Drawing it… ${Math.round(rec * 100)}%`}</Button>
    </>
  );
}
