"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuImage, LuLink, LuLoaderCircle, LuMaximize, LuMinimize, LuPlus, LuVideo, LuVolume2, LuVolumeX } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { BLACK, clicksOf, columns, departuresLink, drumSize, ENOUGH, filled, flapText, groundsOf, LETTERS, LINES, logoOf, newsOf, readDepartures, showAt, showOf, SIZES, type Line, type Show, type SizeId, WHITE } from "@/lib/departures";
import { colorName } from "@/lib/color";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { LogoPicker, Pills, useKitLogo } from "../kit-logo";
import type { Stage } from "./stage";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const START: Line[] = [{ time: "18:00", news: "New logo", status: "On time" }, { time: "18:20", news: "New website", status: "Boarding" }, { time: "19:00", news: "Old logo", status: "Canceled" }, { time: "20:30", news: "Launch party", status: "Gate 7" }];
const FIELDS = [["time", "Time"], ["news", "News"], ["status", "Status"]] as const, NAMES = { small: "Small", medium: "Medium", large: "Large" } as const;
type Side = "news" | "logo";
/** Seconds the news and the logo each stay up on a board that plays by itself. */
const STAY = { news: 7, logo: 5 };

/** /departures: a split-flap board with your news on it, that turns into your logo. Making one, or watching the one a link carries. */
export default function Departures() {
  const [opened, setOpened] = useState<ReturnType<typeof readDepartures>>(null);
  const of = useKitLogo(() => { const got = readDepartures(location.hash); return { kit: null, packed: got && got !== "broken" ? got.packed : null }; });
  const [own, setOwn] = useState<Line[]>(START);
  const [size, setSize] = useState<SizeId>("medium");
  const [picked, setPicked] = useState<string | null>(null);
  const [staged, setStaged] = useState<"no" | "yes" | "no3d">("no");
  const [face, setFace] = useState("");
  const [side, setSide] = useState<Side>("news");
  const [mute, setMute] = useState(false);
  const [full, setFull] = useState(false);
  const [idle, setIdle] = useState(false);
  const [busy, setBusy] = useState<{ kind: "video" | "png"; at: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const host = useRef<HTMLElement>(null), frame = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), stage = useRef<Stage | null>(null), raf = useRef(0);
  const audio = useRef<{ ctx: AudioContext; out: GainNode; node: AudioBufferSourceNode | null } | null>(null);
  /** The show that is on, when it began (seconds), what it turns to, and where the lamps' reflection stands. */
  const now = useRef<{ show: Show | null; at: number; sides: Side[]; lamp: number; aim: number; seen: boolean }>({ show: null, at: 0, sides: [], lamp: 0.3, aim: 0.3, seen: false });

  useEffect(() => { const got = readDepartures(location.hash); setOpened(got); if (got && got !== "broken") { setOwn(got.lines); setSize(got.size); setPicked(got.ground); } }, []);
  // Another link pasted into this tab may change only the part after the #, which does not load the page by itself.
  useEffect(() => { const again = () => location.reload(); addEventListener("hashchange", again); return () => removeEventListener("hashchange", again); }, []);
  const guest = opened && opened !== "broken" ? opened : null;

  const { logo } = of, mark = logo?.mark ?? null, board = SIZES[size], lines = useMemo(() => filled(own), [own]);
  const grounds = useMemo(() => (logo && mark ? groundsOf(logo.colors, mark.colors) : []), [logo, mark]), ground = picked && (guest || grounds.includes(picked)) ? picked : grounds[0];
  const drawn = useMemo(() => (mark ? logoOf(board, mark) : null), [board, mark]);
  const print = useMemo(() => (mark && drawn && ground && face ? { board, face, colors: [ground, ...mark.colors], news: newsOf(board, lines), logo: drawn.flaps } : null), [board, face, mark, drawn, ground, lines]);

  // ---- the board
  const seconds = () => performance.now() / 1000;
  function draw() {
    const v = now.current;
    if (v.show) stage.current?.draw(showAt(v.show, seconds() - v.at), v.lamp);
  }
  function tick() {
    const v = now.current, gone = v.aim - v.lamp;
    v.lamp += gone * 0.12;
    draw();
    // What the board is turning to: the part of the show that has begun.
    if (v.show) setSide(v.sides[v.show.runs.findLastIndex((r) => r.at <= seconds() - v.at)] ?? v.sides[0]);
    raf.current = v.show && (seconds() - v.at < v.show.end + 0.1 || Math.abs(gone) > 0.002) ? requestAnimationFrame(tick) : 0;
  }
  const wake = () => { if (!raf.current) raf.current = requestAnimationFrame(tick); };
  function resize() {
    const f = frame.current, p = latest.current;
    if (!f || !p || !f.clientWidth) return;
    const d = Math.min(2, devicePixelRatio || 1);
    stage.current?.show(p.board, p.colors, Math.round(f.clientWidth * d), Math.round(f.clientHeight * d), p.face);
    draw();
  }
  const latest = useRef(print);
  latest.current = print;
  /** Turns the board, from whatever its flaps show at this moment, to each of `sides` in turn. */
  function play(sides: Side[]) {
    const p = latest.current, v = now.current;
    if (!p) return;
    const n = p.news.length, flaps = drumSize(p.colors.length), t = v.show ? seconds() - v.at : 0, was = v.show && v.show.runs[0].run.from.length === n ? showAt(v.show, t) : null;
    // A flap the new drum does not have starts from the space.
    const from = Uint8Array.from({ length: n }, (_, i) => (was && was[i * 4] < flaps ? was[i * 4] : 0));
    v.show = showOf(p.board, from, sides.map((s) => ({ to: p[s], sweep: s === "logo" ? 0.8 : 0.35 })), flaps, 3);
    v.at = calm() ? -1e6 : seconds();
    v.sides = sides;
    sound();
    wake();
  }

  useEffect(() => {
    let gone = false, watch: ResizeObserver | null = null;
    // The family a page font really gets is only known from its variable.
    const family = getComputedStyle(frame.current!).getPropertyValue("--font-flap").trim() || "sans-serif";
    void Promise.all([import("./stage"), document.fonts.load(`600 80px ${family}`).catch(() => null)]).then(([{ openStage }]) => {
      if (gone || !canvas.current || !frame.current) return;
      try { stage.current = openStage(canvas.current); } catch { return setStaged("no3d"); }
      watch = new ResizeObserver(resize); watch.observe(frame.current);
      setFace(family); setStaged("yes");
    }, () => setStaged("no3d"));
    return () => { gone = true; cancelAnimationFrame(raf.current); raf.current = 0; watch?.disconnect(); stage.current?.close(); stage.current = null; void audio.current?.ctx.close(); audio.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // First the whole show; after that the board goes to whatever was just changed.
  const before = useRef(print);
  useEffect(() => {
    if (staged !== "yes" || !print) return;
    const was = before.current, v = now.current;
    before.current = print;
    resize();
    if (!v.seen) { v.seen = true; return play(calm() ? ["news"] : ["news", "logo"]); }
    const words = !was || was.news.join() !== print.news.join();
    play([was && was.board !== print.board ? v.sides[v.sides.length - 1] : words ? "news" : "logo"]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staged, print]);
  // Without the motion there is no show to wait for: it changes between the two.
  const again = () => { hear(); play(side === "news" ? ["logo"] : calm() ? ["news"] : ["news", "logo"]); };

  // ---- the sound: only after a tap, since a page must not start by itself
  function hear() {
    try {
      if (!audio.current) { const ctx = new AudioContext(), out = ctx.createGain(); out.gain.value = mute ? 0 : 0.9; out.connect(ctx.destination); audio.current = { ctx, out, node: null }; }
      if (audio.current.ctx.state === "suspended") void audio.current.ctx.resume();
    } catch { /* no sound, the board still turns */ }
  }
  function sound() {
    const a = audio.current, s = now.current.show;
    a?.node?.stop();
    if (!a || !s || !s.end || calm()) return;
    const secs = s.end + 0.1, buf = a.ctx.createBuffer(2, Math.ceil(secs * a.ctx.sampleRate), a.ctx.sampleRate), node = a.ctx.createBufferSource();
    clicksOf(s, board.cols, secs, a.ctx.sampleRate).forEach((d, i) => buf.copyToChannel(d, i));
    node.buffer = buf; node.connect(a.out); node.start(); a.node = node;
    // What it took to work the sound out is given back, so the ticks stay on their leaves.
    now.current.at = calm() ? now.current.at : seconds();
  }
  const hush = () => { hear(); if (audio.current) audio.current.out.gain.value = mute ? 0.9 : 0; setMute(!mute); };

  // ---- full screen: it plays by itself, news and logo in turn
  function enter() { hear(); setFull(true); void host.current?.requestFullscreen?.().catch(() => null); }
  function leave() { setFull(false); if (document.fullscreenElement) void document.exitFullscreen().catch(() => null); }
  useEffect(() => { const change = () => { if (!document.fullscreenElement) setFull(false); }; document.addEventListener("fullscreenchange", change); return () => document.removeEventListener("fullscreenchange", change); }, []);
  useEffect(() => {
    if (!full) return;
    const roll = document.body.style.overflow, key = (e: KeyboardEvent) => { if (e.key === "Escape") leave(); };
    document.body.style.overflow = "hidden"; addEventListener("keydown", key);
    return () => { document.body.style.overflow = roll; removeEventListener("keydown", key); };
  }, [full]);
  useEffect(() => {
    if (!full || !print) return;
    const v = now.current;
    // The logo is still to come in the show that is on; it asks again when it does.
    if (v.sides[v.sides.length - 1] !== side) return;
    const left = v.show ? Math.max(0, v.show.end - (seconds() - v.at)) : 0, id = setTimeout(() => play([side === "news" ? "logo" : "news"]), ((calm() ? 0 : left) + STAY[side]) * 1000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full, side, print]);
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined);
  function stir() { setIdle(false); clearTimeout(rest.current); rest.current = setTimeout(() => setIdle(true), 2500); }
  useEffect(() => { if (full) stir(); else setIdle(false); return () => clearTimeout(rest.current); }, [full]);

  // ---- taking it along
  const brand = guest?.brand.name ?? logo?.source.name ?? "board", file = `${slug(brand)}-departure-board`, packed = of.share("", true);
  const link = packed && "packed" in packed && ground && lines.length && typeof location !== "undefined" ? departuresLink(location.origin, packed.packed, { size, ground, lines }) : null;
  async function save(kind: "video" | "png") {
    if (!print || busy) return;
    setBusy({ kind, at: 0 });
    try {
      const [files, { canMakeVideo }] = await Promise.all([import("./files"), import("../video")]);
      if (kind === "video" && !canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      if (kind === "png") await deliver(await files.picture(print, print[side]), `${file}-${side}.png`);
      else { const out = await files.video(print, (at) => setBusy({ kind, at })); await deliver(out.blob, `${file}.${out.ext}`); }
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
    finally { setBusy(null); }
  }
  async function copy() {
    if (!link) return;
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "The board plays for whoever opens it." }); }
    catch { toast.error("The browser did not allow copying."); }
  }
  const put = (i: number, k: keyof Line, v: string) => setOwn((all) => all.map((l, j) => (j === i ? { ...l, [k]: v } : l)));

  if (opened === "broken" || of.broken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or make your own board.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/departures">Make your own</a></Button>
      </main>
    );
  }
  const at = columns(board), cut = lines.flatMap((l) => FIELDS.filter(([k]) => flapText(l[k]).length > at[k].long).map(([k]) => `"${l[k]}"`));
  const strange = [...new Set(lines.flatMap((l) => [...(l.time + l.news + l.status)].filter((c) => c.trim() && !flapText(c).trim())))].slice(0, 4).join(" ");
  const said = lines.map((l) => [l.time, l.news, l.status].filter(Boolean).join(", ")).join(". "), ready = !!print && staged === "yes";
  const coarse = drawn && drawn.likeness < ENOUGH ? (size === "large" ? "This logo is too fine for flaps, even on the large board. Use a simpler one, like the icon without the name." : "This logo is too fine for this board. Try a bigger one, or a simpler logo.") : null;
  const ink = "focus-visible:ring-neutral-950/60 focus-visible:border-neutral-950", round = `size-12 rounded-full bg-neutral-950 text-white hover:bg-neutral-800 ${ink}`;
  return (
    <main>
      <div className="bg-[#FFC400] text-neutral-950 max-lg:contents lg:relative lg:grid lg:grid-cols-[21rem_minmax(0,1fr)] lg:pl-8">
        <div className="bg-[#FFC400] px-4 pt-7 pb-5 text-neutral-950 sm:px-8 lg:px-0 lg:pt-14 lg:pb-32">
          <svg viewBox="0 0 100 100" aria-hidden className="mb-5 size-20 max-lg:hidden"><path fill="currentColor" d="M2 41H63L40 18V-2H52L98 50L52 102H40V82L63 59H2Z" /></svg>
          <h1 className="font-heading text-[2.5rem] leading-[0.92] font-extrabold tracking-[-0.035em] text-balance break-words lg:text-[3.6rem]">{guest ? `News from ${brand}` : "Departure board"}</h1>
          {!guest && <p className="mt-3 max-w-[34rem] text-[16px] leading-snug font-medium lg:mt-5 lg:text-[17px]">Type your news and it clatters into place, letter by letter. Then the whole board turns into your logo.</p>}
        </div>
        <section ref={host} aria-label={guest ? `Departure board from ${brand}` : "Preview"} onPointerMove={(e) => { if (full) stir(); if (calm()) return; const r = e.currentTarget.getBoundingClientRect(); now.current.aim = 0.2 + ((e.clientX - r.left) / r.width) * 0.5; wake(); }}
          className={cn(full ? "fixed inset-0 z-[100] grid place-items-center overflow-hidden bg-black" : "bg-[#FFC400] pb-3 max-lg:[@media(min-height:700px)]:sticky max-lg:top-16 max-lg:z-20 max-lg:shadow-[0_6px_0_#0B0B0C] lg:pb-11", full && idle && "cursor-none")}>
          <div className={cn("relative mx-auto", full ? "w-[min(100vw,177.78vh)]" : "w-[min(calc(100%-2rem),calc((100svh-21rem)*16/9))] pt-3 max-lg:w-[min(calc(100%-1.5rem),calc((100svh-24rem)*16/9))] max-lg:min-w-[min(calc(100%-1.5rem),18rem)] lg:min-w-[30rem] lg:pt-14")}>
            {!full && ["left-[12%]", "right-[12%]"].map((x) => <span key={x} aria-hidden className={cn("absolute top-0 h-16 w-4 bg-[linear-gradient(90deg,#050506_0_20%,#5B5F68_20%_36%,#17181B_36%)] max-lg:hidden", x)} />)}
            <div className={cn("relative", !full && "rounded-lg bg-[#08090A] p-1.5 shadow-[inset_0_2px_0_rgba(255,255,255,.38),inset_0_0_0_1px_#1B1D21] sm:p-3 lg:shadow-[inset_0_2px_0_rgba(255,255,255,.38),inset_0_0_0_1px_#1B1D21,0_12px_0_rgba(120,82,0,.28)]")}>
              <div ref={frame} className="relative aspect-video w-full overflow-hidden bg-[#101114]">
                <canvas ref={canvas} className="absolute inset-0 size-full" role="img" aria-label={side === "logo" ? `The board shows the ${brand} logo in flaps.` : `The board says: ${said || "nothing yet"}.`} />
                {(staged === "no3d" || !print) && (
                  <div className="absolute inset-0 grid place-content-center overflow-auto p-5 text-center text-white" role="status">
                    {staged === "no3d" ? <p>{guest ? said : "This browser cannot draw the board (it needs WebGL 2). The link still works for people whose browser can."}</p>
                      : logo && !mark ? <p>This logo has no clear shape. Pick another kit, or upload a logo with a see-through background.</p>
                      : <LuLoaderCircle className="size-7 motion-safe:animate-spin" aria-label="Hanging the board" />}
                  </div>
                )}
              </div>
            </div>
          </div>
          {full ? (
            <div className={cn("absolute right-4 bottom-4 flex gap-2 transition-opacity focus-within:opacity-100", idle ? "opacity-0" : "opacity-100")}>
              <Button className="size-12 rounded-full bg-neutral-800 text-white hover:bg-neutral-700" aria-pressed={mute} aria-label="Mute the sound" onClick={hush}>{mute ? <LuVolumeX aria-hidden /> : <LuVolume2 aria-hidden />}</Button>
              <Button className="size-12 rounded-full bg-neutral-800 text-white hover:bg-neutral-700" aria-label="Leave full screen" onClick={leave}><LuMinimize aria-hidden /></Button>
            </div>
          ) : (
            <div className="flex gap-2 px-3 pt-3 lg:absolute lg:bottom-11 lg:left-8 lg:w-[19rem] lg:p-0">
              <Button className={`h-12 flex-1 rounded-full bg-neutral-950 px-6 text-lg text-white hover:bg-neutral-800 ${ink}`} disabled={!ready} onClick={again}>{guest ? "Play it again" : "Flap it"}</Button>
              <Button className={round} aria-pressed={mute} aria-label="Mute the sound" onClick={hush}>{mute ? <LuVolumeX aria-hidden /> : <LuVolume2 aria-hidden />}</Button>
              <Button className={round} aria-label="Full screen" disabled={!ready} onClick={enter}><LuMaximize aria-hidden /></Button>
            </div>
          )}
        </section>
      </div>

      {guest ? (
        <div className="mx-auto max-w-xl px-6 py-10 text-center">
          <p className="sr-only">The board says: {said}.</p>
          <Button className="h-12 rounded-full px-6 text-base" asChild><a href="/departures">Make your own</a></Button>
          <p className="mt-6 text-[13px] leading-relaxed text-muted-foreground">Anyone can make a board like this, and Lumeo has not checked who made it. If the news matters to you, look for it on {brand}&apos;s own page too.</p>
        </div>
      ) : (
        <div className="mx-auto grid max-w-[90rem] gap-x-12 gap-y-10 px-4 py-10 sm:px-8 lg:py-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <div className="space-y-4">
            <table className="w-full table-fixed border-separate border-spacing-y-1">
              <thead><tr className="text-left text-sm">{FIELDS.map(([k, name]) => <th key={k} scope="col" className={cn("px-2 font-medium sm:px-3", k === "time" ? "w-[20%] sm:w-[21%]" : k === "status" ? "w-[33%] sm:w-[31%]" : "")}>{name}</th>)}</tr></thead>
              <tbody>
                {own.map((l, i) => (
                  <tr key={i} className="bg-neutral-900">
                    {FIELDS.map(([k, name]) => (
                      <td key={k} className="p-0 first:rounded-l-lg last:rounded-r-lg">
                        <input aria-label={`Line ${i + 1}, ${name.toLowerCase()}`} value={l[k]} maxLength={LETTERS[k]} autoComplete="off" spellCheck={false} onChange={(e) => put(i, k, e.target.value)}
                          className="h-12 w-full min-w-0 rounded-lg bg-transparent px-2 text-base sm:px-3 font-semibold text-[#F4F2EC] uppercase outline-none focus-visible:ring-3 focus-visible:ring-[#FFC400]" />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {own.length < LINES && <Button variant="ghost" className="h-11 rounded-full" onClick={() => setOwn((all) => [...all, { time: "", news: "", status: "" }])}><LuPlus aria-hidden />Add a line</Button>}
            <div className="space-y-1 text-[13px] leading-relaxed text-muted-foreground" role="status">
              {!lines.length ? <p>Type at least one line. An empty line is left out.</p> : cut.length || strange ? <>
                {cut.length > 0 && <p>Too long for the {size} board: {cut.join(", ")}. The end is cut off.</p>}
                {strange && <p>The drum has no flap for {strange}, so it stays empty.</p>}
              </> : <p>Letters, numbers and . , : ! ? &amp; + - / &apos;. Clear a line to take it off the board.</p>}
            </div>
          </div>

          <div className="space-y-6">
            <LogoPicker of={of} />
            {coarse && <p role="status" className="rounded-xl bg-[#FFC400] px-4 py-3 text-sm font-medium text-neutral-950">{coarse}</p>}
            <div className="space-y-2 [&_[role=radiogroup]]:h-13"><Pills label="Board size" value={size} options={(Object.keys(SIZES) as SizeId[]).map((k) => [k, NAMES[k]] as const)} onChange={setSize} disabled={!!busy} />
              <p className="text-[13px] text-muted-foreground">{board.cols * board.rows} flaps, two pixels each. {size === "small" ? "Big letters, for a simple logo." : size === "large" ? "Shows the most of a detailed logo, with small letters." : "Good for most logos."}</p></div>
            {grounds.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium" aria-hidden>Board color behind the logo</p>
                <div role="radiogroup" aria-label="Board color behind the logo" className="flex flex-wrap gap-2">
                  {grounds.map((g) => <button key={g} type="button" role="radio" aria-checked={g === ground} aria-label={g === BLACK ? "black" : g === WHITE ? "white" : colorName(g)} onClick={() => setPicked(g)} style={{ background: g }} className={cn("size-11 rounded-lg ring-1 ring-white/25 ring-inset outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-ring", g === ground && "outline-2 outline-offset-3 outline-foreground")} />)}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-3">
            <p className="text-sm font-medium">Take it along</p>
            <Button className="h-12 w-full rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the board's link"}</Button>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!ready || !!busy || !lines.length} onClick={() => void save("video")}>{busy?.kind === "video" ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuVideo aria-hidden />}{busy?.kind === "video" ? `${Math.round(busy.at * 100)}%` : "Video"}</Button>
              <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!ready || !!busy} onClick={() => void save("png")}>{busy?.kind === "png" ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuImage aria-hidden />}Picture</Button>
            </div>
            <p className="text-[13px] leading-relaxed text-muted-foreground">The video has the sound of the flaps. The picture shows what is on the board now. Both are 1920 × 1080.</p>
            <p className="text-[13px] leading-relaxed text-muted-foreground">The news and the logo travel inside the link, and nothing is uploaded. For a stream or a screen in the shop, open it full screen: it changes between the news and the logo by itself.</p>
          </div>
        </div>
      )}
    </main>
  );
}
