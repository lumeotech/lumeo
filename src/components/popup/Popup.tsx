"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuClapperboard, LuImage, LuLink, LuLoaderCircle, LuPrinter, LuScissors } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { logoColors, type Img } from "@/lib/embroider";
import { dressOf, LAYERS, popupLink, readPopupLink, START, STRIP, type Dress, type PaperLook, type PopUp, type Setup } from "@/lib/popup";
import { PAPERS, STEPS, type Job, type PaperId } from "@/lib/popup-files";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { LogoPicker, Pills, useKitLogo, type KitLogo } from "../kit-logo";
import { logoImage } from "../logo-image";
import { drawingOf, printSheet } from "./art";
import { drawFlat, flatOf } from "./flat";
import type { PopupAnswer, PopupAsk } from "./popup.worker";
import { openStage, stageReady, type Stage, type View } from "./stage";

/** One logo's card in its colors. */
type Made = { of: KitLogo; layers: number; card: PopUp | null; /** Rough, only to look at. */ draft: boolean; img: Img; /** The logo's own colors. */ own: string[]; /** Printed as a picture: it has several colors, or sits on a plate. */ picture: boolean };
/** Views of the light in the finished picture, and in a moving one: fewer and coarser when a computer can't keep up. */
const FINE = 168, SHOWN = 40, MOVING = [[10, 0.8], [8, 0.62], [6, 0.5], [4, 0.42]] as const;
const CLIP = 8, FPS = 30, YAW = -22, SIDE = 48;
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const toward = (az: number, el: number): [number, number, number] => { const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180; return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]; };
/** The camera looks a little further down on a card that is shut. */
function viewOf(open: number, yaw: number, aspect: number, sun = 34, lower = 0): View {
  const flat = 1 - Math.min(1, open / 90), at: View["at"] = [0, 44 - 26 * flat - lower, 16 + 30 * flat], away = toward(yaw, 15 + 20 * flat), far = 392 * Math.max(1.08, 1.5 / aspect);
  return { at, eye: [at[0] + away[0] * far, at[1] + away[1] * far, at[2] + away[2] * far], fov: 28, open, wall: 130, sun: toward(sun, 38) };
}
/** Lets the page draw a frame; a tab nobody looks at draws none, so it does not wait for long. */
const pause = () => new Promise<void>((ok) => { const late = setTimeout(ok, 120); requestAnimationFrame(() => { clearTimeout(late); setTimeout(ok); }); });
const dressIn = (m: Made, paper: PaperLook) => dressOf(m.of.colors.length ? m.of.colors : m.own, m.own, !!m.card?.logo.plate, m.layers, paper);
const smooth = (v: number) => { const k = Math.min(1, Math.max(0, v)); return k * k * (3 - 2 * k); };
/** The saved video: it snaps open, the light goes round it, it shuts and snaps open again. */
function openAt(t: number): number {
  const snap = (s: number) => (s <= 0 ? 0 : 90 - 90 * Math.exp(-16 * s) * Math.cos(17 * s));
  return t < 4.4 ? snap(t - 0.4) : t < 4.9 ? 90 * (1 - Math.min(1, (t - 4.4) / 0.3) ** 2.4) : snap(t - 4.9);
}

