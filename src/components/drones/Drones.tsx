"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { LuCheck, LuDownload, LuExternalLink, LuFilm, LuLink, LuLoaderCircle, LuPause, LuPlay, LuRotateCcw } from "react-icons/lu";
import { toast } from "sonner";
import { KitSwitcher } from "@/components/KitSwitcher";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { activeKitId, kitChoices, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { clampCount, COUNT, dronesLink, readDronesLink, SHOW, STILL_AT, WORDS_MAX } from "@/lib/drones";
import { cleanGame, fitLogo, unpackLogo, type Shared } from "@/lib/game/link";
import type { FontKey } from "@/lib/kit";
import { cn } from "@/lib/utils";
import { saveBlob, slug } from "../export";
import { logoPixels, openLogo } from "../play/piece";
import { FONT_VAR } from "../render";
import { canMakeVideo, encode } from "../video";
import { backdrop, buildShow, drawShow, wordPixels, type Show } from "./stage";

/** /drones: with nothing after the #, a show of your own kit and what you can set about it; with a show after the #, that show. */
export default function Drones({ header, footer }: { header: React.ReactNode; footer: React.ReactNode }) {
  const [from, setFrom] = useState<{ own: boolean; shared: Shared | null; count: number } | null>(null);
  useEffect(() => {
    const look = () => { const own = location.hash.length < 2; setFrom({ own, ...(own ? { shared: null, count: COUNT.start } : readDronesLink(location.search, location.hash)) }); };
    look();
    addEventListener("hashchange", look);
    return () => removeEventListener("hashchange", look);
  }, []);

  if (!from) return <div className="min-h-svh" />;
  if (from.own) return <>{header}<Maker />{footer}</>;
  if (!from.shared) {
    return (
      <>
        {header}
        <main className="mx-auto max-w-xl px-6 py-32">
          <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This show link is not complete</h1>
          <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or make a show from your own brand.</p>
          <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/drones">Make your own</a></Button>
        </main>
      </>
    );
  }
  const { game, logo } = from.shared;
  return (
    <main className="grid min-h-svh place-items-center bg-[#03050A] text-white">
      <div className="w-full max-w-[min(100%,calc(100svh*16/9))]">
        <h1 className="sr-only">{game.name}, a drone show</h1>
        <Sky name={game.name} logo={logo} words={game.title.slice(0, WORDS_MAX)} colors={game.colors} display={game.display} count={from.count} />
        <p className="px-4 py-4 text-[13px] leading-snug text-white/70 sm:px-6">Made with <Link href="/" className="font-semibold text-white underline underline-offset-2">Lumeo</Link>. Anyone can make a show like this; Lumeo has not checked who made it. <a href="/drones" className="text-white underline underline-offset-2">Make your own</a></p>
      </div>
    </main>
  );
}

function Maker() {
  const [kits, setKits] = useState<KitChoice[]>([]);
  const [id, setId] = useState<string | null>(null);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [count, setCount] = useState<number>(COUNT.start);
  const [logo, setLogo] = useState<{ kit: string; bytes: Uint8Array } | null>(null);
  const [wrong, setWrong] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let raw: string | null = null;
    try { raw = localStorage.getItem(STUDIO_STORE_KEY); } catch { /* no storage: the ready-made kits are still there */ }
    const list = kitChoices(raw), active = activeKitId(raw);
    setKits(list); setId(list.find((k) => k.id === active)?.id ?? list[0].id);
  }, []);
  const kit = kits.find((k) => k.id === id)?.kit;
  useEffect(() => {
    if (!kit || !id) return;
    let gone = false;
    setWrong(false);
    openLogo(kit.logo.src).then((src) => { if (!gone) setLogo({ kit: id, bytes: fitLogo((side) => logoPixels(src, side)).bytes }); }).catch(() => { if (!gone) setWrong(true); });
    return () => { gone = true; };
  }, [kit, id]);

  // The page flies the copy of the logo the link carries, so the brand sees what everyone who opens the link will see.
  const pixels = useMemo(() => (logo ? unpackLogo(logo.bytes) : null), [logo]);
  const words = ((id && typed[id]) || kit?.ticker || kit?.name || "").slice(0, WORDS_MAX);
  const game = kit && logo?.kit === id ? cleanGame({ name: kit.name, title: words, colors: kit.colors.map((c) => c.value), display: kit.type.display, body: kit.type.text }) : null;
  const link = game && logo ? dronesLink(location.origin, game, logo.bytes, count) : "";
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); toast.success("Link copied", { description: "Anyone who opens it sees the show. No account needed." }); }
    catch { toast.error("The browser did not allow copying", { description: "Open the show as a viewer and copy the address from there." }); }
  }

  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_23rem]">
      <div className="grid place-items-center bg-[#03050A] text-white lg:h-[calc(100svh-4rem)] lg:px-6">
        <div className="w-full max-w-[min(100%,calc((100svh-9rem)*16/9))]">
          {game && pixels
            ? <Sky name={game.name} logo={pixels} words={words} colors={game.colors} display={game.display} count={count} />
            : <div className="grid aspect-video place-content-center p-6 text-center text-white/80" role="status">{wrong ? "This kit's logo could not be read. Pick another kit, or add the logo again in Studio." : "Getting the drones ready…"}</div>}
        </div>
      </div>
      <div className="space-y-6 px-5 py-8 lg:h-[calc(100svh-4rem)] lg:overflow-y-auto lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Your logo,<br />in the night sky</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">A drone light show of your brand. The drones lift off the water, trace your logo&apos;s outline, fill it in your kit&apos;s colors, spell your words and land.</p>
        </div>
        <div className="space-y-2"><p className="text-sm font-medium">Kit</p><KitSwitcher items={kits.map((k) => ({ id: k.id, name: k.name, kit: k.kit, group: k.own ? "Your kits" : "Ready-made" }))} activeId={id} onPick={(v) => { setId(v); setCopied(false); }} align="end" className="h-11 w-full px-3 text-sm" /></div>
        <div className="space-y-2">
          <Label htmlFor="drones-words">Words after the logo</Label>
          <Input id="drones-words" className="h-11" maxLength={WORDS_MAX} value={id ? typed[id] ?? "" : ""} placeholder={kit?.ticker || kit?.name} onChange={(e) => { if (id) setTyped({ ...typed, [id]: e.target.value }); setCopied(false); }} />
          <p className="text-[13px] text-muted-foreground">Your name, a ticker or a date. Short words read best in the sky.</p>
        </div>
        <div className="space-y-2">
          <div className="flex items-baseline justify-between"><Label htmlFor="drones-count">Drones</Label><output htmlFor="drones-count" className="text-sm tabular-nums">{count.toLocaleString("en-US")}</output></div>
          <input id="drones-count" type="range" min={COUNT.min} max={COUNT.max} step={COUNT.step} value={count} onChange={(e) => { setCount(clampCount(e.target.value)); setCopied(false); }} className="h-11 w-full cursor-pointer accent-orange-400" />
          <p className="text-[13px] text-muted-foreground">More drones draw finer detail. A logo with thin lines needs 500 or more.</p>
        </div>
        <div className="space-y-3 pt-1">
          <Button className="h-12 w-full rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the show's link"}</Button>
          <Button variant="secondary" className="h-11 w-full rounded-full" disabled={!link} asChild={!!link}>{link ? <a href={link} target="_blank" rel="noopener"><LuExternalLink aria-hidden />Open it as a viewer</a> : <span>Open it as a viewer</span>}</Button>
          {link && <p className="text-[13px] leading-relaxed text-muted-foreground">The whole show is inside the link, {link.length.toLocaleString("en-US")} characters long, and nothing is uploaded. The video and the still are drawn in this browser.</p>}
        </div>
      </div>
    </main>
  );
}

