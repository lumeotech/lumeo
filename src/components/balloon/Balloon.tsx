"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuDownload, LuImage, LuLink, LuLoaderCircle, LuRotateCcw } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { airAt, balloonLink, balloonOf, burst, BURST, CLIP, FPS, FULL, patternOf, readBalloonLink, type Balloon as Air, type Finish, type Scraps } from "@/lib/balloon";
import { contrast, hexToRgb } from "@/lib/color";
import type { Img } from "@/lib/embroider";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { logoImage } from "../logo-image";
import { LogoPicker, Pills, useKitLogo, type KitLogo } from "../kit-logo";
import type { Stage } from "./stage";

/** Air a step while the button is down, the air of one short press, and the steps the foil gets to come to rest. */
const FLOW = 0.27 / FPS, PUFF = 0.05, REST = 100, FEWER = 2400, SNUG = 0.6;
/** A saved video is not made in real time, so its foil can be finer. */
const FINE = 7000;
/** 0 flat, 100 full, 200 about to burst. How much a shape really holds only shows when the foil pulls tight. */
const gauge = (b: Air) => Math.round(b.tight < SNUG ? Math.min(0.99, b.air) * 100 : 100 + ((b.tight - SNUG) / (BURST / FULL - SNUG)) * 100);
const START = { yaw: -0.22, pitch: 0.06 }, deg = (a: number) => Math.round((a * 180) / Math.PI);
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const vivid = (c: string) => { const rgb = hexToRgb(c); return Math.max(...rgb) - Math.min(...rgb); };

/** The paper behind the balloon: the kit's strongest color that the logo itself hardly uses and that stands off from it. */
function paperOf({ colors, mark }: KitLogo): string {
  const size = (mark?.colors ?? []).map((_, l) => mark!.label.reduce((n, v) => n + +(v === l), 0)), all = size.reduce((a, b) => a + b, 0), used = (mark?.colors ?? []).filter((_, l) => size[l] > all * 0.12);
  const free = colors.filter((c) => used.every((u) => contrast(c, u) >= 1.7)).sort((a, b) => vivid(b) - vivid(a));
  return free[0] ?? (used.every((u) => contrast("#DDE1E6", u) >= 1.6) ? "#DDE1E6" : "#22262E");
}

