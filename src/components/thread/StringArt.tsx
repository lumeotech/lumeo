"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuArrowLeft, LuCheck, LuDownload, LuFileText, LuImage, LuLink, LuLoaderCircle, LuSpline, LuX } from "react-icons/lu";
import { toast } from "sonner";
import { LogoPicker, Pills, useKitLogo } from "@/components/kit-logo";
import { Button } from "@/components/ui/button";
import { hashText } from "@/lib/brand-material";
import { BLACK, boardFor, BOARDS_CM, likeness, LINES, linesOf, metersOf, NAILS, nailAt, readThreadLink, ringCm, targetOf, threadLink, threadMm, threadPdf, WHITE, wind, type Look, type Target, type Winding } from "@/lib/thread";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { laidAt, openStage, VIDEO_SECONDS, type Stage } from "./draw";

type Made = { target: Target; winding: Winding; done: boolean; like: number };
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** /thread: a logo wound in thread around a ring of nails, line by line as it is worked out, and everything to make it for real. */
export default function StringArt() {
  const of = useKitLogo(() => readThreadLink(location.search, location.hash)), { logo } = of;
  const [look, setLook] = useState<Look>({ nails: 240, lines: 3000, colors: 2, board: null });
  const [cm, setCm] = useState<(typeof BOARDS_CM)[number]>(40);
  const [made, setMade] = useState<Made | null>(null);
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [winding, setWinding] = useState(false);
  useEffect(() => { const { kit: _, packed: __, ...want } = readThreadLink(location.search, location.hash); setLook(want); }, []);

  const mark = logo?.mark ?? null, board = mark ? (look.board === "white" ? WHITE : look.board === "black" ? BLACK : boardFor(mark)) : null;
  // The lines are worked out a few milliseconds at a time, so the page stays quick and shows each one going on.
  useEffect(() => {
    if (!mark || !board) { setMade(null); return; }
    let raf = 0;
    const target = targetOf(mark, board, look.colors), todo = wind(target, look.nails, look.lines);
    setMade(null); setCount(0);
    const step = () => {
      const until = performance.now() + 14;
      let next = todo.next();
      while (!next.done && performance.now() < until) next = todo.next();
      const w = next.value;
      setCount(linesOf(w));
      setMade({ target, winding: w, done: !!next.done, like: next.done ? likeness(target, w) : 0 });
      if (!next.done) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [mark, board, look]);

  const w = made?.done && count ? made.winding : null, name = of.source?.name ?? "Logo", base = `${slug(name)}-string-art`;
  const change = (l: Partial<Look>) => { setLook({ ...look, ...l }); setCopied(false); };
  const shared = of.share(), link = shared && typeof location !== "undefined" ? threadLink(location.origin, look, shared) : "";
  const poor = !!made && (made.like < 0.8 || made.target.thin);
  const meters = w ? w.runs.map((r) => metersOf(r, w.nails, ringCm(cm))) : [];

  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); toast.success("Link copied", { description: "It opens this logo with the same nails, lines and board." }); }
    catch { toast.error("The browser did not allow copying. Copy the address from the address bar."); }
  }
  async function save(kind: "pdf" | "png" | "mp4") {
    if (!w || busy) return;
    setBusy(kind === "mp4" ? "0%" : kind);
    const c = document.createElement("canvas"), side = kind === "mp4" ? 1080 : 2000;
    let stage: Stage | null = null;
    try {
      if (kind === "pdf") return void await deliver(new Blob([threadPdf(w, cm, name) as BlobPart], { type: "application/pdf" }), `${base}-${cm}cm.pdf`);
      c.width = c.height = side; stage = openStage(side, side, w.nails, w.board);
      const ctx = c.getContext("2d", { alpha: false })!;
      if (kind === "png") {
        stage.paint(ctx, w);
        const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The browser could not make the picture."))), "image/png"));
        return void await deliver(blob, `${base}.png`);
      }
      const { canMakeVideo, encode } = await import("../video");
      if (!canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      const all = linesOf(w), draw = stage, out = await encode(c, VIDEO_SECONDS, (t) => draw.paint(ctx, w, laidAt(t / (VIDEO_SECONDS - 2), all)), (p) => setBusy(`${Math.round(p * 100)}%`));
      await deliver(out.blob, `${base}.${out.ext}`);
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
    finally { stage?.close(); c.width = 0; setBusy(null); }
  }

  if (of.broken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This string art link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or wind your own logo.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/thread">Wind your own</a></Button>
      </main>
    );
  }
  const none = logo && (!mark || (made?.done && !count));
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_23rem]">
      <div className="relative">
        <Preview made={made} count={count} name={name} className="h-[24rem] sm:h-[38rem] lg:h-[calc(100svh-4rem)]" />
        {(none || !made) && <div className="absolute inset-0 grid place-content-center p-6 text-center text-[#2A2520]" role="status">{none ? <p className="max-w-sm">This logo has no shape to wind. Try a logo file with a clear outline.</p> : <p className="flex items-center gap-2 rounded-full bg-black/5 px-4 py-2 text-sm"><LuLoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />Reading the logo</p>}</div>}
      </div>
      <div className="space-y-6 px-5 py-8 lg:h-[calc(100svh-4rem)] lg:overflow-y-auto lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Your logo,<br />wound in thread</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">A ring of nails and one long thread per color, straight from nail to nail. Watch it wind here, then make it on a real board with the template and the steps.</p>
        </div>
        <LogoPicker of={of} />
        <Pills label="Nails" value={String(look.nails)} options={NAILS.map((n) => [String(n), String(n)] as const)} onChange={(v) => change({ nails: Number(v) as Look["nails"] })} />
        <Pills label="Lines, at most" value={String(look.lines)} options={LINES.map((n) => [String(n), n.toLocaleString("en-US")] as const)} onChange={(v) => change({ lines: Number(v) as Look["lines"] })} />
        <div className="grid grid-cols-2 gap-3">
          <Pills label="Logo colors" value={String(look.colors)} options={[["1", "One"], ["2", "Two"]] as const} onChange={(v) => change({ colors: v === "1" ? 1 : 2 })} />
          <Pills label="Board" value={board === BLACK ? "black" : "white"} options={[["white", "White"], ["black", "Black"]] as const} onChange={(v) => change({ board: v })} />
        </div>
        <Pills label="Board size" value={String(cm)} options={BOARDS_CM.map((n) => [String(n), `${n} cm`] as const)} onChange={(v) => setCm(Number(v) as typeof cm)} />

        <div className="space-y-2 rounded-2xl bg-white/[0.04] p-4 text-[14px] leading-relaxed" aria-live="polite">
          {!w ? <p className="text-muted-foreground">{none ? "Nothing to wind." : "Winding"}</p> : (
            <>
              <p><span className="font-semibold">{count.toLocaleString("en-US")} lines, {Math.ceil(meters.reduce((a, b) => a + b, 0)).toLocaleString("en-US")} m of thread</span> about {threadMm(cm)} mm thick, in {w.runs.length} runs. Buy a tenth more for the turns around the nails.</p>
              <ol className="space-y-1">
                {w.runs.map((r, i) => <li key={i} className="flex items-center gap-2 text-muted-foreground"><span className="size-4 shrink-0 rounded-full ring-1 ring-white/25" style={{ background: r.color }} aria-hidden />{r.color}: {(r.path.length - 1).toLocaleString("en-US")} lines, {Math.ceil(meters[i])} m{i && i === w.runs.length - 1 ? ". The board's own color goes on last and sharpens the edges." : ""}</li>)}
              </ol>
              <p className={poor ? "text-orange-300" : "text-muted-foreground"}>{Math.round(made!.like * 100)}% like the logo from across a room. {poor ? "This one does not work well in thread: thin or small parts run together. Try a bolder version of the logo, or just its symbol." : made!.like >= 0.88 ? "It reads at a glance." : "It reads, with soft corners and small parts."}</p>
            </>
          )}
        </div>

        <div className="space-y-3">
          <Button className="h-12 w-full rounded-full text-base" disabled={!w} onClick={() => setWinding(true)}><LuSpline aria-hidden />Wind it for real</Button>
          <Button variant="secondary" className="h-11 w-full rounded-full" disabled={!w || !!busy} onClick={() => void save("pdf")}><LuFileText aria-hidden />Nail template and steps (PDF)</Button>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The PDF has every nail numbered at real size on A4 pages to tape together, then the list of nails in order. Wind it for real shows one nail at a time, keeps the screen on and remembers where you stopped.</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className="h-11 rounded-full" disabled={!w || !!busy} onClick={() => void save("png")}><LuImage aria-hidden />Picture</Button>
            <Button variant="secondary" className="h-11 rounded-full" disabled={!w || !!busy} onClick={() => void save("mp4")}>{busy?.endsWith("%") ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuDownload aria-hidden />}{busy?.endsWith("%") ? busy : "Video"}</Button>
          </div>
          <Button variant="secondary" className="h-11 w-full rounded-full" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy link"}</Button>
          {shared && "packed" in shared && <p className="text-[13px] leading-relaxed text-muted-foreground">The logo is inside the link, as a small copy. Nothing is uploaded.</p>}
        </div>
      </div>
      {winding && w && <WindingMode w={w} onClose={() => setWinding(false)} />}
    </main>
  );
}