const fontOf = (f: FontKey) => getComputedStyle(document.documentElement).getPropertyValue(FONT_VAR[f]).trim() || "sans-serif";
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The show itself, 16:9, looping, with play, replay and the two exports. */
function Sky({ name, logo, words, colors, display, count }: { name: string; logo: Shared["logo"]; words: string; colors: string[]; display: FontKey; count: number }) {
  const canvas = useRef<HTMLCanvasElement>(null), clock = useRef({ t: 0, playing: true }), back = useRef<HTMLCanvasElement | null>(null);
  const [show, setShow] = useState<Show | null>(null);
  const [playing, setPlaying] = useState(true);
  const [busy, setBusy] = useState<{ what: "mp4" | "png"; done: number } | null>(null);
  const scrub = useRef<HTMLInputElement>(null);
  const seed = `${name}|${colors.join("")}`;

  // Typing changes the words a key at a time; the drones get their new spots once the typing stops.
  useEffect(() => {
    let gone = false;
    const wait = setTimeout(async () => {
      const w = await wordPixels(words, fontOf(display), colors);
      if (!gone) setShow(buildShow(logo, w, colors, count));
    }, show ? 350 : 0);
    return () => { gone = true; clearTimeout(wait); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logo, words, colors.join(), display, count]);

  useEffect(() => { if (calm()) { clock.current = { t: STILL_AT, playing: false }; setPlaying(false); if (scrub.current) scrub.current.value = String(STILL_AT); } }, []);

  useEffect(() => {
    const el = canvas.current;
    if (!el || !show) return;
    const ctx = el.getContext("2d", { alpha: false })!;
    let raf = 0, last = performance.now(), size = "";
    const frame = (now: number) => {
      const dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(el.clientWidth * dpr), h = Math.round(el.clientHeight * dpr);
      if (`${w}x${h}|${seed}` !== size && w > 0 && h > 0) { size = `${w}x${h}|${seed}`; el.width = w; el.height = h; back.current = backdrop(w, h, seed, colors); }
      const c = clock.current;
      if (c.playing) c.t = (c.t + Math.min(0.1, (now - last) / 1000)) % SHOW;
      last = now;
      if (back.current) drawShow(ctx, el.width, el.height, c.t, show, back.current);
      if (c.playing && scrub.current) scrub.current.value = String(c.t);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show, seed]);

  const toggle = () => { clock.current.playing = !clock.current.playing; setPlaying(clock.current.playing); };
  const replay = () => { clock.current = { t: 0, playing: true }; setPlaying(true); };
  async function save(what: "mp4" | "png") {
    if (!show || busy) return;
    setBusy({ what, done: 0 });
    await new Promise((ok) => setTimeout(ok, 50)); // the button shows it is working before the drawing starts
    try {
      const W = 1920, H = 1080, c = document.createElement("canvas"), ctx = c.getContext("2d", { alpha: false })!, b = backdrop(W, H, seed, colors), file = `${slug(name)}-drone-show`;
      c.width = W; c.height = H;
      if (what === "png") {
        // Paused: the moment on screen. Playing: the logo with every drone in place.
        drawShow(ctx, W, H, clock.current.playing ? STILL_AT : clock.current.t, show, b);
        const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png"));
        if (!blob) throw new Error("the browser returned no picture");
        saveBlob(blob, `${file}.png`); toast.success("Saved to your downloads", { description: `${file}.png` });
      } else {
        const v = await encode(c, SHOW, (t) => drawShow(ctx, W, H, t, show, b), (done) => setBusy({ what, done }));
        saveBlob(v.blob, `${file}.${v.ext}`); toast.success("Saved to your downloads", { description: `${file}.${v.ext}` });
      }
    } catch (e) { toast.error("That did not work", { description: (e as Error).message }); } finally { setBusy(null); }
  }

  const btn = "inline-flex h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-medium outline-none transition active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-white disabled:opacity-50";
  return (
    <section aria-label={`${name}, a drone light show`}>
      <div className="relative aspect-video w-full overflow-hidden bg-[#03050A]">
        <canvas ref={canvas} className="absolute inset-0 size-full" role="img" aria-label={`Drones draw the ${name} logo over a city at night, then the words ${words}, then land.`} />
        {!show && <p className="absolute inset-0 grid place-content-center text-sm text-white/70" role="status">Getting the drones ready…</p>}
      </div>
      <input ref={scrub} type="range" min={0} max={SHOW} step={0.05} defaultValue={0} aria-label="Moment in the show" className="-mb-2 block h-11 w-full cursor-pointer px-3 accent-white sm:px-4"
        onInput={(e) => { clock.current = { t: Number(e.currentTarget.value), playing: false }; setPlaying(false); }} />
      <div className="flex flex-wrap items-center gap-2 px-3 py-3 sm:px-4">
        <button type="button" className={cn(btn, "w-11 bg-white/10 px-0 hover:bg-white/20")} onClick={toggle} aria-label={playing ? "Pause" : "Play"} disabled={!show}>{playing ? <LuPause className="size-4" aria-hidden /> : <LuPlay className="size-4" aria-hidden />}</button>
        <button type="button" className={cn(btn, "w-11 bg-white/10 px-0 hover:bg-white/20")} onClick={replay} aria-label="From the start" title="From the start" disabled={!show}><LuRotateCcw className="size-4" aria-hidden /></button>
        <span className="mr-auto pl-1 text-[13px] text-white/60">{count.toLocaleString("en-US")} drones · {SHOW} s</span>
        <button type="button" className={cn(btn, "bg-white/10 hover:bg-white/20")} disabled={!show || !!busy} onClick={() => save("png")}>{busy?.what === "png" ? <LuLoaderCircle className="size-4 animate-spin" aria-hidden /> : <LuDownload className="size-4" aria-hidden />}Still PNG</button>
        {canMakeVideo() && <button type="button" className={cn(btn, "bg-white text-black hover:bg-white/90")} disabled={!show || !!busy} onClick={() => save("mp4")}>{busy?.what === "mp4" ? <LuLoaderCircle className="size-4 animate-spin" aria-hidden /> : <LuFilm className="size-4" aria-hidden />}{busy?.what === "mp4" ? <span className="tabular-nums">{Math.round(busy.done * 100)}%</span> : "Video 1920×1080"}</button>}
      </div>
    </section>
  );
}
