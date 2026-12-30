"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuDownload, LuImage, LuLink, LuLoaderCircle, LuMagnet } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { colorsOf, ferroLink, HZ, poolOf, readFerroLink, type Drive, type Hand, type Liquid, type Pool, type Size } from "@/lib/ferro";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { LogoPicker, Pills, useKitLogo } from "../kit-logo";
import { openSketch } from "./sketch";
import type { Stage } from "./stage";
import { pick, type Painter, type View } from "./view";

const FPS = 30, CLIP = 9, FINE = 1024, REST = 448;
/** How the moving liquid is drawn, best first: cells of the engine across, picture pixels for a screen pixel, and samples and pixels for the frame it rests on. */
const TIERS = [{ grid: 448, sharp: 1.5, samples: 6, dpr: 2 }, { grid: 288, sharp: 1, samples: 4, dpr: 2 }, { grid: 192, sharp: 0.75, samples: 3, dpr: 1.5 }];
const calmly = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Close enough that the pool fills the stage, whatever its shape, above the `foot` pixels the button takes. */
const viewOf = (p: Pool, w: number, h: number, turn = 0, foot = 0): View => ({ pitch: 0.95, yaw: turn, lamps: 0.2, shift: [0, foot / h], dist: Math.max((p.wide * 2 + 0.16) / ((2 * 0.27 * w) / h), (p.deep * 2 * 0.86 + 0.2) / (2 * 0.27 * (1 - foot / h))) + 0.25 });
/** The view on the page. */
const FOOT = 92;
const io = (v: number) => { const k = Math.min(1, Math.max(0, v)); return k * k * (3 - 2 * k); };
/** The saved video: flat, magnet on, a hand magnet sweeping by, magnet off. */
const clip = (t: number): Drive => { const u = (t - 3.1) / 2.7; return { on: t > 0.9 && t < 6.9 ? 1 : 0, hand: u > 0 && u < 1 ? { x: -0.7 + 1.4 * io(u), y: 0.12 * Math.sin(u * 7), pull: Math.sin(Math.PI * u) ** 0.5 } : null }; };

