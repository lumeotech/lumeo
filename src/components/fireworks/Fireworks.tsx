"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuDownload, LuImage, LuLink, LuLoaderCircle, LuPlay, LuSparkles, LuSquare, LuVolume2, LuVolumeX } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LONG, readShow, SHOW, showLink, STILL_AT, untilYear, WORDS_STILL, yearFor, type Shell } from "@/lib/fireworks";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { LogoPicker, Pills, useKitLogo } from "../kit-logo";
import { cutOut, lookFor, makeShow } from "./show";
import { playSound } from "./sound";
import type { Stage } from "./stage";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches, two = (n: number) => String(n).padStart(2, "0");
/** wait: dark water before the show. play: the show. done: its picture. */
type Mode = "wait" | "play" | "done";

/** /fireworks: making a show, or waiting for midnight with the one a link carries. */
export default function Fireworks() {
  const [opened, setOpened] = useState<ReturnType<typeof readShow>>(null);
  const of = useKitLogo(() => { const got = readShow(location.hash); return { kit: null, packed: got && got !== "broken" ? got.packed : null }; });
  const [own, setOwn] = useState({ first: "Happy new year", second: "", wait: "midnight" as "midnight" | "tap" });
  const [year, setYear] = useState<number | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  const [shells, setShells] = useState<Shell[] | null>(null);
  const [trouble, setTrouble] = useState<"" | "no3d" | "empty">("");
  const [staged, setStaged] = useState(false);
  const [mode, setMode] = useState<Mode>("done");
  const [heard, setHeard] = useState(false);
  const [loud, setLoud] = useState(true);
  const [busy, setBusy] = useState<{ kind: "video" | "png"; at: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const host = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null), stage = useRef<Stage | null>(null), audio = useRef<AudioContext | null>(null), sound = useRef<ReturnType<typeof playSound> | null>(null), raf = useRef(0);
  const s = useRef({ mode: "done" as Mode, start: 0, shells: [] as Shell[], went: false, until: null as number | null, still: STILL_AT, full: null as (() => Promise<Shell[]>) | null, fine: 1, last: 0, slow: 0 });

  const seen = opened && opened !== "broken" ? opened : null, words = seen?.words ?? own;
  useEffect(() => {
    const got = readShow(location.hash), date = new Date();
    setOpened(got); setNow(date); setYear(yearFor(date)); setOwn((o) => ({ ...o, first: `Happy ${yearFor(date)}` }));
    if (got && got !== "broken") go("wait");
    const again = () => location.reload();
    addEventListener("hashchange", again);
    return () => removeEventListener("hashchange", again);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- the picture
  function go(next: Mode) { s.current.mode = next; s.current.start = performance.now(); setMode(next); wake(); }
  /** The show is over: back to the countdown when it was watched early, else its picture. */
  function end() { hush(); clearTimeout(turn.current); const { until } = s.current, early = !!until && !!untilYear(until, new Date()); s.current.went = false; go(early ? "wait" : "done"); if (!early) s.current.went = true; }
  function wake() { if (!raf.current) raf.current = requestAnimationFrame(tick); }
  function tick() {
    const v = s.current, h = host.current, c = canvas.current;
    raf.current = 0;
    if (!h || !c || !stage.current || !h.clientWidth) return;
    // A phone that keeps falling behind gets a somewhat smaller picture instead of a jerky one.
    const at = performance.now(), gap = at - v.last; v.last = at;
    if (v.mode === "play" && gap < 400) { v.slow = v.slow * 0.94 + gap * 0.06; if (v.slow > 30 && v.fine > 0.7) { v.fine -= 0.15; v.slow = 0; } }
    const dpr = Math.min(2, devicePixelRatio || 1) * v.fine, w = Math.round(h.clientWidth * dpr), tall = Math.round(h.clientHeight * dpr), t = (performance.now() - v.start) / 1000;
    if (c.width !== w || c.height !== tall) { c.width = w; c.height = tall; }
    if (v.mode === "play" && t > SHOW) return end();
    if (v.mode === "play") stage.current.draw(v.shells, t, lookFor(w / tall, t));
    else if (v.mode === "wait") stage.current.draw([], calm() ? 0 : t, lookFor(w / tall, 0, true));
    else stage.current.draw(v.shells, v.still, lookFor(w / tall, 0, true));
    if (v.mode !== "done" && !(v.mode === "wait" && calm())) wake();
  }
  useEffect(() => {
    let left = false, watch: ResizeObserver | null = null;
    void import("./stage").then(({ openStage }) => {
      if (left || !canvas.current || !host.current) return;
      try { stage.current = openStage(canvas.current); } catch { return setTrouble("no3d"); }
      watch = new ResizeObserver(wake); watch.observe(host.current); setStaged(true); wake();
    }, () => setTrouble("no3d"));
    return () => { left = true; clearTimeout(turn.current); cancelAnimationFrame(raf.current); raf.current = 0; watch?.disconnect(); stage.current?.close(); stage.current = null; void audio.current?.close(); audio.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const logo = of.logo, { first, second } = words;
  useEffect(() => {
    if (!logo) return;
    let left = false;
    const wait = setTimeout(async () => {
      const got = await cutOut(logo.source.logo);
      if (left) return;
      if (!got) { s.current.shells = []; setShells(null); wake(); return setTrouble((t) => t || "empty"); }
      const build = (share: number) => makeShow(got.cut, got.colors, [first, second].filter((l) => l.trim()), logo.source.display, share), made = await build(innerWidth < 700 ? 0.65 : 1);
      if (left) return;
      s.current.shells = made; s.current.full = () => build(1); setShells(made); setTrouble((t) => (t === "empty" ? "" : t)); wake();
    }, 250);
    return () => { left = true; clearTimeout(wait); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logo, first, second]);

  // ---- the sound: a browser lets it start only after a tap
  function hear() { try { audio.current ??= new AudioContext(); if (audio.current.state === "suspended") void audio.current.resume(); setHeard(true); } catch { /* no sound, the show still plays */ } }
  function hush() { sound.current?.stop(); sound.current = null; }
  function light() {
    hush(); clearTimeout(turn.current);
    host.current?.scrollIntoView({ block: "nearest", behavior: calm() ? "auto" : "smooth" });
    s.current.went = true; s.current.still = STILL_AT;
    // Without motion the show is two pictures: the logo, then the words.
    if (calm()) { turn.current = setTimeout(() => { s.current.still = WORDS_STILL; wake(); turn.current = setTimeout(end, 8000); }, 4000); return go("done"); }
    go("play");
    if (audio.current) { sound.current = playSound(audio.current, s.current.shells); if (!loud) sound.current.loud(0); }
  }
  const turn = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hears = loud && heard;
  function toggle() {
    const on = !hears;
    hear(); setLoud(on);
    if (sound.current) sound.current.loud(on ? 0.9 : 0);
    else if (on && audio.current && s.current.mode === "play") sound.current = playSound(audio.current, s.current.shells, (performance.now() - s.current.start) / 1000);
  }

  // ---- midnight
  const until = seen?.words.year ?? null;
  useEffect(() => { s.current.until = until; }, [until]);
  const left = until && now ? untilYear(until, now) : null, waiting = !!seen && mode === "wait";
  useEffect(() => { if (!waiting || !until) return; const id = setInterval(() => setNow(new Date()), 200); return () => clearInterval(id); }, [waiting, until]);
  useEffect(() => { if (waiting && until && now && !left && shells && staged && !s.current.went) light(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [waiting, until, now, left, shells, staged]);

  // ---- taking it along
  const brand = of.logo?.source.name ?? "logo", file = `${slug(brand)}-fireworks`, packed = of.share("", true);
  const link = useMemo(() => (packed && "packed" in packed && year ? showLink(location.origin, packed.packed, { first: own.first, second: own.second, year: own.wait === "midnight" ? year : null }) : null), [packed, own, year]);
  const ready = !!shells && staged && !!own.first.trim();
  async function save(kind: "video" | "png") {
    if (!shells || busy) return;
    setBusy({ kind, at: 0 }); end();
    try {
      const [files, { canMakeVideo }] = await Promise.all([import("./files"), import("../video")]);
      const all = (await s.current.full?.()) ?? shells;
      if (kind === "png") await deliver(await files.picture(all), `${file}.png`);
      else if (!canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      else { const out = await files.video(all, (at) => setBusy({ kind, at })); await deliver(out.blob, `${file}.${out.ext}`); }
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
    finally { setBusy(null); }
  }
  async function copy() {
    if (!link) return;
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: own.wait === "midnight" ? "It counts down to midnight wherever it is opened." : "The show starts when they tap." }); }
    catch { toast.error("The browser did not allow copying."); }
  }

  if (opened === "broken" || of.broken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or make your own show.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/fireworks">Make your own</a></Button>
      </main>
    );
  }
  const who = seen?.brand.name ?? "", say = [first, second].filter(Boolean).join(" "), soon = left && left.ms <= 10_000;
  const dark = "h-12 rounded-full bg-[#1D1B21] px-5 text-base text-white hover:bg-[#2D2A33]", field = "h-12 rounded-xl px-3.5 text-base md:text-base";
  const line = (key: "first" | "second", label: string) => (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between text-sm"><label htmlFor={`fw-${key}`} className="font-medium">{label}</label><span className="text-muted-foreground tabular-nums">{[...own[key]].length}/{LONG[key]}</span></div>
      <Input id={`fw-${key}`} value={own[key]} maxLength={LONG[key]} autoComplete="off" aria-invalid={key === "first" && !own.first.trim()} aria-describedby={key === "first" && !own.first.trim() ? "fw-need" : undefined} onChange={(e) => setOwn((o) => ({ ...o, [key]: e.target.value }))} className={field} />
      {key === "first" && !own.first.trim() && <p id="fw-need" className="text-[13px] text-destructive">The show needs a first line.</p>}
    </div>
  );
  return (
    <main className={seen ? "" : "lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]"}>
      <section ref={host} aria-label={seen ? `Fireworks from ${who}` : "Preview"} className={cn("relative scroll-mt-16 overflow-hidden bg-black text-white", seen ? "h-[calc(100svh-4rem)] min-h-[18rem]" : "h-[24rem] sm:h-[34rem] lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]")}>
        <canvas ref={canvas} className="absolute inset-0 size-full" role="img" aria-label={mode === "wait" ? "A dark city across still water" : `Fireworks over a city draw the logo of ${brand}${say ? `, then the words: ${say}` : ""}`} />
        {(trouble || !shells || !staged) && (
          <div className="absolute inset-x-0 top-1/3 px-8 text-center" role="status">
            {trouble === "no3d" ? <p>This browser cannot draw the fireworks (it needs WebGL 2). The link still works for people whose browser can.{seen && say ? <strong className="mt-4 block font-heading text-4xl">{say}</strong> : null}</p>
              : trouble === "empty" ? <p>{seen ? "The logo in this link has no clear shape, so the show cannot start." : "This logo has no clear shape. Pick another kit, or upload a logo with a see-through background."}</p>
              : <LuLoaderCircle className="mx-auto size-7 motion-safe:animate-spin" aria-label="Loading the shells" />}
          </div>
        )}
        {waiting && shells && !trouble && (
          <div className="absolute inset-x-0 top-[12%] px-5 text-center [@media(max-height:480px)]:top-3">
            <h1 className={cn("mx-auto max-w-3xl font-heading text-balance break-words", until ? "text-xl font-semibold tracking-[-0.02em] text-white/85 sm:text-2xl" : "text-4xl leading-tight font-extrabold tracking-[-0.035em] sm:text-6xl")}>{who} has fireworks for you</h1>
            {left ? soon ? <p className="mt-2 font-heading text-[min(56vw,44svh)] leading-none font-extrabold tabular-nums">{Math.ceil(left.ms / 1000)}</p> : (
              <>
                <p role="timer" aria-label={`${left.days ? `${left.days} days, ` : ""}${left.hours} hours and ${left.minutes} minutes until midnight`} className="mt-4 font-heading text-[clamp(3.9rem,min(17vw,23svh),13rem)] leading-[0.9] font-extrabold tracking-[-0.035em] tabular-nums [@media(max-height:480px)]:mt-2">{left.days ? <span className="mb-2 block text-[0.42em] tracking-[-0.03em]">{left.days} {left.days === 1 ? "day" : "days"}</span> : null}{two(left.hours)}:{two(left.minutes)}:{two(left.seconds)}</p>
                <p className="mt-4 text-base text-white/85 sm:text-lg [@media(max-height:480px)]:mt-1">until midnight where you are. It starts by itself.</p>
              </>
            ) : null}
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-center gap-2 p-4 pb-6">
          {seen && mode === "done" && <Button className="h-12 rounded-full px-5 text-base" asChild><a href="/fireworks">Make your own</a></Button>}
          {mode === "play" ? <Button className={dark} onClick={end}><LuSquare aria-hidden />Stop</Button>
            : seen && <Button className={mode === "wait" ? "h-12 rounded-full px-6 text-base" : dark} disabled={!shells || !staged} onClick={() => { hear(); light(); }}><LuPlay aria-hidden />{mode === "done" ? "Watch it again" : until ? "Watch it now" : "Light it up"}</Button>}
          {(seen || mode === "play") && <Button className={dark} aria-pressed={hears} onClick={toggle}>{hears ? <LuVolume2 aria-hidden /> : <LuVolumeX aria-hidden />}{hears ? "Sound is on" : "Turn the sound on"}</Button>}
        </div>
      </section>
      <p className="sr-only" role="status">{seen && mode === "play" ? `The show has started. It ends with the words: ${say}` : ""}</p>
      {seen && <p className="mx-auto max-w-xl px-6 py-6 text-center text-[13px] leading-relaxed text-muted-foreground">Anyone can make a show like this, and Lumeo has not checked who made it. If the words matter to you, look for them on {who}&apos;s own page too.</p>}

      {!seen && (
        <div className="space-y-6 px-5 py-8 lg:px-7">
          <div>
            <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Midnight<br />fireworks</h1>
            <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Your logo goes off over the water, then your words. Share the link and it counts down to midnight wherever it is opened.</p>
          </div>
          <LogoPicker of={of} />
          {line("first", "First line")}
          {line("second", "Second line (optional)")}
          <div className="[&_[role=radiogroup]]:h-13"><Pills label="The show waits for" value={own.wait} options={[["midnight", "New Year"], ["tap", "Their tap"]] as const} onChange={(wait) => setOwn((o) => ({ ...o, wait }))} /></div>
          <div className="space-y-3 border-t border-white/10 pt-6">
            <Button className="h-12 w-full rounded-full text-base" disabled={!ready || !!busy} onClick={() => { hear(); light(); }}><LuSparkles aria-hidden />Light it up</Button>
            <Button variant="secondary" className="h-12 w-full rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the link"}</Button>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!ready || !!busy} onClick={() => void save("video")}>{busy?.kind === "video" ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuDownload aria-hidden />}{busy?.kind === "video" ? `${Math.round(busy.at * 100)}%` : "Video"}</Button>
              <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!ready || !!busy} onClick={() => void save("png")}>{busy?.kind === "png" ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuImage aria-hidden />}Picture</Button>
            </div>
            <p className="text-[13px] leading-relaxed text-muted-foreground">{own.wait === "midnight" && year ? `The link waits for the first second of ${year} on each viewer's own clock. They can also watch it early.` : "The show starts when they press the button."} All of it is inside the link and nothing is uploaded. The video has sound, and both files are 1920 × 1080.</p>
          </div>
        </div>
      )}
    </main>
  );
}
