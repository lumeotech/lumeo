"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuDownload, LuImage, LuLink, LuLoaderCircle, LuPlay, LuShuffle } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { colorMarbles, COURSES, MARBLES, marblesLink, MAX_SEED, neutralFor, readMarblesLink, SHAPES, START, type CourseId, type Drop, type Look, type MarbleSize, type ShapeId } from "@/lib/marbles";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { LogoPicker, Pills, useKitLogo } from "../kit-logo";
import { drawMarbles, secondsOf, type Scene, type Sprites } from "./draw";
import type { MarblesAnswer } from "./marbles.worker";

const names = <T extends string>(o: Record<T, { name: string }>) => (Object.keys(o) as T[]).map((k) => [k, o[k].name] as const);
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** /marbles: marbles pour into a glass cabinet and settle into the logo. */
export default function Marbles() {
  const kit = useKitLogo(() => readMarblesLink(location.search, location.hash));
  const [look, setLook] = useState<Look | null>(null);
  const [made, setMade] = useState<{ key: string; drop: Drop } | null>(null);
  const [part, setPart] = useState(0);
  const [failed, setFailed] = useState(false);
  const [run, setRun] = useState(0);
  const [busy, setBusy] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const want = readMarblesLink(location.search, location.hash);
    // A phone is held upright, so the cabinet starts upright too.
    setLook({ ...want.look, shape: want.shape ?? (innerWidth < 640 ? "tall" : START.shape) });
  }, []);

  // The drop is the same whatever the logo: a new logo only colors it again.
  const key = look ? `${look.shape}|${look.size}|${look.course}|${look.seed}` : "";
  useEffect(() => {
    if (!look) return;
    setPart(0); setFailed(false);
    const worker = new Worker(new URL("./marbles.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<MarblesAnswer>) => { if ("part" in data) setPart(data.part); else { setMade({ key, drop: data.drop }); setRun((n) => n + 1); worker.terminate(); } };
    worker.onerror = () => setFailed(true);
    worker.postMessage(look);
    return () => worker.terminate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const drop = made?.key === key ? made.drop : null, mark = kit.logo?.mark ?? null;
  const settled = useMemo(() => (drop && mark && look ? colorMarbles(drop, mark, look.shape) : null), [drop, mark, look]);
  const scene = useMemo<Scene | null>(() => (drop && mark && look && settled ? { drop, look, color: settled.color, colors: mark.colors, neutral: neutralFor(mark.colors) } : null), [drop, mark, look, settled]);
  const set = (v: Partial<Look>) => { if (look) setLook({ ...look, ...v }); setCopied(false); };

  const name = kit.source?.name ?? "Logo", shared = look && typeof location !== "undefined" ? kit.share() : null, link = shared && look ? marblesLink(location.origin, look, shared) : "";
  async function save(kind: "png" | "video") {
    if (!scene || busy !== null) return;
    const f = SHAPES[scene.look.shape], canvas = document.createElement("canvas"), ctx = canvas.getContext("2d", { alpha: false })!, keep = {}, file = `${slug(name)}-marbles-${scene.look.shape}`;
    canvas.width = f.w; canvas.height = f.h;
    try {
      if (kind === "png") {
        drawMarbles(ctx, scene, f.w, f.h, secondsOf(scene.drop), keep);
        const blob = await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("The browser could not make the picture."))), "image/png"));
        await deliver(blob, `${file}.png`);
        return;
      }
      setBusy(0);
      const { canMakeVideo, encode } = await import("../video");
      if (!canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      // 60 frames a second: at 30, falling marbles jump more than their own width.
      const out = await encode(canvas, secondsOf(scene.drop), (t) => drawMarbles(ctx, scene, f.w, f.h, t, keep), setBusy, null, 60, 14_000_000);
      await deliver(out.blob, `${file}.${out.ext}`);
    } catch (e) {
      toast.error((e as Error).message || "The file could not be made.");
    } finally {
      setBusy(null); canvas.width = 0;
    }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); toast.success("Link copied", { description: "It plays this exact drop." }); }
    catch { toast.error("The browser did not allow copying."); }
  }

  if (kit.broken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This marble link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or pour your own logo.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/marbles">Pour your own</a></Button>
      </main>
    );
  }
  const empty = !!kit.logo && !mark, locked = busy !== null;
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_23rem]">
      <Stage scene={scene} run={run} label={scene ? `${scene.drop.n.toLocaleString("en-US")} marbles settled into the ${name} logo.` : "Marble drop"} className={cn("sm:h-[40rem] lg:h-[calc(100svh-4rem)]", look?.shape === "tall" ? "h-[34rem]" : "h-[24rem]")}>
        {failed ? <p className="max-w-sm">The drop could not be worked out in this browser. Reload the page and try again.</p>
          : empty ? <p className="max-w-sm">This logo has no clear shape to fill. Pick another kit, or upload a logo with a see-through background.</p>
            : !scene ? <p className="flex items-center gap-2 rounded-full bg-black/75 px-4 py-2 text-sm tabular-nums"><LuLoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />Working out where every marble lands, {Math.round(part * 100)}%</p> : null}
      </Stage>
      <div className="space-y-6 px-5 py-8 lg:h-[calc(100svh-4rem)] lg:overflow-y-auto lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Your logo,<br />poured in marbles</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Marbles pour in, bounce off the brass and pile up. When the last one lands, they are your logo. Nobody steers them: the whole fall is worked out first, and each marble is colored by the spot where it ends up.</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button className="h-12 rounded-full text-base" disabled={!look || locked} onClick={() => set({ seed: ((look?.seed ?? 0) % MAX_SEED) + 1 })}><LuShuffle aria-hidden />Pour again</Button>
          <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!scene} onClick={() => setRun((n) => n + 1)}><LuPlay aria-hidden />Replay</Button>
        </div>
        <LogoPicker of={kit} />
        {look && <>
          <Pills label="Marbles" value={look.size} disabled={locked} options={names<MarbleSize>(MARBLES)} onChange={(size) => set({ size })} />
          <Pills label="On the way down" value={look.course} disabled={locked} options={names<CourseId>(COURSES)} onChange={(course) => set({ course })} />
          <Pills label="Cabinet" value={look.shape} disabled={locked} options={names<ShapeId>(SHAPES)} onChange={(shape) => set({ shape })} />
        </>}
        <p className="text-[13px] leading-relaxed text-muted-foreground" aria-live="polite">
          {scene && settled ? <>{scene.drop.n.toLocaleString("en-US")} marbles, down in {Math.round(scene.drop.frames / 60)} seconds.{settled.bolder ? " Parts of this logo are thinner than a marble, so it is drawn a little bolder. Small marbles keep it closest to the original." : ""}</> : "Fine detail gets lost at this scale. Bold, simple logos read best."}
        </p>
        <div className="space-y-3 border-t border-white/10 pt-6">
          <p className="text-sm font-medium">Save it</p>
          <div className="grid grid-cols-2 gap-2">
            <Button className="h-11 rounded-full" disabled={!scene || locked} onClick={() => void save("video")}>{locked ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuDownload aria-hidden />}{locked ? `${Math.round(busy! * 100)}%` : "Video"}</Button>
            <Button variant="secondary" className="h-11 rounded-full" disabled={!scene || locked} onClick={() => void save("png")}><LuImage aria-hidden />Picture</Button>
          </div>
          <Button variant="secondary" className="h-11 w-full rounded-full" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the link"}</Button>
          {look && <p className="text-[13px] leading-relaxed text-muted-foreground">{SHAPES[look.shape].w} x {SHAPES[look.shape].h}, in the shape of the cabinet you picked. The video has no sound. Everything is made in this browser and nothing is uploaded{shared && "packed" in shared ? "; a small copy of the logo travels inside the link" : ""}.</p>}
        </div>
      </div>
    </main>
  );
}

