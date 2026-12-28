"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuDownload, LuEye, LuImage, LuLink, LuLoaderCircle, LuMoveUp, LuVideo } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ABOVE, both, feet, floorLink, floorPdf, HEIGHTS, offSpot, pageCount, PAPERS, planOf, readFloorLink, SETUP, SIZES, solidOf, spotOf, viewOf, walkAt, type HeightId, type PaperId, type Setup, type SizeId, type Walk } from "@/lib/floor";
import { deliver } from "../ar/capture";
import { saveBlob, slug } from "../export";
import { LogoPicker, Pills, useKitLogo } from "../kit-logo";
import type { Stage } from "./stage";

const CLIP = 9, DPI = 150, MOST_PX = 8000;
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const near = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** The sheets' numbers show from high up and are gone on the way down. */
const numbers = (w: Walk) => Math.min(1, Math.max(0, (w.el - 0.95) / 0.2));
const names = <T extends string>(of: Record<T, { name: string }>) => (Object.keys(of) as T[]).map((k) => [k, of[k].name] as const);
const pngOf = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The browser could not make the picture."))), "image/png"));

/** /floor: the logo as a floor print that stands up from one spot. */
export default function Floor() {
  const kit = useKitLogo(() => readFloorLink(location.search, location.hash)), { logo, source } = kit;
  const [setup, setSetup] = useState<Setup>(SETUP);
  const [staged, setStaged] = useState<"no" | "yes" | "no3d">("no");
  const [off, setOff] = useState(9);
  const [busy, setBusy] = useState<{ what: "video" | "png" | "pdf"; done: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), stage = useRef<Stage | null>(null), now = useRef<Walk>({ ...ABOVE }), raf = useRef(0), grab = useRef<[number, number] | null>(null);

  useEffect(() => { const { size, height, paper } = readFloorLink(location.search, location.hash); setSetup({ size, height, paper }); }, []);
  // Another link pasted into this tab may change only the part after the #, which does not load the page by itself.
  useEffect(() => { const again = () => location.reload(); addEventListener("hashchange", again); return () => removeEventListener("hashchange", again); }, []);
  const solid = useMemo(() => (logo?.mark ? solidOf(logo.mark) : null), [logo]);
  const plan = useMemo(() => solid && planOf(solid, setup), [solid, setup]), shown = useRef(plan);
  shown.current = plan;

  function draw() {
    const p = shown.current, c = canvas.current;
    if (!p || !c || !stage.current || !c.width) return;
    stage.current.draw(viewOf(p, now.current, c.width / c.height), numbers(now.current));
    setOff(offSpot(p, now.current));
  }
  const go = (w: Walk) => { now.current = { az: w.az, el: Math.min(1.45, Math.max(0.2, w.el)) }; cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(draw); };
  function fly(to: Walk, seconds = 2.2) {
    cancelAnimationFrame(raf.current);
    if (calm()) return go(to);
    const from = { az: near(now.current.az), el: now.current.el }, start = performance.now();
    const tick = () => { const t = Math.min(1, (performance.now() - start) / 1000 / seconds), k = ease(t); now.current = { az: from.az + (to.az - from.az) * k, el: from.el + (to.el - from.el) * k }; draw(); if (t < 1) raf.current = requestAnimationFrame(tick); };
    tick();
  }

  useEffect(() => {
    let gone = false, watch: ResizeObserver | null = null;
    void import("./stage").then(({ openStage }) => {
      const h = host.current;
      if (gone || !canvas.current || !h) return;
      try { stage.current = openStage(canvas.current); } catch { return setStaged("no3d"); }
      const fit = () => { if (h.clientWidth && h.clientHeight) { const d = Math.min(2, devicePixelRatio || 1); stage.current?.size(Math.round(h.clientWidth * d), Math.round(h.clientHeight * d)); draw(); } };
      watch = new ResizeObserver(fit);
      watch.observe(h);
      fit();
      setStaged("yes");
    }, () => setStaged("no3d"));
    return () => { gone = true; cancelAnimationFrame(raf.current); watch?.disconnect(); stage.current?.close(); stage.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const stood = useRef(false);
  useEffect(() => {
    if (staged !== "yes" || !plan) return;
    stage.current?.show(plan);
    // Whoever stands on the spot stays on it when the spot moves with the size or the height.
    if (stood.current) now.current = spotOf(plan);
    draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staged, plan]);
  const onSpot = off < 0.004;
  stood.current = onSpot;

  const name = source?.name ?? "Logo", file = `${slug(name)}-floor`, shared = kit.share(), link = shared && typeof location !== "undefined" ? floorLink(location.origin, setup, shared) : "";
  async function save(what: "video" | "png" | "pdf") {
    if (!plan || busy) return;
    setBusy({ what, done: 0 });
    await new Promise((r) => setTimeout(r, 30));
    try {
      if (what === "pdf") return void saveBlob(new Blob([floorPdf(plan, name).slice()], { type: "application/pdf" }), `${file}-${setup.paper}.pdf`);
      const [{ openStage, paint }, video] = await Promise.all([import("./stage"), import("../video")]), c = document.createElement("canvas");
      if (what === "png") {
        const [x0, y0, x1, y1] = plan.floor, k = Math.min(DPI / 25.4, MOST_PX / Math.max(x1 - x0, y1 - y0)), x = c.getContext("2d")!;
        c.width = Math.round((x1 - x0) * k); c.height = Math.round((y1 - y0) * k);
        x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
        x.setTransform(k, 0, 0, -k, -x0 * k, y1 * k);
        paint(x, plan.shapes);
        return void (await deliver(await pngOf(c), `${file}.png`));
      }
      if (!video.canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      const own = openStage(c);
      try {
        own.size(1920, 1080); own.show(plan);
        const out = await video.encode(c, CLIP, (t) => { const w = walkAt(plan, t / CLIP); own.draw(viewOf(plan, w, 16 / 9), numbers(w)); }, (done) => setBusy({ what, done }), null, 60, 14_000_000);
        await deliver(out.blob, `${file}.${out.ext}`);
      } finally { own.close(true); }
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
    finally { setBusy(null); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "It opens this print with your logo and settings." }); }
    catch { toast.error("The browser did not allow copying."); }
  }
  const keys: Record<string, [number, number]> = { ArrowLeft: [-0.06, 0], ArrowRight: [0.06, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] };

  if (kit.broken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or make your own.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/floor">Make your own</a></Button>
      </main>
    );
  }
  const empty = !!logo && !solid, locked = !!busy, saving = (what: string) => busy?.what === what, across = plan && plan.floor[2] - plan.floor[0], along = plan && plan.floor[3] - plan.floor[1];
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
      <section ref={host} aria-label="Preview" className="relative h-[26rem] touch-pan-y overflow-hidden bg-[#c9ccd0] select-none sm:h-[36rem] lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]"
        onPointerDown={(e) => { if ((e.target as HTMLElement).closest("button")) return; cancelAnimationFrame(raf.current); grab.current = [e.clientX, e.clientY]; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (!grab.current) return; const [x, y] = grab.current; grab.current = [e.clientX, e.clientY]; go({ az: now.current.az - (e.clientX - x) * 0.006, el: now.current.el + (e.clientY - y) * 0.005 }); }}
        onPointerUp={() => { grab.current = null; }} onPointerCancel={() => { grab.current = null; }}>
        <canvas ref={canvas} tabIndex={0} className="absolute inset-0 size-full cursor-grab outline-none focus-visible:ring-4 focus-visible:ring-orange-500 focus-visible:ring-inset active:cursor-grabbing" role="img"
          onKeyDown={(e) => { const k = keys[e.key]; if (!k) return; e.preventDefault(); go({ az: now.current.az + k[0], el: now.current.el + k[1] }); }}
          aria-label={plan ? `The ${name} logo printed flat across ${plan.sheets.length} sheets on a floor. Arrow keys walk around it.` : "Preview of the floor"} />
        {(staged === "no3d" || empty || !plan) && (
          <p className="absolute inset-0 grid place-content-center p-8 text-center text-neutral-900" role="status">
            {empty ? "This logo has no clear shape. Pick another kit, or upload a logo with a see-through background." : staged === "no3d" ? "This browser cannot show the floor (it needs WebGL 2). The PDF and the PNG still download." : <LuLoaderCircle className="size-7 motion-safe:animate-spin" aria-label="Working out the print" />}
          </p>
        )}
        {plan && staged === "yes" && (
          <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-2 p-4">
            <span className="rounded-full bg-neutral-900 px-4 py-2.5 text-sm font-medium text-white" role="status">{onSpot ? "You are on the spot" : "Drag to walk around"}</span>
            {onSpot ? <Button className="h-14 rounded-full bg-neutral-900 px-7 text-lg text-white hover:bg-neutral-800" onClick={() => fly({ ...ABOVE })}><LuMoveUp aria-hidden />See it from above</Button>
              : <Button className="h-14 rounded-full px-7 text-lg" onClick={() => fly(spotOf(plan))}><LuEye aria-hidden />Stand here</Button>}
          </div>
        )}
      </section>

      <div className="space-y-6 px-5 py-8 lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Floor<br />illusion</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Flat on the floor your logo is a long smear. From one spot it seems to stand up.</p>
          <ol className="mt-4 space-y-2 text-[15px] leading-snug">
            {["Print the PDF on plain paper, at 100%.", "Glue the sheets in the order of the map.", plan ? `Stand ${feet(-plan.eye[1])} away and look through your phone.` : "Stand on the mark and look through your phone."].map((t, i) => (
              <li key={i} className="flex gap-3"><span aria-hidden className="w-4 shrink-0 font-heading font-extrabold text-orange-500">{i + 1}</span>{t}</li>
            ))}
          </ol>
        </div>
        <LogoPicker of={kit} />
        <div className="space-y-6 [&_[role=radiogroup]]:h-[52px]">
          <Pills<SizeId> label={`Size: ${SIZES[setup.size].across} sheets across`} value={setup.size} options={names(SIZES)} onChange={(size) => setSetup({ ...setup, size })} disabled={locked} />
          <Pills<HeightId> label="Viewing height" value={setup.height} options={names(HEIGHTS)} onChange={(height) => setSetup({ ...setup, height })} disabled={locked} />
          <Pills<PaperId> label="Paper" value={setup.paper} options={names(PAPERS)} onChange={(paper) => setSetup({ ...setup, paper })} disabled={locked} />
        </div>

        {plan && (
          <div className="border-t border-white/10 pt-6" aria-live="polite">
            <p className="font-heading text-5xl font-extrabold tracking-[-0.035em] tabular-nums">{plan.sheets.length} sheets</p>
            <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 text-sm">
              {([["Floor space", `${feet(across!)} × ${feet(along!)} (${Math.round(across! / 10)} × ${Math.round(along! / 10)} cm)`], ["You stand", `${both(-plan.eye[1])} from the paper`], ["Phone at", both(plan.eye[2])], ["It seems", `${both(plan.object.h)} tall`]] as const).map(([k, v]) => <div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd className="tabular-nums">{v}</dd></div>)}
            </dl>
          </div>
        )}

        <div className="space-y-3 border-t border-white/10 pt-6">
          <Button className="h-14 w-full rounded-full text-lg" disabled={!plan || locked} onClick={() => void save("pdf")}>{saving("pdf") ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuDownload aria-hidden />}Print it (PDF)</Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!plan || locked || staged !== "yes"} onClick={() => void save("video")}>{saving("video") ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuVideo aria-hidden />}{saving("video") ? `${Math.round(busy!.done * 100)}%` : "Video"}</Button>
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!plan || locked} onClick={() => void save("png")}>{saving("png") ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuImage aria-hidden />}One PNG</Button>
          </div>
          <Button variant="secondary" className="h-12 w-full rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the link"}</Button>
          <p className="text-[13px] leading-relaxed text-muted-foreground">{plan ? `The PDF has ${pageCount(plan)} pages: a map, ${plan.sheets.length} sheets and the mark to stand on. ` : ""}The PNG is the whole picture for a print shop. The video is 1920 × 1080. Everything is made in this browser and nothing is uploaded.</p>
        </div>
      </div>
    </main>
  );
}
