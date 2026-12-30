"use client";

import { useEffect, useRef, useState } from "react";
import { LuCheck, LuDownload, LuImage, LuLink, LuLoaderCircle, LuPenTool, LuSquare, LuVideo, LuZap } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { logoColors } from "@/lib/embroider";
import { beamAt, beamColor, FIRE, fireAt, FLICKER, ildaFile, joinRuns, laserLink, MOST, RATE, readLaserLink, roundsAt, scanOf, scanSvg, strokesOf, type Scan, type Wall } from "@/lib/laser";
import { markOf } from "@/lib/logo-mark";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { LogoPicker, Pills, useKitLogo, type KitLogo } from "../kit-logo";
import { logoImage } from "../logo-image";
import type { Stage } from "./stage";

type Made = { of: KitLogo; scan: Scan | null; /** Outlines left out of a very busy logo. */ cut: number; /** It has black or grey, which a beam cannot be. */ turned: boolean };
type File = "ild" | "svg" | "video" | "png";
/** How many pixels the street is drawn with at most; a slow computer gets fewer. */
const PIXELS = 2_200_000, count = (n: number) => n.toLocaleString("en-US");

/** /laser: one beam runs round the logo until it stands on a wall. */
export default function Laser() {
  const of = useKitLogo(() => readLaserLink(location.search, location.hash)), { logo } = of;
  const [wall, setWall] = useState<Wall>("tower");
  const [made, setMade] = useState<Made | null>(null);
  const [staged, setStaged] = useState<"no" | "yes" | "no3d">("no");
  const [speed, setSpeed] = useState(100);
  const [firing, setFiring] = useState(false);
  const [calm, setCalm] = useState(false);
  const [busy, setBusy] = useState<{ kind: File; at: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const host = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  /** What moves between frames: `fired` is seconds since the button, or null once the slider sets the pace. */
  const run = useRef({ stage: null as { stage: Stage; frameFor: typeof import("./stage").frameFor } | null, scan: null as Scan | null, wall: "tower" as Wall, speed: 1, calm: false, fired: null as number | null, round: 1, time: 0, last: 0, raf: 0, seen: true, share: 1, slow: 0, frames: 0, first: true });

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
    void logoImage(logo.source.logo).catch(() => null).then((img) => {
      if (gone) return;
      if (!img || !logo.mark) return setMade({ of: logo, scan: null, cut: 0, turned: false });
      // The logo's own colors: a kit's palette may not hold all of them.
      const m = joinRuns(markOf(img, logoColors(img, 4)), img), strokes = strokesOf(m), used = m.colors.filter((_, i) => strokes.some((s) => s.ink === i));
      setMade({ of: logo, scan: scanOf(strokes, m.colors), cut: Math.max(0, strokes.length - MOST), turned: used.some((c) => beamColor(c) === "#FFFFFF" && !/^#F[0-9A-F]F[0-9A-F]F[0-9A-F]$/i.test(c)) });
    });
    return () => { gone = true; };
  }, [logo]);
  const ready = made && made.of === logo ? made : null, scan = ready?.scan ?? null;

  // ---- the picture
  function wake() { const r = run.current; if (!r.raf && r.stage && r.seen) { r.last = performance.now(); r.raf = requestAnimationFrame(tick); } }
  function tick(now: number) {
    const r = run.current, h = host.current, c = canvas.current;
    r.raf = 0;
    if (!r.stage || !r.scan || !h || !c || !h.clientWidth) return;
    const gap = Math.max(0, now - r.last), dt = Math.min(0.1, gap / 1000), dpr = Math.min(2, devicePixelRatio || 1), k = dpr * Math.min(1, Math.sqrt((PIXELS * r.share) / (h.clientWidth * h.clientHeight * dpr * dpr))), w = Math.round(h.clientWidth * k), tall = Math.round(h.clientHeight * k);
    r.last = now; r.time += r.calm ? 0 : dt;
    if (c.width !== w || c.height !== tall) { c.width = w; c.height = tall; }
    let rate = roundsAt(r.speed, r.scan.hz);
    if (r.fired !== null) {
      r.fired += dt;
      if (r.fired >= FIRE) { r.fired = null; r.round = 1; setFiring(false); } else ({ round: r.round, rate } = fireAt(r.fired));
    } else if (r.calm) { r.round = r.speed; rate = r.speed < 1 ? 0.3 : 9; } else r.round += rate * dt;
    const beam = beamAt(r.scan, r.round, rate), moving = !r.calm && (r.fired !== null || beam.dot !== null || rate < 2.4 || r.wall === "water");
    const { frameFor } = r.stage, settled = r.stage.stage.draw({ wall: r.wall, scan: r.scan, time: r.time, ...frameFor(r.wall, w / tall), ...beam, passes: 6, step: 1, thick: tall < 900 ? 1.6 : 1.3, beams: 0.8 });
    // A computer that cannot keep up gets fewer pixels, twice at most.
    if (settled && moving && ++r.frames > 6) { r.slow += gap; if (r.frames > 26) { if (r.slow / 20 > 45 && r.share > 0.3) r.share *= 0.5; r.frames = r.slow = 0; } }
    if (moving || !settled) r.raf = r.seen ? requestAnimationFrame(tick) : 0;
  }
  useEffect(() => {
    let left = false, watch: ResizeObserver | null = null, near: IntersectionObserver | null = null;
    const r = run.current;
    void import("./stage").then(({ openStage, frameFor }) => {
      const h = host.current;
      if (left || !canvas.current || !h) return;
      try { r.stage = { stage: openStage(canvas.current), frameFor }; } catch { return setStaged("no3d"); }
      watch = new ResizeObserver(wake); watch.observe(h);
      near = new IntersectionObserver(([e]) => { r.seen = e.isIntersecting; if (r.seen) wake(); }); near.observe(h);
      setStaged("yes");
    }, () => setStaged("no3d"));
    return () => { left = true; cancelAnimationFrame(r.raf); r.raf = 0; watch?.disconnect(); near?.disconnect(); r.stage?.stage.close(); r.stage = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const r = run.current;
    r.scan = scan; r.wall = wall;
    if (staged !== "yes" || !scan) { if (r.fired !== null) stop(); return; }
    // The first logo is drawn once by itself, so it is clear what the button does.
    if (r.first && !r.calm) fire(); else wake();
    r.first = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scan, wall, staged]);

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
  const empty = !!ready && !scan, show = !!scan && staged === "yes", hz = scan ? Math.floor(scan.hz) : 0, rate = scan ? roundsAt(speed / 100, scan.hz) : 0;
  const pacing = calm ? (speed >= 100 ? "The whole logo" : `${speed}% drawn`) : firing ? "Speeding up" : speed >= 100 ? `Full speed, ${hz} rounds a second` : rate < 0.95 ? `One round in ${Math.round(1 / rate)} seconds` : `${Math.round(rate)} ${Math.round(rate) === 1 ? "round" : "rounds"} a second`;
  const saveButton = (kind: File, label: string, icon: React.ReactNode, main = false) => (
    <Button variant={main ? "default" : "secondary"} className="h-12 w-full rounded-full text-base" disabled={!scan || locked || (staged === "no3d" && (kind === "png" || kind === "video"))} onClick={() => void save(kind)}>
      {busy?.kind === kind ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : icon}{busy?.kind === kind && kind === "video" ? `Making it, ${Math.round(busy.at * 100)}%` : label}
    </Button>
  );
  return (
    <main>
      <section ref={host} aria-label="Preview" className="relative h-[25rem] overflow-hidden bg-[#04222B] sm:h-[34rem] lg:h-[min(70svh,48rem)]">
        <canvas ref={canvas} className="absolute inset-0 size-full" role="img" aria-label={`The ${name} logo drawn by a laser on a ${wall === "tower" ? "concrete tower" : wall === "brick" ? "brick wall" : "screen of water"} at dusk`} />
        {(!show || empty) && (
          <p className="absolute top-1/2 left-1/2 w-max max-w-[min(26rem,calc(100%-2rem))] -translate-1/2 rounded-3xl bg-neutral-950 px-6 py-5 text-center text-white" role="status">
            {empty ? "This logo has no clear shape for a beam to follow. Pick another kit, or upload a logo with a see-through background." : staged === "no3d" ? "This browser cannot draw the street (it needs WebGL 2). The .ild file and the path still work." : <LuLoaderCircle className="size-7 motion-safe:animate-spin" aria-label="Planning the path" />}
          </p>
        )}
      </section>

      <div className="border-b border-white/10 bg-[#04222B]">
        <div className="mx-auto flex max-w-6xl flex-col gap-5 px-5 py-5 md:flex-row md:items-end md:gap-8 lg:px-8">
          <Button className="h-14 shrink-0 rounded-full px-8 font-heading text-lg font-extrabold tracking-[-0.02em] md:w-60" disabled={!show || locked} onClick={firing ? stop : fire}>{firing ? <LuSquare aria-hidden /> : <LuZap aria-hidden />}{firing ? "Skip to the end" : "Fire the laser"}</Button>
          <div className="shrink-0 md:w-64 [&_[role=radio]]:-my-1"><Pills label="Wall" value={wall} options={[["tower", "Tower"], ["brick", "Brick"], ["water", "Water"]] as const} onChange={setWall} disabled={locked} /></div>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-4 text-sm"><label htmlFor="laser-speed" className="font-medium text-white">{calm ? "How far the beam is" : "Speed"}</label><span className="text-right text-white/80 tabular-nums">{pacing}</span></div>
            <input id="laser-speed" type="range" min={0} max={100} value={speed} disabled={!show || locked} aria-valuetext={pacing} onChange={(e) => pace(+e.target.value)} className="h-11 w-full rounded-full accent-orange-500 outline-none focus-visible:ring-3 focus-visible:ring-white/70" />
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
