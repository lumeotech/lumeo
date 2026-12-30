"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuDownload, LuImage, LuLink, LuLoaderCircle, LuPlay, LuSnowflake } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Img } from "@/lib/embroider";
import { blockOf, cleanFreeze, gone, iceLink, LONGEST, momentIn, readIceLink, sayMoment, SHORTEST, SHOWN, sight, untilNext, WORDS, type Block, type Freeze } from "@/lib/ice";
import type { Mark } from "@/lib/logo-mark";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { LogoPicker, useKitLogo, type KitLogo } from "../kit-logo";
import { logoImage } from "../logo-image";
import { director, roomOf, type Shoot } from "./scene";
import { sketcher } from "./sketch";
import type { Stage } from "./stage";

/** Rays a pixel in a picture that stands still. */
const FINE = 12;
/** The room before its color is known: that takes the logo, and a wrong guess would flash. */
const UNLIT = "#34343A";
const CLIP = 10, FPS = 30, PLAY = 7, TOUCH = 0.5;
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const two = (v: number) => String(v).padStart(2, "0");
/** What the date and time fields hold for a moment, in this browser's zone. */
const fields = (t: number) => { const d = new Date(t); return { date: `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, time: `${two(d.getHours())}:${two(d.getMinutes())}` }; };
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** /ice: a logo in a block of ice that is gone at the moment you picked, the same for everyone with the link. */
export default function Ice() {
  const of = useKitLogo(() => readIceLink(location.search, location.hash)), { logo } = of, mark = logo?.mark ?? null;
  const [freeze, setFreeze] = useState<Freeze | null>(null);
  const [guest, setGuest] = useState(false);
  /** The address has been read, so there is a clock to show. */
  const [known, setKnown] = useState(false);
  const [bad, setBad] = useState(false);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [words, setWords] = useState("Out now.");
  const [print, setPrint] = useState<{ of: KitLogo["source"]; img: Img } | null>(null);
  const [staged, setStaged] = useState<"no" | "yes" | "no3d">("no");
  /** The real ice is on the screen, not only built. */
  const [real3d, setReal3d] = useState(false);
  /** The clock's typeface is here. */
  const [lettered, setLettered] = useState(false);
  const [out, setOut] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [wrong, setWrong] = useState("");
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), flat = useRef<HTMLCanvasElement>(null);
  /** `warm` is how much a touch has melted, on this screen only; `cost` is what a pixel takes to draw here, in ms; `kick` asks for a frame. */
  const run = useRef({ stage: null as Stage | null, warm: 0, touch: false, cost: 0, play: -1, kick: () => {} });

  // Before the first paint, so the clock is in it.
  useLayoutEffect(() => {
    const l = readIceLink(location.search, location.hash), next = new Date(Date.now() + 2 * 864e5);
    next.setHours(9, 0, 0, 0);
    const f = fields(next.getTime());
    setDate(f.date); setTime(f.time); setKnown(true);
    if (l.freeze) { setFreeze(l.freeze); setWords(l.freeze.words); setGuest(true); } else if (/[?&](from|to)\b/.test(location.search)) setBad(true);
    const again = () => location.reload();
    addEventListener("hashchange", again);
    return () => removeEventListener("hashchange", again);
  }, []);
  const { source } = of;
  useEffect(() => {
    if (!source) return;
    let dead = false;
    void logoImage(source.logo).then((img) => { if (!dead && img) setPrint({ of: source, img }); }, () => null);
    return () => { dead = true; };
  }, [source]);
  const skin = print?.of === source ? print?.img ?? null : null, room = useMemo(() => (logo ? roomOf(logo.colors, logo.mark) : UNLIT), [logo]);
  // The rough block is there at once. Measuring the real one takes a moment, so the page is painted first.
  const rough = useMemo(() => mark && blockOf(mark, 96, 4000), [mark]);
  const [cut, setCut] = useState<{ of: Mark; block: Block } | null>(null), block = mark && cut?.of === mark ? cut.block : null;
  useEffect(() => { if (!mark) return; const t = setTimeout(() => setCut({ of: mark, block: blockOf(mark) }), 150); return () => clearTimeout(t); }, [mark]);
  const end = date && time ? momentIn(date, time, zone()) : NaN;

  useEffect(() => {
    let dead = false;
    // The clock is lettered once a tick, so it has to be told when its typeface comes in.
    void document.fonts.load(`800 40px ${getComputedStyle(host.current!).fontFamily}`, "0123456789dhms").catch(() => null).then(() => { if (!dead) setLettered(true); });
    return () => { dead = true; };
  }, []);
  // Building the real ice keeps the graphics card busy, and reading a logo waits for the card: so the logo goes first.
  const [found, setFound] = useState(false);
  useEffect(() => { if (mark) setFound(true); }, [mark]);
  useEffect(() => {
    const r = run.current;
    if (!found || r.stage) return;
    let dead = false;
    const t = setTimeout(() => void import("./stage").then(async ({ openStage }) => {
      const stage = !dead && canvas.current ? await openStage(canvas.current) : null;
      if (dead || !stage) return stage?.close();
      r.stage = stage; setStaged("yes");
    }).catch(() => { if (!dead) setStaged("no3d"); }), 60);
    return () => { dead = true; clearTimeout(t); };
  }, [found]);
  useEffect(() => { const r = run.current; return () => { r.stage?.close(); r.stage = null; }; }, []);
  const ready = !!block && !!skin && staged === "yes", locked = busy !== null;
  // A new logo is plain again until its own ice is on the screen.
  useEffect(() => { if (!ready) setReal3d(false); }, [ready]);
  const solid = ready ? block : null;
  // One clockwork for both pictures: the plain one until the real one is built.
  useEffect(() => {
    const r = run.current, h = host.current;
    if (!known || !h || locked) return;
    const stage = ready ? r.stage : null, font = getComputedStyle(h).fontFamily, still = calm(), rays = stage ? FINE : 1;
    let shoot: Shoot;
    if (stage && solid) { stage.wear(solid, skin!); shoot = director(stage, solid, room, font); } else shoot = sketcher(flat.current!, rough, skin, room, font);
    let raf = 0, timer = 0, last = 0, seen = true, drawn = "", job: { key: string; part: number; left: number; w: number; h: number; i: number } | null = null;
    const kick = () => { clearTimeout(timer); if (!raf) raf = requestAnimationFrame(frame); };
    function paint(part: number, left: number, w: number, high: number, passes: number, from: number, to: number) {
      const began = performance.now();
      stage?.size(w, high);
      shoot(part, left, freeze ?? { words }, part * 9, w, high, passes, undefined, from, to);
      if (!stage) return;
      if (to === passes) setReal3d(true);
      // The first go also sets the graphics card up, so its time says nothing.
      const took = (performance.now() - began) / (w * high * (to - from));
      r.cost = r.cost < 0 ? took : r.cost ? r.cost * 0.6 + took * 0.4 : -1;
    }
    /** How many pixels a side this computer can draw in `ms`. */
    const fit = (ms: number, wide: number, high: number, least: number) => { const k = Math.min(2, devicePixelRatio || 1, !stage ? 2 : r.cost > 0 ? Math.max(least, Math.floor(8 * Math.sqrt(ms / (r.cost * wide * high))) / 8) : least); return [Math.max(2, Math.round(wide * k)), Math.max(2, Math.round(high * k))]; };
    /** The ice melts far too slowly to see, so a frame is drawn when there is something new in it and the page rests until then. */
    function frame(now: number) {
      raf = 0;
      const wide = h!.clientWidth, high = h!.clientHeight, dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!seen || !wide || !high || document.hidden) return;
      r.warm = r.touch ? Math.min(1, r.warm + dt * 0.35) : Math.max(0, r.warm - dt * 0.12);
      const real = Date.now(), plan = freeze ?? { start: real, end: Number.isFinite(end) ? end : real };
      let part = freeze ? gone(freeze.start, freeze.end, real) : 0, left = plan.end - real;
      if (part >= 1) { r.warm = 0; setOut(true); }
      if (r.play >= 0) {
        // The look ahead: the whole melt in a few seconds, its clock with it. In eight stills for who asked for less motion.
        const long = freeze ? freeze.end - freeze.start : Math.max(SHORTEST, left), k = (now - r.play) / (PLAY * 1000);
        part = Math.min(1, still ? Math.floor(k * 8) / 8 : k); left = long * (1 - Math.floor(part * 100) / 100); // The clock is lettered anew for each reading: a hundred are enough.
        if (k > 1.35) { r.play = -1; setPlaying(false); }
      } else if (part < 0.985) part += (0.985 - part) * r.warm * TOUCH; // The last ice waits for the clock.
      if (r.play >= 0 || r.touch || r.warm > 0) {
        job = null; drawn = "";
        const steps = still && r.play >= 0 && !r.warm, [a, b] = steps ? fit(60, wide, high, 1) : fit(20, wide, high, 0.6);
        paint(part, left, a, b, steps ? rays : 1, 0, steps ? rays : 1);
        if (steps) timer = window.setTimeout(kick, (PLAY * 1000) / 8); else raf = requestAnimationFrame(frame);
        return;
      }
      const key = `${sight(plan, real)}|${wide}|${high}|${devicePixelRatio}`;
      if (key !== drawn && key !== job?.key) {
        // The first picture and the free logo do not wait to be fine.
        if (stage && (!drawn || (part >= 1 && !drawn.startsWith("0m 00s")))) do { const [a, b] = fit(40, wide, high, 0.6); paint(part, left, a, b, 1, 0, 1); drawn = " "; } while (r.cost < 0);
        const [a, b] = fit(60, wide, high, 1);
        // On the step, not between two: everyone at rest has the very same picture.
        if (part < 1) part = Math.floor(part * SHOWN) / SHOWN;
        job = { key, part, left, w: a, h: b, i: 0 };
      }
      if (job) {
        const to = Math.min(rays, job.i + Math.max(1, Math.floor(12 / Math.max(0.01, r.cost * job.w * job.h))));
        paint(job.part, job.left, job.w, job.h, rays, job.i, to);
        job.i = to;
        if (to < rays) return void (raf = requestAnimationFrame(frame));
        drawn = job.key; job = null;
      }
      const wait = freeze ? untilNext(freeze, real) : Number.isFinite(end) ? untilNext({ start: real, end }, real) : Infinity;
      if (wait < Infinity) timer = window.setTimeout(kick, Math.min(36e5, Math.max(0, wait - (Date.now() - real))));
    }
    r.kick = kick;
    const watch = new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; if (seen) kick(); }), sized = new ResizeObserver(kick);
    watch.observe(h); sized.observe(h); document.addEventListener("visibilitychange", kick);
    kick();
    return () => { r.kick = () => {}; cancelAnimationFrame(raf); clearTimeout(timer); watch.disconnect(); sized.disconnect(); document.removeEventListener("visibilitychange", kick); };
  }, [known, ready, rough, solid, skin, room, freeze, end, words, locked, lettered]);

  const name = of.source?.name ?? "Logo", file = `${slug(name)}-ice`, shared = of.share(), link = freeze && shared && typeof location !== "undefined" ? iceLink(location.origin, freeze, shared) : "";
  const warm = (on: boolean) => { run.current.touch = on; if (on) run.current.kick(); };
  function start() {
    const now = Math.floor(Date.now() / 1000) * 1000, f = cleanFreeze({ start: now, end, words });
    if (!f) { setWrong(!Number.isFinite(end) ? "Pick a date and a time first." : end <= now ? "That moment has passed. Pick one that is still to come." : end - now < SHORTEST ? "Pick a moment at least a minute from now." : `Pick a moment within ${Math.round(LONGEST / 864e5)} days.`); return void document.getElementById("ice-date")?.focus(); }
    setWrong(""); run.current.play = -1; setPlaying(false); setWords(f.words); setOut(false); setFreeze(f);
    toast.success("Frozen", { description: "It is melting now. Copy the link to share it." });
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "Everyone who opens it sees this same block." }); }
    catch { toast.error("The browser did not allow copying."); }
  }
  async function save(kind: "video" | "png") {
    if (!block || !skin || locked) return;
    const big = document.createElement("canvas"), real = Date.now(), plan = freeze ?? { start: real, end, words };
    let own: Stage | null = null;
    setBusy(0);
    try {
      const [{ openStage }, video] = await Promise.all([import("./stage"), import("../video")]);
      if (kind === "video" && !video.canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      if (!(plan.end > plan.start)) throw new Error("Pick a moment that is still to come first.");
      own = await openStage(big, true); big.width = 1920; big.height = 1080; own.size(1920, 1080); own.wear(block, skin);
      const shoot = director(own, block, room, getComputedStyle(host.current!).fontFamily);
      if (kind === "video") {
        const got = await video.encode(big, CLIP, (t) => { const part = Math.min(1, Math.max(0, (t - 0.6) / 7.6)); shoot(part, (plan.end - plan.start) * (1 - part), plan, t, 1920, 1080, 8, 0.36 - t * 0.02); }, setBusy, null, FPS, 14_000_000);
        await deliver(got.blob, `${file}.${got.ext}`);
      } else {
        shoot(gone(plan.start, plan.end, real), plan.end - real, plan, 2, 1920, 1080, 32);
        const blob = await new Promise<Blob>((ok, no) => big.toBlob((x) => (x ? ok(x) : no(new Error("The browser could not make the picture."))), "image/png"));
        await deliver(blob, `${file}.png`);
      }
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
    finally { own?.close(); setBusy(null); }
  }

  if (of.broken || bad) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or freeze your own logo.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/ice">Freeze yours</a></Button>
      </main>
    );
  }
  const empty = !!logo && !mark, when = freeze ? sayMoment(freeze.end) : Number.isFinite(end) ? sayMoment(end) : "";
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
      <section ref={host} aria-label="Preview" className="relative h-[34rem] overflow-hidden font-heading select-none sm:h-[38rem] lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]" style={{ background: known ? room : undefined }}>
        <canvas ref={canvas} className="absolute inset-0 size-full" aria-hidden />
        <canvas ref={flat} className={cn("absolute inset-0 size-full", real3d && "opacity-0 transition-opacity duration-500 motion-reduce:transition-none")} role="img" aria-label={out ? `The ${name} logo, free of its ice. ${freeze?.words}` : `The ${name} logo in a melting block of ice${when ? `, gone on ${when}` : ""}`} />
        {empty ? <p className="absolute top-1/2 left-1/2 w-max max-w-[min(26rem,calc(100%-2rem))] -translate-1/2 rounded-3xl bg-neutral-950 px-6 py-5 text-center font-sans text-white" role="status">This logo has no clear shape to freeze. Pick another kit, or upload a logo with a see-through background.</p>
          : known && !real3d && !out && <p className="absolute bottom-20 left-1/2 w-max max-w-[calc(100%-2rem)] -translate-x-1/2 rounded-full bg-neutral-950 px-3.5 py-1.5 text-center font-sans text-[13px] text-white" role="status">{staged === "no3d" ? "This browser cannot draw the clear ice, so this is a plain one." : "The clear ice is coming in a moment."}</p>}
        {rough && !out && <button type="button" aria-label="Hold to warm the ice, on this screen only" className="absolute inset-0 cursor-pointer touch-pan-y outline-none focus-visible:ring-4 focus-visible:ring-white focus-visible:ring-inset"
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); warm(true); }} onPointerUp={() => warm(false)} onPointerCancel={() => warm(false)} onLostPointerCapture={() => warm(false)} onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); warm(true); } }} onKeyUp={() => warm(false)} onBlur={() => warm(false)} />}
        {rough && !out && <Button className="absolute bottom-5 left-1/2 h-12 -translate-x-1/2 rounded-full bg-neutral-950 px-5 font-sans text-base text-white hover:bg-neutral-800" disabled={playing || locked} onClick={() => { run.current.play = performance.now(); setPlaying(true); run.current.kick(); }}><LuPlay aria-hidden />{playing ? "Looking ahead" : "See the whole melt"}</Button>}
      </section>

      <div className="space-y-6 px-5 py-8 lg:px-7">
        {guest && freeze ? (
          <div className="space-y-4">
            <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">{out ? freeze.words : `${name}, on ice`}</h1>
            <p className="text-[15px] leading-relaxed text-muted-foreground">{out ? `The ice was gone on ${when}.` : <>The last of it melts on <strong className="font-semibold text-foreground">{when}</strong>, your time. Everyone sees the same block. Press it to warm it a little, on your screen only.</>}</p>
            <p className="text-[13px] leading-relaxed text-muted-foreground">Lumeo has not checked who made this countdown or what it is for.</p>
            <Button className="h-12 w-full rounded-full text-base" asChild><a href="/ice">Freeze your own logo</a></Button>
          </div>
        ) : (
          <>
            <div>
              <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">A countdown<br />that melts</h1>
              <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Your logo in a block of ice, gone at the moment you pick. Everyone with the link sees the same block, melted as far as it should be right now.</p>
            </div>
            {/* A link already sent carries this logo, so it can only change with the rest. */}
            {!freeze && <LogoPicker of={of} />}
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-2"><label htmlFor="ice-date" className="block text-sm font-medium">Date</label><Input id="ice-date" type="date" value={date} onChange={(e) => { setDate(e.target.value); setWrong(""); }} aria-invalid={!!wrong} aria-describedby="ice-when" disabled={!!freeze} className="h-11 [color-scheme:dark]" /></div>
                <div className="space-y-2"><label htmlFor="ice-time" className="block text-sm font-medium">Time</label><Input id="ice-time" type="time" value={time} onChange={(e) => { setTime(e.target.value); setWrong(""); }} aria-invalid={!!wrong} aria-describedby="ice-when" disabled={!!freeze} className="h-11 [color-scheme:dark]" /></div>
              </div>
              <p id="ice-when" role={wrong ? "alert" : undefined} className={cn("text-[13px]", wrong ? "font-medium text-destructive" : "text-muted-foreground")}>{wrong || (when ? `${when}, your time. Others see it in theirs.` : "Pick a date and a time.")}</p>
            </div>
            <div className="space-y-2"><label htmlFor="ice-words" className="block text-sm font-medium">When it is gone, the wall says</label><Input id="ice-words" value={words} maxLength={WORDS} onChange={(e) => setWords(e.target.value)} disabled={!!freeze} className="h-11" /></div>
          </>
        )}
        <div className="space-y-3 border-t border-white/10 pt-6">
          {!guest && (freeze
            ? <>
                <Button className="h-12 w-full rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the link"}</Button>
                <Button variant="ghost" className="h-11 w-full rounded-full" onClick={() => { setFreeze(null); setOut(false); }}>Change it</Button>
              </>
            : <Button className="h-12 w-full rounded-full text-base" disabled={!mark} onClick={start}><LuSnowflake aria-hidden />Freeze it</Button>)}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!ready || locked} onClick={() => void save("video")}>{locked ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuDownload aria-hidden />}{locked ? `${Math.round(busy! * 100)}%` : "Video"}</Button>
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!ready || locked} onClick={() => void save("png")}><LuImage aria-hidden />Picture</Button>
          </div>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The video is 1920 × 1080 and shows the whole melt in {CLIP} seconds. The picture shows the block as it is now. Both are made in this browser and nothing is uploaded.</p>
        </div>
      </div>
      <p className="sr-only" role="status">{out ? freeze?.words : ""}</p>
    </main>
  );
}