/** The board on its wall, with new lines laid on as they come. */
function Preview({ made, count, name, className }: { made: Made | null; count: number; name: string; className?: string }) {
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), stage = useRef<{ stage: Stage; key: string } | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const h = host.current!, dpr = Math.min(2, devicePixelRatio || 1), read = () => setSize({ w: Math.max(2, Math.round(h.clientWidth * dpr)), h: Math.max(2, Math.round(h.clientHeight * dpr)) });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(h);
    return () => ro.disconnect();
  }, []);
  const ids = useRef(new WeakMap<Winding, number>()), last = useRef(0);
  useEffect(() => {
    const c = canvas.current, w = made?.winding;
    if (!c || !size || !w || (calm() && !made.done)) return;
    if (!ids.current.has(w)) ids.current.set(w, ++last.current);
    const key = `${size.w}x${size.h}:${ids.current.get(w)}`;
    if (stage.current?.key !== key) {
      stage.current?.stage.close();
      stage.current = { key, stage: openStage(size.w, size.h, w.nails, w.board) };
      c.width = size.w; c.height = size.h;
    }
    stage.current.stage.paint(c.getContext("2d")!, w);
  }, [made, count, size]);
  return (
    <div ref={host} className={cn("relative overflow-hidden bg-[#DDD8CF]", className)}>
      <canvas ref={canvas} className="absolute inset-0 size-full" role="img" aria-label={`${name} in string art: ${count} straight lines of thread between nails set in a ring.`} />
    </div>
  );
}

