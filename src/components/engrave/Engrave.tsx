"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuDownload, LuFileText, LuImage, LuLink, LuLoaderCircle, LuMaximize, LuPenTool, LuZoomIn } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  along, BIG_MAX, cleanBig, cleanLine, cleanName, cleanWord, DEEP, diveAt, engraveLink, inksOf, LINE_MAX, MICRO_FACE, NAME_MAX, NOTE, notePdf, noteOf, noteSvg, numbersOf, pathOf, readEngraveLink, reliefOf, START, type LinkSetup, type Note, type Side, type View,
} from "@/lib/engrave";
import { colorName } from "@/lib/color";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { saveBlob, slug } from "../export";
import { LogoPicker, Pills, useKitLogo } from "../kit-logo";
import type { Stage } from "./stage";

const CLIP = 11, PNG_W = 3840, WHOLE: View = { x: NOTE.w / 2, y: NOTE.h / 2, zoom: 1, tilt: [0.12, -0.2] };
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const pngOf = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The browser could not make the picture."))), "image/png"));
const mm = (v: number) => `${v < 10 ? v.toFixed(1) : Math.round(v)} mm`;

/** The note drawn flat, as a printer would get it. */
function paint(note: Note, width: number): HTMLCanvasElement {
  const c = document.createElement("canvas"), k = width / NOTE.w;
  c.width = width; c.height = Math.round(NOTE.h * k);
  const g = c.getContext("2d")!, loops = (l: [number, number][][]) => { g.beginPath(); for (const q of l) { q.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); } g.fill("evenodd"); };
  g.scale(k, k);
  g.fillStyle = note.paper; g.beginPath(); g.roundRect(0, 0, NOTE.w, NOTE.h, NOTE.corner); g.fill();
  for (const s of note.strokes) { const { d, stroke } = pathOf(s), p = new Path2D(d); if (stroke) { g.strokeStyle = note.inks[s.ink]; g.lineWidth = stroke; g.stroke(p); } else { g.fillStyle = note.inks[s.ink]; g.fill(p); } }
  for (const s of note.shapes) { g.fillStyle = note.inks[s.ink]; loops(s.loops); }
  for (const m of note.micro) { g.fillStyle = note.inks[m.ink]; m.letters.forEach(loops); }
  return c;
}