/** /ferro: a pool of magnetic liquid that climbs into the logo. */
export default function Ferro() {
  const of = useKitLogo(() => readFerroLink(location.search, location.hash)), { logo } = of, mark = logo?.mark ?? null;
  const [size, setSize] = useState<Size>("medium");
  const [liquid, setLiquid] = useState<Liquid>("black");
  const [strength, setStrength] = useState(1);
  const [on, setOn] = useState(false);
  const [staged, setStaged] = useState<"no" | "yes" | "no3d">("no");
  /** The traced liquid is on the screen; until then a plain drawing of the same liquid is. */
  const [real, setReal] = useState(false);
  const [again, setAgain] = useState(0);
  const [busy, setBusy] = useState<{ kind: "video" | "png"; done: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const host = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null), plain = useRef<HTMLCanvasElement>(null);
  /** What moves between frames. `tier` only goes down: the page finds out by itself what this device keeps up with. */
  const run = useRef({ stage: null as Stage | null, sketch: null as Painter | null, /** The sketch still shows. */ rough: true, pool: null as Pool | null, on: false, strength: 1, hand: null as Hand | null, raf: 0, last: 0, late: 0, tier: 0, slow: 0, w: 0, h: 0, stop: false });

  useEffect(() => { const l = readFerroLink(location.search, location.hash); setSize(l.size); setLiquid(l.liquid); setStrength(l.strength); }, []);
  // Another link pasted into this tab may change only the part after the #, which does not load the page by itself.
  useEffect(() => { const again = () => location.reload(); addEventListener("hashchange", again); return () => removeEventListener("hashchange", again); }, []);
  const look = useMemo(() => colorsOf(logo?.colors ?? [], liquid), [logo, liquid]);
  const pool = useMemo(() => { if (!mark) return null; const p = poolOf(mark, size, REST); return p.spikes.length ? p : null; }, [mark, size]);

  function draw(fine = false) {
    const r = run.current;
    if (!r.pool || !r.w) return;
    const t = TIERS[r.tier], view = viewOf(r.pool, r.w, r.h, 0, FOOT), at = (p: Painter, scale: number) => { p.size(Math.round(r.w * scale), Math.round(r.h * scale)); p.pour(level, r.pool!); };
    r.pool.mesh(!r.stage ? TIERS[2].grid : fine ? REST : t.grid);
    const level = r.pool.surface();
    if (r.stage) { at(r.stage, fine ? Math.min(t.dpr, Math.max(1, devicePixelRatio || 1)) : t.sharp); r.stage.draw(view, fine ? t.samples : 1); }
    // The sketch is worked out on the processor: as many pixels as a slow one can fill in a frame.
    if (r.sketch && r.rough) { at(r.sketch, Math.min(1, Math.sqrt(2e5 / (r.w * r.h)))); r.sketch.draw(view); }
  }
  /** Runs while the liquid moves; the frame it comes to rest on is drawn finer. */
  function go() {
    const r = run.current;
    if (r.raf || r.stop || !r.pool) return;
    r.last = performance.now(); r.late = 1;
    const tick = () => {
      const now = performance.now(), gap = now - r.last;
      r.last = now; r.late = Math.min(4, r.late + (gap * HZ) / 1000);
      // Under 35 frames a second for a few frames: draw it lighter from here on.
      if (r.stage && !r.rough && gap > 28 && gap < 400) { if (++r.slow > 9 && r.tier < TIERS.length - 1) { r.tier++; r.slow = 0; } } else r.slow = Math.max(0, r.slow - 0.3);
      for (; r.late >= 1; r.late--) r.pool!.step({ on: r.on ? 1 : 0, strength: r.strength, hand: r.hand });
      const rest = r.pool!.calm; draw(rest);
      r.raf = rest ? 0 : requestAnimationFrame(tick);
    };
    r.raf = requestAnimationFrame(tick);
  }
  /** Straight to where the liquid ends up, for people who asked for less motion. */
  function settle() { const r = run.current; for (let i = 0; i < 600 && (i < 5 || !r.pool?.calm); i++) r.pool?.step({ on: r.on ? 1 : 0, strength: r.strength, hand: null }); draw(true); }
  const move = () => (calmly() ? settle() : go());
  function turn(to: boolean) { run.current.on = to; setOn(to); move(); }

  /** Colors and all, on whatever draws at the moment. */
  const dress = () => { const r = run.current; for (const p of [r.sketch, r.stage]) p?.look({ ...look, liquid }); };
  const dressed = useRef(dress); dressed.current = dress;
  useEffect(() => {
    const r = run.current, h = host.current;
    if (!h || !plain.current) return;
    r.stop = false; r.tier = Math.max(r.tier, matchMedia("(pointer: coarse)").matches ? 1 : 0); r.sketch = openSketch(plain.current);
    const read = () => { if (h.clientWidth && h.clientHeight) { r.w = h.clientWidth; r.h = h.clientHeight; if (!r.raf) draw(true); } }, watch = new ResizeObserver(read);
    watch.observe(h); read(); setStaged("yes");
    return () => { r.stop = true; cancelAnimationFrame(r.raf); r.raf = 0; watch.disconnect(); r.sketch = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Building the real one keeps the graphics card busy, and reading a logo waits for the card (a stop of a second when both run), so the logo goes first.
  const begun = !!logo;
  useEffect(() => {
    if (!begun) return;
    let gone = false, off = 0;
    const r = run.current, el = canvas.current;
    // A phone may take the graphics away from a tab in the background: start on a fresh canvas, a few times at most.
    const lost = () => { if (gone) return; if (again < 3) setAgain(again + 1); else setStaged("no3d"); };
    el?.addEventListener("webglcontextlost", lost);
    if (again && !r.raf) draw(true);
    void import("./stage").then(({ openStage }) => (gone || !el ? null : openStage(el))).then((stage) => {
      if (!stage) return;
      if (gone) return stage.close();
      r.stage = stage; dressed.current(); if (!r.raf) draw(true);
      // It fades in over the sketch, which moves along until it is gone.
      setReal(true); off = window.setTimeout(() => { r.rough = false; }, 600);
    }).catch(() => { if (!gone && !el?.getContext("webgl2")?.isContextLost()) setStaged("no3d"); });
    return () => { gone = true; clearTimeout(off); el?.removeEventListener("webglcontextlost", lost); r.stage?.close(); r.stage = null; r.rough = true; setReal(false); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [again, begun]);
  useEffect(() => {
    if (staged !== "yes" || !pool) return;
    const r = run.current; r.pool = pool; dress(); r.on = false; setOn(false);
    if (calmly()) { r.on = true; setOn(true); settle(); return; }
    draw(true);
    // The magnet comes on by itself once, so it is clear what the button does.
    const wait = setTimeout(() => turn(true), 700);
    return () => clearTimeout(wait);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staged, pool]);
  useEffect(() => { const r = run.current; if (staged !== "yes" || !r.pool) return; dress(); if (!r.raf) draw(true); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [look]);
  useEffect(() => { run.current.strength = strength; if (run.current.pool && run.current.on) move(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [strength]);

  function point(e: React.PointerEvent) {
    const r = run.current, box = canvas.current?.getBoundingClientRect();
    if (!r.pool || !box || calmly()) return;
    const at = pick(viewOf(r.pool, r.w, r.h, 0, FOOT), box.width / box.height, (e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height);
    r.hand = { ...at, pull: 1 }; go();
  }
  const leave = () => { run.current.hand = null; go(); };
  function nudge(e: React.KeyboardEvent) {
    const d = { ArrowLeft: [-0.06, 0], ArrowRight: [0.06, 0], ArrowUp: [0, -0.06], ArrowDown: [0, 0.06] }[e.key];
    if (!d || calmly()) return;
    e.preventDefault(); const r = run.current, h = r.hand ?? { x: 0, y: 0, pull: 1 }, keep = (v: number) => Math.max(-0.65, Math.min(0.65, v));
    r.hand = { x: keep(h.x + d[0]), y: keep(h.y + d[1]), pull: 1 }; go();
  }

  const name = of.source?.name ?? "Logo", file = `${slug(name)}-magnetic-liquid`, shared = of.share(), link = shared && typeof location !== "undefined" ? ferroLink(location.origin, shared, { size, liquid, strength }) : "";
  async function save(kind: "video" | "png") {
    if (!mark || !pool || busy !== null) return;
    const out = document.createElement("canvas"); let own: Stage | null = null;
    const tell = (done: number) => setBusy({ kind, done }); tell(0);
    try {
      const [{ openStage }, video] = await Promise.all([import("./stage"), import("../video")]);
      if (kind === "video" && !video.canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      own = await openStage(out); own.size(1920, 1080); own.look({ ...look, liquid });
      const s = own, p = poolOf(mark, size, kind === "video" || run.current.tier > 1 ? 640 : FINE), shot = (t: number, n: number, near: number) => { const v = viewOf(p, 1920, 1080, 0.1 - 0.02 * t); s.pour(p.surface(), p); s.draw({ ...v, dist: v.dist! * (1 - 0.17 * near), lamps: 0.5 * Math.sin(t * 0.7) - 0.1 }, n); };
      if (kind === "video") {
        const got = await video.encode(out, CLIP, (t) => { for (let i = 0; i < HZ / FPS; i++) p.step({ ...clip(t), strength }); /* Closer while the logo stands, back for the flat pool. */ shot(t, 3, io((t - 1.2) / 1.6) - io((t - 6.6) / 1.2)); }, tell, null, FPS, 16_000_000);
        await deliver(got.blob, `${file}.${got.ext}`);
      } else {
        const r = run.current, was = pool.hand;
        // The picture is the liquid as it stands now, on a finer grid.
        for (let i = 0; i < 420; i++) p.step({ on: r.on ? 1 : 0, strength, hand: was.pull > 0.3 ? was : null });
        shot(0, 12, r.on ? 1 : 0);
        const blob = await new Promise<Blob>((ok, no) => out.toBlob((x) => (x ? ok(x) : no(new Error("The browser could not make the picture."))), "image/png"));
        await deliver(blob, `${file}.png`);
      }
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
    finally { own?.close(true); setBusy(null); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "It opens this logo in the same liquid." }); }
    catch { toast.error("The browser did not allow copying."); }
  }

  if (of.broken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or pour your own logo.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/ferro">Pour yours</a></Button>
      </main>
    );
  }
  const empty = !!logo && !pool, locked = busy !== null, ready = !!pool && staged === "yes";
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
      <section ref={host} aria-label="Preview" className="relative h-[min(27rem,75svh)] overflow-hidden select-none sm:h-[min(38rem,80svh)] lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]" style={{ background: look.tray }}>
        <canvas key={again} ref={canvas} tabIndex={ready ? 0 : -1} role="application" aria-label={`The ${name} logo in magnetic liquid. The arrow keys move a hand magnet over it.`}
          data-real={real || undefined} className={cn("peer absolute inset-0 size-full touch-none cursor-crosshair outline-none", !ready && "invisible")}
          onPointerMove={point} onPointerDown={point} onPointerLeave={leave} onPointerCancel={leave} onPointerUp={(e) => { if (e.pointerType !== "mouse") leave(); }} onKeyDown={nudge} onBlur={leave} />
        <canvas ref={plain} aria-hidden className={cn("pointer-events-none absolute inset-0 size-full scale-[1.006] blur-[1px]", !ready && "invisible", real && "opacity-0 transition-opacity duration-500 motion-reduce:transition-none")} />
        <span aria-hidden className="pointer-events-none absolute inset-0 peer-focus-visible:ring-4 peer-focus-visible:ring-white peer-focus-visible:ring-inset" />
        {(staged === "no3d" || empty) && (
          <p className="absolute top-1/2 left-1/2 w-max max-w-[min(26rem,calc(100%-2rem))] -translate-1/2 rounded-3xl bg-neutral-950 px-6 py-5 text-center text-white" role="status">
            {staged === "no3d" ? "This browser cannot show the liquid (it needs WebGL 2). Try a recent Chrome, Edge, Firefox or Safari." : "This logo has no clear shape for the magnet. Pick another kit, or upload a logo with a see-through background."}
          </p>
        )}
        {ready && (
          <button type="button" aria-pressed={on} onClick={() => turn(!on)}
            className="absolute bottom-5 left-1/2 flex h-16 -translate-x-1/2 items-center gap-3 rounded-full bg-neutral-950 px-8 font-heading text-xl font-extrabold tracking-[-0.02em] whitespace-nowrap text-white outline-none transition-transform focus-visible:ring-4 focus-visible:ring-white motion-safe:active:scale-95">
            <LuMagnet className={cn("size-6 transition-colors", on ? "text-orange-400" : "text-white/60")} aria-hidden />Turn the magnet {on ? "off" : "on"}
          </button>
        )}
      </section>

      <div className="space-y-6 px-5 py-8 lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Your logo,<br />in magnetic liquid</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">A flat pool, until the magnet under it comes on. Then it climbs into your logo in spikes. Move over it and they follow your hand.</p>
        </div>
        <LogoPicker of={of} />
        <Pills label="Liquid" value={liquid} options={[["black", "Black"], ["chrome", "Chrome"], ["brand", "Brand color"]] as const} onChange={setLiquid} disabled={locked} />
        <Pills label="Spikes" value={size} options={[["fine", "Fine"], ["medium", "Medium"], ["bold", "Bold"]] as const} onChange={setSize} disabled={locked} />
        <div className="space-y-1">
          <div className="flex items-baseline justify-between text-sm"><label htmlFor="ferro-pull" className="font-medium">Strength</label><span className="text-muted-foreground tabular-nums">{Math.round(strength * 100)}%</span></div>
          <input id="ferro-pull" type="range" min={60} max={140} step={5} value={Math.round(strength * 100)} disabled={locked} onChange={(e) => setStrength(+e.target.value / 100)} className="h-11 w-full accent-orange-500" />
        </div>

        <div className="space-y-3 border-t border-white/10 pt-6">
          <Button className="h-12 w-full rounded-full text-base" disabled={!ready || locked} onClick={() => void save("video")}>{busy?.kind === "video" ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuDownload aria-hidden />}{busy?.kind === "video" ? `Making the video, ${Math.round(busy.done * 100)}%` : "Save the video"}</Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!ready || locked} onClick={() => void save("png")}>{busy?.kind === "png" ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuImage aria-hidden />}Picture</Button>
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the link"}</Button>
          </div>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The video is 1920 × 1080 and {CLIP} seconds long: flat, magnet on, a hand magnet passing by, magnet off. The picture shows the liquid as it stands now. All of it is made in this browser and nothing is uploaded.</p>
        </div>
      </div>
      <p className="sr-only" role="status">{ready ? (on ? "The magnet is on. The liquid stands in the logo." : "The magnet is off.") : ""}</p>
    </main>
  );
}
