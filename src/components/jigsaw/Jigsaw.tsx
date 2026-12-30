"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuDownload, LuFileText, LuImage, LuLink, LuLoaderCircle, LuPuzzle, LuRefreshCw, LuScissors, LuZoomIn, LuZoomOut } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { Img } from "@/lib/embroider";
import { clock, COUNTS, cutSvg, cutting, decode, echoes, encode, growth, lookOf, MESSAGE, printPdf, shuffle, type Count, type Shared } from "@/lib/jigsaw";
import { deliver } from "../ar/capture";
import { saveBlob, slug } from "../export";
import { LogoPicker, Pills, useKitLogo } from "../kit-logo";
import { logoImage } from "../logo-image";
import { paintBack, paintFlat, paintFront } from "./art";
import type { Board, Made } from "./board";
import type { Stage } from "./stage";
import { layFlat, tableOf, THICK, viewOf, wholeView } from "./view";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const freshSeed = () => Math.floor(Math.random() * 0xffffffff);
const pictureOf = (img: Img) => { const c = document.createElement("canvas"); c.width = img.w; c.height = img.h; c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(img.rgba), img.w, img.h), 0, 0); return c; };
const png = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The browser could not make the picture."))), "image/png"));
const faceOf = () => { const el = document.querySelector("h1"); return `800 1px ${el ? getComputedStyle(el).fontFamily : "sans-serif"}`; };
const EXAMPLE = "Out Friday.";
/** Lets the page answer between two pieces of work. */
const breathe = () => new Promise<void>((ok) => setTimeout(ok));

