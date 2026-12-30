"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuDownload, LuImage, LuLink, LuLoaderCircle, LuPrinter, LuScissors } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { contrast, hexToRgb, hsl } from "@/lib/color";
import { CUPS_MM, Latte as Cup, latteLink, PAPERS, readLatteLink, stencilPdf, stencilSvg, type CupMm, type Drink, type Paper, type Shape, type Sheet } from "@/lib/latte";
import type { Mark } from "@/lib/logo-mark";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { LogoPicker, Pills, useKitLogo } from "../kit-logo";
import type { LatteAnswer } from "./latte.worker";
import { LIQUID, type Stage, type View } from "./stage";

/** Steps a second, the steps of one pour, and the seconds of the saved video. */
const RATE = 60, POUR = 170, CLIP = 8;
/** The cup's flow grid, finest first: a computer that can't keep up moves down one, in the middle of the pour if need be. */
const GRIDS = [128, 96, 72, 56];
/** The longest way a finger drags the milk in one step, and an arrow key. */
const FAST = 0.16, SLOW = 0.05;
const DRINKS: Record<Drink, { dark: string; crema: string }> = { coffee: { dark: "#451A09", crema: "#C26E28" }, matcha: { dark: "#5F8F1E", crema: "#A9CC4C" }, cocoa: { dark: "#6B2417", crema: "#BF6247" } };
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const legible = (on: string) => (contrast(on, "#FFF4E2") > contrast(on, "#231008") ? "#FFF4E2" : "#231008");
const vivid = (c: string) => hsl(hexToRgb(c))[1];

/** Cup colors a kit offers: its own that stand off from the drink, and one plain white cup. */
const cupsOf = (colors: string[]) => [...new Set([...colors.filter((c) => contrast(c, "#451A09") > 1.35).sort((a, b) => vivid(b) - vivid(a)), "#FFF4E2"])].slice(0, 5);
/** The two halves of the table: the kit's color that differs most from the cup, and a pale one beside it. */
function clothOf(colors: string[], cup: string): [string, string] {
  const far = (c: string) => { const a = hexToRgb(c), b = hexToRgb(cup); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) + 90 * vivid(c); };
  const one = [...colors.filter((c) => far(c) > 90), "#F4B63C"].sort((a, b) => far(b) - far(a))[0], pale = contrast(one, "#F7E3C6") > 1.4 && contrast(cup, "#F7E3C6") > 1.15 ? "#F7E3C6" : "#2F4A5C";
  return [one, pale];
}
function paintTable(stage: Stage, [a, b]: [string, string]) {
  const c = document.createElement("canvas"), x = c.getContext("2d")!;
  c.width = 2000; c.height = 1600; x.fillStyle = a; x.fillRect(0, 0, 2000, 1600); x.fillStyle = b; x.beginPath(); x.moveTo(860, 1600); x.lineTo(1240, 0); x.lineTo(2000, 0); x.lineTo(2000, 1600); x.fill();
  stage.table(c, 10, 8);
}
const HIGH = 8;
/** Straight down on the cup, near enough to fill the picture and far enough to keep its handle. */
const viewOf = (w: number, h: number): View => ({ eye: [0.12, HIGH, 0], look: [0.12, 0, 0], zoom: Math.max(0.36, (0.345 * h) / w), window: [-0.075, 1, -0.062], pane: 0.03 });
/** The finger's way in the saved film: once round and through the middle. */
const hand = (t: number) => { const a = t * 7.4 - 0.6, r = 0.62 - 0.5 * t; return [Math.cos(a) * r, Math.sin(a) * r * 0.92] as const; };

