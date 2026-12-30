"use client";

import { useEffect, useRef, useState } from "react";
import { LuCheck, LuDownload, LuImage, LuLink, LuLoaderCircle, LuPenTool, LuSquare, LuVideo, LuZap } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { logoColors } from "@/lib/embroider";
import { beamAt, beamColor, FIRE, fireAt, FLICKER, ildaFile, joinRuns, laserLink, MOST, RATE, readLaserLink, roundsAt, scanOf, scanSvg, strokesIn, type Scan, type Stroke, type Wall } from "@/lib/laser";
import { markOf } from "@/lib/logo-mark";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { LogoPicker, Pills, useKitLogo, type KitLogo } from "../kit-logo";
import { logoImage } from "../logo-image";
import { openFlat, type Flat } from "./flat";
import type { Stage } from "./stage";
import { frameFor } from "./views";

type Made = { of: KitLogo; scan: Scan | null; /** Outlines left out of a very busy logo. */ cut: number; /** It has black or grey, which a beam cannot be. */ turned: boolean };
type File = "ild" | "svg" | "video" | "png";
/** The street without a beam, while the first path is planned. */
const BARE: Scan = { n: 0, x: new Float32Array(0), y: new Float32Array(0), ink: new Int8Array(0), stroke: new Int16Array(0), corner: new Uint8Array(0), colors: [], strokes: [], jumps: [], hz: 1 };
/** How many pixels the street is drawn with at most; a slow computer gets fewer. */
const PIXELS = 2_200_000, FADE = 600, count = (n: number) => n.toLocaleString("en-US");

