"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuDownload, LuImagePlay, LuLink, LuLoaderCircle } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { colorName } from "@/lib/color";
import { X_GIF } from "@/lib/design/gif";
import { cleanWords } from "@/lib/game/link";
import { markOf } from "@/lib/logo-mark";
import { clipOf, fieldsOf, frameAt, gifOf, LEAST, LETTERS, maskOf, noiseLink, pairsOf, readNoiseLink, sizeFor, SIZES, SPEEDS, strokeTiles, tooThin, TURNS, type Fields, type Grid, type Pair, type SizeId, type SpeedId } from "@/lib/noise";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { saveBlob, slug } from "../export";
import { LogoPicker, Pills, useKitLogo } from "../kit-logo";
import { paint, wordImage } from "./draw";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const INK = "#0C0718", FIRST: Pair = ["#2A16C8", "#FF8A1F"];
const seedNow = () => Math.floor(Math.random() * 2 ** 31);

/** /noise: a logo made of random tiles that is there while they move and gone in every single frame. */
export default function Noise() {
  const kit = useKitLogo(() => readNoiseLink(location.search, location.hash));
  const [shape, setShape] = useState<"logo" | "word">("logo");
  const [typed, setTyped] = useState("GM");
  const [sized, setSized] = useState<SizeId | null>(null);
  const [speed, setSpeed] = useState<SpeedId>("medium");
  const [picked, setPicked] = useState<Pair | null>(null);
  const [face, setFace] = useState("");
  const [lost, setLost] = useState(false);
  const [box, setBox] = useState<{ w: number; h: number; d: number } | null>(null);
  const [play, setPlay] = useState(false);
  const [held, setHeld] = useState(false);
  const [still, setStill] = useState(false);
  const [busy, setBusy] = useState<{ what: "video" | "gif"; done: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const view = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), line = useRef<HTMLDivElement>(null), clock = useRef(0), wasPaused = useRef(false), was = useRef<string | null>(null);

  useEffect(() => {
    const want = readNoiseLink(location.search, location.hash);
    setSized(want.size); setSpeed(want.speed); setPicked(want.colors); setLost(want.word === null);
    if (want.word) { setShape("word"); setTyped(want.word); }
    setStill(calm()); setPlay(!calm());
    // Words are drawn in the site's display face; until it is here the first ones would be in another.
    const f = `800 %px ${getComputedStyle(document.documentElement).getPropertyValue("--font-display") || "sans-serif"}`;
    void document.fonts.load(f.replace("%", "40"), "GMaz").catch(() => null).then(() => setFace(f));
    const again = () => location.reload();
    addEventListener("hashchange", again);
    return () => removeEventListener("hashchange", again);
  }, []);
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    // Measured once right away, so there are tiles on screen before the logo is read.
    const size = () => { if (v.clientWidth && v.clientHeight) setBox((b) => { const n = { w: v.clientWidth, h: v.clientHeight, d: devicePixelRatio || 1 }; return b && b.w === n.w && b.h === n.h && b.d === n.d ? b : n; }); }, o = new ResizeObserver(size);
    size(); o.observe(v);
    return () => o.disconnect();
  }, [lost, kit.broken]);

  const word = cleanWords(typed, LETTERS), font = shape === "word" ? face : "";
  const letters = useMemo(() => { const img = font && word ? wordImage(word, font) : null; return img && markOf(img, ["#000000"]); }, [font, word]);
  const mark = shape === "word" ? letters : (kit.logo?.mark ?? null), name = shape === "word" ? word : (kit.source?.name ?? "Logo");
  const pairs = useMemo(() => { const p = kit.source ? pairsOf([...(kit.source.colors ?? kit.logo?.colors ?? [])]) : [FIRST], same = (a: Pair) => picked && a.join() === picked.join(); return picked && !p.some(same) ? [picked, ...p].slice(0, 5) : p; }, [kit.source, kit.logo, picked]);
  const colors = picked && pairs.some((p) => p.join() === picked.join()) ? picked : pairs[0];
  const size = sized ?? (mark && box ? sizeFor(mark, box.w, box.h) : "small");

  // Another logo starts with its own colors; the ones picked, or the link's, belong to the logo they came with.
  const source = kit.source?.key;
  useEffect(() => { if (!source) return; if (was.current && was.current !== source) setPicked(null); was.current = source; }, [source]);

  // ---- the tiles
  const cell = box ? Math.max(2, Math.round((Math.min(box.w, box.h) * box.d) / SIZES[size].short)) : 0;
  const grid = useMemo<Grid | null>(() => (box && cell ? { cols: Math.ceil((box.w * box.d) / cell), rows: Math.ceil((box.h * box.d) / cell) } : null), [box, cell]);
  // A new shape gets new flips: laid over the old picture, tiles that changed would trace what is different about it.
  const made = useMemo<{ fields: Fields; mask: Uint8Array; grid: Grid } | null>(() => (grid ? { grid, fields: fieldsOf(grid, seedNow()), mask: mark ? maskOf(mark, grid) : new Uint8Array(grid.cols * grid.rows) } : null), [grid, mark]);
  const stroke = mark && grid ? strokeTiles(mark, grid) : LEAST;

  const moving = play && !held && !busy, rate = SPEEDS[speed];
  useEffect(() => {
    const c = canvas.current;
    if (!made || !c || !cell) return;
    const x = c.getContext("2d", { alpha: false })!, bits = new Uint8Array(made.mask.length), n = made.grid.cols;
    c.width = n * cell; c.height = made.grid.rows * cell;
    let raf = 0, last = performance.now(), shown = NaN;
    const draw = () => {
      const turn = Math.floor(clock.current * TURNS + 1e-6);
      if (turn !== shown) { shown = turn; paint(x, made.grid, frameAt(made.fields, made.mask, turn / TURNS, bits), colors, cell); }
      if (line.current) line.current.style.transform = `scaleX(${(clock.current / n) % 1})`;
    };
    draw();
    if (!moving) return;
    const tick = (now: number) => { clock.current += (Math.min(0.1, (now - last) / 1000)) * rate; last = now; draw(); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [made, cell, colors, moving, rate]);

  function letGo() { if (!held) return; setHeld(false); if (wasPaused.current) setPlay(true); }

  // ---- saving
  const clip = clipOf(size, speed), gif = gifOf(size, speed), file = `${slug(name)}-noise`;
  async function save(what: "video" | "gif") {
    if (!mark || busy) return;
    const c = document.createElement("canvas"), g = clip.grid, mask = maskOf(mark, g), fields = fieldsOf(g, seedNow()), bits = new Uint8Array(mask.length), note = (done: number) => setBusy({ what, done });
    setBusy({ what, done: 0 });
    try {
      const [video, { encodeGif }] = await Promise.all([import("../video"), import("../design/gif-render")]);
      if (what === "video") {
        if (!video.canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari, or save the GIF.");
        c.width = 1920; c.height = 1080;
        const x = c.getContext("2d", { alpha: false })!, out = await video.encode(c, clip.seconds, (t) => paint(x, g, frameAt(fields, mask, t * clip.rate, bits), colors, clip.px), note, null, clip.fps, 14_000_000);
        await deliver(out.blob, `${file}.${out.ext}`);
      } else saveBlob(await encodeGif({ width: gif.width, height: gif.height, frames: gif.frames, fps: gif.fps, paint: (x, i) => paint(x, g, frameAt(fields, mask, i / TURNS, bits), colors, gif.px, true) }, note), `${file}.gif`);
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
    finally { setBusy(null); }
  }
  const shared = shape === "logo" ? kit.share() : null, link = typeof location !== "undefined" && (shape === "word" ? word : shared) ? noiseLink(location.origin, { size, speed, colors, word: shape === "word" ? word : "" }, shared) : "";
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "It opens this picture, moving." }); }
    catch { toast.error("The browser did not allow copying."); }
  }

  if (kit.broken || lost) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or make your own.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/noise">Make your own</a></Button>
      </main>
    );
  }
  const none = shape === "logo" && !!kit.logo && !mark, thin = !!mark && stroke < LEAST, lostLines = thin && tooThin(stroke), locked = !!busy, says = busy ? "Making your file." : held ? "Frozen. Only noise." : play ? `Pause it. The ${shape} is gone.` : "Paused. Only noise.";
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
      <section aria-label="The picture" className="relative flex h-[30rem] flex-col overflow-hidden select-none sm:h-[38rem] lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]" style={{ background: INK }}>
        <div ref={view} className="relative min-h-0 flex-1 overflow-hidden" style={{ background: colors[0] }}>
          <canvas ref={canvas} role="img" aria-label={`${name} in random tiles of two colors. It shows only while they move.`} className="absolute top-0 left-0 max-w-none cursor-pointer touch-pan-y [-webkit-touch-callout:none]"
            style={grid && box ? { width: (grid.cols * cell) / box.d, height: (grid.rows * cell) / box.d, imageRendering: "pixelated" } : undefined}
            onContextMenu={(e) => { if (held) e.preventDefault(); }}
            onPointerDown={(e) => { if (e.button || locked) return; e.currentTarget.setPointerCapture(e.pointerId); wasPaused.current = !play; setHeld(true); }}
            onPointerUp={letGo} onPointerCancel={() => setHeld(false)} />
          {none && <p className="absolute inset-0 grid place-content-center bg-neutral-950/85 p-8 text-center text-white" role="status">This logo has no clear shape. Pick another one, or show a word.</p>}
        </div>
        <div aria-hidden className="h-2 shrink-0 bg-white/15"><div ref={line} className="h-full origin-left" style={{ background: colors[1], transform: "scaleX(0)" }} /></div>
        <div className="flex h-24 shrink-0 items-stretch sm:h-28">
          <button type="button" aria-label={play ? "Pause" : "Play"} disabled={locked} onClick={() => setPlay(!play)} className="grid w-24 shrink-0 place-content-center bg-white text-neutral-950 outline-none transition-colors hover:bg-neutral-200 focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-orange-500 disabled:opacity-60 sm:w-28">
            <svg viewBox="0 0 48 48" className="size-14" fill="currentColor" aria-hidden>{play ? <path d="M9 6H20V42H9ZM28 6H39V42H28Z" /> : <path d="M11 5L42 24L11 43Z" />}</svg>
          </button>
          <div className="min-w-0 self-center px-4 text-white sm:px-6">
            <p className="font-heading text-[1.35rem] leading-tight font-extrabold tracking-[-0.02em] sm:text-3xl" aria-live="polite">{says}</p>
            <p className="mt-1 text-[13px] text-white/70">{held ? "Let go and it is back." : play ? "Or press and hold the tiles." : "Press play and it is back."}</p>
          </div>
        </div>
      </section>

      <div className="space-y-6 px-5 py-8 lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Pause and it&apos;s gone</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Every tile is a coin flip between two colors. Inside the logo the tiles drift right, outside they drift left, and your eye finds the shape. A screenshot shows only noise.</p>
          <p className="mt-3 rounded-xl bg-secondary px-4 py-3 text-[13px] leading-relaxed">This picture moves a lot. {still ? "Your device asks for less motion, so it starts paused." : "If moving patterns bother you, keep it paused."}</p>
        </div>
        <div className="space-y-4">
          <Pills<"logo" | "word"> label="Show" value={shape} options={[["logo", "A logo"], ["word", "A word"]]} onChange={setShape} disabled={locked} />
          {shape === "logo" ? <LogoPicker of={kit} /> : (
            <label className="block space-y-2"><span className="text-sm font-medium">Word</span>
              <input value={typed} disabled={locked} maxLength={24} onChange={(e) => setTyped([...e.target.value].slice(0, LETTERS).join(""))} autoComplete="off" spellCheck={false} aria-describedby="noise-word" className="h-12 w-full rounded-xl border border-white/20 bg-secondary px-4 font-heading text-xl font-extrabold outline-none focus-visible:ring-3 focus-visible:ring-ring/60" />
              <span id="noise-word" className="block text-[13px] text-muted-foreground">Up to {LETTERS} letters.</span></label>
          )}
        </div>
        <div className="space-y-2">
          <Pills<SizeId> label="Tile size" value={size} options={[["small", "Small"], ["medium", "Medium"], ["large", "Large"]]} onChange={setSized} disabled={locked} />
          {thin && <div role="status" className="space-y-2 text-[13px] leading-relaxed">
            <p>{lostLines ? `The thin lines of this ${shape} are too fine for these tiles, so it will not read well. ${size === "small" ? (shape === "logo" ? "Show a word instead." : "Try fewer letters.") : "Try smaller tiles."}` : `Thin lines are drawn bolder here, so they show in the tiles.${size === "small" ? "" : " Smaller tiles keep them as they are."}`}</p>
            {lostLines && size === "small" && shape === "logo" && <Button variant="secondary" className="h-11 rounded-full px-5" onClick={() => setShape("word")}>Show a word</Button>}
          </div>}
        </div>
        <Pills<SpeedId> label="Speed" value={speed} options={[["slow", "Slow"], ["medium", "Medium"], ["fast", "Fast"]]} onChange={setSpeed} disabled={locked} />
        <div className="space-y-2">
          <p className="text-sm font-medium" aria-hidden>Colors</p>
          <div role="radiogroup" aria-label="Colors" className="flex flex-wrap gap-2">
            {pairs.map((p) => (
              <button key={p.join()} type="button" role="radio" aria-checked={p.join() === colors.join()} aria-label={`${colorName(p[0])} and ${colorName(p[1])}`} disabled={locked} onClick={() => setPicked(p)}
                className={cn("grid h-11 w-14 grid-cols-4 overflow-hidden rounded-lg outline-none ring-offset-2 ring-offset-background focus-visible:ring-3 focus-visible:ring-ring", p.join() === colors.join() && "ring-2 ring-foreground")}>
                {[0, 1, 1, 0, 1, 0, 1, 0, 0, 0, 1, 1].map((v, i) => <span key={i} style={{ background: p[v] }} />)}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3 border-t border-white/10 pt-6">
          <div className="grid grid-cols-2 gap-2">
            {([["video", `Video, ${Math.round(clip.seconds)} s`, LuDownload], ["gif", "GIF", LuImagePlay]] as const).map(([what, label, Icon]) => (
              <Button key={what} variant="secondary" className="h-12 rounded-full text-base" disabled={!mark || locked} onClick={() => void save(what)}>{busy?.what === what ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <Icon aria-hidden />}{busy?.what === what ? `${Math.round(busy.done * 100)}%` : label}</Button>
            ))}
          </div>
          <Button variant="secondary" className="h-12 w-full rounded-full text-base" disabled={!link || locked} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the link"}</Button>
          <p className="text-[13px] leading-relaxed text-muted-foreground">Both loop without a jump. The video is 1920 × 1080; medium and large tiles hold up best when an app shrinks it.{gif.frames > X_GIF.frames ? ` X takes GIFs of up to ${X_GIF.frames} frames and this one has ${gif.frames}, so post the video there or pick bigger tiles.` : ""} Two frames laid over each other do show the shape, so it is a trick for the eye and hides nothing for real. Everything is made in this browser.</p>
        </div>
      </div>
    </main>
  );
}
