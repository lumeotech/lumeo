"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuDownload, LuImage, LuLink, LuLoaderCircle, LuRotateCcw, LuVolume2, LuVolumeX } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { BALLS, dressOf, HZ, KEYS, newGame, pinballLink, readPinballLink, step, tableOf, type Game, type Hit, type Input } from "@/lib/pinball";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { LogoPicker, useKitLogo } from "../kit-logo";
import { ring } from "./sound";
import type { Stage } from "./stage";

const FONT = "var(--font-display)", CLIP = 20;
const num = (n: number) => n.toLocaleString("en-US");
const bestKey = (key: string) => `lumeo-pinball:${key.slice(-80)}`;
const readBest = (key: string) => { try { return Math.max(0, Number(localStorage.getItem(bestKey(key))) || 0); } catch { return 0; } };
type Shown = { phase: Game["phase"]; ball: number; score: number; mult: number; lit: number };

/** /pinball: a logo's parts as the bumpers of a table to play on. */
export default function Pinball() {
  const kit = useKitLogo(() => readPinballLink(location.search, location.hash));
  const [asked, setAsked] = useState<{ kit: string | null; beat: number }>({ kit: null, beat: 0 });
  const [now, setNow] = useState<Shown>({ phase: "ready", ball: 1, score: 0, mult: 1, lit: 0 });
  const [best, setBest] = useState(0);
  const [last, setLast] = useState(0);
  const [staged, setStaged] = useState<"no" | "yes" | "no3d">("no");
  const [sound, setSound] = useState(true);
  const [busy, setBusy] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), stage = useRef<Stage | null>(null), game = useRef<Game | null>(null), inputs = useRef<Input[]>([]), held = useRef(new Map<string, number>()), raf = useRef(0), audio = useRef<AudioContext | null>(null), loud = useRef(true), resting = useRef(false), away = useRef(false), sharp = useRef(2);

  useEffect(() => { setAsked(readPinballLink(location.search, location.hash)); const again = () => location.reload(); addEventListener("hashchange", again); return () => removeEventListener("hashchange", again); }, []);
  const mark = kit.logo?.mark ?? null, name = kit.source?.name ?? "Logo";
  // The score to beat belongs to the table the link opened, not to another logo picked later.
  const beat = !kit.upload && (kit.linked || (asked.kit && asked.kit === kit.source?.key)) ? asked.beat : 0;
  const made = useMemo(() => { if (!mark) return null; const table = tableOf(mark); return table && { table, dress: dressOf(kit.logo!.colors, [...new Set(table.parts.map((p) => table.colors[p.color]))]) }; }, [mark, kit.logo]);
  // A kit keeps its name when its logo changes; the best score must not.
  const key = made ? `${kit.source?.key}:${made.table.segs.length}` : "";
  const face = () => getComputedStyle(host.current!).getPropertyValue("--font-display").trim() || "sans-serif";

  /** One tick with the keys that are down; the list of their changes is the whole recording. */
  function tick() {
    const g = game.current!, t = made!.table;
    let keys = 0;
    for (const k of held.current.values()) keys |= k;
    if (keys !== (inputs.current.at(-1)?.[1] ?? 0)) inputs.current.push([g.tick, keys]);
    step(t, g, keys);
    stage.current!.feed(g);
    if (loud.current && audio.current?.state === "running") for (const h of g.hits) ring(audio.current, audio.current.destination, h);
    if (g.hits.some((h) => h.kind === "over")) {
      setLast(g.score);
      setBest((b) => { const top = Math.max(b, g.score); try { localStorage.setItem(bestKey(key), String(top)); } catch { /* private mode: the score stays on this page only */ } return top; });
    }
  }
  function again() { if (!made) return; game.current = newGame(made.table); inputs.current = []; }

  useEffect(() => {
    let gone = false, watch: ResizeObserver | null = null;
    // Nothing is played or drawn while the table is scrolled out of sight.
    const sight = new IntersectionObserver((l) => { away.current = l.at(-1)!.intersectionRatio < 0.25; if (away.current) held.current.clear(); }, { threshold: [0, 0.25] });
    if (host.current) sight.observe(host.current);
    // The names on the machine are drawn once, so the font has to be there first.
    void Promise.all([import("./stage"), document.fonts.load(`900 40px ${face()}`).catch(() => null)]).then(([{ openStage }]) => {
      const h = host.current;
      if (gone || !canvas.current || !h) return;
      try { stage.current = openStage(canvas.current); } catch { return setStaged("no3d"); }
      const fit = () => { if (h.clientWidth && h.clientHeight) stage.current?.size(h.clientWidth, h.clientHeight, Math.min(sharp.current, devicePixelRatio || 1)); };
      watch = new ResizeObserver(fit); watch.observe(h); fit(); setStaged("yes");
    }, () => setStaged("no3d"));
    return () => { gone = true; sight.disconnect(); watch?.disconnect(); stage.current?.close(); stage.current = null; void audio.current?.close(); audio.current = null; };
  }, []);

  useEffect(() => {
    if (staged !== "yes" || !made) return;
    const s = stage.current!, still = matchMedia("(prefers-reduced-motion: reduce)"), ease = () => { s.calm = still.matches; };
    ease(); still.addEventListener("change", ease);
    s.show(made.table, made.dress, name, face());
    again(); setLast(0); setBest(readBest(key));
    let was = performance.now(), owed = 0, late = 0;
    const frame = (t: number) => {
      raf.current = requestAnimationFrame(frame);
      const gap = t - was;
      owed += Math.min(0.1, gap / 1000) * HZ; was = t;
      if (resting.current || away.current) return void (owed = 0);
      // A device that keeps missing frames gets fewer pixels.
      late = Math.max(0, late + (gap > 28 ? 1 : -1));
      if (late > 60 && sharp.current > 1) { late = 0; sharp.current = Math.max(1, sharp.current - 0.5); s.size(host.current!.clientWidth, host.current!.clientHeight, Math.min(sharp.current, devicePixelRatio || 1)); }
      while (owed >= 1) { tick(); owed--; }
      const g = game.current!, h = host.current!;
      s.draw(g, s.seat(h.clientWidth / h.clientHeight));
      setNow((p) => { const lit = g.lit.filter(Boolean).length; return p.phase === g.phase && p.ball === g.ball && p.score === g.score && p.mult === g.mult && p.lit === lit ? p : { phase: g.phase, ball: g.ball, score: g.score, mult: g.mult, lit }; });
    };
    raf.current = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf.current); still.removeEventListener("change", ease); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staged, made]);

  // ---- hands on the machine ----
  const wake = () => { if (!loud.current) return; if (!audio.current && typeof AudioContext !== "undefined") audio.current = new AudioContext(); void audio.current?.resume(); };
  const press = (id: string, k: number) => { wake(); held.current.set(id, k); }, release = (id: string) => held.current.delete(id);
  useEffect(() => {
    const of = (e: KeyboardEvent) => ({ ArrowLeft: KEYS.left, ArrowRight: KEYS.right, Space: KEYS.plunger })[e.code];
    let clicked: Element | null = null;
    const point = (e: PointerEvent) => { clicked = e.target instanceof Element ? e.target.closest("button, a") : null; };
    // Arrows are free to use on a button. The space bar belongs to a button someone reached with the keyboard, not to one they clicked.
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLElement && !host.current?.contains(e.target) && !!(e.target.closest("input, textarea, select, [role=listbox], [role=option], [role=menu], [role=dialog]") || (e.code === "Space" && (e.target.closest("button, a") ?? clicked) !== clicked));
    const down = (e: KeyboardEvent) => { const k = of(e); if (!k || away.current || !made || typing(e) || e.metaKey || e.ctrlKey || e.altKey) return; const over = game.current?.phase === "over"; if (over && e.target instanceof HTMLButtonElement) return; e.preventDefault(); if (e.repeat) return; if (!host.current?.contains(document.activeElement)) host.current?.focus({ preventScroll: true }); if (over && k === KEYS.plunger) return again(); press(e.code, k); };
    const up = (e: KeyboardEvent) => { if (of(e)) { if (held.current.has(e.code)) e.preventDefault(); release(e.code); } };
    const drop = () => held.current.clear();
    addEventListener("pointerdown", point, true); addEventListener("keydown", down); addEventListener("keyup", up); addEventListener("blur", drop);
    return () => { removeEventListener("pointerdown", point, true); removeEventListener("keydown", down); removeEventListener("keyup", up); removeEventListener("blur", drop); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [made]);
  const touch = (e: React.PointerEvent) => { const r = host.current!.getBoundingClientRect(); press(`p${e.pointerId}`, e.clientX - r.left < r.width / 2 ? KEYS.left : KEYS.right); };

  // ---- what leaves the page ----
  const share = kit.share(), sent = Math.max(last, best), link = share && typeof location !== "undefined" ? pinballLink(location.origin, share, sent) : "", file = `${slug(name)}-pinball`;
  async function save(kind: "video" | "png") {
    if (!made || busy !== null) return;
    const c = document.createElement("canvas"), { table, dress } = made;
    let own: Stage | null = null;
    resting.current = true; setBusy(0);
    try {
      const [{ openStage }, video] = await Promise.all([import("./stage"), import("../video")]);
      if (kind === "video" && !video.canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      const [w, h] = kind === "png" ? [2560, 1440] : [1920, 1080];
      c.width = w; c.height = h;
      own = openStage(c, kind === "png");
      const s = own;
      s.size(w, h); s.show(table, dress, name, face());
      if (kind === "png") {
        s.draw(game.current!.phase === "over" ? newGame(table) : game.current!, s.seat(w / h));
        await deliver(await new Promise<Blob>((ok, no) => c.toBlob((x) => (x ? ok(x) : no(new Error("The browser could not make the picture."))), "image/png")), `${file}.png`);
        return;
      }
      // The last ball that was finished, played again from the recorded keys: where it began and ended, and every sound in it.
      const keys = inputs.current.slice(), until = game.current!.tick, find = newGame(table), sounds: { at: number; h: Hit }[] = [];
      const run = (g: Game, upTo: number, i: { n: number; keys: number }, see?: () => void) => { while (g.tick < upTo) { while (i.n < keys.length && keys[i.n][0] <= g.tick) i.keys = keys[i.n++][1]; step(table, g, i.keys); see?.(); } };
      let from = 0, to = 0, open = 0;
      run(find, until, { n: 0, keys: 0 }, () => { for (const x of find.hits) { sounds.push({ at: find.tick, h: x }); if (x.kind === "launch") open = find.tick; if (x.kind === "drain") { from = open; to = find.tick; } } });
      if (!to) throw new Error("Play a ball first. The video shows the last one you finished.");
      to += HZ; from = Math.max(0, from - HZ / 2, to - CLIP * HZ);
      const seconds = (to - from) / HZ, room = new OfflineAudioContext(2, Math.ceil(seconds * 48000), 48000);
      for (const x of sounds) if (x.at >= from && x.at < to) ring(room, room.destination, x.h, (x.at - from) / HZ);
      const track = await room.startRendering(), g = newGame(table), at = { n: 0, keys: 0 }, view = s.seat(w / h);
      run(g, from, at, () => s.feed(g));
      const out = await video.encode(c, seconds, (t) => { run(g, Math.min(to, from + Math.round(t * HZ)), at, () => s.feed(g)); s.draw(g, view); }, setBusy, track, 60, 14_000_000);
      await deliver(out.blob, `${file}.${out.ext}`);
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
    finally { own?.close(); resting.current = false; setBusy(null); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: sent ? `It opens this table with ${num(sent)} to beat.` : "It opens this table. Play a game first to add a score to beat." }); }
    catch { toast.error("The browser did not allow copying."); }
  }

  if (kit.broken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or make your own table.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/pinball">Make your own</a></Button>
      </main>
    );
  }
  const empty = !!kit.logo && !made, ready = !!made && staged === "yes", locked = busy !== null, d = made?.dress, over = now.phase === "over";
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
      <section ref={host} tabIndex={-1} aria-label="Pinball table" className="outline-none relative h-[calc(100svh-8.5rem)] max-h-[60rem] min-h-[18rem] overflow-hidden select-none lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)] lg:max-h-none" style={{ background: d?.floor[0] ?? "#FFB627", fontFamily: FONT, touchAction: now.phase === "play" ? "none" : "pan-y" }}
        onPointerDown={ready && !over ? touch : undefined} onPointerUp={(e) => { wake(); release(`p${e.pointerId}`); }} onPointerCancel={(e) => release(`p${e.pointerId}`)} onPointerLeave={(e) => release(`p${e.pointerId}`)} onContextMenu={(e) => e.preventDefault()}>
        <canvas ref={canvas} className="absolute inset-0 size-full" role="img" aria-label={made ? `A pinball table with the ${name} logo as its bumpers.` : "Pinball table"} />
        {(staged === "no3d" || empty || !ready) && (
          <p className="absolute inset-0 grid place-content-center bg-neutral-950/80 p-8 text-center text-white" role="status">
            {staged === "no3d" ? "This browser cannot show the table (it needs WebGL)." : empty ? "This logo has no clear shape to bounce off. Pick another kit, or upload a logo with a see-through background." : <LuLoaderCircle className="size-7 motion-safe:animate-spin" aria-label="Setting up the table" />}
          </p>
        )}
        {ready && d && (
          <>
            <dl className="pointer-events-none absolute inset-x-0 top-0 flex items-end justify-between gap-4 px-4 py-2 sm:inset-x-auto sm:top-5 sm:left-5 sm:-skew-x-6 sm:rounded-md" style={{ background: d.ink, color: d.light }}>
              <div><dt className="text-xs">Score</dt><dd className="text-3xl leading-none font-extrabold tabular-nums sm:text-5xl">{num(now.score)}</dd></div>
              <div><dt className="text-xs">Ball</dt><dd className="text-xl leading-none font-extrabold tabular-nums sm:text-3xl">{now.ball}/{BALLS}</dd></div>
              <div><dt className="text-xs">Lit</dt><dd className="text-xl leading-none font-extrabold tabular-nums sm:text-3xl">{now.lit}/{made.table.parts.length}</dd></div>
              {beat > 0 && <div><dt className="text-xs">To beat</dt><dd className="text-xl leading-none font-extrabold tabular-nums sm:text-3xl">{now.score > beat ? "Beaten" : num(beat)}</dd></div>}
            </dl>
            {(now.phase === "ready" || over) && (
              <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 p-2">
                {over && <p role="status" className="rounded-md px-5 py-3 text-center text-lg font-extrabold" style={{ background: d.light, color: d.ink }}>{beat && last > beat ? `You beat ${num(beat)} with ${num(last)}.` : last >= best && last > 0 ? `${num(last)}. Your best on this table.` : `${num(last)}. Your best is ${num(best)}.`}</p>}
                {over ? <Button className="h-14 rounded-full bg-neutral-950 px-8 text-lg text-white hover:bg-neutral-800" onPointerDown={(e) => e.stopPropagation()} onClick={again}><LuRotateCcw aria-hidden />Play again</Button> : (
                  <Button className="h-14 touch-none rounded-full bg-neutral-950 px-8 text-lg text-white hover:bg-neutral-800" onPointerDown={(e) => { e.stopPropagation(); press("launch", KEYS.plunger); }} onPointerUp={() => release("launch")} onPointerLeave={() => release("launch")} onPointerCancel={() => release("launch")}
                    onClick={(e) => { if (e.detail === 0) { press("launch", KEYS.plunger); setTimeout(() => release("launch"), 400); } }}>Launch the ball</Button>
                )}
              </div>
            )}
          </>
        )}
      </section>

      <div className="space-y-6 px-5 py-8 lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Logo pinball</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Your logo is the table: its shapes are the bumpers, and they light up when you hit them. Light every part and the score counts double, then triple, up to six times.</p>
        </div>
        <LogoPicker of={kit} />
        <div className="space-y-2 text-[15px] leading-relaxed">
          <p className="text-sm font-medium">How to play</p>
          <p className="text-muted-foreground">Hold &quot;Launch the ball&quot; for a harder shot. Tap the left or right half of the table for that flipper, or use the left and right arrow keys, with the space bar to launch.</p>
          {made && made.table.covers.length > 0 && <p className="text-[13px] text-muted-foreground">Clear covers close the corners of this logo where a ball would get stuck.</p>}
        </div>
        <Button variant="secondary" className="h-11 rounded-full px-5" aria-pressed={sound} onClick={() => { loud.current = !sound; setSound(!sound); }}>{sound ? <LuVolume2 aria-hidden /> : <LuVolumeX aria-hidden />}{sound ? "Sound on" : "Sound off"}</Button>

        <div className="space-y-3 border-t border-white/10 pt-6">
          <p className="flex items-baseline justify-between text-sm font-medium">Best on this device <span className="font-heading text-2xl font-extrabold tracking-[-0.03em] tabular-nums">{num(best)}</span></p>
          <Button className="h-12 w-full rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : sent ? `Copy the link with ${num(sent)} to beat` : "Copy the link"}</Button>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The link carries the table and your score. Anyone can type another number into a link, so a score to beat is not checked.</p>
        </div>
        <div className="space-y-3 border-t border-white/10 pt-6">
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!ready || locked} onClick={() => void save("video")}>{locked ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuDownload aria-hidden />}{locked ? `${Math.round(busy! * 100)}%` : "Video"}</Button>
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!ready || locked} onClick={() => void save("png")}><LuImage aria-hidden />Picture</Button>
          </div>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The video plays your last finished ball again, up to {CLIP} seconds of it, with sound, in 1920 × 1080. Everything is made in this browser and nothing is uploaded.</p>
        </div>
      </div>
    </main>
  );
}