/** The drop, played once each time `run` goes up and then left standing; with reduced motion only the finished logo shows until Replay. */
function Stage({ scene, run, label, className, children }: { scene: Scene | null; run: number; label: string; className?: string; children: React.ReactNode }) {
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), played = useRef<{ drop: Drop; run: number; start: number } | null>(null), keep = useRef<{ sprites?: Sprites }>({});
  useEffect(() => {
    const c = canvas.current, h = host.current;
    if (!c || !h || !scene) return;
    const ctx = c.getContext("2d", { alpha: false })!, end = secondsOf(scene.drop), was = played.current;
    // The same drop in new colors goes on from where it was; a first drop waits for Replay when motion is reduced.
    if (!was || was.drop !== scene.drop || was.run !== run) played.current = { drop: scene.drop, run, start: calm() && was?.drop !== scene.drop ? -1e9 : performance.now() };
    let raf = 0;
    const draw = () => {
      const dpr = Math.min(2, devicePixelRatio || 1), w = Math.max(2, Math.round(h.clientWidth * dpr)), hh = Math.max(2, Math.round(h.clientHeight * dpr));
      if (c.width !== w || c.height !== hh) { c.width = w; c.height = hh; }
      const t = Math.min(end, (performance.now() - played.current!.start) / 1000);
      drawMarbles(ctx, scene, w, hh, t, keep.current);
      raf = t < end ? requestAnimationFrame(draw) : 0;
    };
    draw();
    const ro = new ResizeObserver(() => { if (!raf) draw(); });
    ro.observe(h);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [scene, run]);
  return (
    <div ref={host} className={cn("relative overflow-hidden bg-[#cfc8bc]", className)}>
      <canvas ref={canvas} className="absolute inset-0 size-full" role="img" aria-label={label} />
      {children && <div className="absolute inset-0 grid place-content-center p-6 text-center text-white [&:has(p:first-child)]:bg-black/45" role="status">{children}</div>}
    </div>
  );
}