/** /laser: one beam runs round the logo until it stands on a wall. */
export default function Laser() {
  const of = useKitLogo(() => readLaserLink(location.search, location.hash)), { logo } = of;
  const [wall, setWall] = useState<Wall>("tower");
  const [made, setMade] = useState<Made | null>(null);
  /** The real street of this wall is up; until then, and where it cannot be drawn, the plain drawing under it shows. */
  const [real, setReal] = useState(false);
  const [no3d, setNo3d] = useState(false);
  /** The first logo is read, so the graphics programs may be built: reading its pixels would wait for them. */
  const [begun, setBegun] = useState(false);
  const [speed, setSpeed] = useState(100);
  const [firing, setFiring] = useState(false);
  const [calm, setCalm] = useState(false);
  const [busy, setBusy] = useState<{ kind: File; at: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const host = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null), under = useRef<HTMLCanvasElement>(null);
  /** What moves between frames: `fired` is seconds since the button, or null once the slider sets the pace. */
  const run = useRef({ stage: null as Stage | null, flat: null as Flat | null, up: 0, scan: null as Scan | null, wall: "tower" as Wall, speed: 1, calm: false, fired: null as number | null, round: 1, time: 0, last: 0, raf: 0, seen: true, share: 1, slow: 0, frames: 0, first: true });

  useEffect(() => {
    setWall(readLaserLink(location.search, location.hash).wall);
    // Another link pasted into this tab may change only the part after the #, which does not load the page by itself.
    const again = () => location.reload(), q = matchMedia("(prefers-reduced-motion: reduce)"), ease = () => { run.current.calm = q.matches; setCalm(q.matches); wake(); };
    ease(); q.addEventListener("change", ease); addEventListener("hashchange", again);
    return () => { q.removeEventListener("change", ease); removeEventListener("hashchange", again); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- the path
  useEffect(() => {
    if (!logo) return;
    let gone = false;
    // In small bites, so the page keeps moving while a logo is read.
    const breath = () => new Promise((ok) => setTimeout(ok, 0));
    void logoImage(logo.source.logo).catch(() => null).then(async (img) => {
      if (gone) return;
      setBegun(true); await breath(); if (gone) return;
      if (!img || !logo.mark) return setMade({ of: logo, scan: null, cut: 0, turned: false });
      // The logo's own colors: a kit's palette may not hold all of them.
      const raw = markOf(img, logoColors(img, 4)); await breath();
      const m = joinRuns(raw, img), strokes: Stroke[] = [];
      for (const ink of m.colors.keys()) { await breath(); if (gone) return; strokes.push(...strokesIn(m, ink)); }
      const used = m.colors.filter((_, i) => strokes.some((s) => s.ink === i));
      setMade({ of: logo, scan: scanOf(strokes, m.colors), cut: Math.max(0, strokes.length - MOST), turned: used.some((c) => beamColor(c) === "#FFFFFF" && !/^#F[0-9A-F]F[0-9A-F]F[0-9A-F]$/i.test(c)) });
    });
    return () => { gone = true; };
  }, [logo]);
  const ready = made && made.of === logo ? made : null, scan = ready?.scan ?? null;

  // ---- the picture
  function wake() { const r = run.current; if (!r.raf && r.flat && r.seen) { r.last = performance.now(); r.raf = requestAnimationFrame(tick); } }
  function sized(c: HTMLCanvasElement, h: HTMLElement, most: number, pixels: number) {
    const dpr = Math.min(most, devicePixelRatio || 1), k = dpr * Math.min(1, Math.sqrt(pixels / (h.clientWidth * h.clientHeight * dpr * dpr))), w = Math.round(h.clientWidth * k), tall = Math.round(h.clientHeight * k);
    if (c.width !== w || c.height !== tall) { c.width = w; c.height = tall; }
    return frameFor(run.current.wall, w / tall);
  }
  function tick(now: number) {
    const r = run.current, h = host.current, c = canvas.current, u = under.current;
    r.raf = 0;
    if (!r.flat || !h || !c || !u || !h.clientWidth) return;
    const gap = Math.max(0, now - r.last), dt = Math.min(0.1, gap / 1000), { scan } = r;
    r.last = now; r.time += r.calm ? 0 : dt;
    let rate = 0;
    if (scan) {
      rate = roundsAt(r.speed, scan.hz);
      if (r.fired !== null) {
        r.fired += dt;
        if (r.fired >= FIRE) { r.fired = null; r.round = 1; setFiring(false); } else ({ round: r.round, rate } = fireAt(r.fired));
      } else if (r.calm) { r.round = r.speed; rate = r.speed < 1 ? 0.3 : 9; } else r.round += rate * dt;
    }
    const beam = scan ? beamAt(scan, r.round, rate) : null, look = { wall: r.wall, time: r.time, ...beam, thick: h.clientHeight < 900 ? 1.6 : 1.3, beams: 0.8 };
    let there = false, settled = true;
    try { there = !!r.stage?.ready(r.wall); if (there) settled = r.stage!.draw({ ...look, scan: scan ?? BARE, ...sized(c, h, 2, PIXELS * r.share), passes: 6, step: 1 }); } catch { r.stage = null; there = false; setNo3d(true); }
    if (there && settled && !r.up) { r.up = now; setReal(true); }
    if (!there && r.up) { r.up = 0; setReal(false); }
    if (!r.up) r.flat({ ...look, scan, ...sized(u, h, 1.5, PIXELS) });
    const moving = !!beam && !r.calm && (r.fired !== null || beam.dot !== null || rate < 2.4 || (there && r.wall === "water"));
    // A computer that cannot keep up gets fewer pixels, twice at most.
    if (r.up && now - r.up > FADE && settled && moving && ++r.frames > 6) { r.slow += gap; if (r.frames > 26) { if (r.slow / 20 > 45 && r.share > 0.3) r.share *= 0.5; r.frames = r.slow = 0; } }
    if (moving || !settled || (r.stage && !r.up)) r.raf = r.seen ? requestAnimationFrame(tick) : 0;
  }
  useEffect(() => {
    const r = run.current, h = host.current!;
    r.flat = openFlat(under.current!); r.last = performance.now(); tick(r.last);
    const watch = new ResizeObserver(wake), near = new IntersectionObserver(([e]) => { r.seen = e.isIntersecting; if (r.seen) wake(); });
    watch.observe(h); near.observe(h);
    return () => { cancelAnimationFrame(r.raf); r.raf = 0; watch.disconnect(); near.disconnect(); r.flat = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    let left = false;
    const r = run.current;
    if (begun) void import("./stage").then(({ openStage }) => { if (left || !canvas.current) return; r.stage = openStage(canvas.current); wake(); }).catch(() => { if (!left) setNo3d(true); });
    return () => { left = true; r.stage?.close(); r.stage = null; r.up = 0; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [begun]);
  useEffect(() => {
    const r = run.current;
    r.scan = scan; r.wall = wall;
    if (!scan) { if (r.fired !== null) stop(); else wake(); return; }
    // The first logo is drawn once by itself, so it is clear what the button does.
    if (r.first && !r.calm) fire(); else wake();
    r.first = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scan, wall]);

  function fire() { const r = run.current; r.speed = 1; setSpeed(100); r.round = 1; if (!r.calm) { r.fired = 0; r.round = 0; setFiring(true); } wake(); }
  function stop() { const r = run.current; r.fired = null; r.round = 1; setFiring(false); wake(); }
  function pace(v: number) { const r = run.current; r.fired = null; setFiring(false); setSpeed(v); r.speed = v / 100; r.round = 1 + (r.round % 1); wake(); }

  // ---- taking it along
  const name = of.source?.name ?? "Logo", file = `${slug(name)}-laser`, shared = of.share(), link = shared && typeof location !== "undefined" ? laserLink(location.origin, shared, wall) : "", locked = !!busy;
  async function save(kind: File) {
    if (!scan || busy) return;
    setBusy({ kind, at: 0 });
    try {
      if (kind === "ild") await deliver(new Blob([ildaFile(scan, name)], { type: "application/octet-stream" }), `${file}.ild`);
      else if (kind === "svg") await deliver(new Blob([scanSvg(scan, name)], { type: "image/svg+xml" }), `${file}-path.svg`);
      else {
        const [files, { canMakeVideo }] = await Promise.all([import("./files"), import("../video")]);
        if (kind === "png") await deliver(await files.picture(scan, wall), `${file}-${wall}.png`);
        else if (!canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
        else { const out = await files.video(scan, wall, (at) => setBusy({ kind, at })); await deliver(out.blob, `${file}-${wall}.${out.ext}`); }
      }
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
    finally { setBusy(null); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "It opens this logo on this wall." }); }
    catch { toast.error("The browser did not allow copying."); }
  }

  if (of.broken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or put your own logo on a wall.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/laser">Use your logo</a></Button>
      </main>
    );
  }
  const empty = !!ready && !scan, hz = scan ? Math.floor(scan.hz) : 0, rate = scan ? roundsAt(speed / 100, scan.hz) : 0;
  const pacing = !scan ? "" : calm ? (speed >= 100 ? "The whole logo" : `${speed}% drawn`) : firing ? "Speeding up" : speed >= 100 ? `Full speed, ${hz} rounds a second` : rate < 0.95 ? `One round in ${Math.round(1 / rate)} seconds` : `${Math.round(rate)} ${Math.round(rate) === 1 ? "round" : "rounds"} a second`;
  const saveButton = (kind: File, label: string, icon: React.ReactNode, main = false) => (
    <Button variant={main ? "default" : "secondary"} className="h-12 w-full rounded-full text-base" disabled={!scan || locked || (no3d && (kind === "png" || kind === "video"))} onClick={() => void save(kind)}>
      {busy?.kind === kind ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : icon}{busy?.kind === kind && kind === "video" ? `Making it, ${Math.round(busy.at * 100)}%` : label}
    </Button>
  );
  return (
    <main>
      <section ref={host} aria-label="Preview" className="relative h-[25rem] overflow-hidden bg-[#04222B] sm:h-[34rem] lg:h-[min(70svh,48rem)]">
        <canvas ref={under} className="absolute inset-0 size-full" role="img" aria-label={`The ${name} logo drawn by a laser on a ${wall === "tower" ? "concrete tower" : wall === "brick" ? "brick wall" : "screen of water"} at dusk`} />
        <canvas ref={canvas} aria-hidden style={{ opacity: real ? 1 : 0, transitionDuration: `${FADE}ms` }} className="pointer-events-none absolute inset-0 size-full transition-opacity" />
        {(empty || no3d) && (
          <p className={cn("absolute left-1/2 w-max -translate-x-1/2 rounded-3xl bg-neutral-950 px-6 text-center text-white", empty ? "top-1/2 max-w-[min(26rem,calc(100%-2rem))] -translate-y-1/2 py-5" : "bottom-4 max-w-[min(48rem,calc(100%-2rem))] py-3 text-sm")} role="status">
            {empty ? "This logo has no clear shape for a beam to follow. Pick another kit, or upload a logo with a see-through background." : "This browser cannot draw the full street (it needs WebGL 2), so this is a simple drawing of it. The .ild file and the path still work."}
          </p>
        )}
      </section>

      <div className="border-b border-white/10 bg-[#04222B]">
        <div className="mx-auto flex max-w-6xl flex-col gap-5 px-5 py-5 md:flex-row md:items-end md:gap-8 lg:px-8">
          <Button className="h-14 shrink-0 rounded-full px-8 font-heading text-lg font-extrabold tracking-[-0.02em] md:w-60" disabled={!scan || locked} onClick={firing ? stop : fire}>{firing ? <LuSquare aria-hidden /> : <LuZap aria-hidden />}{firing ? "Skip to the end" : "Fire the laser"}</Button>
          <div className="shrink-0 md:w-64 [&_[role=radio]]:-my-1"><Pills label="Wall" value={wall} options={[["tower", "Tower"], ["brick", "Brick"], ["water", "Water"]] as const} onChange={setWall} disabled={locked} /></div>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-4 text-sm"><label htmlFor="laser-speed" className="font-medium text-white">{calm ? "How far the beam is" : "Speed"}</label><span className="text-right text-white/80 tabular-nums">{pacing}</span></div>
            <input id="laser-speed" type="range" min={0} max={100} value={speed} disabled={!scan || locked} aria-valuetext={pacing} onChange={(e) => pace(+e.target.value)} className="h-11 w-full rounded-full accent-orange-500 outline-none focus-visible:ring-3 focus-visible:ring-white/70" />
          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-6xl gap-x-12 gap-y-9 px-5 py-10 md:grid-cols-2 lg:grid-cols-3 lg:px-8">
        <div className="md:col-span-2 lg:col-span-1">
          <h1 className="font-heading text-[2.9rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Laser logo</h1>
          <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">One beam runs around your logo, so fast that it looks like a solid picture. Show lasers draw this way. Slow it down to watch the dot at work.</p>
          {!calm && <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">Above about two rounds a second the preview holds still on purpose, so nothing flashes on your screen.</p>}
        </div>

        <div className="space-y-6">
          <LogoPicker of={of} />
          {scan && (
            <div className="space-y-2 text-[13px] leading-relaxed text-muted-foreground" role="status">
              <p>{count(scan.n)} points and {scan.jumps.length} {scan.jumps.length === 1 ? "jump" : "jumps"} in the dark. A laser that does {count(RATE)} points a second draws it {hz} times a second.</p>
              {scan.hz < FLICKER && <p className="rounded-2xl bg-amber-400 px-4 py-3 text-sm font-medium text-neutral-950">This logo will flicker on a real laser. It has so much detail that the beam only gets around {hz} times a second, and below {FLICKER} the eye sees it blink. Try a simpler version, for example the symbol without the words.</p>}
              {!!ready?.cut && <p>The {count(ready.cut)} smallest outlines are left out.</p>}
              {ready?.turned && <p>Black and gray turn white here, because a beam of light cannot be dark.</p>}
            </div>
          )}
        </div>

        <div className="space-y-3">
          {saveButton("ild", "Save the .ild file", <LuDownload aria-hidden />, true)}
          <p className="pb-2 text-[13px] leading-relaxed text-muted-foreground">It follows the ILDA format that laser show software reads. We have not run it on a real laser, so try it in your software before a show. Set the speed to {count(RATE)} points a second there, since the file does not carry it.</p>
          {saveButton("video", "Save the video", <LuVideo aria-hidden />)}
          <div className="grid grid-cols-2 gap-2">
            {saveButton("png", "Picture", <LuImage aria-hidden />)}
            {saveButton("svg", "Path (SVG)", <LuPenTool aria-hidden />)}
          </div>
          <Button variant="secondary" className="h-12 w-full rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the link"}</Button>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The video and the picture are 1920 × 1080. Everything is made in this browser and nothing is uploaded.</p>
        </div>
      </div>
      <p className="sr-only" role="status">{firing ? "The beam is drawing the logo." : ""}</p>
    </main>
  );
}
