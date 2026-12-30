"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuDownload, LuImage, LuLink, LuLoaderCircle, LuPuzzle, LuScissors, LuSquare, LuSun } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { clock, DAY, glassLink, glassOf, groundOf, inches, PAPERS, patternPdf, patternSvg, packMark, PIECES, readGlassLink, sheetOf, SIZES, sunAt, tilesOf, unpackMark, type Frame, type Glass as Cut, type Paper, type Size } from "@/lib/glass";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { LogoPicker, Pills, useKitLogo } from "../kit-logo";
import { layOut } from "./pattern";
import type { Scene, Stage, View } from "./stage";

/** Seconds a day takes, on the stage and in the video, and how long the pieces take to come apart and lie down. */
const CLIP = 8, APART = 2.6, FPS = 30, PASSES = 12;
const ROOM: Scene["room"] = { up: 1.03, wall: { x: 1.02, turn: 0.77 } };
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const ease = (v: number) => { const k = Math.min(1, Math.max(0, v)); return k * k * (3 - 2 * k); };
const sceneAt = (hour: number): Scene => ({ room: ROOM, sun: sunAt(hour), lamps: (hour - 12) * 0.05 });

/** The window at the left with the floor its light crosses, whatever the shape of the picture. */
function viewOf(aspect: number): View {
  const far = 6.5, up = 2.9, high = [-1.42, 2.3], wide = [-1.08, aspect > 1.2 ? 2.75 : 1.75], tall = Math.max(high[1] - high[0], (wide[1] - wide[0]) / aspect);
  return { eye: [0.6, up, far], at: [0.6, up, 0], fov: (2 * Math.atan(tall / 2 / far) * 180) / Math.PI, shift: [((wide[0] + wide[1]) / 2 - 0.6) / tall, ((high[0] + high[1]) / 2 - up) / tall] };
}