const STEP_KEY = "lumeo.thread.step.v1";
/** One nail at a time, large enough to read from the workbench. A tap or a key goes on; the place is kept in this browser. */
function WindingMode({ w, onClose }: { w: Winding; onClose: () => void }) {
  const steps = useMemo(() => w.runs.flatMap((r, run) => r.path.map((nail, i) => ({ run, nail, from: i ? r.path[i - 1] : null }))), [w]);
  const key = useMemo(() => String(hashText(JSON.stringify([w.nails, ...w.runs.map((r) => r.path)]))), [w]);
  const [at, setAt] = useState(() => { try { const s = JSON.parse(localStorage.getItem(STEP_KEY) ?? "{}") as Record<string, number>; return Math.max(0, Math.min(steps.length - 1, Number(s[key]) || 0)); } catch { return 0; } });
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { try { localStorage.setItem(STEP_KEY, JSON.stringify({ [key]: at })); } catch { /* kept until the page closes */ } }, [key, at]);
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null;
    box.current?.focus();
    document.body.style.overflow = "hidden";
    let lock: { release: () => Promise<void> } | null = null, on = true;
    // The browser drops the lock when the tab is hidden: it is asked for again on the way back.
    const hold = () => { if (document.visibilityState === "visible") navigator.wakeLock?.request("screen").then((l) => { if (on) lock = l; else void l.release(); }, () => null); };
    hold();
    document.addEventListener("visibilitychange", hold);
    return () => { on = false; document.removeEventListener("visibilitychange", hold); void lock?.release().catch(() => null); document.body.style.overflow = ""; was?.focus(); };
  }, []);
  const go = (d: number) => setAt((a) => Math.max(0, Math.min(steps.length - 1, a + d)));
  const s = steps[at], run = w.runs[s.run], P = nailAt(s.nail, w.nails), F = s.from === null ? null : nailAt(s.from, w.nails), last = at === steps.length - 1;
  const ring = Array.from({ length: w.nails }, (_, k) => { const p = nailAt(k, w.nails); return `M${(p.x * 100).toFixed(2)} ${(p.y * 100).toFixed(2)}h0`; }).join("");
  return (
    <div ref={box} role="dialog" aria-modal aria-label="Winding" tabIndex={-1} className="fixed inset-0 z-[100] flex flex-col bg-[#F1EDE4] text-[#1D1915] outline-none"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
        else if (["ArrowRight", "ArrowDown", "PageDown"].includes(e.key) || ([" ", "Enter"].includes(e.key) && e.target === box.current)) { e.preventDefault(); go(1); }
        else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(e.key)) { e.preventDefault(); go(-1); }
        else if (e.key === "Tab") {
          const all = [...box.current!.querySelectorAll("button")], end = e.shiftKey ? all[0] : all[all.length - 1];
          if (document.activeElement === end || document.activeElement === box.current && e.shiftKey) { e.preventDefault(); (e.shiftKey ? all[all.length - 1] : all[0]).focus(); }
        }
      }}>
      <div className="flex items-center gap-3 px-5 pt-[max(1rem,env(safe-area-inset-top))]">
        <span className="size-7 shrink-0 rounded-full shadow-[inset_0_2px_3px_rgba(255,255,255,.6),0_2px_5px_rgba(0,0,0,.3)] ring-1 ring-black/15" style={{ background: run.color }} aria-hidden />
        <p className="mr-auto text-base font-medium">Thread {s.run + 1} of {w.runs.length}</p>
        <button type="button" onClick={onClose} aria-label="Close" className="grid size-11 place-content-center rounded-full bg-black/[0.06] transition hover:bg-black/10 focus-visible:ring-2 focus-visible:ring-[#1D1915] focus-visible:outline-none"><LuX className="size-5" aria-hidden /></button>
      </div>
      <button type="button" onClick={() => go(1)} className="relative grid min-h-0 flex-1 cursor-pointer place-items-center outline-none focus-visible:ring-4 focus-visible:ring-black/40 focus-visible:ring-inset" aria-label="Next nail">
        <svg viewBox="-4 -4 108 108" className="absolute inset-0 m-auto size-full max-h-[min(80vh,92vw)] max-w-[92vw]" aria-hidden>
          <path d={ring} stroke="#1D1915" strokeOpacity={0.35} strokeWidth={0.9} strokeLinecap="round" />
          {F && <line x1={F.x * 100} y1={F.y * 100} x2={P.x * 100} y2={P.y * 100} stroke="#E4502A" strokeWidth={0.8} />}
          <circle cx={P.x * 100} cy={P.y * 100} r={2.2} fill="#E4502A" />
        </svg>
        <span className="relative rounded-[2rem] bg-[#F1EDE4]/85 px-6 py-2 text-center">
          <span className="block text-lg font-medium">{F ? "Go to nail" : at ? "New thread. Tie it to nail" : "Tie the thread to nail"}</span>
          <span className="block font-heading text-[clamp(7rem,34vmin,20rem)] leading-[0.95] font-extrabold tracking-[-0.05em] tabular-nums" aria-live="assertive">{s.nail + 1}</span>
          {s.from !== null && <span className="block text-lg">from {s.from + 1}</span>}
        </span>
      </button>
      <div className="flex items-center gap-3 px-5 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button type="button" disabled={!at} onClick={() => go(-1)} className="inline-flex h-12 items-center gap-2 rounded-full bg-black/[0.06] px-5 text-base font-medium transition hover:bg-black/10 focus-visible:ring-2 focus-visible:ring-[#1D1915] focus-visible:outline-none disabled:opacity-40"><LuArrowLeft className="size-5" aria-hidden />Back</button>
        <div className="min-w-0 flex-1">
          <p className="text-right text-sm tabular-nums">{last ? "That was the last one. Tie it off." : `Step ${(at + 1).toLocaleString("en-US")} of ${steps.length.toLocaleString("en-US")}`}</p>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-black/10"><div className="h-full rounded-full bg-[#E4502A]" style={{ width: `${((at + 1) / steps.length) * 100}%` }} /></div>
        </div>
      </div>
    </div>
  );
}
