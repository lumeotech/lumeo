"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuDownload, LuEar, LuPlay, LuSquare } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { encodeLogo, frame, notesOf, secondsOf, sing, wav, type Heard, type Part, type Tone } from "@/lib/chirp";
import { tinySvg, type TinyLogo } from "@/lib/tiny";
import { bestTiny, fitSide, prepareAll } from "@/lib/tiny-fit";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { LogoPicker, Pills, useKitLogo } from "../kit-logo";
import { logoPixels, openLogo } from "../play/piece";
import { listen, play, TIMES, type Listening, type Playing } from "./air";
import { LUMEO } from "./lumeo";
import { drawChart, drawLevels, drawLogo, INK, IVORY, LEAF } from "./draw";

/** Letters of /tiny's text a logo may take: the short fit, and the long one for a logo that loses too much in it. */
const SHORT = 120, LONG = 200;
/** The microphone is let go after this many seconds without a logo. */
const PATIENCE = 90;
const calmly = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Runs a long calculation in slices, so the page answers in between. Null when it was called off. */
async function inSlices<T>(work: Generator<number, T>, alive: () => boolean): Promise<T | null> {
  for (;;) {
    const until = performance.now() + 24;
    while (performance.now() < until) { const r = work.next(); if (r.done) return r.value; }
    await new Promise((r) => setTimeout(r));
    if (!alive()) return null;
  }
}
type Ready = { key: string; name: string; logo: TinyLogo; close: number; bytes: Uint8Array };
const whole = (logo: TinyLogo, name = ""): Part => ({ logo, name, closed: 0, points: 0 });

