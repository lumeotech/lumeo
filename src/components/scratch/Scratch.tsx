"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuDownload, LuEye, LuImage, LuLink, LuLoaderCircle, LuRotateCcw, LuSmartphone, LuVolume2, LuVolumeX } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BRUSH, cardLink, ENOUGH, FOILS, lookOf, newPlay, readCard, share, WORDS, type Card, type Point } from "@/lib/scratch";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { LogoPicker, Pills, useKitLogo } from "../kit-logo";
import { openLogo } from "../play/piece";
import { foilArt, loadFonts, newsArt } from "./art";
import { openSound, type Sound } from "./sound";
import { camera, under, type Stage } from "./stage";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const FOIL_NAMES = { brand: "Brand", gold: "Gold", chrome: "Chrome", holo: "Holo" } as const;
const START: Card = { headline: "We open Friday", line: "10 a.m. Bring a friend.", foil: "brand", shape: "wide" };
type Ask = { requestPermission?: () => Promise<string> };
const askTilt = () => (globalThis.DeviceOrientationEvent as unknown as Ask | undefined)?.requestPermission;
type Sheets = { card: Card; look: ReturnType<typeof lookOf>; foil: HTMLCanvasElement; news: HTMLCanvasElement };

/** /scratch: news under foil. Making the card, or scratching the one a link carries. */
export default function Scratch() {
  const [opened, setOpened] = useState<ReturnType<typeof readCard>>(null);
  const of = useKitLogo(() => { const got = readCard(location.hash); return { kit: null, packed: got && got !== "broken" ? got.packed : null }; });
  const [own, setOwn] = useState<Card>(START);
  const [staged, setStaged] = useState<"no" | "yes" | "no3d">("no");
  const [sheets, setSheets] = useState<Sheets | null>(null);
  const [empty, setEmpty] = useState(false);
  const [found, setFound] = useState(false);
  const [gone, setGone] = useState(0);
  const [mute, setMute] = useState(false);
  const [tilt, setTilt] = useState(false);
  const [busy, setBusy] = useState<{ kind: "video" | "png"; at: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const host = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null), stage = useRef<Stage | null>(null), sound = useRef<Sound | null>(null), audio = useRef<AudioContext | null>(null), raf = useRef(0);
  const s = useRef({ play: newPlay("wide"), cam: camera(), aim: [0, 0] as Point, last: null as Point | null, was: 0, peek: false, fade: 0, greet: 1, told: false, still: false, quiet: 0 });

  const seen = opened && opened !== "broken" ? opened : null, card = seen?.card ?? own;
  useEffect(() => { setOpened(readCard(location.hash)); }, []);
  // Another link pasted into this tab may change only the part after the #, which does not load the page by itself.
  useEffect(() => { const again = () => location.reload(); addEventListener("hashchange", again); return () => removeEventListener("hashchange", again); }, []);

  function fit() {
    const h = host.current, c = canvas.current;
    if (!h || !c || !h.clientWidth || !h.clientHeight) return;
    const dpr = Math.min(2, Math.max(1.5, devicePixelRatio || 1)), a = h.clientWidth / h.clientHeight, { play, cam } = s.current;
    c.width = Math.round(h.clientWidth * dpr); c.height = Math.round(h.clientHeight * dpr);
    cam.zoom = Math.min(readCard(location.hash) ? 0.64 : 0.7, (a * 0.92) / play.mask.aspect); cam.look = [0, -0.04 / cam.zoom]; play.edge.x = a / 2;
    wake();
  }
  function wake() { s.current.quiet = 0; if (!raf.current) { s.current.was = performance.now(); raf.current = requestAnimationFrame(tick); } }
  function tick(now: number) {
    const v = s.current, { play, cam } = v, dt = Math.min(0.05, Math.max(0.001, (now - v.was) / 1000)), k = 1 - Math.exp(-dt * 9);
    v.was = now;
    const want = v.peek || (v.still && play.done) ? 1 : 0, sweep = v.still ? 0 : v.greet * 0.9;
    v.fade += Math.sign(want - v.fade) * Math.min(Math.abs(want - v.fade), dt * 5); v.greet = Math.max(0, v.greet - dt / 1.5);
    if (v.still && play.done && v.fade === 1) { play.peel = 1; play.flash = 1; }
    if (!v.still || !play.done) play.step(dt);
    const lean: [number, number] = v.still ? [0, 0] : [-v.aim[1] * 0.09, v.aim[0] * 0.13];
    cam.turn = [cam.turn[0] + (lean[0] - cam.turn[0]) * k, cam.turn[1] + (lean[1] - cam.turn[1]) * k, 0];
    cam.light = [cam.light[0] + (v.aim[0] * 0.55 + 0.12 - sweep * sweep - cam.light[0]) * k, cam.light[1] + (v.aim[1] * 0.35 - cam.light[1]) * k];
    if (play.done && !v.told) { v.told = true; v.last = null; setFound(true); sound.current?.reveal(); }
    stage.current?.draw(play, cam, { fade: play.done && !v.still ? 0 : v.fade });
    const moving = v.last || play.busy() || v.greet > 0 || v.fade !== want || Math.abs(lean[1] - cam.turn[1]) + Math.abs(v.aim[0] * 0.55 + 0.12 - cam.light[0]) > 0.002;
    v.quiet = moving ? 0 : v.quiet + 1;
    raf.current = v.quiet > 3 ? 0 : requestAnimationFrame(tick);
  }
  useEffect(() => {
    let left = false, watch: ResizeObserver | null = null;
    s.current.still = calm();
    void import("./stage").then(({ openStage }) => {
      if (left || !canvas.current || !host.current) return;
      try { stage.current = openStage(canvas.current); } catch { return setStaged("no3d"); }
      watch = new ResizeObserver(fit); watch.observe(host.current); fit();
      setStaged("yes");
    }, () => setStaged("no3d"));
    return () => { left = true; cancelAnimationFrame(raf.current); raf.current = 0; watch?.disconnect(); stage.current?.close(); stage.current = null; void audio.current?.close(); audio.current = null; sound.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const logo = of.logo, { headline, line, foil, shape } = card;
  useEffect(() => {
    if (!logo) return;
    let left = false;
    const name = seen?.brand.name ?? logo.source.name, look = lookOf(logo.colors), display = logo.source.display, now: Card = { headline: headline.trim() || " ", line: line.trim(), foil, shape };
    setEmpty(!logo.mark);
    if (!logo.mark) return setSheets(null);
    void Promise.all([openLogo(logo.source.logo), loadFonts(display, `${headline} ${line} ${name}`)]).then(([pic]) => { if (!left) setSheets({ card: now, look, foil: foilArt(now, pic, display), news: newsArt(now, name, pic, look, display) }); }).catch(() => { if (!left) setEmpty(true); });
    return () => { left = true; };
  }, [logo, seen, headline, line, foil, shape]);
  function cover() { Object.assign(s.current, { play: newPlay(shape), told: false, last: null, fade: 0 }); setFound(false); setGone(0); fit(); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(cover, [shape]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (staged === "yes" && sheets) { stage.current?.show(sheets.card, sheets.look, sheets.foil, sheets.news); wake(); } }, [staged, sheets]);

  // ---- scratching
  function hear() {
    // A phone lets sound start only once the finger lifts, so it is asked again then.
    if (audio.current?.state === "suspended") void audio.current.resume();
    if (sound.current || typeof AudioContext === "undefined") return;
    try { audio.current = new AudioContext(); sound.current = openSound(audio.current); if (mute) sound.current.loud(0); } catch { /* no sound, the card still works */ }
  }
  const place = (x: number, y: number): Point => { const b = host.current!.getBoundingClientRect(); return [(x - b.left - b.width / 2) / b.height, (b.height / 2 - (y - b.top)) / b.height]; };
  function drag(e: React.PointerEvent, first = false) {
    const v = s.current, at = place(e.clientX, e.clientY), { play, cam } = v, half = play.edge.x;
    v.aim = [Math.max(-1, Math.min(1, at[0] / half)), at[1] * 2];
    if (first || v.last) {
      const list = first ? [at] : (e.nativeEvent.getCoalescedEvents?.() ?? []).map((p) => place(p.clientX, p.clientY)).concat([at]), from = v.last ?? at, r = Math.max(BRUSH, 17 / (cam.zoom * host.current!.clientHeight)), dt = Math.max(0.008, (e.timeStamp - (stamp.current || e.timeStamp)) / 1000);
      let was = from, long = 0;
      for (const p of list) { const push: Point = [Math.max(-3, Math.min(3, (at[0] - from[0]) / dt)), Math.max(-3, Math.min(3, (at[1] - from[1]) / dt))]; if (!play.done) play.rub(under(was, cam), under(p, cam), p, cam.zoom, push, v.still, r); long += Math.hypot(p[0] - was[0], p[1] - was[1]); was = p; }
      v.last = at; stamp.current = e.timeStamp;
      if (!play.done) sound.current?.move(long / cam.zoom / dt);
      clearTimeout(hush.current); hush.current = setTimeout(() => sound.current?.move(0), 60);
      setGone(Math.round(share(play.mask) * 100));
    }
    wake();
  }
  const stamp = useRef(0), hush = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lift = () => { if (s.current.last) hear(); s.current.last = null; sound.current?.move(0); wake(); };
  function reveal() { hear(); s.current.play.done = true; wake(); if (blind) setFound(true); }

  // ---- the phone's tilt: straight away where the browser allows it, after a tap where it asks first (iPhone)
  const lean = useRef((e: DeviceOrientationEvent) => { if (e.gamma == null || e.beta == null) return; s.current.aim = [Math.max(-1, Math.min(1, e.gamma / 30)), Math.max(-1, Math.min(1, (45 - e.beta) / 40))]; wake(); });
  useEffect(() => {
    const on = lean.current;
    if (!matchMedia("(pointer: coarse)").matches || calm() || typeof DeviceOrientationEvent === "undefined") return;
    if (typeof askTilt() === "function") setTilt(true); else addEventListener("deviceorientation", on);
    return () => removeEventListener("deviceorientation", on);
  }, []);
  async function turnOn() {
    setTilt(false);
    if ((await askTilt()?.().catch(() => "denied")) === "granted") addEventListener("deviceorientation", lean.current);
    else toast("Tilt is off for this page. Your finger moves the light instead.");
  }

  // ---- taking it along
  const brand = of.logo?.source.name ?? "card", file = `${slug(brand)}-scratch-card`, packed = of.share("", true);
  const link = useMemo(() => (packed && "packed" in packed && typeof location !== "undefined" ? cardLink(location.origin, packed.packed, own) : null), [packed, own]);
  const ready = !!sheets && staged === "yes" && !!own.headline.trim();
  async function save(kind: "video" | "png") {
    if (!sheets || busy) return;
    setBusy({ kind, at: 0 });
    try {
      const [files, { canMakeVideo }] = await Promise.all([import("./files"), import("../video")]);
      if (kind === "video" && !canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      if (kind === "png") await deliver(await files.picture(sheets), `${file}.png`);
      else { const out = await files.video(sheets, (at) => setBusy({ kind, at })); await deliver(out.blob, `${file}.${out.ext}`); }
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
    finally { setBusy(null); }
  }
  async function copy() {
    if (!link) return;
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "Whoever opens it gets the card with the foil still on." }); }
    catch { toast.error("The browser did not allow copying."); }
  }
  const put = (v: Partial<Card>) => setOwn((c) => ({ ...c, ...v })), peek = (on: boolean) => { s.current.peek = on; wake(); };

  if (opened === "broken" || of.broken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or make your own card.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/scratch">Make your own</a></Button>
      </main>
    );
  }
  const blind = staged === "no3d" || (!!seen && empty);
  const dark = "h-11 rounded-full bg-black/70 px-4 text-white backdrop-blur hover:bg-black/85", who = seen?.brand.name ?? "";
  const field = "h-12 rounded-xl px-3.5 text-base md:text-base";
  return (
    <main className={seen ? "" : "lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]"}>
      <section ref={host} aria-label={seen ? `Scratch card from ${who}` : "Preview"} style={{ background: sheets?.look.table ?? "#160c14" }}
        className={cn("relative touch-none overflow-hidden select-none", seen ? "h-[calc(100svh-4rem)] min-h-[26rem]" : "h-[22rem] sm:h-[34rem] lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]")}
        onPointerDown={(e) => { if (e.button || (e.target as HTMLElement).closest("button,a")) return; hear(); stamp.current = e.timeStamp; e.currentTarget.setPointerCapture(e.pointerId); drag(e, true); }}
        onPointerMove={(e) => { if (e.isPrimary && (e.pointerType === "mouse" || s.current.last)) drag(e); }} onPointerUp={lift} onPointerCancel={lift}
        onPointerLeave={() => { if (!s.current.last) { s.current.aim = [0, 0]; wake(); } }}>
        <canvas ref={canvas} className="absolute inset-0 size-full cursor-grab active:cursor-grabbing" role="img" aria-label={found ? `The card says: ${card.headline}. ${card.line}` : `A card covered in ${FOIL_NAMES[foil].toLowerCase()} foil. Scratch it, or use the Reveal it button.`} />
        {(staged === "no3d" || empty || !sheets) && (
          <div className="absolute inset-0 grid place-content-center p-8 text-center text-white" role="status">
            {empty && !seen ? <p>This logo has no clear shape. Pick another kit, or upload a logo with a see-through background.</p>
              : !blind ? <LuLoaderCircle className="size-7 motion-safe:animate-spin" aria-label="Printing the card" />
              : found ? <p className="max-w-lg"><strong className="block font-heading text-4xl font-extrabold">{card.headline}</strong><span className="mt-3 block text-lg">{card.line}</span></p>
              : <p>{seen ? "This card could not be drawn here. The Reveal it button still shows the news." : "This browser cannot draw the foil (it needs WebGL 2). The link still works for people whose browser can."}</p>}
          </div>
        )}
        {seen && (
          <div className="pointer-events-none absolute inset-x-0 top-0 px-5 pt-5 text-center text-white sm:pt-6">
            <h1 className="mx-auto max-w-2xl font-heading text-2xl leading-tight font-extrabold tracking-[-0.03em] text-balance break-words sm:text-3xl">{found ? `News from ${who}` : `${who} has news. Scratch it off.`}</h1>
          </div>
        )}
        <div className={cn("absolute inset-x-0 bottom-0 flex flex-wrap items-center gap-2 p-4", seen ? "justify-center pb-6" : "justify-center sm:justify-between")}>
          {!seen && <span className="hidden rounded-full bg-black/70 px-4 py-2.5 text-[13px] font-medium text-white tabular-nums sm:block">{found ? "That is what they find" : gone ? `${gone}% off, it opens at ${ENOUGH * 100}%` : "Try it: scratch the card"}</span>}
          <span className="flex flex-wrap justify-center gap-2">
            {seen && found && <Button className="h-11 rounded-full px-5" asChild><a href="/scratch">Make your own</a></Button>}
            {found ? <Button className={dark} onClick={cover}><LuRotateCcw aria-hidden />Cover it again</Button> : <Button className={dark} disabled={empty && !seen} onClick={reveal}><LuEye aria-hidden />Reveal it</Button>}
            {tilt && <Button className={dark} onClick={turnOn}><LuSmartphone aria-hidden />Use tilt</Button>}
            <Button className={cn(dark, "w-11 px-0")} aria-pressed={mute} aria-label="Mute the sound" onClick={() => { setMute(!mute); sound.current?.loud(mute ? 0.9 : 0); }}>{mute ? <LuVolumeX aria-hidden /> : <LuVolume2 aria-hidden />}</Button>
          </span>
        </div>
      </section>
      <p className="sr-only" role="status">{found ? `The card says: ${card.headline}. ${card.line}` : ""}</p>
      {seen && <p className="mx-auto max-w-xl px-6 py-6 text-center text-[13px] leading-relaxed text-muted-foreground">Anyone can make a card like this, and Lumeo has not checked who made it. If the news matters to you, look for it on {who}&apos;s own page too.</p>}

      {!seen && (
        <div className="space-y-6 px-5 py-8 lg:px-7">
          <div>
            <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Scratch it<br />to read it</h1>
            <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Put your news under foil and share the link. Whoever opens it scratches the card with a finger or the mouse.</p>
          </div>
          <div className="space-y-4" onFocus={() => peek(true)} onBlur={() => peek(false)}>
            <div className="space-y-2">
              <div className="flex items-baseline justify-between text-sm"><label htmlFor="scratch-headline" className="font-medium">Headline</label><span className="text-muted-foreground tabular-nums">{[...own.headline].length}/{WORDS.headline}</span></div>
              <Input id="scratch-headline" value={own.headline} maxLength={WORDS.headline} autoComplete="off" aria-invalid={!own.headline.trim()} aria-describedby={own.headline.trim() ? undefined : "scratch-need"} onChange={(e) => put({ headline: e.target.value })} className={field} />
              {!own.headline.trim() && <p id="scratch-need" className="text-[13px] text-destructive">The card needs a headline.</p>}
            </div>
            <div className="space-y-2">
              <div className="flex items-baseline justify-between text-sm"><label htmlFor="scratch-line" className="font-medium">Short line (optional)</label><span className="text-muted-foreground tabular-nums">{[...own.line].length}/{WORDS.line}</span></div>
              <Input id="scratch-line" value={own.line} maxLength={WORDS.line} autoComplete="off" onChange={(e) => put({ line: e.target.value })} className={field} />
            </div>
          </div>
          <LogoPicker of={of} />
          <Pills label="Foil" value={own.foil} options={FOILS.map((f) => [f, FOIL_NAMES[f]] as const)} onChange={(v) => put({ foil: v })} />
          <Pills label="Card" value={own.shape} options={[["wide", "Wide"], ["square", "Square"]] as const} onChange={(v) => put({ shape: v })} />

          <div className="space-y-3 border-t border-white/10 pt-6">
            <Button className="h-12 w-full rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the card's link"}</Button>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!ready || !!busy} onClick={() => void save("video")}>{busy?.kind === "video" ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuDownload aria-hidden />}{busy?.kind === "video" ? `${Math.round(busy.at * 100)}%` : "Video"}</Button>
              <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!ready || !!busy} onClick={() => void save("png")}>{busy?.kind === "png" ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuImage aria-hidden />}Picture</Button>
            </div>
            <p className="text-[13px] leading-relaxed text-muted-foreground">Someone who reads the link&apos;s code can see the news early, so don&apos;t use it for secrets.</p>
            <p className="text-[13px] leading-relaxed text-muted-foreground">The whole card is inside the link and nothing is uploaded. The video shows it being scratched open, the picture shows it still covered. Both are 1920 × 1080.</p>
          </div>
        </div>
      )}
    </main>
  );
}