/** /jigsaw: a logo as a jigsaw with a message on its back. A link opens the puzzle to solve; the bare page is the maker. */
export default function Jigsaw() {
  const [sent, setSent] = useState<Shared | null | "broken" | undefined>(undefined);
  const kit = useKitLogo(() => { const s = decode(location.hash); return { kit: s?.kit ?? null, packed: s?.packed ?? null }; });
  const [count, setCount] = useState<Count>(24);
  const [message, setMessage] = useState("");
  const [seed, setSeed] = useState(11);
  useEffect(() => { const raw = location.hash.replace(/^#/, ""); setSent(raw ? decode(raw) ?? "broken" : null); const again = () => location.reload(); addEventListener("hashchange", again); return () => removeEventListener("hashchange", again); }, []);
  const guest = sent && sent !== "broken" ? sent : null, pieces = guest?.count ?? count, words = guest?.message ?? (message.trim() || EXAMPLE), now = guest?.seed ?? seed;

  const { made, fresh, bad } = useMade(sent === undefined ? null : kit.logo, pieces, now, words);
  const { host, canvas, board, no3d, live, zoomed, zoom, joined, state, time, spoken, cursor, begin } = useBoard(made);
  const [turned, setTurned] = useState(false), [link, setLink] = useState(""), [copied, setCopied] = useState(false), [busy, setBusy] = useState<number | null>(null);
  useEffect(() => setLink(""), [count, message, kit.source]);
  useEffect(() => setTurned(false), [made?.front]);

  const name = kit.source?.name ?? "Logo", file = `${slug(name)}-jigsaw-${pieces}`;
  const lost = !!guest?.kit && kit.kits.length > 0 && !kit.kits.some((k) => k.id === guest.kit);
  if (sent === "broken" || kit.broken || lost) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This puzzle link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or make your own puzzle.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/jigsaw">Make your own</a></Button>
      </main>
    );
  }

  async function make() {
    const text = message.trim(), shared = kit.share();
    if (!text) { document.getElementById("jigsaw-message")?.focus(); return void toast.error("Write the message for the back first."); }
    if (!shared) return void toast.error("The logo is still being read. Try again in a moment.");
    const s = freshSeed(), url = `${location.origin}/jigsaw#${encode({ message: text, count, seed: s, kit: "id" in shared ? shared.id : null, packed: "packed" in shared ? shared.packed : null })}`;
    setSeed(s); setLink(url); setTurned(false); await copy(url);
  }
  async function copy(url: string) {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "Whoever opens it has to solve the puzzle to read the back." }); }
    catch { toast.message("Your link is ready", { description: "The browser did not allow copying it, so copy it from the box." }); }
  }
  async function draw(kind: "png" | "video" | "card") {
    if (!made || !fresh || busy !== null) return;
    const c = document.createElement("canvas"), { p, look } = made;
    let own: Stage | null = null;
    setBusy(0);
    try {
      const [{ openStage }, { flyTogether, SHINE }, video] = await Promise.all([import("./stage"), import("./board"), import("../video")]);
      if (kind === "video" && !video.canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      const [w, h] = kind === "png" ? [2560, 1440] : kind === "video" ? [1920, 1080] : [900, 900], s = own = openStage(c, 4096), sharp = Math.max(p.cols, p.rows) * 0.85, far = wholeView(p, w / h);
      await s.ready(); s.size(w, h); s.table(tableOf(look, p));
      const set = s.lay(p, made.front, made.back, 24, SHINE);
      const still = async () => { for (let i = 0; i < 48; i += 4) { s.draw(48, () => far, [0, 0, sharp], [i, i + 4]); await breathe(); } };
      if (kind === "png") { await still(); await deliver(await png(c), `${file}.png`); }
      if (kind === "card") { await still(); await deliver(await png(finishCard(c, made, name, time)), `${file}-solved.png`); }
      if (kind === "video") {
        const table = { w: p.rows * 1.16 * (16 / 9) * 1.2, h: p.rows * 1.16 * 1.2 }, from = shuffle(p, made.seed, table), order = growth(p, made.seed), wide = viewOf(table.w, table.h, w / h, 12, 6);
        const out = await video.encode(c, 7.5, (t) => { const k = Math.min(1, Math.max(0, (t - 0.3) / 5.2)), e = k * k * (3 - 2 * k), m = (a: number[], b: number[]) => a.map((x, i) => x + (b[i] - x) * e) as [number, number, number]; s.draw(10, (q) => { flyTogether(set, order, from, Math.min(1, Math.max(0, (t + q / 60 - 0.3) / 5.2))); return { ...far, at: m(wide.at, far.at), eye: m(wide.eye, far.eye), up: m(wide.up!, far.up!) }; }, [0, 0, Math.hypot(table.w, table.h) / 2 + 0.6]); }, setBusy, null, 30, 14_000_000);
        await deliver(out.blob, `${file}.${out.ext}`);
      }
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
    finally { own?.close(true); setBusy(null); }
  }
  const cutting = () => { if (made && fresh) saveBlob(new Blob([cutSvg(made.p, `${name} jigsaw`)], { type: "image/svg+xml" }), `${file}-cuts.svg`); };
  async function print() {
    if (!made || !fresh) return;
    try {
      const sides = await Promise.all([made.front, made.back].map(async (c) => ({ w: c.width, h: c.height, jpeg: new Uint8Array(await (await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The browser could not make the picture."))), "image/jpeg", 0.93))).arrayBuffer()) })));
      saveBlob(new Blob([printPdf(made.p, sides, { w: 215.9, h: 279.4 }).slice()], { type: "application/pdf" }), `${file}-print.pdf`);
    } catch (e) { toast.error((e as Error).message); }
  }

  const locked = busy !== null, ready = !!made && fresh && !no3d && live, wide = "h-12 rounded-full text-base", spin = <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden />;
  const stage = (
    <section ref={host} aria-label="Puzzle" className={`relative overflow-hidden select-none ${guest ? "h-[calc(100svh-11rem)] min-h-[24rem]" : "h-[24rem] sm:h-[34rem] lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]"}`} style={{ background: made?.look.table[0] ?? "#2A1259" }}>
      {made && !live && !no3d && <First made={made} host={host} />}
      <canvas ref={canvas} role={guest ? "application" : "img"} tabIndex={guest ? 0 : -1} aria-label={guest ? `A jigsaw of ${pieces} pieces. Arrow keys go from piece to piece, Space picks one up and puts it down.` : `The ${name} logo as a jigsaw of ${pieces} pieces.`}
        data-live={live || undefined} className={`absolute inset-0 size-full outline-none ${live ? "" : "opacity-0"} focus-visible:ring-4 focus-visible:ring-white focus-visible:ring-inset ${state === "solve" ? "touch-none" : ""}`}
        onPointerDown={(e) => { const r = e.currentTarget.getBoundingClientRect(); if (board.current?.down((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, e.pointerType !== "mouse")) e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height, b = board.current; if (!b) return; if (e.currentTarget.hasPointerCapture(e.pointerId)) { b.drag(x, y); e.currentTarget.style.cursor = "grabbing"; } else e.currentTarget.style.cursor = b.hover(x, y) ? "grab" : ""; }}
        onPointerUp={() => board.current?.up()} onPointerCancel={() => board.current?.up()}
        onKeyDown={(e) => { if (board.current?.key(e.key, e.shiftKey)) e.preventDefault(); }} />
      {cursor && <span aria-hidden className="pointer-events-none absolute size-12 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-white shadow-[0_0_0_3px_#0b0716]" style={{ left: `${cursor[0] * 100}%`, top: `${cursor[1] * 100}%` }} />}
      <p className="sr-only" aria-live="polite">{state === "done" ? `Solved. The back says: ${words}` : spoken}</p>
      {(no3d || bad || !made) && (
        <p className="absolute inset-0 grid place-content-center bg-neutral-950/85 p-8 text-center text-white" role="status">
          {no3d ? "This browser cannot show the puzzle. It needs WebGL, which a recent Chrome, Edge, Firefox or Safari has." : bad ? "This logo has no shape big enough for a puzzle. Try another kit, or a logo with a see-through background." : <LuLoaderCircle className="size-7 motion-safe:animate-spin" aria-label="Cutting the puzzle" />}
        </p>
      )}
      {!guest && ready && <Button className="absolute bottom-4 left-4 h-12 rounded-full bg-white px-6 text-base text-neutral-950 hover:bg-neutral-200" disabled={state !== "whole"} onClick={() => { void board.current?.flip(!turned); setTurned(!turned); }}><LuRefreshCw aria-hidden />{turned ? "See the front" : "See the back"}</Button>}
    </section>
  );

  if (guest) {
    return (
      <main>
        <div className={`flex min-h-[7rem] flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4 lg:px-8 ${state === "solve" || state === "busy" ? "max-sm:gap-y-1 max-sm:py-2" : ""}`}>
          <div>
            <h1 className={`${state === "solve" || state === "busy" ? "max-sm:sr-only " : ""}font-heading text-2xl leading-tight font-extrabold tracking-[-0.03em] sm:text-3xl`}>{state === "done" ? words : "There is a message behind this logo"}</h1>
            <p className="mt-1 text-[15px] text-muted-foreground">{state === "done" ? `Solved in ${clock(time)}, ${pieces} pieces.` : state === "solve" ? (zoomed ? "Drag the empty table to look around." : "Drag pieces together. They click when they fit.") : `Solve ${pieces} pieces and it turns over.`}{pieces > 24 && state === "whole" && <span className="sm:hidden"> The pieces are small on a phone, so this is easier on a bigger screen.</span>}</p>
          </div>
          <div className={`flex flex-wrap items-center gap-3 ${state === "solve" ? "max-sm:w-full max-sm:flex-nowrap max-sm:gap-2" : ""}`}>
            {state === "solve" && <span className="mr-auto text-base font-medium whitespace-nowrap tabular-nums">{clock(time)}<span className="ml-3 text-muted-foreground">{joined} of {pieces}</span></span>}
            {state === "done" && <Button variant="secondary" className={`${wide} px-4 sm:px-6`} disabled={locked} onClick={() => void draw("card")}>{locked ? spin : <LuImage aria-hidden />}Save finish card</Button>}
            {state === "solve" && <Button variant="secondary" className={`${wide} px-4 sm:px-6`} aria-pressed={zoomed} onClick={zoom}>{zoomed ? <LuZoomOut aria-hidden /> : <LuZoomIn aria-hidden />}Zoom</Button>}
            {state !== "busy" && <Button className={`${wide} ${state === "whole" ? "px-6" : "px-4 sm:px-6"}`} disabled={!ready} onClick={begin}><LuPuzzle aria-hidden className={state === "solve" ? "max-sm:hidden" : ""} />{state === "whole" ? "Start" : state === "done" ? "Solve again" : "Start over"}</Button>}
          </div>
        </div>
        {stage}
        <p className="mx-auto max-w-2xl px-6 py-6 text-center text-[13px] leading-relaxed text-muted-foreground">Anyone can make a puzzle like this, and Lumeo has not checked who made it. The message is hidden in the link, not locked: someone who knows how could dig it out. The time is measured on this device and is not checked either. <a href="/jigsaw" className="inline-flex min-h-11 items-center underline underline-offset-2">Make your own puzzle</a></p>
      </main>
    );
  }
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
      {stage}
      <div className="space-y-6 px-5 py-8 lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Logo jigsaw</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Your news goes on the back of your logo, and your people solve the puzzle to read it. When the last piece clicks in, the whole thing turns over.</p>
        </div>
        <LogoPicker of={kit} />
        <Pills label="Pieces" value={String(count)} options={COUNTS.map((n) => [String(n), String(n)] as const)} onChange={(v) => setCount(Number(v) as Count)} disabled={locked} />
        <div className="space-y-2">
          <label htmlFor="jigsaw-message" className="flex justify-between text-sm font-medium">Message on the back<span className="text-muted-foreground tabular-nums">{[...message].length} of {MESSAGE}</span></label>
          <Textarea id="jigsaw-message" value={message} placeholder={EXAMPLE} rows={3} className="text-base md:text-base" onChange={(e) => setMessage([...e.target.value.replace(/\s*\n\s*/g, " ")].slice(0, MESSAGE).join(""))} />
        </div>
        <Button className={`${wide} w-full`} disabled={!made || bad} onClick={() => void make()}><LuPuzzle aria-hidden />Make the puzzle</Button>
        {link && (
          <div className="space-y-2" role="group" aria-label="Your puzzle link">
            <label htmlFor="jigsaw-link" className="text-sm font-medium">Your puzzle link</label>
            <input id="jigsaw-link" readOnly value={link} onFocus={(e) => e.target.select()} className="h-11 w-full rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50" />
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" className={wide} onClick={() => void copy(link)}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy"}</Button>
              <Button variant="secondary" className={wide} asChild><a href={link} target="_blank" rel="noreferrer">Try it</a></Button>
            </div>
          </div>
        )}
        <p className="text-[13px] leading-relaxed text-muted-foreground">The message travels scrambled inside the link. That hides it but does not lock it: a determined person could still dig it out, so keep real secrets off the back. 48 and 96 pieces are easier on a big screen.</p>
        <div className="space-y-3 border-t border-white/10 pt-6">
          <p className="text-sm font-medium">Take it with you</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className={wide} disabled={!ready || locked} onClick={() => void draw("video")}>{locked ? spin : <LuDownload aria-hidden />}{locked ? `${Math.round(busy! * 100)}%` : "Video"}</Button>
            <Button variant="secondary" className={wide} disabled={!ready || locked} onClick={() => void draw("png")}><LuImage aria-hidden />Picture</Button>
            <Button variant="secondary" className={wide} disabled={!fresh} onClick={() => void print()}><LuFileText aria-hidden />Print (PDF)</Button>
            <Button variant="secondary" className={wide} disabled={!fresh} onClick={cutting}><LuScissors aria-hidden />Cuts (SVG)</Button>
          </div>
          <p className="text-[13px] leading-relaxed text-muted-foreground">Print the PDF on both sides at 100% and flip on the long edge. The cuts are in millimeters for a laser or a craft cutter, about 9.4 inches across. No two edges are alike, so every piece has one place.</p>
        </div>
      </div>
    </main>
  );
}

/** Cuts and paints the puzzle again when the logo, the pieces or the words change. */
function useMade(logo: ReturnType<typeof useKitLogo>["logo"], count: Count, seed: number, words: string) {
  const [img, setImg] = useState<{ of: unknown; pic: HTMLCanvasElement } | null>(null), [slow, setSlow] = useState("");
  // The words are drawn once their letters have arrived, and not on every key.
  useEffect(() => { let gone = false; const t = setTimeout(() => void document.fonts.load(faceOf().replace("1px", "40px"), words).catch(() => []).then(() => { if (!gone) setSlow(words); }), slow ? 350 : 0); return () => { gone = true; clearTimeout(t); }; }, [words, slow]);
  useEffect(() => { if (!logo?.mark) return; let gone = false; void logoImage(logo.source.logo).then((i) => { if (!gone && i) setImg({ of: logo, pic: pictureOf(i) }); }, () => {}); return () => { gone = true; }; }, [logo]);
  const mark = logo?.mark && logo.mark.stroke > 0 ? logo.mark : null, pic = img && img.of === logo ? img.pic : null;
  // The last puzzle stays on the table until the next one is ready.
  const [base, setBase] = useState<(Omit<Made, "back"> & { of: unknown }) | null>(null), [fails, setFails] = useState<unknown>(null);
  useEffect(() => {
    if (!mark || !pic) return;
    let gone = false;
    void (async () => {
      await breathe(); if (gone) return;
      const work = cutting(mark, count, seed);
      let row = work.next(), t = performance.now();
      while (!row.done) { if (performance.now() - t > 30) { await breathe(); if (gone) return; t = performance.now(); } row = work.next(); }
      const p = row.value, look = lookOf(mark.colors, p.rows);
      await breathe(); if (gone) return;
      const rings = echoes(mark, p, look.step);
      await breathe(); if (gone) return;
      setBase({ p, look, seed, front: paintFront(mark, p, look, pic, Math.round(1800 / Math.max(p.cols, p.rows)), rings), of: mark });
    })().catch(() => { if (!gone) setFails(mark); });
    return () => { gone = true; };
  }, [mark, pic, count, seed]);
  const made = useMemo<Made | null>(() => base && slow ? { p: base.p, look: base.look, seed: base.seed, front: base.front, back: paintBack(base.p, slow, base.look, faceOf(), Math.round(1800 / Math.max(base.p.cols, base.p.rows))) } : null, [base, slow]);
  return { made, fresh: !!made && base?.of === mark && base.seed === seed && base.p.count === count && slow === words, bad: !!logo && (!mark || fails === mark) };
}

/** The puzzle as a flat picture where the real one will lie, so there is something to look at while the graphics driver gets ready. */
function First({ made, host }: { made: Made; host: React.RefObject<HTMLDivElement | null> }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current, h = host.current;
    if (!el || !h) return;
    const { p, look } = made, w = h.clientWidth, t = h.clientHeight, v = wholeView(p, w / t), px = Math.ceil(1100 / Math.max(p.cols, p.rows)), { hexes, lines: [[, , c]] } = tableOf(look, p), pic = paintFlat(p, made.front, px), rest = document.createElement("div"), side = 40, k = 20;
    rest.style.cssText = `position:absolute;left:0;top:0;width:${side * k}px;height:${side * k}px;transform-origin:0 0;transform:${layFlat(v, w, t, [-side / 2, side / 2, 0], k)};background:${hexes[1]};clip-path:polygon(0 ${((side * 0.75 + c) / side) * 100}%,100% ${((side * 0.25 + c) / side) * 100}%,100% 100%,0 100%)`;
    pic.style.cssText = `position:absolute;left:0;top:0;transform-origin:0 0;transform:${layFlat(v, w, t, [-p.cols / 2, p.rows / 2, THICK], px)}`;
    el.replaceChildren(rest, pic);
  }, [made, host]);
  return <div ref={box} data-first aria-hidden className="absolute inset-0 overflow-hidden" />;
}

/** The board on its canvas, and what the page needs to know about it. */
function useBoard(made: Made | null) {
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), stage = useRef<Stage | null>(null), board = useRef<Board | null>(null), began = useRef(0);
  const [open, setOpen] = useState(0), [no3d, setNo3d] = useState(false), [joined, setJoined] = useState(0), [state, setState] = useState<"whole" | "busy" | "solve" | "done">("whole"), [time, setTime] = useState(0), [spoken, setSpoken] = useState(""), [cursor, setCursor] = useState<[number, number] | null>(null);
  const [live, setLive] = useState(false), [zoomed, setZoomed] = useState(false), tools = useRef<typeof import("./board") | null>(null), now = useRef(made), front = made?.front;
  now.current = made;
  useEffect(() => {
    let gone = false;
    void Promise.all([import("./stage"), import("./board")]).then(async ([{ openStage }, b]) => {
      if (gone || !canvas.current) return;
      const s = openStage(canvas.current);
      stage.current = s; tools.current = b; await s.ready(); if (!gone) setOpen((n) => n + 1);
    }).catch(() => { if (!gone) setNo3d(true); });
    return () => { gone = true; board.current?.close(); board.current = null; stage.current?.close(); stage.current = null; };
  }, []);
  useEffect(() => {
    const h = host.current, made = now.current;
    if (!made || !open || !stage.current || !tools.current || !h) return;
    const b = tools.current.openBoard(canvas.current!, stage.current, made, {
      begin: () => { began.current = performance.now(); }, joined: setJoined, cursor: setCursor, say: setSpoken,
      done: () => setState("done"),
    }, calm());
    board.current = b; setState("whole"); setTime(0); began.current = 0;
    const fit = () => { if (h.clientWidth && h.clientHeight) b.fit(h.clientWidth, h.clientHeight, Math.min(2, devicePixelRatio || 1)); }, watch = new ResizeObserver(fit);
    watch.observe(h); fit(); setLive(true); back.current = made.back;
    return () => { watch.disconnect(); b.close(); board.current = null; };
  }, [front, open]);
  // New words only need a new back.
  const back = useRef<HTMLCanvasElement | null>(null), words = made?.back;
  useEffect(() => { if (words && board.current && back.current !== words) { back.current = words; board.current.back(words); } }, [words]);
  // The clock runs from the first piece picked up to the last one placed.
  const solving = state === "solve" && !(joined > 0 && made && joined === made.p.count);
  useEffect(() => { if (!solving) return; const tick = () => { if (began.current) setTime(performance.now() - began.current); }, id = setInterval(tick, 200); return () => { clearInterval(id); tick(); }; }, [solving]);
  const begin = () => { began.current = 0; setTime(0); setJoined(0); setZoomed(false); setState("busy"); scrollTo({ top: 0 }); void board.current?.begin().then(() => { setState("solve"); canvas.current?.focus({ preventScroll: true }); }); };
  const zoom = () => { board.current?.zoom(!zoomed); setZoomed(!zoomed); };
  return { host, canvas, board, no3d, live, zoomed, zoom, joined, state, time, spoken, cursor, begin };
}

/** The picture of a finished puzzle, logo side up: it says how long it took and keeps the message to itself. */
function finishCard(shot: HTMLCanvasElement, made: Made, name: string, ms: number): HTMLCanvasElement {
  const c = document.createElement("canvas"), g = c.getContext("2d")!, face = faceOf().replace("800 1px ", ""); c.width = 1600; c.height = 900;
  g.drawImage(shot, 0, 0); g.fillStyle = made.look.back; g.fillRect(900, 0, 700, 900); g.fillStyle = made.look.ink; g.textBaseline = "alphabetic";
  const line = (s: string, y: number, size: number, weight: number) => { g.font = `${weight} ${size}px ${face}`; const w = g.measureText(s).width; if (w > 540) g.font = `${weight} ${Math.floor((size * 540) / w)}px ${face}`; g.fillText(s, 980, y); };
  line("Solved in", 330, 76, 700); line(clock(ms), 520, 200, 800); line(`${made.p.count} pieces, ${name}`, 610, 46, 600); line("Timed on the device, not checked", 760, 32, 500); line("lumeo.technology/jigsaw", 808, 32, 700);
  return c;
}