/** /popup: the logo as a pop-up card, on screen and as a file to print, cut and fold. */
export default function Popup() {
  const of = useKitLogo(() => readPopupLink(location.search, location.hash)), { logo } = of;
  const [set, setSet] = useState<Setup>(START);
  const [page, setPage] = useState<PaperId>("letter");
  const [made, setMade] = useState<Made | null>(null);
  const [staged, setStaged] = useState<"no" | "yes" | "no3d">("no");
  const [failed, setFailed] = useState(false);
  /** The stage has drawn its first picture: until then the page shows the flat one, which needs no graphics driver. */
  const [live, setLive] = useState(false);
  const [open, setOpen] = useState(0);
  const [goal, setGoal] = useState(0);
  const [busy, setBusy] = useState<{ kind: "pdf" | "svg" | "video" | "png"; part: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), quick = useRef<HTMLCanvasElement>(null), flat = useRef<HTMLCanvasElement>(null), grab = useRef<number | null>(null);
  const run = useRef({ stage: null as Stage | null, begin: null as (() => void) | null, dressed: false, live: false, flat: null as (() => void) | null, open: 0, goal: 0, speed: 0, yaw: YAW, dirty: true, done: 0, batch: 4, level: 0, slow: 0, last: 0, raf: 0, shown: false, lower: 0 });
  const engine = useRef<{ worker: Worker; ask: (q: DistributiveOmit<PopupAsk, "id">, draft?: (a: PopupAnswer) => void) => Promise<PopupAnswer>; img: Img | null; /** The card that can be cut, once it is worked out. */ real: Promise<Made | null> } | null>(null);

  useEffect(() => { const l = readPopupLink(location.search, location.hash); setSet({ layers: l.layers, paper: l.paper }); if (!/^(en-US|en-CA|en$|es-MX|fil)/.test(navigator.language)) setPage("a4"); }, []);
  // Another link pasted into this tab may change only the part after the #, which does not load the page by itself.
  useEffect(() => { const again = () => location.reload(); addEventListener("hashchange", again); return () => removeEventListener("hashchange", again); }, []);
  useEffect(() => {
    const worker = new Worker(new URL("./popup.worker.ts", import.meta.url), { type: "module" }), waiting = new Map<number, { end: (a: PopupAnswer) => void; draft?: (a: PopupAnswer) => void }>();
    let n = 0;
    worker.onmessage = ({ data }: MessageEvent<PopupAnswer>) => { const w = waiting.get(data.id); if (data.draft) return w?.draft?.(data); waiting.delete(data.id); w?.end(data); };
    worker.onerror = () => setFailed(true);
    engine.current = { worker, img: null, real: Promise.resolve(null), ask: (q, draft) => new Promise((ok, no) => { waiting.set(++n, { end: (a) => (a.error ? no(new Error(a.error)) : ok(a)), draft }); worker.postMessage({ ...q, id: n }); }) };
    return () => { worker.terminate(); engine.current = null; };
  }, []);
  useEffect(() => {
    const e = engine.current;
    if (!logo?.mark || !e) return;
    let gone = false;
    e.real = (async () => {
      const known = made?.of === logo ? made.img : null;
      // The page breathes between the steps: each of them takes a slow computer a good part of a second.
      if (!known) await pause();
      const img = known ?? await logoImage(logo.source.logo);
      if (gone || !img) return null;
      if (!known) await pause();
      const own = logoColors(img, 4), show = (card: PopUp | null, draft: boolean) => { const made: Made = { of: logo, layers: set.layers, card, draft, img, own, picture: !!card?.logo.plate || own.length > 1 }; if (!gone) setMade(made); return made; };
      // While there is no stage yet, a rough card comes first. The real one takes its place a moment later.
      const asked = e.ask({ img: e.img === img ? null : img, layers: set.layers, draft: !run.current.live }, (a) => { if (!run.current.live) show(a.card ?? null, true); });
      e.img = img;
      setTimeout(() => run.current.begin?.());
      return show((await asked).card ?? null, false);
    })();
    e.real.catch(() => { if (!gone) setFailed(true); });
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logo, set.layers]);
  const card = made?.of === logo ? made?.card ?? null : null, plate = !!card?.logo.plate;
  const dress = useMemo(() => (made ? dressIn(made, set.paper) : null), [made, set.paper]);
  const drawing = useMemo(() => (made?.card && !made.draft ? drawingOf(made.card) : null), [made]);

  const flatShape = useMemo(() => (made?.card && !live ? flatOf(made.card, made.picture ? made.img : null) : null), [made, live]);

  /** Puts the card, its print and its colors on a stage. */
  function dressStage(s: Stage, m: Made, d: Dress, dots = 2136, art = drawing) {
    if (!m.card || !art) return;
    const sheet = document.createElement("canvas"); sheet.width = dots; sheet.height = Math.round((dots * 254) / 178);
    printSheet(sheet, m.card, art, { paper: d.sheet, inks: d.inks, logo: m.picture ? m.img : null });
    // No ribbon as in the film: on this page the card is what the print file makes.
    s.card(0, m.card); s.print(0, sheet); s.look(0, { paper: d.sheet, behind: d.behind, ribbon: null, table: d.world, wall: d.world });
  }
  /** Runs while the card moves, then until the picture is finished. */
  function go() {
    const r = run.current;
    if (r.raf) return;
    r.last = performance.now();
    const tick = () => {
      r.raf = 0;
      const c = canvas.current, stage = r.dressed ? r.stage : null, now = performance.now(), gap = now - r.last;
      r.last = now;
      if (!c || (!stage && !r.flat)) return;
      const moving = Math.abs(r.goal - r.open) > 0.04 || Math.abs(r.speed) > 0.5, view = () => viewOf(r.open, r.yaw, c.width / c.height, 34, r.lower);
      if (moving) {
        for (let left = Math.min(0.05, gap / 1000); left > 0; left -= 0.004) { const dt = Math.min(0.004, left); r.speed += ((r.goal - r.open) * 210 - r.speed * 17) * dt; r.open = Math.max(0, r.open + r.speed * dt); if (r.open === 0) r.speed = Math.max(0, r.speed); }
        setOpen(Math.round(r.open));
      } else if (r.open !== r.goal) { r.open = r.goal; r.speed = 0; r.dirty = true; setOpen(Math.round(r.goal)); }
      if (!r.live && (moving || r.dirty)) r.flat?.();
      if (!stage) { r.dirty = false; if (moving) r.raf = requestAnimationFrame(tick); return; }
      if (moving || r.dirty) {
        const [n, scale] = MOVING[r.level];
        stage.draw(0, view, n, { from: 0, to: n, scale });
        // Two late frames in a row: this computer gets a lighter picture while things move.
        r.slow = gap > 28 && r.done === 0 ? r.slow + 1 : 0; if (r.slow > 2 && r.level < MOVING.length - 1) { r.level++; r.slow = 0; }
        r.done = 0; r.dirty = false; shown();
      } else if (r.done < FINE) {
        if (r.done) r.batch = gap > 40 ? Math.max(1, r.batch >> 1) : gap < 22 ? Math.min(16, r.batch + 1) : r.batch;
        const to = Math.min(FINE, r.done + r.batch);
        stage.draw(0, view, FINE, { from: r.done, to, scale: 1, quiet: to < SHOWN }); r.done = to; if (to >= SHOWN) shown();
      } else return;
      r.raf = requestAnimationFrame(tick);
    };
    // The stage has a picture: it takes over from the flat one.
    function shown() { if (!r.live) { r.live = true; setLive(true); } }
    r.raf = requestAnimationFrame(tick);
  }
  function openTo(v: number, at = false) { const r = run.current; r.goal = v; setGoal(v); if (at || calm()) { r.open = v; r.speed = 0; r.dirty = true; setOpen(Math.round(v)); } go(); }
  function turnTo(v: number) { const r = run.current; r.yaw = Math.max(-SIDE, Math.min(SIDE, v)); r.dirty = true; go(); }

  useEffect(() => {
    const r = run.current, h = host.current, c = canvas.current, q = quick.current;
    if (!h || !c || !q) return;
    let gone = false, stage: Stage | null = null, sized: Stage | null = null;
    const fit = () => {
      if (!h.clientWidth || !h.clientHeight) return;
      const k = Math.min(2, devicePixelRatio || 1, Math.sqrt(2.2e6 / (h.clientWidth * h.clientHeight))), w = Math.round(h.clientWidth * k), tall = Math.round(h.clientHeight * k);
      // Setting a canvas's size clears it and waits for the graphics card, even when it stays the same.
      if (q.width === w && q.height === tall && r.stage === sized) return;
      sized = r.stage;
      r.lower = h.clientWidth < 640 ? 14 : 8; q.width = w; q.height = tall; r.stage?.size(w, tall); r.dirty = true; go();
    };
    const watch = new ResizeObserver(fit); watch.observe(h); fit();
    // Waking the graphics driver holds up the page for a moment, so it comes last: when the engine has its logo.
    r.begin = () => {
      r.begin = null; clearTimeout(late);
      try { stage = openStage(c); } catch { return setStaged("no3d"); }
      void stageReady(stage).then(() => { if (gone || !stage) return; r.stage = stage; fit(); setStaged("yes"); }, () => { if (!gone) setStaged("no3d"); });
    };
    const late = setTimeout(() => r.begin?.(), 3000);
    return () => { gone = true; r.begin = null; clearTimeout(late); cancelAnimationFrame(r.raf); r.raf = 0; r.live = r.dressed = false; watch.disconnect(); stage?.close(); r.stage = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const r = run.current;
    if (!made?.card || !dress || made.of !== logo) return;
    const f = flatShape, q = quick.current;
    r.flat = f && q ? () => drawFlat(q, f, dress, viewOf(r.open, r.yaw, q.width / q.height, 34, r.lower)) : null;
    if (staged === "yes" && r.stage && !made.draft) { dressStage(r.stage, made, dress); r.dressed = true; }
    r.dirty = true;
    // The first card opens by itself.
    if (!r.shown) { r.shown = true; openTo(90); } else go();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staged, made, dress, logo]);
  useEffect(() => {
    const c = flat.current;
    if (!c || !made?.card || !drawing || !dress) return;
    c.width = 1068; c.height = 1524;
    printSheet(c, made.card, drawing, { paper: dress.sheet, inks: dress.inks, logo: made.picture ? made.img : null, lines: { cut: 1, fold: 1, ink: "#000000", width: 0.42, halo: true } });
  }, [made, drawing, dress]);

  const name = of.source?.name ?? "Logo", file = `${slug(name)}-pop-up-card`, shared = of.share(), link = shared && typeof location !== "undefined" ? popupLink(location.origin, set, shared) : "";
  async function save(kind: "pdf" | "svg" | "video" | "png") {
    const e = engine.current;
    if (!made?.card || !e || busy) return;
    let own: Stage | null = null;
    setBusy({ kind, part: 0 });
    try {
      // The card on screen may still be the rough one: what is saved never is.
      const real = await e.real;
      if (!real?.card) throw new Error("The card could not be worked out.");
      const dress = dressIn(real, set.paper), art = drawingOf(real.card);
      if (kind === "pdf" || kind === "svg") {
        const job: Job = { title: name, paper: page, dress, img: real.picture ? real.img : null }, { file: bytes } = await e.ask(kind === "pdf" ? { pdf: job } : { svg: name });
        await deliver(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: kind === "pdf" ? "application/pdf" : "image/svg+xml" }), `${file}${kind === "pdf" ? `-${page}` : ""}.${kind}`);
        return;
      }
      const video = await import("../video"), big = document.createElement("canvas");
      if (kind === "video" && !video.canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      own = openStage(big); own.size(1920, 1080); await stageReady(own); dressStage(own, real, dress, 2848, art);
      const s = own;
      if (kind === "video") {
        // A computer that had to draw lighter live gets a lighter video too, so it does not take many minutes.
        const passes = run.current.level > 1 ? 32 : 56;
        const got = await video.encode(big, CLIP, (t) => s.draw(0, (i) => { const at = t + (i / passes) * (0.5 / FPS); return viewOf(openAt(at), -26 + 40 * smooth(at / CLIP), 16 / 9, 52 - 96 * smooth((at - 0.8) / 3.4) + 70 * smooth((at - 4.9) / 3), 8); }, passes), (part) => setBusy({ kind, part }), null, FPS, 14_000_000);
        await deliver(got.blob, `${file}.${got.ext}`);
      } else {
        const r = run.current, n = 256, v = viewOf(r.goal, r.yaw, 16 / 9, 34, 8);
        for (let q = 0; q < n; q += 16) { s.draw(0, () => v, n, { from: q, to: q + 16, scale: 1, quiet: q + 16 < n }); setBusy({ kind, part: q / n }); await new Promise((ok) => setTimeout(ok)); }
        await deliver(await new Promise<Blob>((ok, no) => big.toBlob((b) => (b ? ok(b) : no(new Error("The browser could not make the picture."))), "image/png")), `${file}.png`);
      }
    } catch (x) { toast.error((x as Error).message || "The file could not be made."); }
    finally { own?.close(); setBusy(null); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "It opens this card, ready to print." }); }
    catch { toast.error("The browser did not allow copying."); }
  }

  if (of.broken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or make a card of your own logo.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/popup">Make your own card</a></Button>
      </main>
    );
  }
  const empty = !!logo && (!logo.mark || (made?.of === logo && !made.card)), ready = !!made?.card && !empty && !failed, files = !!card && !busy, isOpen = goal > 45;
  const wait = (kind: string, icon: React.ReactNode) => (busy?.kind === kind ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : icon), word = (kind: string, text: string) => (busy?.kind === kind && busy.part > 0 ? `${Math.round(busy.part * 100)}%` : text);
  return (
    <main>
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_23rem]">
        <section ref={host} tabIndex={0} aria-label="Preview. The left and right arrow keys turn the card" className="relative h-[27rem] touch-pan-y overflow-hidden outline-none select-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-white sm:h-[36rem] lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]" style={{ background: dress?.world ?? "#2A2433" }}
          onKeyDown={(e) => { if (e.target !== e.currentTarget || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return; e.preventDefault(); turnTo(run.current.yaw + (e.key === "ArrowLeft" ? 6 : -6)); }}
          onPointerDown={(e) => { if ((e.target as HTMLElement).closest("[data-bar]")) return; grab.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={(e) => { if (grab.current === null) return; turnTo(run.current.yaw - (e.clientX - grab.current) * 0.22); grab.current = e.clientX; }}
          onPointerUp={() => { grab.current = null; }} onPointerCancel={() => { grab.current = null; }}>
          <canvas ref={quick} aria-hidden className={cn("absolute inset-0 size-full", !ready && "invisible")} />
          {/* The stage fades in over the flat picture. */}
          <canvas ref={canvas} className={cn("absolute inset-0 size-full cursor-grab transition-opacity duration-500 active:cursor-grabbing motion-reduce:transition-none", !ready && "invisible", !live && "opacity-0")} role="img" aria-label={`The ${name} logo as a pop-up card, ${open} degrees open`} />
          {(staged === "no3d" || empty || failed || !card) && (
            <p className={cn("absolute left-1/2 w-max max-w-[min(26rem,calc(100%-2rem))] -translate-x-1/2 bg-neutral-950 text-center text-white", ready ? "top-4 rounded-2xl px-4 py-2.5 text-sm" : "top-1/2 -translate-y-1/2 rounded-3xl px-6 py-5")} role="status">
              {failed ? "The card could not be worked out. Reload the page to try again." : empty ? "This logo has no clear shape to cut out of paper. Pick another kit, or upload a logo with a see-through background." : staged === "no3d" && card ? "A simple view: this browser cannot show the full one (it needs WebGL 2). The print file works." : <LuLoaderCircle className="size-6 motion-safe:animate-spin" aria-label="Working out the cuts and folds" />}
            </p>
          )}
          {ready && (
            <div data-bar className="absolute bottom-4 left-1/2 flex w-[min(34rem,calc(100%-2rem))] -translate-x-1/2 items-center gap-4 rounded-[1.75rem] bg-neutral-950 p-2 pr-5 text-white sm:bottom-6">
              <button type="button" onClick={() => openTo(isOpen ? 0 : 90)} className="h-14 shrink-0 rounded-[1.35rem] bg-white px-5 font-heading text-lg font-extrabold tracking-[-0.02em] text-neutral-950 outline-none transition-transform focus-visible:ring-4 focus-visible:ring-orange-500 motion-safe:active:scale-95 sm:w-44">{isOpen ? "Shut the card" : "Open the card"}</button>
              <div className="min-w-0 flex-1">
                <div className="flex justify-between text-sm"><label htmlFor="popup-open">Opening</label><span className="tabular-nums">{open}°</span></div>
                <input id="popup-open" type="range" min={0} max={90} value={Math.min(90, open)} onChange={(e) => openTo(+e.target.value, true)} className="-my-1 block h-11 w-full accent-orange-500 outline-none focus-visible:ring-2 focus-visible:ring-white" />
              </div>
            </div>
          )}
        </section>

        <div className="space-y-6 px-5 py-8 lg:px-7 [&_[role=radiogroup]]:h-13">
          <div>
            <h1 className="font-heading text-[2.35rem] leading-[0.98] font-extrabold tracking-[-0.035em]">Open the card,<br />your logo gets up</h1>
            <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">A real pop-up card, cut from one sheet of paper. Print it, cut the lines, fold it, send it.</p>
          </div>
          <LogoPicker of={of} />
          <Pills label="Paper" value={set.paper} options={[["cream", "Cream"], ["white", "White"], ["tint", "Tinted"]] as const satisfies readonly (readonly [PaperLook, string])[]} onChange={(paper) => setSet({ ...set, paper })} />
          <Pills label="Layers" value={String(set.layers) as "3" | "4" | "5"} options={LAYERS.map((n) => [String(n) as "3" | "4" | "5", String(n)] as const)} onChange={(v) => setSet({ ...set, layers: +v as Setup["layers"] })} />
          {card && (plate || card.bridges > 0 || card.bolder) && (
            <p className="text-[13px] leading-relaxed text-muted-foreground" role="status">
              {plate ? "This logo has many small parts, so it is printed on one solid piece instead of cut out part by part." : [card.bridges ? "Thin bridges hold the parts of this logo that would fall out." : "", card.bolder ? `Its thinnest lines are drawn ${STRIP} mm wide, so a knife can follow them.` : ""].filter(Boolean).join(" ")}
            </p>
          )}
          <div className="space-y-3 border-t border-white/10 pt-6">
            <Pills label="Print on" value={page} options={[["letter", PAPERS.letter.name], ["a4", PAPERS.a4.name]] as const} onChange={setPage} />
            <Button className="h-12 w-full rounded-full text-base" disabled={!files} onClick={() => void save("pdf")}>{wait("pdf", <LuPrinter aria-hidden />)}Save the print file</Button>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!files || staged === "no3d"} onClick={() => void save("video")}>{wait("video", <LuClapperboard aria-hidden />)}{word("video", "Video")}</Button>
              <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!files || staged === "no3d"} onClick={() => void save("png")}>{wait("png", <LuImage aria-hidden />)}{word("png", "Picture")}</Button>
              <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!files} onClick={() => void save("svg")}>{wait("svg", <LuScissors aria-hidden />)}Cut file</Button>
              <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy link"}</Button>
            </div>
            <p className="text-[13px] leading-relaxed text-muted-foreground">The print file is a PDF of 3 pages at true size. The cut file is an SVG for a cutting machine, with cuts and folds in separate groups. All of it is made in this browser and nothing is uploaded.</p>
          </div>
        </div>
      </div>

      <section aria-labelledby="popup-make" className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:py-20 lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)] lg:gap-16">
        <figure>
          <canvas ref={flat} className="aspect-[178/254] w-full rounded-sm bg-white" role="img" aria-label="The sheet to cut, with its cut and fold lines" />
          <figcaption className="mt-3 text-sm text-muted-foreground">The sheet you cut, 7 × 10 inches. Shut, the card is 7 × 5.</figcaption>
        </figure>
        <div>
          <h2 id="popup-make" className="font-heading text-4xl leading-none font-extrabold tracking-[-0.035em] sm:text-5xl">How to make it</h2>
          <p className="mt-5 max-w-xl text-lg leading-relaxed"><strong className="font-semibold">Fold one on plain paper first.</strong> <span className="text-muted-foreground">Then print on heavy paper, about 65 lb cover (175 gsm), at 100% scale. You need a craft knife, a ruler, an empty pen and a glue stick.</span></p>
          <ul className="mt-8 flex flex-wrap gap-x-8 gap-y-4 text-[15px]">
            {([["Cut", ""], ["Fold toward you", "9 5"], ["Fold away from you", "6 3 1.5 3"]] as const).map(([t, dash]) => (
              <li key={t} className="flex items-center gap-3"><svg viewBox="0 0 48 4" className="h-1 w-12" aria-hidden><path d="M0 2H48" stroke="currentColor" strokeWidth="2.5" strokeDasharray={dash} /></svg>{t}</li>
            ))}
          </ul>
          <ol className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2">
            {STEPS.map(([head, text], i) => (
              <li key={head}><h3 className="font-heading text-xl font-bold tracking-[-0.02em]">{i + 1}. {head}</h3><p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{text}</p></li>
            ))}
          </ol>
          <p className="mt-10 max-w-xl text-[15px] leading-relaxed text-muted-foreground">Why a second card? The layers are cut out of the first sheet, so it has openings. The plain card behind closes them and shows through as the color between the layers. It is page 3 of the print file, or any sheet of colored paper cut to 7 × 10 inches. With page 3 the outside of the card stays white. Colored paper gives it the color you see here.</p>
        </div>
      </section>
      <p className="sr-only" role="status">{busy ? "Making the file" : ""}</p>
    </main>
  );
}
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
