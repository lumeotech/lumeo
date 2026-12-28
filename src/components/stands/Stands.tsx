"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuFileText, LuFocus, LuImage, LuLink, LuLoaderCircle, LuRefreshCw, LuTable, LuVideo } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Mark } from "@/lib/logo-mark";
import { cleanWord, csvOf, planOf, readStandsLink, rowName, seatPdf, SIZES, standOf, standsLink, waveOf, WORD, type SizeId } from "@/lib/stands";
import { deliver } from "../ar/capture";
import { saveBlob, slug } from "../export";
import { LogoPicker, Pills, useKitLogo } from "../kit-logo";
import type { Look, Stage } from "./stage";
import { wordFor } from "./word";

const CLIP = 9, CALL = 3;
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const num = (n: number) => n.toLocaleString("en-US");
const firstWord = (name: string) => { const all = cleanWord(name).trim(), one = all.split(" ")[0]; return one.length > 1 ? one : all || "HELLO"; };
/** The spotlight walks over the crowd, then stays away for a while. */
const sweep = (t: number) => ((t * 0.3) % 3.6) - 1.4;
const HOME: Look = { az: 0, el: 0 };

/** /stands: a stand of people holds up the logo in cards, and turns them into a word. */
export default function Stands() {
  const kit = useKitLogo(() => readStandsLink(location.search, location.hash)), { logo, source } = kit;
  const [size, setSize] = useState<SizeId>("stadium");
  const [typed, setTyped] = useState<string | null>(null);
  const [drawn, setDrawn] = useState<{ key: string; word: Mark | string | null } | null>(null);
  const [side, setSide] = useState(0);
  const [turned, setTurned] = useState(false);
  const [staged, setStaged] = useState<"no" | "yes" | "no3d">("no");
  const [busy, setBusy] = useState<{ what: "video" | "png"; done: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), stage = useRef<Stage | null>(null), look = useRef<Look>({ ...HOME }), grab = useRef<{ x: number; y: number; far: number } | null>(null);
  /** The call the crowd is answering: the side that was up before it, when it was given, and how long the turning takes. */
  const call = useRef({ side: 0, at: -1e9, total: 0 });

  useEffect(() => { const l = readStandsLink(location.search, location.hash); setSize(l.size); setTyped(l.word); }, []);
  // Another link pasted into this tab may change only the part after the #, which does not load the page by itself.
  useEffect(() => { const again = () => location.reload(); addEventListener("hashchange", again); return () => removeEventListener("hashchange", again); }, []);

  const name = source?.name ?? "Logo", word = typed ?? firstWord(name), says = word.trim(), key = `${size}:${says}`;
  useEffect(() => {
    if (!says) return;
    let gone = false;
    void wordFor(size, says).then((w) => { if (!gone) setDrawn({ key, word: w }); });
    return () => { gone = true; };
  }, [size, says, key]);
  const stand = useMemo(() => standOf(size), [size]), mark = logo?.mark ?? null, ready = drawn?.key === key ? drawn.word : null;
  const plan = useMemo(() => (mark && ready ? planOf(stand, mark, ready) : null), [stand, mark, ready]);

  const now = () => performance.now() / 1000;
  const settled = () => now() - call.current.at > call.current.total;
  /** What the crowd is doing right now. */
  const moment = () => { const c = call.current, since = now() - c.at; const beam = sweep(now()); return since > c.total ? { t: now(), side: 1 - c.side, call: -9, beam } : { t: now(), side: c.side, call: since, beam }; };

  useEffect(() => {
    let gone = false, watch: ResizeObserver | null = null;
    // No call yet reads as one that ended long ago, from the word's side to the logo's.
    call.current = { side: 1, at: -1e9, total: 0 };
    void import("./stage").then(({ openStage }) => {
      const h = host.current;
      if (gone || !canvas.current || !h) return;
      try { stage.current = openStage(canvas.current); } catch { return setStaged("no3d"); }
      const fit = () => { if (h.clientWidth && h.clientHeight) { const d = Math.min(2, devicePixelRatio || 1); stage.current?.size(Math.round(h.clientWidth * d), Math.round(h.clientHeight * d)); stage.current?.draw(moment(), look.current); } };
      watch = new ResizeObserver(fit);
      watch.observe(h);
      fit();
      setStaged("yes");
    }, () => setStaged("no3d"));
    return () => { gone = true; watch?.disconnect(); stage.current?.close(); stage.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The cards tremble for as long as the stand is on screen. With reduced motion a frame is drawn only when something changes.
  const [seenNow, setSeenNow] = useState(true);
  useEffect(() => { const h = host.current; if (!h) return; const o = new IntersectionObserver(([e]) => setSeenNow(e.isIntersecting)); o.observe(h); return () => o.disconnect(); }, []);
  useEffect(() => {
    if (staged !== "yes" || !plan) return;
    stage.current?.show(stand, plan);
    if (calm()) return void stage.current?.draw({ ...moment(), t: 1, beam: 0.45 }, look.current);
    if (!seenNow || busy) return;
    let raf = 0;
    const tick = () => { stage.current?.draw(moment(), look.current); raf = requestAnimationFrame(tick); };
    tick();
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staged, stand, plan, seenNow, busy]);
  const still = () => { if (calm()) stage.current?.draw({ ...moment(), t: 1, beam: 0.45 }, look.current); };

  function flip(from: number | null) {
    if (!plan || !settled() || busy) return;
    const w = waveOf(stand, from), before = 1 - call.current.side;
    stage.current?.wave(w.at);
    call.current = { side: before, at: calm() ? -1e9 : now(), total: w.total };
    setSide(1 - before);
    still();
  }
  const turn = (az: number, el: number) => { look.current = { az: Math.min(0.7, Math.max(-0.7, az)), el: Math.min(0.35, Math.max(-0.2, el)) }; setTurned(Math.hypot(look.current.az, look.current.el) > 0.01); still(); };

  const shared = kit.share(), link = shared && says && typeof location !== "undefined" ? standsLink(location.origin, { size, word: says }, shared) : "", file = `${slug(name)}-card-stunt`;
  async function save(what: "video" | "png") {
    if (!plan || busy) return;
    const c = document.createElement("canvas"), up = 1 - call.current.side;
    let own: Stage | null = null;
    setBusy({ what, done: 0 });
    try {
      const [{ openStage }, video] = await Promise.all([import("./stage"), import("../video")]);
      if (what === "video" && !video.canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      c.width = 1920; c.height = 1080;
      own = openStage(c);
      own.size(1920, 1080);
      own.show(stand, plan);
      const s = own;
      if (what === "png") {
        s.draw({ t: 1, side: up, call: -9, beam: 0.45 }, look.current);
        const blob = await new Promise<Blob>((ok, no) => c.toBlob((x) => (x ? ok(x) : no(new Error("The browser could not make the picture."))), "image/png"));
        await deliver(blob, `${file}.png`);
      } else {
        const w = waveOf(stand, null);
        s.wave(w.at);
        const drift = (t: number) => { const k = t / CLIP; return { az: -0.2 + 0.4 * k * k * (3 - 2 * k), el: 0.03 }; };
        const out = await video.encode(c, CLIP, (t) => s.draw({ t, side: 0, call: t - CALL, beam: sweep(t * 1.2 + 1) }, drift(t)), (done) => setBusy({ what, done }), null, 30, 24_000_000);
        await deliver(out.blob, `${file}.${out.ext}`);
      }
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
    finally { own?.close(); setBusy(null); }
  }
  const sheet = (kind: "pdf" | "csv") => plan && saveBlob(new Blob([kind === "pdf" ? seatPdf(stand, plan, name, says).slice() : csvOf(stand, plan)], { type: kind === "pdf" ? "application/pdf" : "text/csv" }), `${file}-seats.${kind}`);
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "It opens this stand with the logo and the word." }); }
    catch { toast.error("The browser did not allow copying."); }
  }

  if (kit.broken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or make your own.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/stands">Make your own</a></Button>
      </main>
    );
  }
  const narrow = !!mark && !!ready && !plan, problem = logo && !mark ? "This logo has no clear shape. Pick another kit, or upload a logo with a see-through background." : !says ? "Type a word for the second picture." : narrow ? `${says} is too wide for the school gym. Use a shorter word or a bigger stand.` : null;
  const off = !plan || !!busy, s = SIZES[size];
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
      <section ref={host} aria-label="Preview" className="relative h-[24rem] touch-pan-y overflow-hidden bg-[#060B18] select-none sm:h-[36rem] lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]"
        onPointerDown={(e) => { if ((e.target as HTMLElement).closest("button")) return; grab.current = { x: e.clientX, y: e.clientY, far: 0 }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { const g = grab.current; if (!g) return; const dx = e.clientX - g.x, dy = e.clientY - g.y; g.far += Math.abs(dx) + Math.abs(dy); g.x = e.clientX; g.y = e.clientY; if (g.far > 6) turn(look.current.az - dx * 0.003, look.current.el + dy * 0.002); }}
        onPointerUp={(e) => { const g = grab.current, r = host.current?.getBoundingClientRect(); grab.current = null; if (!g || g.far > 6 || !r || !plan) return; const i = stage.current?.pick((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height) ?? -1; if (i >= 0) flip(i); }}
        onPointerCancel={() => { grab.current = null; }}>
        <canvas ref={canvas} className="absolute inset-0 size-full cursor-pointer active:cursor-grabbing" role="img" aria-label={plan ? `A stand of ${num(stand.n)} people holding up cards that show ${side ? `the word ${says}` : `the ${name} logo`}.` : "3D preview"} />
        {(staged === "no3d" || problem || !plan) && (
          <p className="absolute inset-0 grid place-content-center bg-[#060B18]/80 p-8 text-center text-white" role="status">
            {staged === "no3d" ? "This browser cannot show the 3D preview (it needs WebGL). The seat sheet still downloads." : problem ?? <LuLoaderCircle className="size-7 motion-safe:animate-spin" aria-label="Filling the stand" />}
          </p>
        )}
        {plan && staged === "yes" && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 p-4">
            <span className="rounded-full bg-neutral-950 px-4 py-2 text-[13px] font-medium text-white">Click a seat to start the wave there</span>
            {turned && <Button className="pointer-events-auto h-11 rounded-full bg-neutral-950 text-white hover:bg-neutral-800" onClick={() => turn(0, 0)}><LuFocus aria-hidden />Face the stand</Button>}
          </div>
        )}
      </section>

      <div className="space-y-6 px-5 py-8 lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Card stunt</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Everyone in the stand holds up one card, and together they show your logo. Flip the cards and it is a word.</p>
        </div>
        <Button className="h-14 w-full rounded-full text-lg" disabled={off || staged !== "yes"} onClick={() => flip(null)}><LuRefreshCw aria-hidden />Flip the cards</Button>
        <LogoPicker of={kit} label="Picture 1: the logo" />
        <div className="space-y-2">
          <label htmlFor="stands-word" className="text-sm font-medium">Picture 2: a word</label>
          <Input id="stands-word" value={word} maxLength={WORD} autoComplete="off" spellCheck={false} onChange={(e) => setTyped(cleanWord(e.target.value))} aria-describedby="stands-word-help" className="h-12 rounded-full px-5 text-base font-semibold" />
          <p id="stands-word-help" className="text-[13px] text-muted-foreground">Up to {WORD} letters, numbers or ! ? . - &amp;</p>
        </div>
        {/* The shared pills are 36 px high; here they get the full 44. */}
        <div className="[&_[role=radiogroup]]:h-13"><Pills label="Stand" value={size} options={(Object.keys(SIZES) as SizeId[]).map((k) => [k, SIZES[k].name] as const)} onChange={setSize} disabled={!!busy} /></div>

        {plan && (
          <div className="space-y-4 border-t border-white/10 pt-6">
            <p className="font-heading text-4xl font-extrabold tracking-[-0.03em] tabular-nums">{num(stand.n)} <span className="text-xl">seats and cards</span></p>
            <p className="text-[13px] leading-relaxed text-muted-foreground">{s.blocks} blocks, rows A to {rowName(s.rows - 1)}. One card a seat, with a color on each side.{plan.bolder ? " This logo has lines thinner than a card, so they are drawn bolder." : ""}{size === "gym" ? " With this few cards a detailed logo turns blocky. The bigger stands show more of it." : ""}</p>
            <table className="w-full text-sm">
              <thead className="text-left text-[13px] text-muted-foreground"><tr><th className="pb-2 font-medium">Side 1</th><th className="pb-2 font-medium">Side 2</th><th className="pb-2 text-right font-medium">Cards</th></tr></thead>
              <tbody>
                {plan.cards.map((c) => (
                  <tr key={`${c.a}-${c.b}`}>
                    {[c.a, c.b].map((k, i) => <td key={i} className="py-1.5"><span className="flex items-center gap-2"><span aria-hidden className="h-5 w-4 shrink-0 rounded-[3px] ring-1 ring-white/25" style={{ background: plan.colors[k].hex }} />{plan.colors[k].name}</span></td>)}
                    <td className="py-1.5 text-right tabular-nums">{num(c.n)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="space-y-3 border-t border-white/10 pt-6">
          <p className="text-sm font-medium">Seat sheet</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!plan} onClick={() => sheet("pdf")}><LuFileText aria-hidden />PDF</Button>
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!plan} onClick={() => sheet("csv")}><LuTable aria-hidden />CSV</Button>
          </div>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The PDF has one page for each block, in US Letter, with the two card colors of every seat.</p>
        </div>

        <div className="space-y-3 border-t border-white/10 pt-6">
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={off || staged !== "yes"} onClick={() => void save("video")}>{busy?.what === "video" ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuVideo aria-hidden />}{busy?.what === "video" ? `${Math.round(busy.done * 100)}%` : "Video"}</Button>
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={off || staged !== "yes"} onClick={() => void save("png")}><LuImage aria-hidden />Picture</Button>
          </div>
          <Button variant="secondary" className="h-12 w-full rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the link"}</Button>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The video and the picture are 1920 × 1080. Everything is made in this browser and nothing is uploaded. The link carries the logo and the word.</p>
        </div>
      </div>
    </main>
  );
}
