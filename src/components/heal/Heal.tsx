"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuDownload, LuLink, LuLoaderCircle, LuRotateCcw, LuScissors } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { BRUSHES, colorsOf, healLink, paceOf, planOf, readHealLink, SPEEDS, type Brush, type Speed } from "@/lib/heal";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { LogoPicker, Pills, useKitLogo } from "../kit-logo";
import { dishOf, ROOM, type Dish } from "./dish";
import { sketch } from "./sketch";
import type { Stage } from "./stage";

const FPS = 30, CLIP = 9, HEAD = 46, FOOT = 142;
const calmly = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
type Point = { x: number; y: number; t: number };

/** /heal: a logo of cells that only know their neighbors. Cut it and it closes; cut it in two and there are two. */
export default function Heal() {
  const of = useKitLogo(() => readHealLink(location.search, location.hash)), { logo } = of, mark = logo?.mark ?? null;
  const [brush, setBrush] = useState<Brush>("thin");
  const [speed, setSpeed] = useState<Speed>("normal");
  const [real, setReal] = useState(false);
  const [no3d, setNo3d] = useState(false);
  const [again, setAgain] = useState(0);
  const [seen, setSeen] = useState({ count: 1, cells: 0, busy: false });
  /** Nobody has cut anything by hand yet. */
  const [fresh, setFresh] = useState(true);
  const [busy, setBusy] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const host = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null), plain = useRef<HTMLCanvasElement>(null), trail = useRef<SVGPathElement>(null), ring = useRef<HTMLSpanElement>(null);
  const run = useRef({ stage: null as Stage | null, dish: null as Dish | null, w: 0, h: 0, raf: 0, last: 0, told: 0, sharp: 2, slow: 0, down: null as number | null, path: [] as Point[], pace: 24, brush: "thin" as Brush, speed: "normal" as Speed, auto: 0 });

  useEffect(() => { const l = readHealLink(location.search, location.hash); setBrush(l.brush); setSpeed(l.speed); }, []);
  // Another link pasted into this tab may change only the part after the #, which does not load the page by itself.
  useEffect(() => { const reload = () => location.reload(); addEventListener("hashchange", reload); return () => removeEventListener("hashchange", reload); }, []);
  const plan = useMemo(() => (mark ? planOf(mark) : null), [mark]);
  const look = useMemo(() => colorsOf(plan?.colors ?? logo?.colors ?? [], logo?.colors ?? []), [plan, logo]);
  run.current.brush = brush; run.current.speed = speed;

  function tell(force = false) {
    const r = run.current, now = performance.now();
    if (!r.dish || (!force && now - r.told < 160)) return;
    r.told = now; const next = { count: r.dish.count, cells: r.dish.cells, busy: r.dish.moving };
    setSeen((old) => (old.count === next.count && old.cells === next.cells && old.busy === next.busy ? old : next));
  }
  function draw() {
    const r = run.current;
    if (!r.stage || !r.dish || !r.w) return;
    r.stage.size(r.w, r.h, Math.min(r.sharp, Math.max(1, devicePixelRatio || 1)));
    r.stage.draw(r.dish.actors(), r.dish.now);
  }
  /** The bright line a cut leaves for a moment, thick at the blade. */
  function streak() {
    const r = run.current, now = performance.now();
    r.path = r.path.filter((p) => now - p.t < 170);
    const wide = Math.max(3, BRUSHES[r.brush] * 0.55), wedge = (pts: readonly (readonly [number, number])[], w: number) => {
      if (pts.length < 2) return "";
      const side = (s: number) => pts.map(([x, y], i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, k = (s * w * i) / (pts.length - 1); return `${(x - ((b[1] - a[1]) / l) * k).toFixed(1)} ${(y + ((b[0] - a[0]) / l) * k).toFixed(1)}`; });
      return `M${[...side(1), ...side(-1).reverse()].join("L")}Z`;
    };
    trail.current?.setAttribute("d", wedge(r.path.map((p) => [p.x, p.y] as const), wide) + (r.dish?.blades() ?? []).map((b) => wedge(b, 5)).join(""));
  }
  function go() {
    const r = run.current;
    if (r.raf || !r.dish || !r.stage) return;
    r.last = performance.now();
    const tick = () => {
      const now = performance.now(), gap = now - r.last; r.last = now;
      // Under 45 frames a second for a while: draw fewer pixels from here on.
      if (gap > 22 && gap < 300) { if (++r.slow > 14 && r.sharp > 1) { r.sharp = r.sharp > 1.5 ? 1.5 : 1; r.slow = 0; } } else r.slow = Math.max(0, r.slow - 0.4);
      r.dish!.tick(Math.min(gap, 50) / 1000, r.pace * SPEEDS[r.speed], r.down !== null);
      draw(); streak(); tell();
      if (r.dish!.moving || r.down !== null || r.path.length) r.raf = requestAnimationFrame(tick); else { r.raf = 0; tell(true); }
    };
    r.raf = requestAnimationFrame(tick);
  }
  /** For people who asked for less motion, the end of it. */
  function move() { const r = run.current; if (!r.dish) return; if (calmly()) { r.dish.settle(); draw(); tell(true); } else go(); }

  const begun = !!logo;
  useEffect(() => {
    if (!begun) return;
    let gone = false; const r = run.current, el = canvas.current;
    // A phone may take the graphics away from a tab in the background: start on a fresh canvas, a few times at most.
    const lost = () => { if (gone) return; if (again < 3) setAgain(again + 1); else setNo3d(true); };
    el?.addEventListener("webglcontextlost", lost);
    // The logo is still being packed for the link, which waits for the graphics card too: both at once would stop the page.
    const wait = new Promise((ok) => setTimeout(ok, 250));
    void Promise.all([import("./stage"), wait]).then(([{ openStage }]) => (gone || !el ? null : openStage(el))).then((stage) => { if (!stage) return; if (gone) return stage.close(); r.stage = stage; setReal(true); })
      .catch(() => { if (!gone && !el?.getContext("webgl2")?.isContextLost()) setNo3d(true); });
    return () => { gone = true; el?.removeEventListener("webglcontextlost", lost); cancelAnimationFrame(r.raf); r.raf = 0; r.stage?.close(); r.stage = null; setReal(false); };
  }, [again, begun]);

  // A new logo: a whole one on the stage, drawn at once, cut once by itself as soon as the real tiles are up.
  useEffect(() => {
    const r = run.current, h = host.current;
    clearTimeout(r.auto); cancelAnimationFrame(r.raf); r.raf = 0; r.path = []; r.down = null;
    if (!plan || !h) { r.dish = null; return; }
    const read = () => {
      const w = h.clientWidth, tall = h.clientHeight; if (!w || !tall || (w === r.w && tall === r.h && r.dish)) return;
      r.w = w; r.h = tall; if (r.dish) r.dish.fit(w, tall); else r.dish = dishOf(plan, w, tall, FOOT, HEAD);
      if (r.stage) draw(); else if (plain.current) sketch(plain.current, plan, look, r.dish, w, tall);
    };
    r.dish = null; r.w = 0; r.pace = paceOf(plan); read(); tell(true);
    const watch = new ResizeObserver(read); watch.observe(h);
    return () => watch.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, look]);
  useEffect(() => {
    const r = run.current; if (!real || !r.stage || !plan || !r.dish) return;
    r.stage.plan(plan); r.stage.look(look); draw();
    if (calmly()) return;
    r.auto = window.setTimeout(() => { r.dish?.slash(); go(); }, 1100);
    return () => clearTimeout(r.auto);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [real, plan, look]);

  function point(e: React.PointerEvent): Point { const b = canvas.current!.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top, t: performance.now() }; }
  function swipe(e: React.PointerEvent) {
    const r = run.current, p = point(e);
    if (ring.current) ring.current.style.transform = `translate(${p.x}px, ${p.y}px)`;
    if (r.down !== e.pointerId || !r.dish) return;
    const from = r.path.at(-1) ?? p;
    if (r.dish.brush(from.x, from.y, p.x, p.y, BRUSHES[r.brush]) && fresh) setFresh(false);
    r.path.push(p); go();
  }
  function press(e: React.PointerEvent) {
    const r = run.current; if (!ready || busy !== null || r.down !== null || (e.pointerType === "mouse" && e.button)) return;
    clearTimeout(r.auto); try { canvas.current!.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
    r.down = e.pointerId; r.path = [point(e)]; swipe(e);
  }
  function lift(e: React.PointerEvent) { const r = run.current; if (r.down !== e.pointerId) return; r.down = null; r.dish?.part(); tell(true); move(); }
  function split() { const r = run.current; if (!r.dish) return; clearTimeout(r.auto); setFresh(false); r.dish.slash(); move(); }
  function reset() { const r = run.current; if (!r.dish) return; clearTimeout(r.auto); r.down = null; r.path = []; r.dish.restart(); draw(); streak(); tell(true); }

  const name = of.source?.name ?? "Logo", shared = of.share(), link = shared && typeof location !== "undefined" ? healLink(location.origin, shared, { brush, speed }) : "";
  async function save() {
    if (!plan || busy !== null) return;
    const out = document.createElement("canvas"); let own: Stage | null = null; setBusy(0);
    try {
      const [{ openStage }, video] = await Promise.all([import("./stage"), import("../video")]);
      if (!video.canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      own = await openStage(out); own.size(1920, 1080, 1); own.plan(plan); own.look(look);
      const s = own, d = dishOf(plan, 1920, 1080), pace = run.current.pace * 1.15; let twice = 0;
      const got = await video.encode(out, CLIP, (t) => { if (t >= 0.9 && !twice) { d.slash(); twice = 1; } if (t >= 4.6 && twice === 1) { d.slash(true); twice = 2; } s.draw(d.actors(), d.now, 0.5 * Math.sin(t * 0.6)); d.tick(1 / FPS, pace, false); }, setBusy, null, FPS, 18_000_000);
      await deliver(got.blob, `${slug(name)}-heals.${got.ext}`);
    } catch (e) { toast.error((e as Error).message || "The video could not be made."); }
    finally { own?.close(true); setBusy(null); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "It opens this logo, ready to be cut." }); }
    catch { toast.error("The browser did not allow copying."); }
  }

  if (of.broken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or cut your own logo.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/heal">Cut yours</a></Button>
      </main>
    );
  }
  const empty = !!logo && !plan, ready = !!plan && real, none = ready && (seen.count === 0 || seen.cells === 0), full = seen.count >= ROOM;
  const word = none ? "Nothing left" : `${seen.count} ${seen.count === 1 ? "logo" : "logos"}, ${seen.cells.toLocaleString("en-US")} cells`;
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
      <section ref={host} aria-label="Preview" className="group relative h-[min(30rem,76svh)] overflow-hidden select-none sm:h-[min(40rem,80svh)] lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]" style={{ background: look.ground }}>
        <canvas ref={plain} aria-hidden className={cn("pointer-events-none absolute inset-0 size-full", (!plan || real) && "invisible")} />
        <canvas key={again} ref={canvas} tabIndex={ready ? 0 : -1} role="application" aria-label={`The ${name} logo, made of cells. Swipe to cut it. Press Enter to break it in two, R to start again.`}
          data-real={real || undefined} className={cn("peer absolute inset-0 size-full touch-none cursor-crosshair outline-none", !ready && "invisible")}
          onPointerDown={press} onPointerMove={swipe} onPointerUp={lift} onPointerCancel={lift}
          onKeyDown={(e) => { if (busy !== null || e.repeat || e.ctrlKey || e.metaKey) return; if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (!full) split(); } else if (e.key.toLowerCase() === "r") reset(); }} />
        <svg aria-hidden className="pointer-events-none absolute inset-0 size-full"><path ref={trail} fill="#fff" /></svg>
        <span aria-hidden className="pointer-events-none absolute inset-0 peer-focus-visible:shadow-[inset_0_0_0_3px_#fff,inset_0_0_0_6px_#0a0a0a]" />
        <span ref={ring} aria-hidden className={cn("pointer-events-none absolute top-0 left-0 hidden", ready && "opacity-0 transition-opacity group-hover:opacity-100 pointer-fine:block")}>
          <span className="absolute -translate-1/2 rounded-full border-2 border-white shadow-[0_0_0_1.5px_rgba(0,0,0,.6)]" style={{ width: BRUSHES[brush] * 2, height: BRUSHES[brush] * 2 }} />
        </span>
        {(no3d || empty || none) && (
          <p className="absolute top-1/2 left-1/2 w-max max-w-[min(26rem,calc(100%-2rem))] -translate-1/2 rounded-3xl bg-neutral-950 px-6 py-5 text-center text-white" role="status">
            {no3d ? "This browser cannot show the cells (it needs WebGL 2). Try a recent Chrome, Edge, Firefox or Safari." : empty ? "This logo has no clear shape to build from. Pick another kit, or upload a logo with a see-through background." : "No cell is left, so nothing can grow back. One would have been enough."}
          </p>
        )}
        {ready && (
          <>
            <p className="pointer-events-none absolute top-4 left-4 rounded-full bg-neutral-950 px-4 py-2 text-sm font-medium text-white tabular-nums">{word}</p>
            <button type="button" onClick={reset} className="absolute top-3 right-4 flex h-11 items-center gap-2 rounded-full bg-neutral-950 px-4 text-sm font-medium text-white outline-none focus-visible:shadow-[0_0_0_3px_#fff,0_0_0_6px_#0a0a0a]"><LuRotateCcw className="size-4" aria-hidden />Reset</button>
            <div className="pointer-events-none absolute inset-x-0 bottom-5 flex flex-col items-center gap-3">
              {fresh && <p className="rounded-full bg-white px-4 py-2 text-[15px] font-semibold text-neutral-950 shadow-[0_2px_0_rgba(0,0,0,.35)]">Swipe across the logo to cut it</p>}
              <button type="button" disabled={full || none} onClick={split}
                className="pointer-events-auto flex h-14 items-center gap-3 rounded-full bg-neutral-950 px-7 font-heading text-lg font-extrabold tracking-[-0.02em] whitespace-nowrap text-white outline-none transition-transform focus-visible:shadow-[0_0_0_3px_#fff,0_0_0_6px_#0a0a0a] disabled:text-white/60 motion-safe:active:scale-95">
                <LuScissors className="size-5" aria-hidden />{full ? "Eight is all that fits" : "Break in two"}
              </button>
            </div>
          </>
        )}
      </section>

      <div className="space-y-6 px-5 py-8 lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Cut it in half.<br />Get two.</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Your logo, made of small cells with none in charge. Every cell carries the whole plan of the logo, but it only sees the six cells beside it. From those it works out which cell is missing next to it, and grows it.</p>
        </div>
        <LogoPicker of={of} />
        <Pills label="Brush" value={brush} options={[["thin", "Thin"], ["medium", "Medium"], ["wide", "Wide"]] as const} onChange={setBrush} />
        <Pills label="Growth" value={speed} options={[["slow", "Slow"], ["normal", "Normal"], ["fast", "Fast"]] as const} onChange={setSpeed} />

        <div className="space-y-3 border-t border-white/10 pt-6">
          <Button className="h-12 w-full rounded-full text-base" disabled={!ready || busy !== null} onClick={() => void save()}>{busy !== null ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuDownload aria-hidden />}{busy !== null ? `Making the video, ${Math.round(busy * 100)}%` : "Save the video"}</Button>
          <Button variant="secondary" className="h-12 w-full rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the link"}</Button>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The video is 1920 × 1080 and {CLIP} seconds long: one logo, cut into two, cut into four. One cell is enough to grow a logo back. While others are around, pieces under twelve cells fall off, and the stage holds eight logos.{plan && plan.joins > 0 ? " The loose parts of this logo are held together by a few pale cells, because cells can only talk to the ones they touch." : ""} It all runs in this browser and nothing is uploaded.</p>
        </div>
      </div>
      <p className="sr-only" role="status">{ready && !seen.busy ? word : ""}</p>
    </main>
  );
}