/** /glass: the logo as a leaded window, its light on the floor, and the pattern to cut it from. */
export default function Glass() {
  const of = useKitLogo(() => ({ kit: readGlassLink(location.search, "").kit, packed: null })), { logo } = of;
  const [frame, setFrame] = useState<Frame>("arch");
  const [want, setWant] = useState<number>(PIECES.start);
  const [hour, setHour] = useState<number>(DAY.start);
  const [glass, setGlass] = useState<{ of: unknown; cut: Cut | null } | null>(null);
  const [staged, setStaged] = useState<"no" | "yes" | "no3d">("no");
  const [playing, setPlaying] = useState(false);
  const [pieces, setPieces] = useState(false);
  const [size, setSize] = useState<Size>(18);
  const [paper, setPaper] = useState<Paper>("letter");
  const [busy, setBusy] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [broken, setBroken] = useState(false);
  const [came, setCame] = useState<{ name: string; kit: string[] } | null>(null);
  const [still, setStill] = useState(false);
  const host = useRef<HTMLDivElement>(null), room = useRef<HTMLCanvasElement>(null), table = useRef<HTMLCanvasElement>(null), title = useRef<HTMLHeadingElement>(null);
  const run = useRef({ stage: null as Stage | null, w: 1, h: 1, hour: DAY.start as number, raf: 0, fine: 0 as unknown as ReturnType<typeof setTimeout>, drag: null as { x: number; y: number; hour: number; on: boolean } | null });

  useEffect(() => { const l = readGlassLink(location.search, location.hash); setFrame(l.frame); setWant(l.pieces); setHour(l.hour); run.current.hour = l.hour; setStill(calm());
    if (!l.packed) return;
    const mark = unpackMark(l.packed);
    if (!mark) return setBroken(true);
    setCame(mark);
    of.file(new File([mark.svg], `${mark.name}.svg`, { type: "image/svg+xml" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Another link pasted into this tab may change only the part after the #, which does not load the page by itself.
  useEffect(() => { const again = () => location.reload(); addEventListener("hashchange", again); return () => removeEventListener("hashchange", again); }, []);
  // A logo out of a link comes without its kit, so the link brings the kit's colors.
  const tint = logo ? (!logo.source.id && logo.source.name === came?.name ? came.kit : logo.colors) : [];
  // Cutting takes up to a second, so it waits until the slider rests.
  useEffect(() => {
    if (!logo) return;
    const t = setTimeout(() => setGlass({ of: logo, cut: logo.mark && glassOf(logo.mark, frame, want, groundOf(logo.mark.colors, tint)) }), 160);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logo, frame, want]);
  const cut = glass?.of === logo ? glass?.cut ?? null : null, uncut = !!glass && glass.of === logo && !cut;

  /** One pass while something moves; the clean picture as soon as it rests. */
  function draw() {
    const r = run.current, s = r.stage;
    if (!s) return;
    const view = viewOf(r.w / r.h), at = r.hour;
    s.draw(view, sceneAt(at));
    clearTimeout(r.fine);
    r.fine = setTimeout(() => { if (r.stage === s) s.draw(view, sceneAt(at), PASSES); }, 140);
  }
  const stop = () => { cancelAnimationFrame(run.current.raf); run.current.raf = 0; setPlaying(false); };
  const sun = (h: number) => { run.current.hour = Math.min(DAY.max, Math.max(DAY.min, h)); setHour(run.current.hour); draw(); };
  function day() {
    if (playing) return stop();
    setPieces(false);
    // Without motion the button moves the sun on, an hour and a half at a time.
    if (calm()) return sun(run.current.hour + 1.5 > DAY.max ? DAY.min : run.current.hour + 1.5);
    const from = performance.now(), at = run.current.hour < DAY.max - 0.2 ? run.current.hour : DAY.min, secs = Math.max(1.5, (CLIP * (DAY.max - at)) / (DAY.max - DAY.min));
    setPlaying(true);
    const tick = () => { const t = (performance.now() - from) / 1000 / secs; sun(at + (DAY.max - at) * Math.min(1, t)); if (t < 1) run.current.raf = requestAnimationFrame(tick); else stop(); };
    run.current.raf = requestAnimationFrame(tick);
  }

  useEffect(() => {
    let gone = false, watch: ResizeObserver | null = null;
    const r = run.current;
    // No room to show, but the pattern needs no 3D.
    const without = () => { setStaged("no3d"); setPieces(true); };
    void import("./stage").then(({ openStage }) => {
      const h = host.current;
      if (gone || !room.current || !h) return;
      try { r.stage = openStage(room.current, matchMedia("(pointer: coarse)").matches ? 1024 : 2048); } catch { return without(); }
      const fit = () => {
        if (!h.clientWidth || !h.clientHeight) return;
        // Every point of the picture is traced, so a large screen gets fewer of them.
        const k = Math.min(2, devicePixelRatio || 1, Math.sqrt(2.6e6 / (h.clientWidth * h.clientHeight)));
        r.w = Math.round(h.clientWidth * k); r.h = Math.round(h.clientHeight * k);
        r.stage?.size(r.w, r.h); draw();
      };
      watch = new ResizeObserver(fit);
      watch.observe(h);
      fit();
      setStaged("yes");
    }, without);
    return () => { gone = true; cancelAnimationFrame(r.raf); clearTimeout(r.fine); watch?.disconnect(); r.stage?.close(); r.stage = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (staged === "yes" && cut) { run.current.stage?.wear(cut); draw(); } }, [staged, cut]);

  // The pieces come apart on the table, then lie down as the pattern.
  useEffect(() => {
    const c = table.current, h = host.current;
    if (!pieces || !cut || !c || !h) return;
    const x = c.getContext("2d")!, font = getComputedStyle(title.current!).fontFamily, from = performance.now();
    let raf = 0, done = calm();
    const lay = () => {
      const k = Math.min(2, devicePixelRatio || 1), w = Math.round(h.clientWidth * k), H = Math.round(h.clientHeight * k), t = done ? APART : (performance.now() - from) / 1000;
      if (c.width !== w || c.height !== H) { c.width = w; c.height = H; }
      layOut(x, cut, w, H, { apart: ease(t / 0.55) * (1 - ease((t - 1.75) / 0.4)), paper: ease((t - 2.05) / 0.4), time: t, font });
      done = t >= APART;
      if (!done) raf = requestAnimationFrame(lay);
    };
    lay();
    const watch = new ResizeObserver(() => { if (done) lay(); });
    watch.observe(h);
    return () => { cancelAnimationFrame(raf); watch.disconnect(); };
  }, [pieces, cut]);

  const name = of.source?.name ?? "Logo", file = `${slug(name)}-stained-glass`, packed = useMemo(() => (cut && logo && !logo.source.id ? packMark(cut, logo.source.name, tint) : ""), [cut, logo]); // eslint-disable-line react-hooks/exhaustive-deps
  const kit = logo?.source.id, link = cut && (kit || packed) ? glassLink(location.origin, kit ? { id: kit } : { packed }, { frame, pieces: want, hour }) : "";
  const sheet = useMemo(() => cut && sheetOf(cut, size, name), [cut, size, name]), pages = sheet ? tilesOf(sheet, paper).pages.length : 0;
  async function pattern(kind: "pdf" | "svg") {
    if (!sheet) return;
    try { await deliver(kind === "pdf" ? new Blob([patternPdf(sheet, paper) as BlobPart], { type: "application/pdf" }) : new Blob([patternSvg(sheet)], { type: "image/svg+xml" }), `${file}-${size}in${kind === "pdf" ? `-${paper}` : ""}.${kind}`); }
    catch (e) { toast.error((e as Error).message || "The file could not be made."); }
  }
  async function save(kind: "video" | "png") {
    if (!cut || busy !== null) return;
    const canvas = document.createElement("canvas"), at = run.current.hour;
    let own: Stage | null = null;
    setBusy(0); stop();
    try {
      const [{ openStage }, video] = await Promise.all([import("./stage"), import("../video")]);
      if (kind === "video" && !video.canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      own = openStage(canvas);
      own.size(1920, 1080);
      own.wear(cut);
      const s = own, view = viewOf(16 / 9);
      if (kind === "video") {
        const on = (t: number) => DAY.min + (DAY.max - DAY.min) * Math.min(1, t / CLIP);
        // Half a frame of movement in every frame, like a camera.
        const got = await video.encode(canvas, CLIP, (t) => s.draw(view, (k) => sceneAt(on(t + (k * 0.5) / FPS)), 6), setBusy, null, FPS, 14_000_000);
        await deliver(got.blob, `${file}.${got.ext}`);
      } else {
        s.draw(view, sceneAt(at), 32);
        const blob = await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("The browser could not make the picture."))), "image/png"));
        await deliver(blob, `${file}.png`);
      }
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
    finally { own?.close(); setBusy(null); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "It opens this window at this time of day." }); }
    catch { toast.error("The browser did not allow copying."); }
  }

  if (broken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or make a window from your own logo.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/glass">Make your window</a></Button>
      </main>
    );
  }
  const why = !logo?.mark ? "There is no logo to see in this file. Try another PNG or SVG."
    : "This logo cannot be cut from glass. Its lines, gaps or letters are too fine for the lead around them. Try a simpler version, such as the icon without the name.";
  const ready = !!cut && staged !== "no", locked = busy !== null, flat = staged === "no3d";
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="lg:sticky lg:top-16 lg:flex lg:h-[calc(100svh-4rem)] lg:flex-col">
        <section ref={host} aria-label="Preview" className={cn("relative h-[25rem] touch-pan-y overflow-hidden bg-[#E9EAEC] select-none sm:h-[34rem] lg:h-auto lg:min-h-0 lg:flex-1", !pieces && "cursor-ew-resize")}
          onPointerDown={(e) => { if (pieces || !ready || (e.target as HTMLElement).closest("button")) return; run.current.drag = { x: e.clientX, y: e.clientY, hour, on: false }; }}
          onPointerMove={(e) => { const d = run.current.drag; if (!d) return; if (!d.on) { if (Math.abs(e.clientX - d.x) < 6) return; d.on = true; stop(); e.currentTarget.setPointerCapture(e.pointerId); } sun(d.hour - ((e.clientX - d.x) / e.currentTarget.clientWidth) * 7); }}
          onPointerUp={() => { run.current.drag = null; }} onPointerCancel={() => { run.current.drag = null; }} onPointerLeave={() => { run.current.drag = null; }}>
          <canvas ref={room} className={cn("absolute inset-0 size-full", (!ready || pieces) && "invisible")} role="img" aria-label={`The ${name} logo as a stained glass window, its light on the floor at ${clock(hour)}`} />
          {cut && <canvas ref={table} className={cn("absolute inset-0 size-full", !pieces && "invisible")} role="img" aria-label={`The window as a pattern of ${cut.pieces.length} numbered pieces`} aria-hidden={!pieces} />}
          {(!ready || uncut) && (
            <p className="absolute top-1/2 left-1/2 w-max max-w-[min(27rem,calc(100%-2rem))] -translate-1/2 rounded-3xl bg-neutral-950 px-6 py-5 text-center text-white" role="status">
              {uncut ? why : <LuLoaderCircle className="size-7 motion-safe:animate-spin" aria-label="Cutting the glass" />}
            </p>
          )}
          {ready && !flat && <Button className="absolute top-3 right-3 h-11 rounded-full bg-neutral-950 text-white hover:bg-neutral-800" aria-pressed={pieces} onClick={() => { stop(); setPieces(!pieces); }}>{pieces ? <LuSun aria-hidden /> : <LuPuzzle aria-hidden />}{pieces ? "Back to the room" : "Take it apart"}</Button>}
        </section>
        {flat ? <p className="px-5 py-4 text-[15px] lg:px-7" role="status">This browser cannot show the room (it needs WebGL 2). The cutting pattern still works.</p> : (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-white/10 px-5 py-4 lg:border-b-0 lg:px-7">
            <Button className="h-14 w-full rounded-full px-7 font-heading text-lg font-extrabold tracking-[-0.02em] sm:w-auto" disabled={!ready || locked} onClick={day}>{playing ? <LuSquare aria-hidden /> : <LuSun aria-hidden />}{playing ? "Stop the sun" : still ? "Move the sun on" : "Let the sun in"}</Button>
            <div className="min-w-0 flex-1 basis-56">
              <div className="flex items-baseline justify-between text-sm"><label htmlFor="glass-hour" className="font-medium">Time of day</label><span className="text-base font-medium tabular-nums">{clock(hour)}</span></div>
              <input id="glass-hour" type="range" min={DAY.min} max={DAY.max} step={1 / 12} value={hour} aria-valuetext={clock(hour)} disabled={!ready || locked} onChange={(e) => { stop(); setPieces(false); sun(+e.target.value); }} className="h-11 w-full accent-orange-500" />
            </div>
          </div>
        )}
      </div>

      <div className="space-y-6 px-5 py-8 lg:px-7 [&_[role=radiogroup]]:h-13">
        <div>
          <h1 ref={title} className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Your logo,<br />in stained glass</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Cut into real glass pieces and set in lead. Drag the room, or the time of day, and its colors cross the floor.</p>
        </div>
        <LogoPicker of={of} />
        <Pills label="Window" value={frame} options={[["arch", "Arch"], ["round", "Round"], ["square", "Square"]] as const} onChange={setFrame} />
        <div className="space-y-1">
          <div className="flex items-baseline justify-between text-sm"><label htmlFor="glass-pieces" className="font-medium">Pieces of glass</label><span className="text-muted-foreground tabular-nums">{cut ? cut.pieces.length : want}</span></div>
          <input id="glass-pieces" type="range" min={PIECES.min} max={PIECES.max} value={want} onChange={(e) => setWant(+e.target.value)} className="h-11 w-full accent-orange-500" />
          {cut && cut.pieces.length > want && <p className="text-[13px] text-muted-foreground">This logo needs at least {cut.pieces.length} pieces.</p>}
        </div>
        {cut?.bolder && <p className="text-[13px] leading-relaxed text-muted-foreground">Its thinnest lines are drawn bolder, so they can be cut from glass.</p>}

        <div className="space-y-5 border-t border-white/10 pt-6">
          <div>
            <h2 className="font-heading text-2xl font-extrabold tracking-[-0.03em]">Build the real one</h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{sheet ? `${paper === "a4" ? `${Math.round(sheet.w)} × ${Math.round(sheet.h)} mm` : `${inches(sheet.w)} × ${inches(sheet.h)} in`}, ${sheet.pieces.length} numbered pieces at true size. Prints on ${pages} ${pages === 1 ? "page" : "pages"} of ${PAPERS[paper].name}, plus a list of every piece.` : "A cutting pattern with numbered pieces, at true size."}</p>
          </div>
          <Pills label="Longest side" value={String(size)} options={SIZES.map((s) => [String(s), `${s} in`] as const)} onChange={(v) => setSize(+v as Size)} />
          <Pills label="Paper" value={paper} options={[["letter", "US Letter"], ["a4", "A4"]] as const} onChange={setPaper} />
          <div className="grid grid-cols-2 gap-2">
            <Button className="h-12 rounded-full text-base" disabled={!cut} onClick={() => void pattern("pdf")}><LuScissors aria-hidden />Pattern PDF</Button>
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!cut} onClick={() => void pattern("svg")}><LuDownload aria-hidden />Pattern SVG</Button>
          </div>
        </div>

        <div className="space-y-3 border-t border-white/10 pt-6">
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!ready || flat || locked} onClick={() => void save("video")}>{locked ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuDownload aria-hidden />}{locked ? `${Math.round(busy! * 100)}%` : "Video"}</Button>
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!ready || flat || locked} onClick={() => void save("png")}><LuImage aria-hidden />Picture</Button>
          </div>
          <Button variant="secondary" className="h-12 w-full rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the link"}</Button>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The video is 1920 × 1080 and runs a whole day in {CLIP} seconds. The picture shows the room as it is now. All of it is made in this browser and nothing is uploaded.</p>
        </div>
      </div>
    </main>
  );
}