/** /chirp: a logo as a few seconds of notes, and the ear that draws it again on another device. */
export default function Chirp() {
  const of = useKitLogo(() => ({ kit: new URLSearchParams(location.search).get("kit"), packed: null })), { source } = of;
  const [ready, setReady] = useState<Ready | "none" | null>(null);
  const [tone, setTone] = useState<Tone>("clear");
  const [playing, setPlaying] = useState(false);
  const [ear, setEar] = useState<"off" | "asking" | "on">("off");
  const [heard, setHeard] = useState<Heard | null>(null);
  const chart = useRef<HTMLCanvasElement>(null), mine = useRef<HTMLCanvasElement>(null), theirs = useRef<HTMLCanvasElement>(null), meter = useRef<HTMLCanvasElement>(null);
  const out = useRef<Playing | null>(null), mic = useRef<Listening | null>(null), turn = useRef(0);

  useEffect(() => {
    if (!source) return;
    let alive = true;
    const on = () => alive;
    out.current?.stop();
    if (source.logo === "/lumeo-icon.svg") return setReady({ key: source.key, name: "Lumeo", logo: LUMEO, close: 1, bytes: encodeLogo(LUMEO, "Lumeo") });
    setReady(null);
    (async () => {
      const pic = await openLogo(source.logo), small = logoPixels(pic, 256), all = await inSlices(prepareAll(logoPixels(pic, fitSide(small.w, small.h))), on);
      if (!all) return;
      let fit = await inSlices(bestTiny(all, SHORT), on);
      if (alive && (!fit || fit.close < 0.9)) { const more = await inSlices(bestTiny(all, LONG), on); if (more && more.close > (fit?.close ?? 0) + 0.03) fit = more; }
      if (alive) setReady(fit ? { key: source.key, name: source.name, logo: fit.logo, close: fit.close, bytes: encodeLogo(fit.logo, source.name) } : "none");
    })().catch(() => { if (alive) setReady("none"); });
    return () => { alive = false; };
  }, [source]);

  const own = ready && ready !== "none" ? ready : null, notes = useMemo(() => (own ? notesOf(frame(own.bytes)) : []), [own]), seconds = own ? secondsOf(notes.length / 4) : 0;

  // The two pictures follow the sound's own clock.
  useEffect(() => {
    let raf = 0;
    const paint = () => {
      const at = out.current?.at() ?? null;
      if (chart.current) drawChart(chart.current, notes, at === null || at < 0 ? null : at, calmly());
      if (playing) raf = requestAnimationFrame(paint);
    };
    paint();
    const watch = new ResizeObserver(() => { if (!raf) paint(); });
    if (chart.current) watch.observe(chart.current);
    return () => { cancelAnimationFrame(raf); watch.disconnect(); };
  }, [notes, playing]);
  useEffect(() => {
    if (ear !== "on") return;
    let raf = 0;
    const paint = () => { if (meter.current && mic.current) drawLevels(meter.current, mic.current.ear.levels()); raf = requestAnimationFrame(paint); };
    paint();
    return () => cancelAnimationFrame(raf);
  }, [ear]);
  const got = heard?.state === "done" ? heard.part : null, part = heard?.part ?? null;
  useEffect(() => {
    const paint = () => { if (mine.current && own) drawLogo(mine.current, whole(own.logo), true); if (theirs.current && part) drawLogo(theirs.current, part, !!got); };
    paint();
    addEventListener("resize", paint);
    return () => removeEventListener("resize", paint);
  }, [own, part, got]);

  const hush = () => { turn.current++; mic.current?.stop(); mic.current = null; setEar("off"); };
  useEffect(() => {
    const leave = () => { if (document.hidden && mic.current) { hush(); setHeard(null); } };
    document.addEventListener("visibilitychange", leave);
    return () => { document.removeEventListener("visibilitychange", leave); out.current?.stop(); mic.current?.stop(); };
  }, []);
  useEffect(() => {
    if (ear !== "on") return;
    const t = setTimeout(() => { hush(); setHeard(null); toast("The microphone is off again", { description: `No logo came in for ${PATIENCE} seconds.` }); }, PATIENCE * 1000);
    return () => clearTimeout(t);
  }, [ear]);

  async function send() {
    if (out.current) return out.current.stop();
    if (!own) return;
    const { bytes } = own;
    try { out.current = await play((rate) => sing(bytes, rate, tone), () => { out.current = null; setPlaying(false); }); setPlaying(true); }
    catch { toast.error("This browser could not play the sound."); }
  }
  async function hear() {
    if (ear !== "off") { hush(); setHeard(null); return; }
    const me = ++turn.current;
    setEar("asking"); setHeard(null);
    try {
      const now = await listen((h) => {
        if (turn.current !== me) return;
        setHeard((was) => (was && was.state === h.state && was.heard === h.heard && was.solid === h.solid ? was : h));
        if (h.state === "done") hush();
      }, () => { if (turn.current === me) { hush(); setHeard(null); toast.error("The microphone was disconnected."); } });
      if (turn.current !== me) return now.stop();
      mic.current = now; setEar("on");
    } catch (e) { if (turn.current === me) { setEar("off"); toast.error((e as Error).message || "The microphone could not be opened."); } }
  }

  const share = heard && heard.total ? Math.round((heard.heard / heard.total) * 100) : 0;
  const said = got ? "" : ear === "asking" ? "Your browser asks for the microphone now." : ear === "off" ? "Open this page on a second device and press Listen there. Or try it here, on this one." : heard?.state === "receiving" ? `Hearing a logo, ${share}%` : heard?.state === "missed" ? "Some notes got lost. Keep listening: the next playing fills the gaps." : "Listening. Play the logo on the other device, close to this one.";
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="grid sm:grid-cols-2 lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]" style={{ color: INK }}>
        <section aria-label="Send" className="relative flex min-h-[30rem] flex-col gap-4 p-5 sm:min-h-[38rem] sm:p-6 lg:min-h-0 lg:p-8" style={{ background: LEAF }}>
          <div className="flex items-center gap-4">
            <div className="size-20 shrink-0 rounded-3xl p-1 shadow-[0_5px_0_rgb(16_32_58/0.2)] sm:size-24" style={{ background: IVORY }}>{own ? <canvas ref={mine} className="size-full" role="img" aria-label={`The ${own.name} logo as it is sent`} /> : typeof source?.logo === "string" && ready !== "none" && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={source.logo} alt="" className="size-full object-contain p-2" />
            )}</div>
            <div className="min-w-0"><h2 className="font-heading text-4xl leading-none font-extrabold tracking-[-0.035em] sm:text-5xl">Send</h2><p className="mt-1.5 truncate text-[15px] font-medium">{own ? `${own.name}, ${seconds.toFixed(1)} seconds` : ready === "none" ? "No clear shape in it" : "Turning it into notes"}</p></div>
          </div>
          <canvas ref={chart} className="min-h-0 w-full flex-1 basis-60" role="img" aria-label="The notes of this logo, time from left to right and pitch from low to high" />
          <button type="button" onClick={() => void send()} disabled={!own} className="flex h-16 items-center justify-center gap-3 rounded-full px-6 font-heading text-2xl font-extrabold tracking-[-0.02em] text-white outline-none transition-transform focus-visible:ring-4 focus-visible:ring-white disabled:opacity-40 motion-safe:active:scale-[0.98]" style={{ background: INK }}>
            {playing ? <LuSquare className="size-5 fill-current" aria-hidden /> : <LuPlay className="size-6 fill-current" aria-hidden />}{playing ? "Stop" : "Play it"}
          </button>
        </section>

        <section aria-label="Listen" className="relative flex min-h-[30rem] flex-col gap-4 p-5 sm:min-h-[38rem] sm:p-6 lg:min-h-0 lg:p-8" style={{ background: IVORY }}>
          <div className="flex min-h-20 items-center sm:min-h-24"><div className="min-w-0">
            <h2 className="font-heading text-4xl leading-none font-extrabold tracking-[-0.035em] sm:text-5xl">{got ? "Got it" : "Listen"}</h2>
            {got && <p className="mt-1.5 text-[15px] font-medium break-words">{got.name ? `It calls itself ${got.name}` : "It came without a name"}</p>}
          </div></div>
          <div className="relative min-h-0 flex-1 basis-60">
            {ear === "on" && <canvas ref={meter} aria-hidden className={cn("absolute inset-y-0 left-0 h-full transition-[width] duration-300", part?.points ? "w-8" : "w-full")} />}
            <canvas ref={theirs} hidden={!part?.points} role="img" aria-label={got ? "The logo that came in" : "The logo so far"} className={cn("absolute inset-y-0 right-0 h-full", ear === "on" ? "left-10 w-[calc(100%-2.5rem)]" : "left-0 w-full")} />
            {ear !== "on" && !part && <svg viewBox="0 0 100 100" aria-hidden className="absolute inset-0 m-auto h-full max-h-72 w-full" fill="none" strokeLinecap="round"><path d="M22 46v4a28 28 0 0 0 56 0v-4M50 78v14M34 92h32" stroke={INK} strokeWidth="6" /><rect x="34" y="6" width="32" height="60" rx="16" fill="#1E33C4" /><path d="M34 22a16 16 0 0 1 32 0v24a16 16 0 0 1-32 0z" fill="#2E46FF" /><path d="M42 21v20" stroke="#fff" strokeOpacity=".8" strokeWidth="5" /></svg>}
          </div>
          <p role="status" className="text-[15px] leading-snug font-medium">{got ? "Lumeo has not checked who sent it. A logo and a name can be copied by anyone." : said}</p>
          <div className={cn(got && "grid grid-cols-2 gap-2")}>
            {got && <button type="button" onClick={() => void deliver(new Blob([tinySvg(got.logo)], { type: "image/svg+xml" }), `${slug(got.name || "logo")}-heard.svg`)} className="flex h-16 items-center justify-center gap-2 rounded-full border-2 border-current px-4 font-heading text-xl font-extrabold tracking-[-0.02em] outline-none focus-visible:ring-4 focus-visible:ring-orange-500"><LuDownload className="size-5" aria-hidden />Save SVG</button>}
            <button type="button" onClick={() => void hear()} className="flex h-16 w-full items-center justify-center gap-3 rounded-full px-4 font-heading text-2xl font-extrabold tracking-[-0.02em] whitespace-nowrap text-white outline-none transition-transform focus-visible:ring-4 focus-visible:ring-orange-500 motion-safe:active:scale-[0.98]" style={{ background: "#2E46FF" }}>
              {ear === "off" ? <LuEar className="size-6" aria-hidden /> : <LuSquare className="size-5 fill-current" aria-hidden />}{ear === "off" ? (got ? "Again" : "Listen") : "Stop"}
            </button>
          </div>
        </section>
      </div>

      <div className="space-y-6 px-5 py-8 lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">This sound<br />is a logo</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">One device plays it. Another one hears it through its microphone and draws the logo, line by line. The two never connect, and nothing is uploaded.</p>
        </div>
        <LogoPicker of={of} label="Logo to send" />
        {ready === "none" && <p className="text-[13px] leading-relaxed text-orange-300" role="status">There is no clear shape in this logo. Pick another kit, or upload a logo with a see-through background.</p>}
        {own && own.close < 0.9 && <p className="text-[13px] leading-relaxed text-muted-foreground">This logo has more detail than fits in a few seconds. It is sent simpler: flat colors, rougher small curves. The picture next to Send is what arrives.</p>}
        <div className="[&_[role=radiogroup]]:h-13"><Pills label="Notes" value={tone} options={[["clear", "Loud"], ["gentle", "Gentle"]] as const} onChange={(v) => { out.current?.stop(); setTone(v); }} /></div>
        <div className="space-y-3 border-t border-white/10 pt-6">
          <Button variant="secondary" className="h-12 w-full rounded-full text-base" disabled={!own} onClick={() => own && void deliver(new Blob([wav(sing(own.bytes, 48000, tone), 48000)], { type: "audio/wav" }), `${slug(own.name)}-as-sound.wav`)}><LuDownload aria-hidden />Save the sound as WAV</Button>
          <p className="text-[13px] leading-relaxed text-muted-foreground">Play it repeats the sound {TIMES} times, so a device that starts late still gets it. Turn the volume up, take a phone off silent, and hold the two within a few steps of each other. Loud gets through more noise than gentle.</p>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The microphone is on only while you listen. What it hears is worked out in this page, not kept and not sent anywhere.</p>
        </div>
      </div>
    </main>
  );
}
