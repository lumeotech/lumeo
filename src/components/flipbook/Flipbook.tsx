"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuDownload, LuFileText, LuImagePlay, LuLink, LuLoaderCircle, LuPlay } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { artOf, bookOf, type Art, CLIP, CLIP_SECONDS, deskOf, FLIGHT, flick, flipbookLink, LEAVES, PAGES, PAPERS, printPdf, readFlipbookLink, SETUP, STEPS, STORIES, type PaperId, type Setup, type StoryId } from "@/lib/flipbook";
import { deliver } from "../ar/capture";
import { saveBlob, slug } from "../export";
import { logoImage } from "../logo-image";
import { LogoPicker, Pills, useKitLogo } from "../kit-logo";
import { deskView, drawFlat } from "./flat";
import type { Model, Stage } from "./stage";

/** Pages a second when the button flicks. */
const RATE = 22, /** How hard the thumb bends the pages up while the book rests. */ REST_CURL = 0.2, /** Milliseconds the real book takes to fade in over the flat one. */ FADE = 350, /** Canvas pixels to a screen pixel: 2 everywhere, or the edges of 50 thin leaves shimmer. */ SHARP = 2, GIF = { w: 640, h: 360, fps: 20 };
/** Lets the browser show what there is and take the clicks that wait. */
const breath = () => new Promise<void>((ok) => requestAnimationFrame(() => setTimeout(ok)));
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** /flipbook: a pocket book of 48 pages on which the logo moves, to flick on screen or to print. */
export default function Flipbook() {
  const kit = useKitLogo(() => readFlipbookLink(location.search, location.hash));
  const [setup, setSetup] = useState<Setup>(SETUP);
  const [page, setPage] = useState(0);
  /** "flat": the book is there as a flat picture; "yes": the stage is built; "live": it has drawn the book. */
  const [staged, setStaged] = useState<"no" | "flat" | "yes" | "live" | "no3d">("no");
  const [busy, setBusy] = useState<{ what: "video" | "gif"; done: number } | null>(null);
  const [sheet, setSheet] = useState<PaperId>("letter");
  const [copied, setCopied] = useState(false);
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), flat = useRef<HTMLCanvasElement>(null), stage = useRef<Stage | null>(null), model = useRef<Model | null>(null);
  // Where the thumb is, in leaves; every leaf follows it at its own time.
  const pos = useRef(0), turn = useRef(new Float32Array(LEAVES)), curl = useRef(REST_CURL), raf = useRef(0), playing = useRef(false), drag = useRef<{ x: number; pos: number } | null>(null), began = useRef(false);

  useEffect(() => { const { story, paper } = readFlipbookLink(location.search, location.hash); setSetup({ story, paper }); }, []);
  useEffect(() => { const again = () => location.reload(); addEventListener("hashchange", again); return () => removeEventListener("hashchange", again); }, []);
  const mark = kit.logo?.mark ?? null, name = kit.source?.name ?? "Logo";
  const [art, setArt] = useState<{ of: typeof mark; art: Art | null } | null>(null), logo = kit.source?.logo;
  useEffect(() => {
    let gone = false;
    if (mark && logo) void logoImage(logo).then(async (img) => { await breath(); if (!gone) setArt({ of: mark, art: img && artOf(mark, img) }); }, () => { if (!gone) setArt({ of: mark, art: null }); });
    return () => { gone = true; };
  }, [mark, logo]);
  const made = useMemo(() => { if (!mark || art?.of !== mark || !art.art?.layers.length || !kit.logo) return null; const book = bookOf(art.art, name, setup.story, kit.logo.colors, setup.paper === "brand"); return { book, desk: deskOf(book, kit.logo.colors) }; }, [art, mark, kit.logo, name, setup]);

  // Until the logo is read, a book in the kit's colors with nothing on its cover.
  const blank = useMemo(() => { const c = kit.source?.colors ?? [], book = bookOf({ layers: [], w: 1, h: 1, dots: [] }, name, setup.story, c, setup.paper === "brand"); return { book, desk: deskOf(book, c) }; }, [kit.source, name, setup]);
  const shown = made ?? blank;

  function paint() {
    const h = host.current;
    if (!stage.current || !model.current || !h?.clientHeight) return;
    model.current.pose(turn.current, pos.current, curl.current);
    stage.current.draw(deskView(h.clientWidth / h.clientHeight), [0, 0, 110]);
  }
  /** Runs until every leaf has come to rest. */
  function wake() {
    if (raf.current) return;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000), still = calm();
      last = now;
      if (playing.current) { pos.current = Math.min(PAGES, pos.current + dt * RATE); if (pos.current >= PAGES) playing.current = false; }
      const want = playing.current || drag.current ? 0.75 : REST_CURL;
      curl.current += (want - curl.current) * (still ? 1 : Math.min(1, dt * 9));
      let moving = playing.current || !!drag.current || Math.abs(want - curl.current) > 0.004;
      for (let i = 0; i < LEAVES - 1; i++) {
        const to = pos.current > i + 0.5 ? 1 : 0, d = to - turn.current[i];
        if (!d) continue;
        turn.current[i] = still ? to : Math.min(1, Math.max(0, turn.current[i] + Math.sign(d) * (dt / FLIGHT)));
        moving = true;
      }
      setPage(Math.min(LEAVES - 1, Math.round(pos.current)));
      paint();
      raf.current = moving ? requestAnimationFrame(tick) : 0;
    };
    raf.current = requestAnimationFrame(tick);
  }
  /** Ends on page 48, the finished logo. Without motion it goes there at once, and back to the cover the next time. */
  function flickIt() {
    if (calm()) pos.current = pos.current < PAGES ? PAGES : 0;
    else { if (pos.current > PAGES - 2) { pos.current = 0; turn.current.fill(0); } playing.current = true; }
    wake();
  }
  function go(to: number) { playing.current = false; pos.current = Math.min(LEAVES - 1, Math.max(0, to)); wake(); }

  const begun = staged !== "no";
  useEffect(() => {
    if (!begun) return;
    let gone = false, own: Stage | null = null;
    void (async () => {
      await breath();
      const { openStage } = await import("./stage");
      if (gone || !canvas.current) return;
      own = openStage(canvas.current, 1024);
      const m = own.add();
      await own.ready();
      if (gone) return;
      stage.current = own; model.current = m;
      setStaged("yes");
    })().catch(() => { if (!gone) setStaged("no3d"); });
    return () => { gone = true; cancelAnimationFrame(raf.current); raf.current = 0; own?.close(); stage.current = null; model.current = null; };
  }, [begun]);
  const up = staged === "yes" || staged === "live", live = staged === "live";
  // The flat book is there at once, and stays where there is no 3D.
  useEffect(() => {
    const h = host.current;
    if (!h) return;
    const fit = () => {
      if (!h.clientWidth || !h.clientHeight) return;
      if (live) { stage.current?.size(h.clientWidth, h.clientHeight, SHARP); return paint(); }
      const c = flat.current;
      if (c) { c.width = h.clientWidth * SHARP; c.height = h.clientHeight * SHARP; drawFlat(c, shown.book, shown.desk, REST_CURL); setStaged((v) => (v === "no" ? "flat" : v)); }
    };
    fit();
    const watch = new ResizeObserver(fit); watch.observe(h);
    return () => watch.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, shown]);
  useEffect(() => {
    if (!up || !made || !stage.current || !model.current) return;
    const h = host.current!;
    stage.current.size(h.clientWidth, h.clientHeight, SHARP); stage.current.floor(made.desk); model.current.show(made.book);
    // The first book plays once by itself, when it has faded in; after a change the new one does.
    pos.current = 0; turn.current.fill(0); playing.current = false; paint();
    setStaged("live");
    if (began.current) return flickIt();
    began.current = true;
    if (calm()) return;
    const start = setTimeout(() => { if (!drag.current && !pos.current) flickIt(); }, FADE);
    return () => clearTimeout(start);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [up, made]);

  const file = `${slug(name)}-flipbook`, shared = kit.share(), link = shared && typeof location !== "undefined" ? flipbookLink(location.origin, setup, shared) : "";
  async function save(what: "video" | "gif") {
    if (!made || busy) return;
    const c = document.createElement("canvas"), [w, h] = what === "gif" ? [GIF.w * 2, GIF.h * 2] : [1920, 1080];
    let own: Stage | null = null;
    playing.current = false;
    setBusy({ what, done: 0 });
    try {
      const [{ openStage }, video, { encodeGif }] = await Promise.all([import("./stage"), import("../video"), import("../design/gif-render")]);
      if (what === "video" && !video.canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari, or save the GIF.");
      c.width = w; c.height = h;
      const s = (own = openStage(c, 1840)), m = s.add(), v = deskView(w / h), note = (done: number) => setBusy({ what, done });
      s.size(w, h); s.floor(made.desk); m.show(made.book); await s.ready();
      const at = (t: number) => { const p = flick(t - CLIP.wait, CLIP.rate); m.pose(p.turn, p.pos, 0.2 + 0.55 * Math.min(1, Math.max(0, t / CLIP.wait)) * Math.min(1, Math.max(0, (CLIP_SECONDS - CLIP.hold - t) * 3))); s.draw(v, [0, 0, 110]); };
      if (what === "video") { const out = await video.encode(c, CLIP_SECONDS, at, note, null, 60, 14_000_000); await deliver(out.blob, `${file}.${out.ext}`); }
      else saveBlob(await encodeGif({ width: GIF.w, height: GIF.h, frames: Math.round(CLIP_SECONDS * GIF.fps), fps: GIF.fps, paint: (x, i) => { at(i / GIF.fps); x.imageSmoothingQuality = "high"; x.drawImage(c, 0, 0, GIF.w, GIF.h); } }, note), `${file}.gif`);
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
    finally { own?.close(); setBusy(null); }
  }
  const print = () => { if (made) saveBlob(new Blob([printPdf(made.book, sheet).slice()], { type: "application/pdf" }), `${file}-${sheet}.pdf`); };
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "It opens this flipbook with this logo." }); }
    catch { toast.error("The browser did not allow copying."); }
  }

  if (kit.broken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or make your own.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/flipbook">Make your own</a></Button>
      </main>
    );
  }
  const empty = !!kit.logo && (!mark || (art?.of === mark && !made)), ready = !!made && live, locked = !!busy, where = page === 0 ? "Cover" : page > PAGES ? "Back" : `Page ${page}`;
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
      <section ref={host} aria-label="Flipbook" className="relative h-[26rem] overflow-hidden select-none sm:h-[36rem] lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]" style={{ background: shown.desk }}>
        <canvas ref={flat} aria-hidden className="absolute inset-0 size-full" />
        <canvas ref={canvas} role="img" aria-label={`A flipbook of the ${name} logo. ${where}.`} style={{ transitionDuration: `${FADE}ms` }} className={cn("absolute inset-0 size-full cursor-grab touch-pan-y transition-opacity active:cursor-grabbing motion-reduce:transition-none", !live && "opacity-0")}
          onPointerDown={(e) => { if (!ready) return; e.currentTarget.setPointerCapture(e.pointerId); playing.current = false; drag.current = { x: e.clientX, pos: pos.current }; wake(); }}
          onPointerMove={(e) => { const d = drag.current; if (d) pos.current = Math.min(LEAVES - 1, Math.max(0, d.pos + ((d.x - e.clientX) / Math.min(620, host.current!.clientWidth * 0.8)) * LEAVES)); }}
          onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} />
        {empty ? <p className="absolute inset-0 grid place-content-center bg-neutral-950/80 p-8 text-center text-white" role="status">This logo has no clear shape. Pick another kit, or upload a logo with a see-through background.</p>
          : staged === "no3d" && <p className="absolute inset-x-4 bottom-4 rounded-2xl bg-neutral-950 px-5 py-3.5 text-sm text-white" role="status">This browser cannot flick the book (it needs WebGL). The print file still downloads.</p>}
        {ready && (
          <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-3 p-4">
            <label className="flex h-12 min-w-0 flex-1 items-center gap-3 rounded-full bg-neutral-950 px-5 text-[13px] font-medium text-white sm:max-w-xs">
              <span className="w-14 shrink-0 tabular-nums">{where}</span>
              <input type="range" min={0} max={LEAVES - 1} step={1} value={page} aria-label="Page" aria-valuetext={where} onChange={(e) => go(Number(e.target.value))} className="h-11 w-full min-w-0 accent-white outline-none focus-visible:ring-3 focus-visible:ring-white/60" />
            </label>
            <Button className="h-12 rounded-full bg-white px-6 text-base text-neutral-950 hover:bg-neutral-200 focus-visible:ring-neutral-950" onClick={flickIt}><LuPlay aria-hidden />Flick it</Button>
          </div>
        )}
      </section>

      <div className="space-y-6 px-5 py-8 lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Flipbook</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">48 little pages, and your logo moves. Drag across the book to flick it by hand, or print it and flick the real one.</p>
        </div>
        <LogoPicker of={kit} />
        <div className="space-y-2">
          <Pills<StoryId> label="Story" value={setup.story} options={STORIES.map((s) => [s.id, s.name] as const)} onChange={(story) => setSetup({ ...setup, story })} disabled={locked} />
          <p className="text-[13px] text-muted-foreground">{STORIES.find((s) => s.id === setup.story)!.about}</p>
        </div>
        <Pills<Setup["paper"]> label="Paper" value={setup.paper} options={[["white", "White"], ["brand", "Brand color"]]} onChange={(paper) => setSetup({ ...setup, paper })} disabled={locked} />

        <div className="space-y-3 border-t border-white/10 pt-6">
          <Pills<PaperId> label="Print it" value={sheet} options={(Object.keys(PAPERS) as PaperId[]).map((k) => [k, PAPERS[k].name] as const)} onChange={setSheet} />
          <Button className="h-12 w-full rounded-full text-base" disabled={!made} onClick={print}><LuFileText aria-hidden />Print file (PDF)</Button>
          <ol className="list-decimal space-y-1 pl-5 text-[13px] leading-relaxed text-muted-foreground">{STEPS.map((s) => <li key={s}>{s}</li>)}</ol>
          <p className="text-[13px] leading-relaxed text-muted-foreground">Color fades print as one flat color.</p>
        </div>

        <div className="space-y-3 border-t border-white/10 pt-6">
          <div className="grid grid-cols-2 gap-2">
            {([["video", "Video", LuDownload], ["gif", "GIF", LuImagePlay]] as const).map(([what, label, Icon]) => (
              <Button key={what} variant="secondary" className="h-12 rounded-full text-base" disabled={!ready || locked} onClick={() => void save(what)}>{busy?.what === what ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <Icon aria-hidden />}{busy?.what === what ? `${Math.round(busy.done * 100)}%` : label}</Button>
            ))}
          </div>
          <Button variant="secondary" className="h-12 w-full rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the link"}</Button>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The video is {CLIP_SECONDS.toFixed(0)} seconds in 1920 × 1080. Everything is made in this browser and nothing is uploaded. The link carries the logo inside it.</p>
        </div>
      </div>
    </main>
  );
}
