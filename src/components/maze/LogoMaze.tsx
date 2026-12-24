"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { LuCheck, LuExternalLink, LuFileText, LuImage, LuLink, LuLoaderCircle, LuRefreshCw, LuRotateCcw, LuShare2, LuUndo2, LuUpload } from "react-icons/lu";
import { toast } from "sonner";
import { KitSwitcher } from "@/components/KitSwitcher";
import { Button } from "@/components/ui/button";
import { activeKitId, kitChoices, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { cleanGame, decodeGame, encodeGame, fitLogo, type Pixels } from "@/lib/game/link";
import { cellMask, exits, lastFork, makeMaze, mazeGrid, mazeLink, mazePdf, mazeTree, pull, readMazeLink, runOn, SIZE, SIZE_IDS, wayTo, type Maze, type SizeId } from "@/lib/maze";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { logoPixels } from "../play/piece";
import { FINISH, makeLayers, openArt, paintMaze, paintPost, type Art, type Layers } from "./draw";

const store = () => { try { return localStorage.getItem(STUDIO_STORE_KEY); } catch { return null; } };
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;
type Puzzle = { maze: Maze; art: Art; colors: string[]; name: string };

/** /maze: with nothing in the address, the maker; with a maze packed after the #, that maze to solve, its brand unnamed until then. */
export default function LogoMaze({ header, footer }: { header: React.ReactNode; footer: React.ReactNode }) {
  const [from, setFrom] = useState<Puzzle | "maker" | "broken" | null>(null);
  useEffect(() => {
    const read = () => {
      if (location.hash.length < 2) return setFrom("maker");
      const got = readMazeLink(location.hash), s = got && decodeGame(got.packed);
      if (!got || !s) return setFrom("broken");
      openArt(s.logo).then((art) => setFrom(art ? { maze: got.maze, art, colors: s.game.colors, name: s.game.name } : "broken"), () => setFrom("broken"));
    };
    read();
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
  }, []);

  if (!from) return <div className="min-h-svh bg-[#0B1714]" />;
  if (from === "maker") return <>{header}<Maker />{footer}</>;
  if (from === "broken") {
    return (
      <>
        {header}
        <main className="mx-auto max-w-xl px-6 py-32">
          <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This maze link is not complete</h1>
          <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or make a maze from your own logo.</p>
          <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/maze">Make your own</a></Button>
        </main>
      </>
    );
  }
  return <Player puzzle={from} />;
}

/** The person who got the link: the maze full screen, the clock, and whose logo it is only once the line is drawn. */
function Player({ puzzle }: { puzzle: Puzzle }) {
  const [time, setTime] = useState<number | null>(null);
  const [run, setRun] = useState(0);
  const [sent, setSent] = useState(false);
  async function send() {
    const url = location.href;
    if (navigator.share) { try { await navigator.share({ title: "Whose logo is this?", url }); return; } catch (e) { if ((e as Error).name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(url); setSent(true); toast.success("Link copied"); } catch { toast.error("The browser did not allow copying. Copy the address from the address bar."); }
  }
  const pill = "inline-flex h-11 items-center justify-center gap-2 rounded-full bg-white/10 px-4 text-sm font-medium text-white ring-1 ring-white/15 transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";
  return (
    <main className="flex h-dvh flex-col bg-[#0B1714] text-white">
      <h1 className="px-5 pt-5 font-heading text-[clamp(1.9rem,6vw,3rem)] leading-none font-extrabold tracking-[-0.035em] sm:px-8" aria-live="polite">{time === null ? "Whose logo is this?" : `It's ${puzzle.name}`}</h1>
      <Board key={run} puzzle={puzzle} touch onSolved={setTime} className="min-h-0 flex-1" bar="px-5 sm:px-8" />
      <div className="flex shrink-0 flex-col gap-3 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-8">
        <div className="flex flex-wrap gap-2">
          {time !== null && <button type="button" className={pill} onClick={() => { setTime(null); setRun(run + 1); }}><LuRotateCcw className="size-4" aria-hidden />Solve it again</button>}
          <button type="button" className={pill} onClick={send}>{sent ? <LuCheck className="size-4" aria-hidden /> : <LuShare2 className="size-4" aria-hidden />}Send it on</button>
          <a href="/maze" className={pill}>Make your own</a>
        </div>
        <p className="max-w-xl text-[12px] leading-snug text-white/70">Made with <Link href="/" className="font-semibold underline underline-offset-2">Lumeo</Link>. Anyone can make one of these; Lumeo has not checked who made it.</p>
      </div>
    </main>
  );
}

function Maker() {
  const [kits, setKits] = useState<KitChoice[]>([]);
  const [id, setId] = useState<string | null>(null);
  const [upload, setUpload] = useState<{ src: string; name: string } | null>(null);
  const [size, setSize] = useState<SizeId>("medium");
  const [seed, setSeed] = useState(1);
  const [solved, setSolved] = useState(false);
  const [art, setArt] = useState<{ src: string; art: Art | null } | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const raw = store(), list = kitChoices(raw);
    setKits(list); setId(list.find((k) => k.id === activeKitId(raw))?.id ?? list[0].id);
  }, []);
  const choice = kits.find((k) => k.id === id) ?? null, src = upload?.src ?? choice?.kit.logo.src ?? "";
  useEffect(() => {
    if (!src) return;
    let gone = false;
    openArt(src).catch(() => null).then((a) => { if (!gone) setArt({ src, art: a }); });
    return () => { gone = true; };
  }, [src]);
  const ready = art?.src === src ? art : null;

  const made = useMemo(() => {
    const a = ready?.art;
    if (!a || !choice) return null;
    const g = mazeGrid(a.w / a.h, size), mask = cellMask(a.shape, a.w, a.h, g.w, g.h, g.box), maze = makeMaze(mask, g.w, g.h, seed);
    if (!maze) return null;
    const way = wayTo(mazeTree(maze), maze.end), cells = mask.reduce((n, v) => n + v, 0);
    const name = upload?.name ?? choice.kit.name, colors = choice.kit.colors.map((c) => c.value);
    // The logo travels already cut out, and larger than in other links: it is shown big at the end.
    const px: (side: number) => Pixels = (side) => logoPixels({ pic: a.pic, w: a.w, h: a.h }, side);
    const game = cleanGame({ name, title: name, message: "", url: "", colors, display: choice.kit.type.display, body: choice.kit.type.text, scene: null });
    return { puzzle: { maze, art: a, colors, name }, steps: way.length - 1, cover: way.filter((c) => mask[c]).length / cells, link: game ? mazeLink(location.origin, maze, encodeGame(game, fitLogo(px, [2700, 4000]).bytes)) : "" };
  }, [ready, choice, upload, size, seed]);

  const change = (fn: () => void) => { fn(); setCopied(false); setSolved(false); };
  function pick(f: File | undefined) {
    if (!f) return;
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(f.type)) return void toast.error("Use a PNG, JPG, WebP or SVG file.");
    if (f.size > 8 * 1024 * 1024) return void toast.error("That file is over 8 MB. Use a smaller logo file.");
    const r = new FileReader();
    r.onload = () => change(() => setUpload({ src: String(r.result), name: f.name.replace(/\.[^.]+$/, "").slice(0, 40) || "My logo" }));
    r.readAsDataURL(f);
  }
  async function copy() {
    try { await navigator.clipboard.writeText(made!.link); setCopied(true); toast.success("Link copied", { description: "It opens this maze. The name only shows once it is solved." }); }
    catch { toast.error("The browser did not allow copying", { description: "Open the maze and copy the address from there." }); }
  }
  async function save(kind: "pdf" | "png") {
    if (!made || busy) return;
    setBusy(true);
    try {
      const { maze, art, colors, name } = made.puzzle;
      if (kind === "pdf") return void await deliver(new Blob([mazePdf(maze, name) as BlobPart], { type: "application/pdf" }), `logo-maze-${size}.pdf`);
      const c = document.createElement("canvas"), font = getComputedStyle(document.documentElement).getPropertyValue("--font-display").trim() || "sans-serif";
      c.width = 1600; c.height = Math.round((1600 * maze.h) / maze.w + 240);
      paintPost(c.getContext("2d")!, maze, art, colors, font, c.width, c.height);
      const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The browser could not make the picture."))), "image/png"));
      c.width = 0;
      await deliver(blob, `logo-maze-${size}.png`);
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
    finally { setBusy(false); }
  }

  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_23rem]">
      <div className="relative bg-[#0B1714] text-white">
        {made ? <Board key={`${made.link}|${solved}`} puzzle={made.puzzle} answer={solved} className="h-[24rem] sm:h-[36rem] lg:h-[calc(100svh-9.5rem)]" bar="px-5" />
          : (
            <div className="grid h-[29.5rem] place-content-center p-6 text-center sm:h-[41.5rem] lg:h-[calc(100svh-4rem)]" role="status">
              {ready ? <p className="max-w-sm">This logo has no shape a line can fill. Try a logo file with a clear outline.</p>
                : <p className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm"><LuLoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />Laying out the maze</p>}
            </div>
          )}
      </div>
      <div className="space-y-6 px-5 py-8 lg:h-[calc(100svh-4rem)] lg:overflow-y-auto lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">A maze that draws your logo</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">There is one way through, and it fills in your logo. The walls give nothing away, so people have to solve it to see whose it is.</p>
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium">Logo</p>
          <KitSwitcher items={kits.map((k) => ({ id: k.id, name: k.name, kit: k.kit, group: k.own ? "Your kits" : "Ready-made" }))} activeId={id} onPick={(v) => change(() => { setId(v); setUpload(null); })} align="end" className="h-11 w-full px-3 text-sm" />
          <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
          <div className="flex gap-2">
            <Button variant="secondary" className="h-11 flex-1 rounded-full" onClick={() => file.current?.click()}><LuUpload aria-hidden />{upload ? "Upload another" : "Upload a logo"}</Button>
            {upload && <Button variant="ghost" className="h-11 rounded-full" onClick={() => change(() => setUpload(null))}>Use the kit&apos;s</Button>}
          </div>
        </div>
        <div className="space-y-2"><p className="text-sm font-medium">Size</p><Pills label="Size" value={size} options={SIZE_IDS.map((s) => [s, SIZE[s].name] as const)} onChange={(v) => change(() => setSize(v))} /></div>
        <div className="space-y-2"><p className="text-sm font-medium">Show</p><Pills label="Show" value={solved ? "yes" : "no"} options={[["no", "The maze"], ["yes", "The answer"]] as const} onChange={(v) => setSolved(v === "yes")} /></div>
        {made && (
          <div className="text-[14px] leading-relaxed text-muted-foreground" aria-live="polite">
            <p><span className="font-semibold text-foreground">{made.steps} steps</span> from the dot to the ring, and no second way. The line covers {Math.round(made.cover * 100)}% of the logo&apos;s squares; the rest are dead ends.</p>
            {made.steps < 60 && <p className="mt-1">This logo is thin at this size, so the line is short and rough. A larger maze shows more of it.</p>}
            <Button variant="ghost" className="mt-1 -ml-3 h-11 rounded-full" onClick={() => change(() => setSeed(seed + 1))}><LuRefreshCw aria-hidden />Another maze</Button>
          </div>
        )}
        <div className="space-y-3">
          <Button className="h-12 w-full rounded-full text-base" disabled={!made?.link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the maze's link"}</Button>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The maze and the logo are inside the link. Nothing is uploaded, and the page does not say whose logo it is until someone solves it.</p>
          <div className="grid grid-cols-3 gap-2">
            <Button variant="secondary" className="h-11 rounded-full px-2" disabled={!made?.link} asChild={!!made?.link}>{made?.link ? <a href={made.link} target="_blank" rel="noopener"><LuExternalLink aria-hidden />Open</a> : <span>Open</span>}</Button>
            <Button variant="secondary" className="h-11 rounded-full px-2" disabled={!made || busy} onClick={() => void save("pdf")}><LuFileText aria-hidden />Print</Button>
            <Button variant="secondary" className="h-11 rounded-full px-2" disabled={!made || busy} onClick={() => void save("png")}><LuImage aria-hidden />Picture</Button>
          </div>
          <p className="text-[13px] leading-relaxed text-muted-foreground">Print is a PDF: the maze on one A4 page, the answer on the next. Picture is a PNG to post with the link.</p>
        </div>
      </div>
    </main>
  );
}

/** Live's Pills, copied: importing them from live/Live pulls that whole studio (and its video stack) into this page. */
function Pills<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex h-11 rounded-full bg-secondary p-1">
      {options.map(([v, text]) => (
        <button key={v} type="button" role="radio" aria-checked={v === value} onClick={() => onChange(v)}
          className={cn("min-w-11 flex-1 rounded-full px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/60", v === value ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>{text}</button>
      ))}
    </div>
  );
}

const ARROWS: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/**
 * The maze you draw in. The whole game is the cell the line has reached: the line is the way there from the start, so
 * going back takes it up again. A finger or the mouse pulls the line's tip along; pressed away from the tip, it pulls
 * from where it is, so a finger never has to cover the maze. `answer`: the line draws itself. `touch`: fingers draw
 * here instead of scrolling the page.
 */
function Board({ puzzle, answer = false, touch = false, onSolved, className, bar }: { puzzle: Puzzle; answer?: boolean; touch?: boolean; onSolved?: (ms: number) => void; className?: string; bar?: string }) {
  const { maze: m, art, colors } = puzzle;
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), watch = useRef<HTMLSpanElement>(null);
  const tree = useMemo(() => mazeTree(m), [m]);
  const g = useRef({ head: m.start, since: 0, begun: 0, done: 0, layers: null as Layers | null, raf: 0, hold: null as { dx: number; dy: number; loose: boolean } | null });
  const [moved, setMoved] = useState(false);
  const [time, setTime] = useState<number | null>(null);
  const [say, setSay] = useState("");

  const frame = useCallback(() => {
    const c = canvas.current, s = g.current;
    s.raf = 0;
    if (!c || !s.layers) return;
    const now = performance.now(), still = calm();
    let trail = wayTo(tree, s.head), since = s.done ? (still ? FINISH : (now - s.done) / 1000) : -1;
    if (answer) {
      // The answer draws itself in two seconds and a half, then finishes as it does for whoever solves it.
      const all = wayTo(tree, m.end), t = still ? 99 : (now - s.since) / 1000;
      trail = all.slice(0, Math.max(1, Math.ceil(all.length * Math.min(1, t / 2.5)))); since = t > 2.6 ? t - 2.6 : -1;
    }
    paintMaze(c.getContext("2d")!, m, s.layers, { trail, art, colors, since });
    if ((answer || s.done) && since < FINISH) s.raf = requestAnimationFrame(frame);
  }, [answer, art, colors, m, tree]);
  const draw = useCallback(() => { if (!g.current.raf) g.current.raf = requestAnimationFrame(frame); }, [frame]);

  useEffect(() => {
    const h = host.current, c = canvas.current, s = g.current;
    if (!h || !c) return;
    s.since = performance.now();
    const size = () => {
      const dpr = Math.min(2, devicePixelRatio || 1), W = Math.max(2, Math.round(h.clientWidth * dpr)), H = Math.max(2, Math.round(h.clientHeight * dpr));
      if (!s.layers || c.width !== W || c.height !== H) { c.width = W; c.height = H; s.layers = makeLayers(m, W, H); }
      draw();
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(h);
    return () => { ro.disconnect(); cancelAnimationFrame(s.raf); s.raf = 0; };
  }, [m, draw]);
  useEffect(() => {
    const t = setInterval(() => { const s = g.current; if (watch.current && s.begun && !s.done) watch.current.textContent = clock(performance.now() - s.begun); }, 250);
    return () => clearInterval(t);
  }, []);

  function go(to: number) {
    const s = g.current;
    if (answer || s.done || to === s.head) return;
    s.begun ||= performance.now(); s.head = to; setMoved(to !== m.start);
    if (to === m.end) {
      s.done = performance.now(); s.hold = null;
      const ms = s.done - s.begun;
      setTime(ms); setSay("");
      if (watch.current) watch.current.textContent = clock(ms);
      onSolved?.(ms);
    }
    draw();
  }
  /** Where a pointer is, in cells. */
  const spot = (e: { clientX: number; clientY: number }) => {
    const b = canvas.current!.getBoundingClientRect(), f = g.current.layers!.fit, k = canvas.current!.width / b.width;
    return { x: ((e.clientX - b.left) * k - f.x) / f.u, y: ((e.clientY - b.top) * k - f.y) / f.u };
  };
  const tip = () => ({ x: (g.current.head % m.w) + 0.5, y: Math.floor(g.current.head / m.w) + 0.5 });
  const locked = answer || time !== null;

  return (
    <div className={cn("flex flex-col", touch && "min-h-0 flex-1")}>
      <div className={cn("flex h-14 shrink-0 items-center gap-1", bar)}>
        <span ref={watch} className="mr-auto font-mono text-lg tabular-nums" aria-label="Time">{answer ? "The answer" : "0:00"}</span>
        {!answer && time === null && (
          <>
            <button type="button" disabled={!moved} onClick={() => go(lastFork(m, tree, g.current.head))} className="inline-flex h-11 items-center gap-2 rounded-full px-3 text-sm font-medium transition hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none disabled:opacity-40"><LuUndo2 className="size-4" aria-hidden />Last fork</button>
            <button type="button" disabled={!moved} onClick={() => go(m.start)} className="inline-flex h-11 items-center gap-2 rounded-full px-3 text-sm font-medium transition hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none disabled:opacity-40"><LuRotateCcw className="size-4" aria-hidden />Start over</button>
          </>
        )}
      </div>
      <div ref={host} className={cn("relative overflow-hidden", className)}>
        <canvas ref={canvas} tabIndex={locked ? -1 : 0} role={locked ? "img" : "application"}
          aria-label={locked ? `The solved maze: the logo of ${puzzle.name}.` : `A maze, ${m.w} squares wide and ${m.h} high. Arrow keys move the line one square, with Shift to the next fork. Backspace goes back to the last fork.`}
          className={cn("absolute inset-0 size-full outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-inset", touch && !locked && "touch-none", !locked && "cursor-crosshair")}
          onPointerDown={(e) => {
            if (locked || e.button || (e.pointerType === "touch" && !touch)) return;
            const p = spot(e), t = tip(), near = Math.hypot(p.x - t.x, p.y - t.y) < 1.2;
            g.current.hold = { dx: near ? 0 : t.x - p.x, dy: near ? 0 : t.y - p.y, loose: !near };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const s = g.current, h = s.hold;
            if (!h) return;
            for (const one of e.nativeEvent.getCoalescedEvents?.() ?? [e]) {
              const p = spot(one);
              go(pull(m, s.head, p.x + h.dx, p.y + h.dy));
              // Pulling from a distance, the hand never gets further ahead of the tip than a cell and a half.
              const t = tip(), x = p.x + h.dx - t.x, y = p.y + h.dy - t.y, d = Math.hypot(x, y);
              if (h.loose && d > 1.5) { h.dx -= x * (1 - 1.5 / d); h.dy -= y * (1 - 1.5 / d); }
            }
          }}
          onPointerUp={() => { g.current.hold = null; }} onPointerCancel={() => { g.current.hold = null; }}
          onKeyDown={(e) => {
            if (locked) return;
            const s = g.current, way = ARROWS[e.key];
            if (e.key === "Backspace") { e.preventDefault(); go(lastFork(m, tree, s.head)); }
            else if (way) {
              e.preventDefault();
              const to = s.head + way[0] + way[1] * m.w;
              if (!exits(m, s.head).includes(to)) return;
              go(e.shiftKey ? runOn(m, s.head, to) : to);
            } else return;
            const open = exits(m, s.head).map((c) => ({ [-1]: "left", 1: "right", [-m.w]: "up", [m.w]: "down" })[c - s.head]);
            if (!s.done) setSay(`Open: ${open.join(", ")}`);
          }} />
        <p className="sr-only" aria-live="polite">{time !== null ? `Solved in ${clock(time)}. It is the logo of ${puzzle.name}.` : say}</p>
      </div>
      <p className={cn("h-8 shrink-0 text-[13px] text-white/75", bar)}>{!moved && !locked && <><span className="hidden [@media(pointer:fine)]:inline">Draw from the dot to the ring, or use the arrow keys</span><span className="[@media(pointer:fine)]:hidden">{touch ? "Draw from the dot to the ring with a finger, anywhere on the board" : "Open it to play with a finger"}</span></>}</p>
    </div>
  );
}
