"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { LuCheck, LuFlag, LuImage, LuLink, LuLoaderCircle, LuPenTool, LuPrinter, LuVideo } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { colorName, contrast, hexToRgb, luminance } from "@/lib/color";
import { clothOf, designFlag, flagLink, RATE, readFlagLink, settleOf, STILL, wallFor, type Cloth, type FlagDesign, type Layout } from "@/lib/flag";
import { artOf, flagPdf, flagSvg, PRINT, type Art } from "@/lib/flag-print";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { LogoPicker, Pills, useKitLogo, type KitLogo } from "../kit-logo";
import { logoImage } from "../logo-image";
import type { Stage } from "./stage";

type Drawn = { of: KitLogo; art: Art | null };
type File = "video" | "pdf" | "svg" | "png";
const WINDS = [["calm", "Calm", 22], ["breeze", "Breeze", 60], ["storm", "Storm", 100]] as const;
type WindName = (typeof WINDS)[number][0];
const nameOf = (wind: number): WindName => (wind < 35 ? "calm" : wind < 80 ? "breeze" : "storm");
/** How fine the live cloth is and how often it is solved: a computer that falls behind goes down a step. */
const LEVELS = [{ cells: 32, solves: 4 }, { cells: 28, solves: 4 }, { cells: 24, solves: 3 }, { cells: 20, solves: 2 }, { cells: 16, solves: 1 }] as const;
/** Milliseconds of a frame the cloth may take, and when it is quick enough for the next finer one. */
const SLOW = 3.6, QUICK = 1.5, BATCH = 24;
const RAISE = 4.5, PULLS = 4, PIXELS = 2_400_000;
/** Hand over hand: each pull on the rope starts and ends slowly. */
const hoist = (t: number) => { const p = Math.min(1, t / RAISE) * PULLS, i = Math.min(PULLS - 1, Math.floor(p)), f = p - i; return (i + f * f * (3 - 2 * f)) / PULLS; };
/** The mean without the one worst. */
const mean = (list: number[]) => (list.reduce((a, b) => a + b, 0) - Math.max(...list)) / (list.length - 1);
const WHITE = "#FFFFFF", INK = "#14101C";