/** /latte: the logo poured in milk. Drag to stir it, pour it again, and take the cocoa stencil to a real cup. */
export default function Latte() {
  const of = useKitLogo(() => readLatteLink(location.search, location.hash)), { logo } = of, mark = logo?.mark ?? null;
  const [drink, setDrink] = useState<Drink>("coffee");
  const [picked, setPicked] = useState<string | null>(null);
  const [mm, setMm] = useState<CupMm>(80);
  const [paper, setPaper] = useState<Paper>("letter");
  const [sheet, setSheet] = useState<{ of: Shape; mm: CupMm; s: Sheet } | null>(null);
  const [milk, setMilk] = useState<{ of: Mark; shape: Shape } | null>(null);
  const [staged, setStaged] = useState<"no" | "yes" | "no3d">("no");
  const [state, setState] = useState<"pouring" | "settled" | "stirred">("pouring");
  const [busy, setBusy] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), disc = useRef<HTMLDivElement>(null), spoon = useRef<HTMLSpanElement>(null);
  const run = useRef({ stage: null as Stage | null, cup: null as Cup | null, raf: 0, last: 0, late: 0, clock: 0, scale: 1, grid: 0, cost: 0, whole: true, stop: false, hand: { x: 0, y: 0 }, goal: { x: 0, y: 0 }, pace: FAST, down: false });

  useEffect(() => { const l = readLatteLink(location.search, location.hash); if (l.drink) setDrink(l.drink); if (l.cup) setPicked(l.cup); if (l.mm) setMm(l.mm); if (!/^(en-US|en-CA|en$|es-MX|fil)/.test(navigator.language)) setPaper("a4"); }, []);
  // Another link pasted into this tab may change only the part after the #, which does not load the page by itself.
  useEffect(() => { const again = () => location.reload(); addEventListener("hashchange", again); return () => removeEventListener("hashchange", again); }, []);
  const engine = useRef<((q: { mark: Mark } | { mm: CupMm }) => Promise<LatteAnswer>) | null>(null);
  useEffect(() => {
    const worker = new Worker(new URL("./latte.worker.ts", import.meta.url), { type: "module" }), waiting = new Map<number, (a: LatteAnswer) => void>();
    let n = 0;
    worker.onmessage = ({ data }: MessageEvent<LatteAnswer>) => { waiting.get(data.id)?.(data); waiting.delete(data.id); };
    worker.onerror = () => setFailed(true);
    engine.current = (q) => new Promise((ok, no) => { waiting.set(++n, (a) => (a.error ? no(new Error(a.error)) : ok(a))); worker.postMessage({ ...q, id: n }); });
    return () => { worker.terminate(); engine.current = null; };
  }, []);
  useEffect(() => {
    if (!mark) return;
    let gone = false;
    engine.current?.({ mark }).then(({ shape }) => { if (!gone && shape) setMilk({ of: mark, shape }); }, () => { if (!gone) setFailed(true); });
    return () => { gone = true; };
  }, [mark]);
  const ripe = milk && milk.of === mark ? milk.shape : null, thin = !!ripe && (ripe.cover <= 0.004 || ripe.lost >= 0.6), shape = thin ? null : ripe;
  const cups = useMemo(() => cupsOf(logo?.colors ?? []), [logo]), glaze = picked ?? cups[0], cloth = useMemo(() => clothOf(logo?.colors ?? [], glaze), [logo, glaze]);
  const dress = (s: Stage) => { s.cups([{ glaze, ...DRINKS[drink], spin: -0.5 }]); paintTable(s, cloth); };

  /** Draws the whole picture, or only what the milk can have changed: its liquid, and where the jug's stream and its shadow fall. */
  const draw = (samples: number, part?: "liquid" | "stream") => {
    const r = run.current, h = host.current;
    if (!r.stage || !r.cup || !h?.clientHeight) return;
    const w = canvas.current!.width, t = canvas.current!.height, v = viewOf(h.clientWidth, h.clientHeight), unit = t / (v.zoom * (HIGH - LIQUID.y)), R = LIQUID.r * 1.04 * unit, x = w / 2 - v.eye[0] * unit;
    r.stage.pour(0, r.cup); r.stage.view(v);
    r.stage.draw(samples, r.clock, !part || r.whole ? undefined : [Math.floor(x - R), Math.floor(t / 2 - R), part === "stream" ? w : Math.ceil(R * 2), part === "stream" ? t : Math.ceil(R * 2)]);
    r.whole = false;
  };
  const fit = (scale = 1) => {
    const r = run.current, h = host.current;
    if (!h?.clientWidth || !h.clientHeight) return;
    const most = Math.sqrt(1_500_000 / (h.clientWidth * h.clientHeight)), k = Math.min(devicePixelRatio || 1, 2, most) * scale, v = viewOf(h.clientWidth, h.clientHeight), unit = h.clientHeight / (v.zoom * (HIGH - LIQUID.y));
    r.stage?.size(Math.round(h.clientWidth * k), Math.round(h.clientHeight * k)); r.whole = true;
    // The part of the page that is stirred, right over the liquid: everywhere else a finger scrolls.
    if (disc.current) { disc.current.style.width = disc.current.style.height = `${2 * LIQUID.r * unit}px`; disc.current.style.left = `${h.clientWidth / 2 - v.eye[0] * unit}px`; }
  };
  /** Runs while the milk moves, then draws one clean picture and stops. */
  function go() {
    const r = run.current;
    if (r.raf || r.stop) return;
    r.last = performance.now(); r.late = 1;
    if (r.scale < 1) fit(r.scale);
    let seen = 0, frame = 16, busy = 0;
    const tick = () => {
      const now = performance.now(), gap = now - r.last;
      r.late = Math.min(3, r.late + (gap * RATE) / 1000); r.last = now;
      if (!r.cup || !r.stage) { r.raf = 0; return; }
      // As many steps as are due and fit in a frame, at least one.
      let done = 0;
      for (const most = Math.max(1, Math.floor(11 / (r.cost || 5))); done < most && r.late >= 1; done++, r.late--) {
        const { hand: a, goal: b } = r, dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
        if (len > 1e-4) { const k = Math.min(1, r.pace / len); r.hand = { x: a.x + dx * k, y: a.y + dy * k }; r.cup.stir(a.x, a.y, r.hand.x, r.hand.y, 0.14); }
        r.cup.step(); r.clock += 1 / RATE;
      }
      const worked = performance.now() - now, poured = r.cup.pouring || r.stage.ripples(0), left = Math.hypot(r.goal.x - r.hand.x, r.goal.y - r.hand.y) > 1e-4, moving = poured || !r.cup.still || left;
      // At rest it is drawn once at its full size, however few pixels it moved with.
      if (!moving && r.scale < 1) fit();
      draw(moving ? (poured ? 2 : 3) : r.scale < 1 ? 6 : 10, moving ? (poured ? "stream" : "liquid") : undefined);
      if (spoon.current) { spoon.current.style.left = `${50 + r.hand.x * 50}%`; spoon.current.style.top = `${50 + r.hand.y * 50}%`; }
      setState(r.cup.stirred ? "stirred" : r.cup.pouring ? "pouring" : "settled");
      // The first frames say nothing about the speed. Slow steps ask for a coarser grid, slow frames with quick steps for fewer pixels.
      if (done && ++seen > 2) {
        r.cost = r.cost ? r.cost * 0.75 + (worked / done) * 0.25 : worked / done; frame = frame * 0.85 + gap * 0.15; busy = busy * 0.85 + (performance.now() - now) * 0.15;
        if (seen > 7 && r.cost > 9 && r.grid < GRIDS.length - 1) { r.grid++; r.cup = r.cup.on(GRIDS[r.grid]); r.cost = 0; seen = 0; }
        else if (seen > 12 && frame > 24 && busy < frame / 2 && r.scale > 0.7) { r.scale *= 0.8; frame = 16; seen = 0; if (moving) fit(r.scale); }
      }
      r.raf = moving ? requestAnimationFrame(tick) : 0;
    };
    r.raf = requestAnimationFrame(tick);
  }
  function pour() { const r = run.current; if (!r.cup || !shape || busy !== null) return; r.goal = r.hand; if (calm()) { r.cup.fill(); r.whole = true; draw(10); setState("settled"); return; } r.cup.pour(POUR, shape); setState("pouring"); go(); }

  useEffect(() => {
    let gone = false, watch: ResizeObserver | null = null;
    const r = run.current;
    r.stop = false;
    void import("./stage").then(async ({ openStage }) => {
      if (gone || !canvas.current) return;
      const s = await openStage(canvas.current, { sheet: 1024, cups: 1, painted: false });
      if (gone || !host.current) return s.close();
      r.stage = s;
      watch = new ResizeObserver(() => { fit(r.raf ? r.scale : 1); if (!r.raf) draw(6); });
      watch.observe(host.current);
      fit();
      setStaged("yes");
    }).catch(() => { if (!gone) setStaged("no3d"); });
    return () => { gone = true; r.stop = true; cancelAnimationFrame(r.raf); r.raf = 0; watch?.disconnect(); r.stage?.close(); r.stage = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (staged !== "yes" || !shape) return; run.current.cup = new Cup(shape, GRIDS[run.current.grid]); pour(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [staged, shape]);
  useEffect(() => { const r = run.current; if (staged !== "yes" || !r.stage) return; dress(r.stage); r.whole = true; if (!r.raf) draw(6); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [staged, glaze, drink, cloth, shape]);

  const point = (e: React.PointerEvent) => { const b = disc.current!.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * 2 - 1, y = ((e.clientY - b.top) / b.height) * 2 - 1, k = Math.min(1, 0.95 / Math.max(1e-6, Math.hypot(x, y))); return { x: x * k, y: y * k }; };
  function keys(e: React.KeyboardEvent) {
    const r = run.current, d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pour(); return; }
    if (!d || busy !== null) return;
    e.preventDefault();
    const x = r.goal.x + d[0] * 0.3, y = r.goal.y + d[1] * 0.3, k = Math.min(1, 0.8 / Math.max(1e-6, Math.hypot(x, y)));
    r.goal = { x: x * k, y: y * k }; r.pace = SLOW; go();
  }

  useEffect(() => {
    if (!shape) return;
    let gone = false;
    engine.current?.({ mm }).then(({ stencil: s }) => { if (!gone && s) setSheet({ of: shape, mm, s }); }, () => { if (!gone) setFailed(true); });
    return () => { gone = true; };
  }, [shape, mm]);

  const name = of.source?.name ?? "Logo", file = `${slug(name)}-latte`, shared = of.share(), link = shared && typeof location !== "undefined" ? latteLink(location.origin, shared, { drink, cup: glaze, mm }) : "";
  const stencil = sheet && sheet.of === shape && sheet.mm === mm ? sheet.s : null;
  const print = (kind: "pdf" | "svg") => { if (stencil) void deliver(kind === "pdf" ? new Blob([stencilPdf(stencil, mm, name, paper) as BlobPart], { type: "application/pdf" }) : new Blob([stencilSvg(stencil, mm, name)], { type: "image/svg+xml" }), `${slug(name)}-cocoa-stencil-${mm}mm${kind === "pdf" ? `-${paper}` : ""}.${kind}`); };
  async function save(kind: "video" | "png") {
    const r = run.current;
    if (!r.cup || !shape || busy !== null) return;
    let own: Stage | null = null;
    setBusy(0);
    try {
      const [{ openStage }, video] = await Promise.all([import("./stage"), import("../video")]), out = document.createElement("canvas");
      if (kind === "video" && !video.canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      own = await openStage(out, { cups: 1, painted: false }); own.size(1920, 1080); dress(own);
      const s = own, view = { ...viewOf(1920, 1080), zoom: 0.4 };
      if (kind === "video") {
        // Poured, stirred, poured again: 30 pictures a second, two steps to each.
        const cup = new Cup(shape, 144), half = CLIP / 2; cup.pour(150);
        const got = await video.encode(out, CLIP, (t) => {
          for (let i = 0; i < 2; i++) { const u = (t + i / RATE - half) / 1.3; if (u >= 0 && u < 1) { const a = hand(u), b = hand(u + 1 / RATE / 1.3); cup.stir(a[0], a[1], b[0], b[1], 0.15); } cup.step(); }
          if (cup.stirred && t > half + 1.45) cup.pour(75);
          s.pour(0, cup); s.view(view); s.draw(4, t);
        }, setBusy, null, 30, 14_000_000);
        await deliver(got.blob, `${file}.${got.ext}`);
      } else {
        s.pour(0, r.cup); s.view(view); s.draw(16, r.clock);
        await deliver(await new Promise<Blob>((ok, no) => out.toBlob((b) => (b ? ok(b) : no(new Error("The browser could not make the picture."))), "image/png")), `${file}.png`);
      }
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
    finally { own?.close(); setBusy(null); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "It opens this cup and pours the logo." }); }
    catch { toast.error("The browser did not allow copying."); }
  }

  if (of.broken) return (
    <main className="mx-auto max-w-xl px-6 py-32">
      <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
      <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or pour your own logo.</p>
      <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/latte">Pour yours</a></Button>
    </main>
  );
  const empty = !!logo && (!mark || thin), locked = busy !== null, ready = !!shape && staged === "yes";
  return (
    <main>
      <section ref={host} aria-label="The cup" className="relative h-[31rem] overflow-hidden select-none sm:h-[calc(100svh-4rem)] sm:min-h-[36rem]" style={{ background: cloth[0] }}>
        <canvas ref={canvas} role="img" aria-label={`The ${name} logo poured in milk on ${drink}, seen from above`} className={cn("absolute inset-0 size-full", !ready && "invisible")} />
        <div ref={disc} role="application" tabIndex={ready ? 0 : -1} aria-label="Stir the milk: drag across the cup, or use the arrow keys. Enter pours the logo." className={cn("group absolute top-1/2 -translate-1/2 cursor-grab touch-none rounded-full outline-none focus-visible:ring-4 focus-visible:ring-white active:cursor-grabbing", !ready && "invisible")}
          onKeyDown={keys}
          onPointerDown={(e) => { if (locked || e.button) return; const r = run.current; r.hand = r.goal = point(e); r.pace = FAST; r.down = true; e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={(e) => { const r = run.current; if (!r.down) return; r.goal = point(e); go(); }}
          onPointerUp={() => { run.current.down = false; }} onPointerCancel={() => { run.current.down = false; }}>
          <span ref={spoon} aria-hidden className="pointer-events-none absolute top-1/2 left-1/2 hidden size-8 -translate-1/2 rounded-full border-4 border-white bg-neutral-950 group-focus-visible:block" />
        </div>
        {(staged === "no3d" || empty || failed || !ready) && (
          <p className="absolute top-1/2 left-1/2 w-max max-w-[min(26rem,calc(100%-2rem))] -translate-1/2 rounded-3xl bg-neutral-950 px-6 py-5 text-center text-white" role="status">
            {staged === "no3d" ? "This browser cannot show the cup (it needs WebGL 2). Try a recent Chrome, Edge, Firefox or Safari." : failed ? "Something went wrong while the milk was warming. Reload the page to try again." : empty ? "This logo is too fine for milk: its lines would run together. Pick another kit, or upload a simpler version of the logo." : <LuLoaderCircle className="size-7 motion-safe:animate-spin" aria-label="Warming the milk" />}
          </p>
        )}
        <h1 className="pointer-events-none absolute top-6 left-5 font-heading text-[2.6rem] leading-[0.92] font-extrabold tracking-[-0.035em] text-(--on-cup) sm:top-10 sm:left-10 sm:text-6xl sm:text-(--on-table) min-[1400px]:text-7xl" style={{ "--on-cup": legible(glaze), "--on-table": legible(cloth[0]) } as React.CSSProperties}>Latte<br />art</h1>
        {ready && <div className="absolute inset-x-0 bottom-6 flex flex-col items-center gap-3 px-4">
          <Button className="h-14 rounded-full bg-neutral-950 px-10 text-lg font-semibold text-white hover:bg-neutral-800 focus-visible:ring-4 focus-visible:ring-white" disabled={locked || state === "pouring"} onClick={pour}>{state === "pouring" ? "Pouring" : state === "stirred" ? "Pour it again" : "Pour it"}</Button>
          <p className="rounded-full bg-neutral-950 px-4 py-1.5 text-sm text-white">Drag across the cup to stir</p>
        </div>}
      </section>

      <div className="mx-auto grid max-w-6xl gap-x-14 gap-y-10 px-5 py-10 sm:px-8 lg:grid-cols-2 lg:py-14">
        <div className="space-y-6">
          <LogoPicker of={of} />
          <div className="[&_[role=radiogroup]]:h-13"><Pills label="Drink" value={drink} options={[["coffee", "Coffee"], ["matcha", "Matcha"], ["cocoa", "Cocoa"]] as const} onChange={setDrink} disabled={locked} /></div>
          <div className="space-y-2">
            <p className="text-sm font-medium" aria-hidden>Cup</p>
            <div role="radiogroup" aria-label="Cup color" className="flex flex-wrap gap-2">
              {[...new Set([...cups, glaze])].map((c) => <button key={c} type="button" role="radio" aria-checked={c === glaze} aria-label={`Cup color ${c}`} disabled={locked} onClick={() => setPicked(c)} className={cn("size-11 rounded-full border-2 border-white/25 outline-none focus-visible:ring-3 focus-visible:ring-ring/60", c === glaze && "ring-2 ring-foreground ring-offset-2 ring-offset-background")} style={{ background: c }} />)}
            </div>
          </div>
          {shape && (shape.lost > 0.02 || shape.wider) && <p className="text-[15px] leading-relaxed text-muted-foreground" role="status">{shape.lost > 0.02 ? "Some parts of this logo are too thin for milk, so they were left out." : "The thinnest lines are drawn a little wider, so the milk can run through them."}</p>}
          <div className="grid grid-cols-2 gap-2 pt-2">
            <Button className="h-12 rounded-full text-base" disabled={!ready || locked} onClick={() => void save("video")}>{locked ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuDownload aria-hidden />}{locked ? `${Math.round(busy! * 100)}%` : "Save the video"}</Button>
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!ready || locked} onClick={() => void save("png")}><LuImage aria-hidden />Picture</Button>
            <Button variant="secondary" className="col-span-2 h-12 rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the link"}</Button>
          </div>
        </div>

        <div className="rounded-[2rem] bg-[#FFF4E2] p-6 text-[#231008] sm:p-8">
          <h2 className="font-heading text-4xl leading-none font-extrabold tracking-[-0.03em]">Now make a real one</h2>
          <p className="mt-3 text-[15px] leading-relaxed">Print the stencil, cut out the black, lay it on the foam and shake cocoa over it.</p>
          <div className="mx-auto my-6 grid aspect-square w-full max-w-64 place-items-center">{stencil ? <svg viewBox={`${-stencil.r - 1} ${-stencil.r - 1} ${stencil.r * 2 + 2} ${stencil.r * 2 + 2}`} className="size-full" role="img" aria-label={`The ${name} stencil for a cup ${mm} millimeters across`}>
            <circle r={stencil.r} fill="#fff" stroke="#231008" strokeWidth="0.6" /><circle r={mm / 2} fill="none" stroke="#231008" strokeWidth="0.4" strokeDasharray="2 1.6" />
            <path d={stencil.loops.map((l) => `M${l.map((p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join("L")}Z`).join("")} fill="#231008" />
          </svg> : shape && <LuLoaderCircle className="size-7 motion-safe:animate-spin" aria-label="Working out the stencil" />}</div>
          <p className="text-sm font-medium" aria-hidden>Cup, inside width</p>
          <div role="radiogroup" aria-label="Cup, inside width" className="mt-2 grid grid-cols-3 gap-2">
            {CUPS_MM.map((m) => <button key={m} type="button" role="radio" aria-checked={m === mm} onClick={() => setMm(m)} className={cn("h-12 rounded-full border-2 border-[#231008] text-base font-semibold outline-none focus-visible:ring-4 focus-visible:ring-[#231008]/40", m === mm && "bg-[#231008] text-[#FFF4E2]")}>{m} mm</button>)}
          </div>
          <p className="mt-4 text-sm font-medium" aria-hidden>Paper</p>
          <div role="radiogroup" aria-label="Paper" className="mt-2 grid grid-cols-2 gap-2">
            {(Object.keys(PAPERS) as Paper[]).map((p) => <button key={p} type="button" role="radio" aria-checked={p === paper} onClick={() => setPaper(p)} className={cn("h-12 rounded-full border-2 border-[#231008] text-base font-semibold outline-none focus-visible:ring-4 focus-visible:ring-[#231008]/40", p === paper && "bg-[#231008] text-[#FFF4E2]")}>{PAPERS[p].name}</button>)}
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <Button className="h-12 rounded-full bg-[#231008] text-base text-[#FFF4E2] hover:bg-[#3d2013]" disabled={!stencil} onClick={() => print("pdf")}><LuPrinter aria-hidden />PDF to print</Button>
            <Button className="h-12 rounded-full bg-[#231008] text-base text-[#FFF4E2] hover:bg-[#3d2013]" disabled={!stencil} onClick={() => print("svg")}><LuScissors aria-hidden />SVG to cut</Button>
          </div>
          <p className="mt-4 text-[15px] leading-relaxed">Both are true size. {stencil && stencil.bridges > 0 ? "Strips 2.5 mm wide hold the loose parts, so the sheet stays in one piece. " : ""}Nobody has cut one of these yet, us included, so try it on plain paper first.</p>
        </div>
      </div>
      <p className="sr-only" role="status">{state === "settled" ? "The logo has settled." : ""}</p>
    </main>
  );
}