/** /engrave: a brand's own note, engraved from its logo. */
export default function Engrave() {
  const kit = useKitLogo(() => readEngraveLink(location.search, location.hash)), { logo, source } = kit;
  const [link, setLink] = useState<ReturnType<typeof readEngraveLink> | null>(null);
  const [setup, setSetup] = useState<LinkSetup>(START), asked = useDeferredValue(setup);
  const [staged, setStaged] = useState<"no" | "yes" | "no3d">("no");
  const [zoom, setZoom] = useState(1);
  const [wide, setWide] = useState<number>(NOTE.w);
  const [busy, setBusy] = useState<{ what: "video" | "png" | "svg" | "pdf"; done: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), stage = useRef<Stage | null>(null), span = useRef<(aspect: number) => number>(() => 90);
  const now = useRef<View>({ ...WHOLE }), raf = useRef(0), grab = useRef<[number, number] | null>(null), greeted = useRef(false);

  useEffect(() => { const l = readEngraveLink(location.search, location.hash); setLink(l); setSetup({ name: l.name, big: l.big, line: l.line, ink: l.ink, side: l.side }); }, []);
  // Another link pasted into this tab may change only the part after the #, which does not load the page by itself.
  useEffect(() => { const again = () => location.reload(); addEventListener("hashchange", again); return () => removeEventListener("hashchange", again); }, []);

  const mark = logo?.mark ?? null, relief = useMemo(() => (mark ? reliefOf(mark) : null), [mark]);
  // A link brings its logo's numbers along: the smaller picture inside it may read a little differently.
  const given = link?.numbers && (kit.linked && !kit.upload ? !!link.packed : !kit.upload && !link.packed && kit.id === link.kit) ? link.numbers : null;
  const numbers = useMemo(() => given ?? (mark ? numbersOf(mark) : null), [given, mark]);
  const colors = logo?.colors ?? null, inks = useMemo(() => (colors ? inksOf(colors) : []), [colors]), own = !!(kit.upload || kit.linked), name = cleanName((own && asked.name.trim()) || source?.name);
  const make = (side: Side) => (relief && numbers && colors ? noteOf(relief, numbers, { ...asked, name, colors, side }) : null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const note = useMemo(() => make(asked.side), [relief, numbers, colors, name, asked]), shown = useRef(note);
  shown.current = note;

  function draw() {
    const c = canvas.current;
    if (!c || !stage.current || !c.width) return;
    stage.current.draw(now.current);
    setZoom(now.current.zoom);
    setWide((span.current(c.width / c.height) / now.current.zoom) * (c.width / c.height));
  }
  const go = (v: View) => { now.current = { ...v, x: clamp(v.x, 0, NOTE.w), y: clamp(v.y, 0, NOTE.h), zoom: clamp(v.zoom, 1, DEEP * 1.4) }; cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(draw); };
  function run(seconds: number, at: (t: number) => View) {
    cancelAnimationFrame(raf.current);
    if (calm()) return go(at(1));
    const start = performance.now(), tick = () => { const t = Math.min(1, (performance.now() - start) / 1000 / seconds); now.current = at(t); draw(); if (t < 1) raf.current = requestAnimationFrame(tick); };
    tick();
  }
  const dive = () => { const n = shown.current; if (n) run(9, (t) => diveAt(n, t)); };
  const out = () => { const a = now.current, L = Math.log; run(1.8, (t) => { const [z, k, tx, ty] = along([[0, L(a.zoom), 0, ...a.tilt], [1, 0, 1, ...WHOLE.tilt]], t), f = a.zoom > 1.01 ? (Math.exp(-z) - 1 / a.zoom) / (1 - 1 / a.zoom) : k; return { x: a.x + (WHOLE.x - a.x) * f, y: a.y + (WHOLE.y - a.y) * f, zoom: Math.exp(z), tilt: [tx, ty] }; }); };
  /** Closer or further away. From the whole note it goes toward the micro text, where there is the most to find. */
  function zoomTo(z: number) {
    const a = now.current, to = shown.current?.stops.micro;
    if (!to) return;
    const from = 1 / a.zoom, then = 1 / z, aim = a.zoom < 1.05 ? to : null, f = (from - then) / (from || 1);
    go({ x: z < 1.02 ? WHOLE.x : aim ? a.x + (aim[0] + 1 - a.x) * f : a.x, y: z < 1.02 ? WHOLE.y : aim ? a.y + (aim[1] - a.y) * f : a.y, zoom: z, tilt: z > 12 ? [0, 0] : a.tilt });
  }

  useEffect(() => {
    let gone = false, watch: ResizeObserver | null = null;
    void import("./stage").then(({ openStage, spanOf }) => {
      const h = host.current;
      if (gone || !canvas.current || !h) return;
      span.current = spanOf;
      try { stage.current = openStage(canvas.current); } catch { return setStaged("no3d"); }
      const fit = () => { if (h.clientWidth && h.clientHeight) { const d = Math.min(2, Math.max(1.5, devicePixelRatio || 1)); stage.current?.size(Math.round(h.clientWidth * d), Math.round(h.clientHeight * d)); draw(); } };
      watch = new ResizeObserver(fit);
      watch.observe(h);
      fit();
      setStaged("yes");
    }, () => setStaged("no3d"));
    return () => { gone = true; cancelAnimationFrame(raf.current); watch?.disconnect(); stage.current?.close(); stage.current = null; };
  }, []);
  useEffect(() => {
    if (staged !== "yes" || !note || !numbers) return;
    stage.current?.show(note, numbers);
    // One slow tilt on arrival shows the light on the ink.
    if (greeted.current || calm()) draw(); else run(3.4, (t) => ({ ...WHOLE, tilt: along([[0, 0.34, 0.5], [0.5, 0, -0.42], [1, ...WHOLE.tilt]], t) as [number, number] }));
    greeted.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staged, note]);

  const file = `${slug(name)}-note`, shared = kit.share(), url = shared && numbers && typeof location !== "undefined" ? engraveLink(location.origin, { ...setup, name: own ? setup.name : "" }, numbers, shared) : "";
  async function save(what: "video" | "png" | "svg" | "pdf") {
    if (!note || !numbers || busy) return;
    setBusy({ what, done: 0 });
    await new Promise((r) => setTimeout(r, 30));
    try {
      if (what === "svg") {
        const { buildFont } = await import("@/lib/type/font-file"), font = buildFont(MICRO_FACE, "Lumeo micro");
        return void saveBlob(new Blob([noteSvg(note, `${name}, engraved note`, btoa(Array.from(font, (b) => String.fromCharCode(b)).join("")))], { type: "image/svg+xml" }), `${file}-${note.side}.svg`);
      }
      if (what === "pdf") return void saveBlob(new Blob([notePdf([make("front")!, make("back")!]).slice()], { type: "application/pdf" }), `${file}.pdf`);
      if (what === "png") return void (await deliver(await pngOf(paint(note, PNG_W)), `${file}-${note.side}.png`));
      const [{ openStage }, video] = await Promise.all([import("./stage"), import("../video")]);
      if (!video.canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      // Drawn at twice the size and averaged down, so the fine lines hold still.
      const big = document.createElement("canvas"), c = document.createElement("canvas"), own = openStage(big);
      try {
        c.width = 1920; c.height = 1080; own.size(3840, 2160); own.show(note, numbers);
        const g = c.getContext("2d", { alpha: false })!;
        g.imageSmoothingQuality = "high";
        const made = await video.encode(c, CLIP, (t) => { own.draw(diveAt(note, Math.min(1, t / (CLIP - 0.6)))); g.drawImage(big, 0, 0, 1920, 1080); }, (done) => setBusy({ what, done }), null, 60, 18_000_000);
        await deliver(made.blob, `${file}.${made.ext}`);
      } finally { own.close(true); }
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
    finally { setBusy(null); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "It opens this note with your logo and words." }); }
    catch { toast.error("The browser did not allow copying."); }
  }
  const nudge = (dx: number, dy: number) => { const v = now.current, s = wide * 0.08; go(v.zoom < 1.5 ? { ...v, tilt: [clamp(v.tilt[0] + dy * 0.08, -0.7, 0.7), clamp(v.tilt[1] + dx * 0.08, -0.8, 0.8)] } : { ...v, x: v.x + dx * s, y: v.y + dy * s }); };
  const keys: Record<string, () => void> = { ArrowLeft: () => nudge(-1, 0), ArrowRight: () => nudge(1, 0), ArrowUp: () => nudge(0, -1), ArrowDown: () => nudge(0, 1), "+": () => zoomTo(now.current.zoom * 1.4), "=": () => zoomTo(now.current.zoom * 1.4), "-": () => zoomTo(now.current.zoom / 1.4) };

  if (kit.broken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or make your own.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/engrave">Make your own</a></Button>
      </main>
    );
  }
  const empty = !!logo && !mark, locked = !!busy, saving = (what: string) => busy?.what === what, picked = Math.min(setup.ink, inks.length - 1), close = zoom > 1.05;
  const icon = (what: string, Icon: typeof LuImage) => (saving(what) ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <Icon aria-hidden />);
  const field = "h-12 w-full rounded-xl border border-white/15 bg-secondary px-4 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/60";
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
      <section ref={host} aria-label="Preview" className="relative h-[24rem] touch-pan-y overflow-hidden bg-[#10181a] select-none sm:h-[36rem] lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]"
        onPointerDown={(e) => { if ((e.target as HTMLElement).closest("button,input,label")) return; cancelAnimationFrame(raf.current); grab.current = [e.clientX, e.clientY]; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => {
          if (!grab.current) return;
          const [x, y] = grab.current, dx = e.clientX - x, dy = e.clientY - y, v = now.current, k = wide / e.currentTarget.clientWidth;
          grab.current = [e.clientX, e.clientY];
          go(v.zoom < 1.5 ? { ...v, tilt: [clamp(v.tilt[0] + dy * 0.004, -0.7, 0.7), clamp(v.tilt[1] + dx * 0.004, -0.8, 0.8)] } : { ...v, x: v.x - dx * k, y: v.y - dy * k });
        }}
        onPointerUp={() => { grab.current = null; }} onPointerCancel={() => { grab.current = null; }}>
        <canvas ref={canvas} tabIndex={0} role="img" className="absolute inset-0 size-full cursor-grab outline-none focus-visible:ring-4 focus-visible:ring-orange-500 focus-visible:ring-inset active:cursor-grabbing"
          onKeyDown={(e) => { const k = keys[e.key]; if (!k) return; e.preventDefault(); k(); }}
          aria-label={note ? `The ${note.side} of an engraved note with the ${name} logo. Arrow keys tilt it, or move it when you are close. Plus and minus zoom.` : "Preview of the note"} />
        {(staged === "no3d" || empty || !note) && (
          <p className="absolute inset-0 grid place-content-center p-8 text-center text-white" role="status">
            {empty ? "This logo has no clear shape. Pick another kit, or upload a logo with a see-through background." : staged === "no3d" ? "This browser cannot show the note (it needs WebGL 2). The SVG, PDF and PNG still download." : <LuLoaderCircle className="size-7 motion-safe:animate-spin" aria-label="Engraving" />}
          </p>
        )}
        {note && staged === "yes" && (
          <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center gap-x-4 gap-y-2 p-4 text-neutral-900 sm:p-5">
            <div className="flex h-14 min-w-0 flex-1 items-center gap-3 rounded-full bg-white px-5 sm:max-w-md">
              <label htmlFor="engrave-zoom" className="text-sm font-medium">Zoom</label>
              <input id="engrave-zoom" type="range" min={0} max={1000} value={Math.round((Math.log(zoom) / Math.log(DEEP)) * 1000)} onChange={(e) => zoomTo(Math.exp((+e.target.value / 1000) * Math.log(DEEP)))} aria-valuetext={`${zoom.toFixed(0)} times, ${mm(wide)} of the note across`} className="h-11 min-w-0 flex-1 accent-neutral-900" />
              <output className="hidden sm:block w-10 text-right text-sm font-semibold tabular-nums">{zoom < 9.95 ? zoom.toFixed(1) : Math.round(zoom)}×</output>
            </div>
            {close ? <Button className="h-14 rounded-full bg-white px-7 text-lg text-neutral-900 hover:bg-neutral-200" onClick={out}><LuMaximize aria-hidden />Whole note</Button>
              : <Button className="h-14 rounded-full bg-white px-7 text-lg text-neutral-900 hover:bg-neutral-200" onClick={dive}><LuZoomIn aria-hidden />Dive in</Button>}
          </div>
        )}
      </section>

      <div className="space-y-6 px-5 py-8 lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Engraved<br />note</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Your logo drawn the way banknotes are, in hundreds of lines that swell and thin. Dive in: the thin rules under the number are your name.</p>
        </div>
        <div className="[&_[role=radiogroup]]:h-[52px]"><Pills<Side> label="Side" value={setup.side} options={[["front", "Front"], ["back", "Back"]]} onChange={(side) => setSetup({ ...setup, side })} disabled={locked} /></div>
        <LogoPicker of={kit} />
        {own && <label className="block space-y-2 text-sm font-medium"><span className="block">Brand name</span><input className={field} value={setup.name} placeholder={cleanName(source?.name)} maxLength={NAME_MAX} autoComplete="off" onChange={(e) => setSetup({ ...setup, name: cleanTyped(e.target.value, cleanWord) })} /></label>}
        <div className="grid grid-cols-[7.5rem_1fr] gap-3">
          <label className="space-y-2 text-sm font-medium"><span className="block">Big number</span><input className={field} value={setup.big} maxLength={BIG_MAX} autoComplete="off" onChange={(e) => setSetup({ ...setup, big: cleanTyped(e.target.value, cleanBig) })} /></label>
          <label className="space-y-2 text-sm font-medium"><span className="block">Short line</span><input className={field} value={setup.line} maxLength={LINE_MAX} autoComplete="off" onChange={(e) => setSetup({ ...setup, line: cleanTyped(e.target.value, cleanLine) })} /></label>
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium" aria-hidden>Ink</p>
          <div role="radiogroup" aria-label="Ink" className="flex flex-wrap gap-2">
            {inks.map((c, i) => <button key={c} type="button" role="radio" aria-checked={i === picked} aria-label={colorName(c)} disabled={locked} onClick={() => setSetup({ ...setup, ink: i })} className={cn("grid size-12 place-items-center rounded-full ring-1 ring-white/25 outline-none focus-visible:ring-3 focus-visible:ring-ring", i === picked && "ring-3 ring-foreground")} style={{ background: c }}>{i === picked && <LuCheck className="size-5 text-white" aria-hidden />}</button>)}
          </div>
          <p className="text-[13px] leading-relaxed text-muted-foreground">{inks.length > 1 ? "Your kit's colors, dark enough to print. The others go to the rosettes." : "Your kit's color, dark enough to print."} The seal shifts color as you tilt the note. A file has only its first color.</p>
        </div>

        {numbers && (
          <div className="border-t border-white/10 pt-6" aria-live="polite">
            <p className="font-heading text-2xl leading-tight font-extrabold tracking-[-0.03em]">{numbers.petals} petals, {numbers.weave} weaves, {numbers.knots} knots</p>
            <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">Read from this logo&apos;s outline. They shape the rosettes and the band, so another logo gets another note.</p>
          </div>
        )}

        <div className="space-y-3 border-t border-white/10 pt-6">
          <Button className="h-14 w-full rounded-full text-lg" disabled={!note || locked || staged !== "yes"} onClick={() => void save("video")}>{icon("video", LuDownload)}{saving("video") ? `${Math.round(busy!.done * 100)}%` : "Save the dive as a video"}</Button>
          <div className="grid grid-cols-3 gap-2">
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!note || locked} onClick={() => void save("svg")}>{icon("svg", LuPenTool)}SVG</Button>
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!note || locked} onClick={() => void save("pdf")}>{icon("pdf", LuFileText)}PDF</Button>
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!note || locked} onClick={() => void save("png")}>{icon("png", LuImage)}PNG</Button>
          </div>
          <Button variant="secondary" className="h-12 w-full rounded-full text-base" disabled={!url} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the link"}</Button>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The PDF has both sides at {NOTE.w} × {NOTE.h} mm. The PNG is {PNG_W} px wide, the video 1920 × 1080. Every note says it is not money. All of it is made in this browser and nothing is uploaded.</p>
        </div>
      </div>
    </main>
  );
}

/** What is being typed keeps the space at its end, or the next word could not start. */
const cleanTyped = (v: string, clean: (v: string) => string) => clean(v) + (/\s$/.test(v) && clean(v) ? " " : "");