/** /flag: a brand's flag on a pole, in as much wind as you like. */
export default function Flag() {
  const of = useKitLogo(() => readFlagLink(location.search, location.hash)), { logo } = of;
  const [layout, setLayout] = useState<Layout>("bands");
  const [field, setField] = useState<string | null>(null);
  const [wind, setWind] = useState(60);
  const [drawn, setDrawn] = useState<Drawn | null>(null);
  const [staged, setStaged] = useState<"no" | "yes" | "no3d">("no");
  const [raising, setRaising] = useState(false);
  const [calm, setCalm] = useState(false);
  const [busy, setBusy] = useState<{ kind: File; at: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const host = useRef<HTMLDivElement>(null), free = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  /** What moves between frames. `up` is seconds since the raising began, or null when the flag is up. */
  const run = useRef({
    kit: null as (typeof import("./stage") & typeof import("./sheet")) | null, stage: null as Stage | null, cloth: null as Cloth | null, design: null as FlagDesign | null, sheet: null as HTMLCanvasElement | null,
    force: 0.6, blow: 0.6, up: null as number | null, low: -2, at: [0, 0, 0] as [number, number, number], level: 1, best: 0, costs: [] as number[], gaps: [] as number[], share: 1, owed: 0, last: 0, raf: 0, seen: true, calm: false, held: false, still: 0, warm: 30, placed: "",
  });

  useEffect(() => {
    const want = readFlagLink(location.search, location.hash), r = run.current;
    setLayout(want.layout); setField(want.field); setWind(Math.round(want.force * 100)); r.force = r.blow = want.force;
    r.level = r.best = innerWidth < 700 ? 2 : 1;
    // Another link pasted into this tab may change only the part after the #, which does not load the page by itself.
    const again = () => location.reload(), q = matchMedia("(prefers-reduced-motion: reduce)"), ease = () => { r.calm = q.matches; setCalm(q.matches); if (r.calm) hold(); else wake(); };
    ease(); q.addEventListener("change", ease); addEventListener("hashchange", again);
    return () => { q.removeEventListener("change", ease); removeEventListener("hashchange", again); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- the flag itself
  const kept = useRef<string | null>(null);
  useEffect(() => {
    if (!logo) return;
    // A cloth color picked for one logo is not one for the next.
    if (kept.current && kept.current !== logo.source.key) setField(null);
    kept.current = logo.source.key;
    let gone = false;
    void logoImage(logo.source.logo).catch(() => null).then((img) => { if (!gone) setDrawn({ of: logo, art: img && artOf(img) }); });
    return () => { gone = true; };
  }, [logo]);
  const ready = drawn && drawn.of === logo ? drawn : null, art = ready?.art ?? null;
  // An uploaded logo's own colors come out of its outlines exactly; the picker's are rounded.
  const inks = useMemo(() => art?.shapes.map((s) => s.color) ?? [], [art]), brand = useMemo(() => [...(logo?.source.colors ?? []), ...inks], [logo, inks]);
  const design = useMemo(() => (art ? designFlag(layout, art, inks, brand, field ?? undefined) : null), [art, inks, brand, layout, field]);
  const wall = design ? wallFor(design, brand) : null;
  const cloths = useMemo(() => {
    // Two shades that look the same are one choice, and the cloth's own color is always there.
    const out: string[] = [], far = (a: string, b: string) => { const p = hexToRgb(a), q = hexToRgb(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 28; };
    for (const c of [design?.field ?? [], brand, WHITE, INK].flat().map((c) => c.toUpperCase())) if (out.every((o) => far(o, c))) out.push(c);
    return out.sort((a, b) => luminance(hexToRgb(a)) - luminance(hexToRgb(b))).slice(0, 7);
  }, [brand, design]);

  // ---- the picture
  function wake() { const r = run.current; if (!r.raf && r.stage && r.cloth && r.seen && !r.held && !r.calm && !document.hidden) { r.last = performance.now(); r.owed = 0; r.warm = 30; r.costs = []; r.gaps = []; r.raf = requestAnimationFrame(tick); } }
  /** Puts the cloth on the pole at this place in the page. */
  function hang() { const r = run.current; if (r.stage && r.cloth && r.sheet) { r.placed = ""; r.stage.flags([{ cloth: r.cloth, sheet: r.sheet, at: r.at }]); } }
  /** `show` false: only works out where everything goes. */
  function draw(show = true) {
    const r = run.current, h = host.current, f = free.current;
    if (!r.stage || !r.kit || !r.design || !h?.clientWidth || !f) return;
    const a = h.getBoundingClientRect(), b = f.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), k = dpr * Math.min(1, Math.sqrt((PIXELS * r.share) / (a.width * a.height * dpr * dpr))), w = Math.round(a.width * k), tall = Math.round(a.height * k);
    const { view, low, at } = r.kit.viewFor(r.design, { w, h: tall, free: { x: (b.left - a.left) * k, y: (b.top - a.top) * k, w: b.width * k, h: b.height * k } }, r.calm ? r.force : r.blow);
    r.low = low;
    if (r.at[0] !== at[0] || r.at[1] !== at[1]) { r.at = at; hang(); }
    if (!show) return;
    if (r.placed !== `${w} ${tall}`) { r.placed = `${w} ${tall}`; r.stage.size(w, tall); }
    r.stage.draw(view);
  }
  function tick(now: number) {
    const r = run.current;
    r.raf = 0;
    if (!r.stage || !r.cloth || !r.design || !r.seen || r.held || r.calm || document.hidden) return;
    const gap = now - r.last, from = performance.now();
    r.last = now;
    // Behind by more than this, the flag waves slower instead of falling further behind.
    r.owed = Math.min(0.045, r.owed + Math.max(0, gap) / 1000);
    for (; r.owed >= 1 / RATE; r.owed -= 1 / RATE) {
      // Whoever raises a flag in calm air does it with the cloth blown clear of the pole.
      r.blow += ((r.up === null ? r.force : Math.max(0.6, r.force)) - r.blow) * 0.006;
      if (r.up !== null) { r.up += 1 / RATE; r.cloth.lift(r.low * (1 - hoist(r.up))); if (r.up >= RAISE) { r.up = null; r.cloth.lift(0); setRaising(false); } }
      r.cloth.step({ force: r.blow });
    }
    r.stage.update();
    // The first frames wait for shaders and pictures and say nothing about the cloth.
    if (r.warm) r.warm--; else { r.costs.push(performance.now() - from); r.gaps.push(gap); }
    draw();
    if (r.costs.length >= BATCH) {
      const cost = mean(r.costs), late = mean(r.gaps), down = cost > SLOW || (late > 19 && cost > 2), next = down && r.level < LEVELS.length - 1 ? r.level + 1 : cost < QUICK && late < 18 && r.level > r.best ? r.level - 1 : r.level;
      r.costs = []; r.gaps = [];
      if (next !== r.level) {
        // Never back to a step that was too much once.
        if (next > r.level) r.best = next;
        r.level = next; r.cloth = clothOf(r.design.w, r.design.h, { ...LEVELS[next], from: r.cloth }); hang();
      } else if (late > 26 && r.share > 0.3) r.share *= 0.7;
    }
    r.raf = requestAnimationFrame(tick);
  }
  /** For people who asked for less motion: the flag as it lies in this wind, worked out aside and drawn once. */
  function hold() {
    const r = run.current, me = ++r.still;
    if (!r.stage || !r.design || !r.calm) return;
    const { w, h } = r.design, cloth = clothOf(w, h, { cells: 24, solves: 3 }), work = settleOf(cloth, r.force);
    let done = false;
    const go = () => {
      if (me !== r.still || !r.calm) return;
      for (const from = performance.now(); !done && performance.now() - from < 24;) done = !!work.next().done;
      if (!done) return void setTimeout(go);
      r.cloth = cloth; r.up = null; hang(); draw();
    };
    go();
  }
  useEffect(() => {
    let left = false, sized: ResizeObserver | null = null, near: IntersectionObserver | null = null;
    const r = run.current, look = () => { if (r.held) return; if (r.calm) { if (r.cloth) draw(); } else wake(); };
    void Promise.all([import("./stage"), import("./sheet")]).then(([a, b]) => {
      if (left || !canvas.current || !host.current) return;
      const small = innerWidth < 700;
      try { r.stage = a.openStage(canvas.current, 3, small ? 1536 : 3072); } catch { return setStaged("no3d"); }
      r.kit = { ...a, ...b };
      sized = new ResizeObserver(look); sized.observe(host.current);
      near = new IntersectionObserver(([e]) => { r.seen = e.isIntersecting; look(); }); near.observe(host.current);
      document.addEventListener("visibilitychange", look);
      setStaged("yes");
    }, () => setStaged("no3d"));
    return () => { left = true; r.still++; cancelAnimationFrame(r.raf); r.raf = 0; sized?.disconnect(); near?.disconnect(); document.removeEventListener("visibilitychange", look); r.stage?.close(); r.stage = null; r.cloth = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const r = run.current;
    if (staged !== "yes" || !design || !art || !wall || !r.kit || !r.stage) return;
    const cut = r.design?.layout !== design.layout || !r.cloth;
    r.design = design; r.sheet = r.kit.drawFlag(design, art, 2048);
    r.stage.paint({ sky: wall, wall: { z: r.kit.WALL, color: wall } });
    if (r.calm) return hold();
    if (!cut) { hang(); return wake(); }
    // A flag of another shape is a new piece of cloth, so it is raised.
    r.cloth = clothOf(design.w, design.h, LEVELS[r.level]); hang(); raise();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [design, art, wall, staged]);

  function raise() {
    const r = run.current;
    if (!r.cloth || r.calm) return;
    // The place it starts from is known once it has been measured.
    r.blow = Math.max(0.6, r.force); draw(false); r.cloth.lift(r.low); r.up = 0; setRaising(true); wake();
  }
  /** The outlines a print is made of, once traced. */
  const sharp = useRef<{ of: Art; art: Art } | null>(null);
  const later = useRef<ReturnType<typeof setTimeout>>(undefined);
  function blow(v: number) { const r = run.current; setWind(v); r.force = v / 100; if (r.calm) { clearTimeout(later.current); later.current = setTimeout(hold, 200); } }

  /** On a phone the flag may have scrolled away: a new shape is worth going back up for. */
  function shape(v: Layout) { setLayout(v); const h = host.current; if (h && h.getBoundingClientRect().bottom < innerHeight * 0.3) h.scrollIntoView({ behavior: calm ? "auto" : "smooth" }); }

  // ---- taking it along
  const name = of.source?.name ?? "Logo", file = `${slug(name)}-flag`, shared = of.share(), link = shared && typeof location !== "undefined" ? flagLink(location.origin, shared, { layout, force: wind / 100, field }) : "", locked = !!busy;
  async function save(kind: File) {
    const r = run.current;
    if (!design || !art || !wall || busy) return;
    setBusy({ kind, at: 0 });
    try {
      if (kind === "svg" || kind === "pdf") {
        if (sharp.current?.of !== art) {
          const from = ready!.of.source.logo, [{ fineLogo }, small] = await Promise.all([import("./fine"), logoImage(from)]), fine = await fineLogo(from);
          // Tracing takes a second or two in one go: the button shows it is busy first.
          await new Promise((ok) => setTimeout(ok, 40));
          sharp.current = { of: art, art: (small && fine && artOf(small, fine)) ?? art };
        }
        const print = sharp.current.art;
        if (kind === "svg") await deliver(new Blob([flagSvg(design, print, name)], { type: "image/svg+xml" }), `${file}.svg`);
        else await deliver(new Blob([flagPdf(design, print, name).slice()], { type: "application/pdf" }), `${file}-print.pdf`);
      } else {
        const [files, { canMakeVideo }] = await Promise.all([import("./files"), import("../video")]);
        if (kind === "png") { if (r.cloth) await deliver(await files.picture(design, art, wall, r.cloth, r.calm ? r.force : r.blow), `${file}.png`); }
        else if (!canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
        else {
          // The live flag rests meanwhile: the video needs the whole computer.
          r.held = true;
          const out = await files.video(design, art, wall, wind / 100, r.level > 2 ? 28 : 40, (at) => setBusy({ kind, at }));
          await deliver(out.blob, `${file}-loop.${out.ext}`);
        }
      }
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
    finally { r.held = false; setBusy(null); wake(); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "It opens this flag in this wind." }); }
    catch { toast.error("The browser did not allow copying."); }
  }

  if (of.broken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or raise a flag of your own.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/flag">Make your flag</a></Button>
      </main>
    );
  }
  const empty = !!ready && !art, show = !!design && staged === "yes", paint = wall ?? "#F2C14B", ink = contrast(INK, paint) >= contrast(WHITE, paint) ? INK : WHITE, windName = WINDS.find(([v]) => v === nameOf(wind))![1];
  const saveButton = (kind: File, label: string, icon: React.ReactNode, main = false) => (
    <Button variant={main ? "default" : "secondary"} className="h-12 w-full rounded-full text-base" disabled={!design || locked || (staged === "no3d" && (kind === "png" || kind === "video"))} onClick={() => void save(kind)}>
      {busy?.kind === kind ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : icon}{busy?.kind === kind && kind === "video" ? `Making it, ${Math.round(busy.at * 100)}%` : label}
    </Button>
  );
  return (
    <main>
      <section className="relative" style={{ "--wall": paint, "--ink": ink } as CSSProperties} aria-label="Your flag">
        <div ref={host} className="absolute inset-x-0 top-0 h-[33rem] overflow-hidden bg-(--wall) lg:h-full">
          <canvas ref={canvas} className="absolute inset-0 size-full" role="img" aria-label={`The ${name} logo on a flag, on a pole in front of a painted wall in the sun`} />
        </div>
        <div className="relative mx-auto grid max-w-6xl gap-x-10 px-5 lg:h-[clamp(33rem,70svh,52rem)] lg:grid-cols-[20rem_minmax(0,1fr)] lg:grid-rows-[1fr_auto] lg:px-8">
          <div className="h-[9.5rem] pt-7 text-(--ink) lg:h-auto lg:pt-14">
            <h1 className="font-heading text-[2.9rem] leading-[0.95] font-extrabold tracking-[-0.035em] lg:text-[4.2rem]">Your flag</h1>
            <p className="mt-3 max-w-[19rem] text-[15px] leading-relaxed font-medium">Your logo on real cloth. Raise it, then see how it looks in calm air, a breeze or a storm.</p>
          </div>
          <div ref={free} className="pointer-events-none h-[23.5rem] lg:col-start-2 lg:-mr-12 lg:row-span-2 lg:row-start-1 lg:h-full" />
          <div className="space-y-4 py-6 text-foreground lg:pb-12 lg:text-(--ink)">
            {!calm && <Button className="h-14 w-full rounded-full font-heading text-lg font-extrabold tracking-[-0.02em] lg:bg-(--ink) lg:text-(--wall) lg:hover:bg-(--ink)" disabled={!show || locked} onClick={raise}><LuFlag aria-hidden />{raising ? "Going up" : "Raise the flag"}</Button>}
            <div className="[&_[role=radio]]:-my-1"><Pills label="Wind" value={nameOf(wind)} options={WINDS.map(([v, text]) => [v, text] as const)} onChange={(v) => blow(WINDS.find((w) => w[0] === v)![2])} disabled={!show || locked} /></div>
            <input type="range" min={STILL * 100} max={100} value={wind} disabled={!show || locked} aria-label="Wind strength" aria-valuetext={`${windName}, ${wind} of 100`} onChange={(e) => blow(+e.target.value)} className="block h-11 w-full rounded-full accent-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring lg:accent-(--ink) lg:focus-visible:ring-(--ink)" />
            {calm && <p className="text-[13px] leading-relaxed">Your device asks for less motion, so the flag holds still. The video still moves.</p>}
          </div>
        </div>
        {(!show || empty) && (
          <p className="absolute top-[21rem] left-1/2 w-max max-w-[min(24rem,calc(100%-2rem))] -translate-1/2 rounded-3xl bg-neutral-950 px-6 py-5 text-center text-white lg:top-1/2 lg:left-[64%]" role="status">
            {empty ? "This logo has no clear shape to print. Pick another kit, or upload a logo with a see-through background." : staged === "no3d" ? "This browser cannot draw the flag (it needs WebGL 2). The print files still work." : <LuLoaderCircle className="size-7 motion-safe:animate-spin" aria-label="Sewing the flag" />}
          </p>
        )}
      </section>

      <div className="mx-auto grid max-w-6xl gap-x-12 gap-y-9 px-5 py-10 md:grid-cols-2 lg:grid-cols-3 lg:px-8">
        <LogoPicker of={of} />
        <div className="space-y-6">
          <div className="[&_[role=radio]]:-my-1"><Pills label="Layout" value={layout} options={[["plain", "Plain field"], ["bands", "Bands"], ["banner", "Banner"]] as const} onChange={shape} disabled={locked} /></div>
          <div className="space-y-2">
            <p className="text-sm font-medium" aria-hidden>Cloth color</p>
            <div role="radiogroup" aria-label="Cloth color" className="flex flex-wrap gap-2">
              {cloths.map((c) => (
                <button key={c} type="button" role="radio" aria-checked={c === design?.field} aria-label={`${colorName(c)}, ${c}`} disabled={locked || !design} onClick={() => setField(c)}
                  className={cn("grid size-11 place-items-center rounded-full border border-white/25 outline-none focus-visible:ring-3 focus-visible:ring-ring", c === design?.field && "ring-2 ring-foreground ring-offset-2 ring-offset-background")} style={{ background: c, color: contrast(INK, c) > contrast(WHITE, c) ? INK : WHITE }}>
                  {c === design?.field && <LuCheck className="size-5" aria-hidden />}
                </button>
              ))}
            </div>
          </div>
          {design && (
            <div className="space-y-2 text-[13px] leading-relaxed text-muted-foreground" role="status">
              {design.ink && <p>The logo is printed in one color here, because its own would be hard to see on this cloth.</p>}
              {design.edge && <p>The logo gets a thin outline, so all of its colors stand out from the cloth.</p>}
              {!!art && art.thin < 0.012 && <p>This logo has very fine lines. They will be hard to see from far away.</p>}
            </div>
          )}
        </div>
        <div className="space-y-3 md:col-span-2 lg:col-span-1">
          {saveButton("video", "Save the looping video", <LuVideo aria-hidden />, true)}
          {saveButton("pdf", "Save the PDF for a print shop", <LuPrinter aria-hidden />)}
          <div className="grid grid-cols-2 gap-2">
            {saveButton("svg", "Flat SVG", <LuPenTool aria-hidden />)}
            {saveButton("png", "Picture", <LuImage aria-hidden />)}
          </div>
          <Button variant="secondary" className="h-12 w-full rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the link"}</Button>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The PDF is full size, {PRINT[layout].says.replace("x", "×")}, with half an inch of bleed, cut marks and marks for two grommets. Its colors are RGB, so ask your shop for a proof. The video is 1920 × 1080 and loops every 6 seconds. Nothing you upload leaves this browser.</p>
        </div>
      </div>
      <p className="sr-only" role="status">{raising ? "The flag is going up." : ""}</p>
    </main>
  );
}