/** /balloon: hold the button and the logo fills with air, until it bursts. */
export default function Balloon() {
  const of = useKitLogo(() => readBalloonLink(location.search, location.hash)), { logo } = of, mark = logo?.mark ?? null;
  const [finish, setFinish] = useState<Finish>("mirror");
  const [backdrop, setBackdrop] = useState<"brand" | "clear">("brand");
  // The logo's own pixels: the balloon wears its real colors, not the kit's nearest ones.
  const [print, setPrint] = useState<{ of: KitLogo; img: Img } | null>(null);
  const [staged, setStaged] = useState<"no" | "yes" | "no3d">("no");
  const [filled, setFilled] = useState(0);
  const [turned, setTurned] = useState(deg(START.yaw));
  const [popped, setPopped] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), grab = useRef<{ x: number; y: number } | null>(null);
  /** What moves between frames. `owed` is air still to come from a short press. */
  const run = useRef({ stage: null as Stage | null, air: null as Air | null, scraps: null as Scraps | null, held: false, owed: 0, rest: 0, gone: 0, ...START, raf: 0, last: 0, late: 0, stop: false });

  useEffect(() => { const l = readBalloonLink(location.search, location.hash); setFinish(l.finish); setBackdrop(l.clear ? "clear" : "brand"); }, []);
  // Another link pasted into this tab may change only the part after the #, which does not load the page by itself.
  useEffect(() => { const again = () => location.reload(); addEventListener("hashchange", again); return () => removeEventListener("hashchange", again); }, []);
  useEffect(() => {
    if (!logo?.mark) return;
    let gone = false;
    void logoImage(logo.source.logo).then((img) => { if (!gone && img) setPrint({ of: logo, img }); }, () => null);
    return () => { gone = true; };
  }, [logo]);
  const skin = print?.of === logo ? print?.img ?? null : null;
  const made = useMemo(() => {
    if (!mark) return null;
    const p = patternOf(mark, matchMedia("(pointer: coarse)").matches ? FEWER * 1.4 : undefined);
    if (!p) return null;
    // A slow computer gets a coarser foil: fewer wrinkles, the same balloon.
    const probe = balloonOf(p);
    for (let i = 0; i < 6; i++) probe.step();
    const from = performance.now();
    for (let i = 0; i < 6; i++) probe.step();
    return (performance.now() - from) / 6 > 14 ? patternOf(mark, FEWER) : p;
  }, [mark]);
  const paper = useMemo(() => (logo ? paperOf(logo) : "#22262E"), [logo]);

  const draw = () => { const r = run.current; r.stage?.view({ yaw: r.yaw, pitch: r.pitch, zoom: 0.88, y: -0.075 }); r.stage?.draw(); };
  const say = () => { const a = run.current.air; if (a) setFilled(gauge(a)); };
  function fresh() {
    const r = run.current;
    if (!made || !skin || !r.stage) return;
    r.air = balloonOf(made); r.scraps = null; r.owed = 0; r.rest = 0;
    r.stage.wear(r.air, skin);
    setPopped(false); say(); draw();
  }
  function step() {
    const r = run.current;
    if (r.scraps) {
      r.scraps.step();
      if (++r.gone > 80) { r.held = false; fresh(); }
      return;
    }
    if (!r.air) return;
    const add = r.held ? FLOW : Math.min(r.owed, FLOW);
    r.owed = Math.max(0, r.owed - add);
    r.rest = add ? REST : r.rest - 1;
    r.air.step(add);
    if (r.air.tight * FULL < BURST) return;
    setPopped(true);
    if (calm()) { r.held = false; return fresh(); }
    r.scraps = burst(r.air, 7 + Math.round(r.air.air * 1000)); r.gone = 0;
    r.stage?.tear(r.scraps);
  }
  /** Runs while something moves, then stops. */
  function go() {
    const r = run.current;
    if (r.raf || r.stop) return;
    r.last = performance.now(); r.late = 1;
    const tick = () => {
      const now = performance.now(), gap = now - r.last;
      r.last = now; r.late = Math.min(2, r.late + (gap * FPS) / 1000);
      // Too slow to keep up: the balloon fills a little slower instead of skipping.
      for (let n = gap > 30 ? 1 : 2; n && r.late >= 1; n--) { step(); r.late--; }
      draw(); say();
      r.raf = r.held || r.owed > 0 || r.scraps || r.rest > 0 ? requestAnimationFrame(tick) : 0;
    };
    r.raf = requestAnimationFrame(tick);
  }
  const press = () => { const r = run.current; if (r.scraps || busy !== null) return; r.held = true; r.owed = PUFF; go(); }, release = () => { run.current.held = false; };

  useEffect(() => {
    let gone = false, watch: ResizeObserver | null = null;
    const r = run.current;
    r.stop = false;
    void import("./stage").then(({ openStage }) => {
      const h = host.current;
      if (gone || !canvas.current || !h) return;
      try { r.stage = openStage(canvas.current); } catch { return setStaged("no3d"); }
      const fit = () => { if (h.clientWidth && h.clientHeight) { r.stage?.size(h.clientWidth, h.clientHeight, Math.min(2, devicePixelRatio || 1)); draw(); } };
      watch = new ResizeObserver(fit);
      watch.observe(h);
      fit();
      setStaged("yes");
    }, () => setStaged("no3d"));
    return () => { gone = true; r.stop = true; cancelAnimationFrame(r.raf); r.raf = 0; watch?.disconnect(); r.stage?.close(); r.stage = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (staged !== "yes" || !made || !skin) return;
    fresh();
    // The first breaths come by themselves, so it is clear what the button does.
    if (!calm()) { run.current.owed = 0.4; go(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staged, made, skin]);
  useEffect(() => { if (staged === "yes") { run.current.stage?.look({ back: backdrop === "clear" ? null : paper, satin: finish === "satin" }); draw(); } }, [staged, backdrop, paper, finish, made, skin]);
  // The space bar pumps from anywhere on the page, unless something that uses it itself has the focus.
  useEffect(() => {
    const own = (e: KeyboardEvent) => e.code !== "Space" || !!(document.activeElement as HTMLElement | null)?.closest("button,input,select,textarea,a,[role=dialog],[role=menu],[role=listbox],[contenteditable]");
    const down = (e: KeyboardEvent) => { if (own(e)) return; e.preventDefault(); if (!e.repeat) press(); }, up = (e: KeyboardEvent) => { if (e.code === "Space") release(); };
    addEventListener("keydown", down); addEventListener("keyup", up); addEventListener("blur", release);
    return () => { removeEventListener("keydown", down); removeEventListener("keyup", up); removeEventListener("blur", release); };
  });

  const name = of.source?.name ?? "Logo", file = `${slug(name)}-balloon`, shared = of.share(), link = shared && typeof location !== "undefined" ? balloonLink(location.origin, shared, finish, backdrop === "clear") : "";
  async function save(kind: "video" | "png" | "clear") {
    const r = run.current;
    if (!made || !mark || !skin || !r.air || busy !== null) return;
    const big = document.createElement("canvas"), out = document.createElement("canvas"), over = kind === "video" ? 1.5 : 2;
    let own: Stage | null = null;
    setBusy(0); release();
    try {
      const [{ openStage }, video] = await Promise.all([import("./stage"), import("../video")]);
      if (kind === "video" && !video.canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      [out.width, out.height] = kind === "clear" ? [1600, 1600] : [1920, 1080];
      // Drawn larger and scaled down, which keeps the thin lines in the reflections clean.
      own = openStage(big, true);
      own.size(out.width * over, out.height * over);
      own.look({ back: kind === "clear" ? null : paper, satin: finish === "satin" });
      const s = own, ctx = out.getContext("2d")!, shot = () => { s.draw(); ctx.clearRect(0, 0, out.width, out.height); ctx.imageSmoothingQuality = "high"; ctx.drawImage(big, 0, 0, out.width, out.height); };
      if (kind === "video") {
        const b = balloonOf(patternOf(mark, FINE) ?? made);
        s.wear(b, skin);
        const got = await video.encode(out, CLIP, (t) => { b.step(b.tight < 1.7 ? Math.max(0, airAt(t) - b.air) : 0); s.view({ yaw: -0.42 + 0.84 * (0.5 - 0.5 * Math.cos((Math.PI * t) / CLIP)), pitch: 0.05 }); shot(); }, setBusy, null, FPS, 14_000_000);
        await deliver(got.blob, `${file}.${got.ext}`);
      } else {
        s.wear(r.air, skin); s.view({ yaw: r.yaw, pitch: r.pitch }); shot();
        const blob = await new Promise<Blob>((ok, no) => out.toBlob((x) => (x ? ok(x) : no(new Error("The browser could not make the picture."))), "image/png"));
        await deliver(blob, `${file}${kind === "clear" ? "-see-through" : ""}.png`);
      }
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
    finally { own?.close(); setBusy(null); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "It opens this logo, flat and ready to pump." }); }
    catch { toast.error("The browser did not allow copying."); }
  }

  if (of.broken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or blow up your own logo.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/balloon">Blow up yours</a></Button>
      </main>
    );
  }
  const empty = !!logo && !made, locked = busy !== null, ready = !!made && !!skin && staged === "yes", state = popped ? "Pop!" : filled < 3 ? "Flat" : filled < 100 ? `${filled}% full` : filled < 150 ? "Full" : "Careful, it is tight";
  const turn = (yaw: number, pitch = run.current.pitch) => { const r = run.current; r.yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw)); r.pitch = Math.max(-0.7, Math.min(0.7, pitch)); setTurned(deg(r.yaw)); draw(); };
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
      <section ref={host} aria-label="Preview" className="relative h-[29rem] touch-pan-y overflow-hidden select-none sm:h-[38rem] lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]"
        style={backdrop === "clear" ? { background: "repeating-conic-gradient(#c9cdd3 0 25%, #eceef1 0 50%) 0 0 / 28px 28px" } : { background: paper }}
        onPointerDown={(e) => { if ((e.target as HTMLElement).closest("button")) return; grab.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { const g = grab.current; if (!g) return; turn(run.current.yaw + (e.clientX - g.x) * 0.008, run.current.pitch + (e.clientY - g.y) * 0.005); grab.current = { x: e.clientX, y: e.clientY }; }}
        onPointerUp={() => { grab.current = null; }} onPointerCancel={() => { grab.current = null; }}>
        <canvas ref={canvas} className={cn("absolute inset-0 size-full cursor-grab active:cursor-grabbing", !ready && "invisible")} role="img" aria-label={`The ${name} logo as a foil balloon`} />
        {(staged === "no3d" || empty || !ready) && (
          <p className="absolute top-1/2 left-1/2 w-max max-w-[min(26rem,calc(100%-2rem))] -translate-1/2 rounded-3xl bg-neutral-950 px-6 py-5 text-center text-white" role="status">
            {staged === "no3d" ? "This browser cannot show the balloon (it needs WebGL 2). Try a recent Chrome, Edge, Firefox or Safari." : empty ? "This logo has no clear shape to cut out of foil. Pick another kit, or upload a logo with a see-through background." : <LuLoaderCircle className="size-7 motion-safe:animate-spin" aria-label="Cutting the foil" />}
          </p>
        )}
        {ready && (
          <>
            <span className="absolute top-4 left-4 rounded-full bg-neutral-950 px-4 py-2 text-sm font-medium text-white tabular-nums">{state}</span>
            {filled >= 3 && !popped && <Button className="absolute top-3 right-4 h-11 rounded-full bg-neutral-950 text-white hover:bg-neutral-800" disabled={locked} onClick={() => { fresh(); turn(START.yaw, START.pitch); }}><LuRotateCcw aria-hidden />Let the air out</Button>}
            <button type="button" disabled={locked} aria-label="Pump. Hold it down to fill the balloon"
              onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); press(); }} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release} onContextMenu={(e) => e.preventDefault()}
              onKeyDown={(e) => { if (e.code !== "Space" && e.code !== "Enter") return; e.preventDefault(); if (!e.repeat) press(); }} onKeyUp={release} onBlur={release} onClick={(e) => { if (!e.detail) { press(); release(); } }}
              className="absolute bottom-6 left-1/2 h-16 w-56 -translate-x-1/2 touch-none overflow-hidden rounded-full bg-neutral-950 font-heading text-xl font-extrabold tracking-[-0.02em] text-white outline-none transition-transform focus-visible:ring-4 focus-visible:ring-white disabled:opacity-60 motion-safe:active:scale-95 sm:h-[4.5rem] sm:w-64 sm:text-2xl">
              <span aria-hidden className="absolute inset-0 origin-left bg-orange-600" style={{ transform: `scaleX(${popped ? 0 : Math.min(1, filled / 200)})` }} />
              <span className="relative">Hold to pump</span>
            </button>
          </>
        )}
      </section>

      <div className="space-y-6 px-5 py-8 lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Your logo,<br />blown up</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Two sheets of foil, welded along your logo. Hold the button or the space bar to fill it. Too much air and it pops.</p>
        </div>
        <LogoPicker of={of} />
        <Pills label="Foil" value={finish} options={[["mirror", "Mirror"], ["satin", "Satin"]] as const} onChange={setFinish} />
        <Pills label="Backdrop" value={backdrop} options={[["brand", "Brand color"], ["clear", "See-through"]] as const} onChange={setBackdrop} />
        <div className="space-y-1">
          <div className="flex items-baseline justify-between text-sm"><label htmlFor="balloon-turn" className="font-medium">Turn</label><span className="text-muted-foreground tabular-nums">{turned}°</span></div>
          <input id="balloon-turn" type="range" min={-180} max={180} value={turned} onChange={(e) => turn((+e.target.value * Math.PI) / 180)} className="h-11 w-full accent-orange-500" />
        </div>
        {made?.bolder && <p className="text-[13px] leading-relaxed text-muted-foreground">Its thinnest lines are drawn a little bolder, so they can hold air.</p>}

        <div className="space-y-3 border-t border-white/10 pt-6">
          <Button className="h-12 w-full rounded-full text-base" disabled={!ready || locked || popped} onClick={() => void save("video")}>{locked ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuDownload aria-hidden />}{locked ? `${Math.round(busy! * 100)}%` : "Save the video"}</Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!ready || locked || popped} onClick={() => void save("png")}><LuImage aria-hidden />Picture</Button>
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!ready || locked || popped} onClick={() => void save("clear")}><LuImage aria-hidden />See-through</Button>
          </div>
          <Button variant="secondary" className="h-12 w-full rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the link"}</Button>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The video is 1920 × 1080 and goes from flat to full in {CLIP} seconds, on the brand color. The pictures show the balloon as it is now. All of it is made in this browser and nothing is uploaded.</p>
        </div>
      </div>
      <p className="sr-only" role="status">{popped ? "The balloon popped. A new one is coming." : filled >= 100 ? "The balloon is full." : ""}</p>
    </main>
  );
}
