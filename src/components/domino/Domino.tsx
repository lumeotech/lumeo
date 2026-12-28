"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuDownload, LuFileText, LuImage, LuLink, LuLoaderCircle, LuPlay, LuRotateCcw } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { aspectFor, CLIP, CLIP_SECONDS, dominoLink, feet, fieldOf, floorFor, followView, frontAt, frontView, LETTERS, meters, paintField, planPdf, project, readDominoLink, runOf, SETUP, SIZES, speedFor, STANDS, toneName, topView, type Look, type Setup, type SizeId, type StandId, type View } from "@/lib/domino";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { saveBlob, slug } from "../export";
import { LogoPicker, Pills, useKitLogo } from "../kit-logo";
import type { Stage } from "./stage";

const SHOW = 10, UP = 1;
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const ease = (v: number) => { const k = Math.min(1, Math.max(0, v)); return k * k * (3 - 2 * k); };
const times = (v: number) => `${v < 9.95 ? v.toFixed(1) : Math.round(v)}×`;
const clock = (s: number) => (s < 100 ? `${Math.round(s)} s` : `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, "0")} min`);

/** /domino: thousands of dominoes in one chain. Push the first, and the fallen field is the logo. */
export default function Domino() {
  const kit = useKitLogo(() => readDominoLink(location.search, location.hash));
  const [setup, setSetup] = useState<Setup>(SETUP);
  const [look, setLook] = useState<Look>("front");
  const [phase, setPhase] = useState<"up" | "run" | "down">("up");
  const [fallen, setFallen] = useState(0);
  const [staged, setStaged] = useState<"no" | "yes" | "no3d">("no");
  const [busy, setBusy] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), first = useRef<HTMLButtonElement>(null), stage = useRef<Stage | null>(null), raf = useRef(0), t = useRef(0), aim = useRef<View | null>(null), lookNow = useRef<Look>("front");

  useEffect(() => { const { size, stand } = readDominoLink(location.search, location.hash); setSetup({ size, stand }); }, []);
  useEffect(() => { const again = () => location.reload(); addEventListener("hashchange", again); return () => removeEventListener("hashchange", again); }, []);
  const mark = kit.logo?.mark ?? null, stand = STANDS[setup.stand].hex, count = SIZES[setup.size].count;
  const chain = useMemo(() => { if (!mark) return null; const field = fieldOf(count, aspectFor(mark)); return { field, run: runOf(field) }; }, [mark, count]);
  const made = useMemo(() => {
    if (!mark || !chain) return null;
    const pic = paintField(chain.field, mark, stand);
    return { ...chain, pic, floor: floorFor(mark.colors, stand, pic.colors[pic.ground]) };
  }, [mark, chain, stand]);
  const madeNow = useRef(made);
  madeNow.current = made;

  const shape = () => { const h = host.current; return h && h.clientHeight ? h.clientWidth / h.clientHeight : 16 / 9; };
  const viewFor = (l: Look, at: number): View => {
    const { field, run } = madeNow.current!, a = shape();
    return l === "top" ? topView(field, a) : l === "follow" && at < run.seconds ? followView(field, run, at, a) : frontView(field, l === "follow" ? 1 : at / run.seconds, a);
  };
  /** Draws the field at the clock's moment. `blend`: how much of the last camera is still in it, while it moves to another. */
  function paint(from: View | null = null, blend = 0) {
    const m = madeNow.current, s = stage.current;
    if (!m || !s) return;
    let v = viewFor(lookNow.current, t.current);
    if (from && blend > 0) { const mix = (a: number[], b: number[]) => a.map((x, i) => x + (b[i] - x) * blend) as View["eye"]; v = { eye: mix(v.eye, from.eye), at: mix(v.at, from.at), fov: v.fov + (from.fov - v.fov) * blend }; }
    aim.current = v;
    s.draw(t.current, v);
    const b = first.current, h = host.current;
    if (b && h) { const [x, y] = project(v, shape(), [m.field.x[0], m.field.y[0], 24]); b.style.transform = `translate(${x * h.clientWidth - 22}px, ${y * h.clientHeight - 22}px)`; }
  }
  const stop = () => cancelAnimationFrame(raf.current);
  /** Moves the camera to another look and, with `go`, lets the run play: at real speed beside the wave, else sped up to 10 s. */
  function play(go: boolean) {
    stop();
    const m = madeNow.current;
    if (!m) return;
    const from = aim.current, began = performance.now();
    let last = began;
    const tick = (now: number) => {
      const run = m.run, k = calm() ? 1 : ease((now - began) / 900), dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (go) t.current = Math.min(run.seconds, t.current + dt * (lookNow.current === "follow" ? 1 : speedFor(run, SHOW)));
      // The last one is down: the camera goes to the whole floor from wherever it is.
      if (go && t.current >= run.seconds) { setFallen(m.field.n); setPhase("down"); return play(false); }
      paint(from, 1 - k);
      if (go) setFallen(frontAt(run, t.current));
      if (go || k < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }
  function push() {
    const m = madeNow.current;
    if (!m || phase === "run") return;
    if (calm()) { stop(); t.current = m.run.seconds; setPhase("down"); setFallen(m.field.n); return paint(); }
    t.current = 1e-6; setPhase("run"); play(true);
  }
  function standUp() {
    stop();
    const m = madeNow.current, from = t.current, began = performance.now();
    setPhase("up"); setFallen(0);
    if (!m || calm()) { t.current = 0; return paint(); }
    const tick = (now: number) => { const k = ease((now - began) / 1000 / UP); t.current = from * (1 - k); paint(); if (k < 1) raf.current = requestAnimationFrame(tick); };
    raf.current = requestAnimationFrame(tick);
  }
  function turnTo(l: Look) { setLook(l); lookNow.current = l; play(phase === "run"); }

  useEffect(() => {
    let gone = false, watch: ResizeObserver | null = null;
    void import("./stage").then(({ openStage }) => {
      const h = host.current;
      if (gone || !canvas.current || !h) return;
      try { stage.current = openStage(canvas.current); } catch { return setStaged("no3d"); }
      const fit = () => { if (h.clientWidth && h.clientHeight) { stage.current?.size(h.clientWidth, h.clientHeight, Math.min(2, devicePixelRatio || 1)); paint(); } };
      watch = new ResizeObserver(fit);
      watch.observe(h);
      fit();
      setStaged("yes");
    }, () => setStaged("no3d"));
    return () => { gone = true; stop(); watch?.disconnect(); stage.current?.close(); stage.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (staged !== "yes" || !made) return;
    stop();
    stage.current?.show(made.field, made.run, made.pic, { stand, floor: made.floor });
    t.current = 0; aim.current = null;
    setPhase("up"); setFallen(0);
    paint();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staged, made]);

  const name = kit.source?.name ?? "Logo", file = `${slug(name)}-${count}-dominoes`, shared = kit.share(), link = shared && typeof location !== "undefined" ? dominoLink(location.origin, setup, shared) : "";
  async function save(kind: "video" | "png") {
    if (!made || busy !== null) return;
    const c = document.createElement("canvas"), { field, run, pic, floor } = made;
    let own: Stage | null = null;
    // The page's own picture rests meanwhile: two running fields are too much for a phone.
    if (phase === "run") { stop(); t.current = run.seconds; setPhase("down"); setFallen(field.n); paint(); }
    setBusy(0);
    try {
      const [{ openStage }, video] = await Promise.all([import("./stage"), import("../video")]);
      if (kind === "video" && !video.canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      const [w, h] = kind === "png" ? [2560, 1440] : [1920, 1080];
      c.width = w; c.height = h;
      own = openStage(c);
      const s = own;
      s.size(w, h);
      s.show(field, run, pic, { stand, floor });
      if (kind === "png") {
        s.draw(run.seconds, topView(field, w / h));
        const blob = await new Promise<Blob>((ok, no) => c.toBlob((x) => (x ? ok(x) : no(new Error("The browser could not make the picture."))), "image/png"));
        await deliver(blob, `${file}.png`);
      } else {
        const speed = speedFor(run, CLIP.run), took = run.seconds / speed;
        const out = await video.encode(c, CLIP.wait + took + CLIP.hold, (at) => { const now = Math.min(run.seconds, Math.max(0, at - CLIP.wait) * speed); s.draw(now, frontView(field, now / run.seconds, w / h)); }, setBusy, null, 60, 16_000_000);
        await deliver(out.blob, `${file}.${out.ext}`);
      }
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
    finally { own?.close(); setBusy(null); }
  }
  const plan = () => { if (made) saveBlob(new Blob([planPdf(made.field, made.pic, name, STANDS[setup.stand].name).slice()], { type: "application/pdf" }), `${file}-plan.pdf`); };
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "It opens these dominoes with this logo, still standing." }); }
    catch { toast.error("The browser did not allow copying."); }
  }

  if (kit.broken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or make your own.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/domino">Make your own</a></Button>
      </main>
    );
  }
  const empty = !!kit.logo && !mark, locked = busy !== null, ready = !!made && staged === "yes", clipSpeed = made ? speedFor(made.run, CLIP.run) : 1;
  const main = "h-12 rounded-full bg-white px-6 text-base text-neutral-950 hover:bg-neutral-200 focus-visible:ring-neutral-950";
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
      <section ref={host} aria-label="Domino field" className="relative h-[26rem] overflow-hidden select-none sm:h-[36rem] lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]" style={{ background: made?.floor ?? "#1F5BFF" }}>
        <canvas ref={canvas} className="absolute inset-0 size-full" role="img" aria-label={!made ? "Domino field" : phase === "down" ? `${count.toLocaleString("en-US")} fallen dominoes that show the ${name} logo.` : `${count.toLocaleString("en-US")} standing dominoes in one color.`} />
        {(staged === "no3d" || empty || !ready) && (
          <p className="absolute inset-0 grid place-content-center bg-neutral-950/80 p-8 text-center text-white" role="status">
            {staged === "no3d" ? "This browser cannot show the dominoes (it needs WebGL). The building plan still downloads." : empty ? "This logo has no clear shape. Pick another kit, or upload a logo with a see-through background." : <LuLoaderCircle className="size-7 motion-safe:animate-spin" aria-label="Standing the dominoes up" />}
          </p>
        )}
        {ready && phase === "up" && <button ref={first} type="button" onClick={push} aria-label="Push the first domino" className="absolute top-0 left-0 size-11 rounded-full ring-3 ring-neutral-950 outline-3 outline-white transition-colors hover:bg-white/30 focus-visible:bg-white/40 motion-safe:animate-pulse" />}
        {ready && (
          <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-2 p-4">
            <span className="rounded-full bg-neutral-950 px-4 py-2 text-[13px] font-medium text-white tabular-nums">
              {phase === "up" ? `${count.toLocaleString("en-US")} standing` : `${fallen.toLocaleString("en-US")} down${phase === "run" ? `, ${look === "follow" ? "real speed" : `${times(speedFor(made.run, SHOW))} real speed`}` : ""}`}
            </span>
            {phase === "up" ? <Button className={main} onClick={push}><LuPlay aria-hidden />Push the first one</Button> : <Button className={main} onClick={standUp}><LuRotateCcw aria-hidden />Stand them up again</Button>}
          </div>
        )}
      </section>

      <div className="space-y-6 px-5 py-8 lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Domino drop</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">One chain of dominoes, all in one color. Push the first one, and when the last one is down, the floor shows your logo.</p>
        </div>
        <LogoPicker of={kit} />
        <Pills<SizeId> label="Dominoes" value={setup.size} options={(Object.keys(SIZES) as SizeId[]).map((k) => [k, SIZES[k].name] as const)} onChange={(size) => setSetup({ ...setup, size })} disabled={locked} />
        <div className="space-y-2">
          <p className="text-sm font-medium" aria-hidden>Standing color</p>
          <div role="radiogroup" aria-label="Standing color" className="flex gap-2">
            {(Object.keys(STANDS) as StandId[]).map((k) => (
              <button key={k} type="button" role="radio" aria-checked={k === setup.stand} aria-label={STANDS[k].name} title={STANDS[k].name} disabled={locked} onClick={() => setSetup({ ...setup, stand: k })}
                className={cn("grid size-11 place-items-center rounded-full border border-white/25 outline-none focus-visible:ring-3 focus-visible:ring-ring", k === setup.stand && "ring-2 ring-foreground ring-offset-2 ring-offset-background")} style={{ background: STANDS[k].hex }}>
                {k === setup.stand && <LuCheck aria-hidden className={cn("size-5", k === "white" || k === "yellow" ? "text-neutral-950" : "text-white")} />}
              </button>
            ))}
          </div>
        </div>
        <Pills<Look> label="Camera" value={look} options={[["front", "Front"], ["follow", "Follow"], ["top", "Top"]]} onChange={turnTo} disabled={!ready} />

        {made && (
          <div className="space-y-3 border-t border-white/10 pt-6">
            <dl className="grid grid-cols-3 gap-3 text-sm">
              {[["Dominoes", made.field.n.toLocaleString("en-US")], ["Chain", `${Math.round(made.field.length / 304.8)} ft`], ["Real run", clock(made.run.seconds)]].map(([k, v]) => (
                <div key={k}><dt className="text-muted-foreground">{k}</dt><dd className="mt-1 font-heading text-2xl font-extrabold tracking-[-0.03em] whitespace-nowrap tabular-nums">{v}</dd></div>
              ))}
            </dl>
            <p className="text-[13px] leading-relaxed text-muted-foreground">
              The chain is {meters(made.field.length)} long and needs a floor of {feet(made.field.box[2] - made.field.box[0])} by {feet(made.field.box[3] - made.field.box[1])}. Every fall is worked out from the one before it, for standard dominoes and without friction, so real ones run a little slower.{made.pic.coarse ? " Some lines of this logo are thinner than a domino. Take more dominoes to see them." : made.pic.bolder ? " Thin lines are drawn bolder so the dominoes can show them." : ""}
            </p>
          </div>
        )}

        <div className="space-y-3 border-t border-white/10 pt-6">
          <div className="grid grid-cols-2 gap-2">
            <Button className="h-12 rounded-full text-base" disabled={!ready || locked} onClick={() => void save("video")}>{locked ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuDownload aria-hidden />}{locked ? `${Math.round(busy! * 100)}%` : "Video"}</Button>
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!ready || locked} onClick={() => void save("png")}><LuImage aria-hidden />Picture</Button>
          </div>
          <Button variant="secondary" className="h-12 w-full rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the link"}</Button>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The video shows the whole run in {Math.round(CLIP_SECONDS)} seconds, at {times(clipSpeed)} real speed, in 1920 × 1080. Everything is made in this browser and nothing is uploaded. The link carries the logo inside it.</p>
        </div>

        <div className="space-y-3 border-t border-white/10 pt-6">
          <p className="text-sm font-medium">Build it for real</p>
          {made && (
            <ul className="flex flex-wrap gap-2 text-[13px]">
              {made.pic.colors.map((c, i) => <li key={i} className="flex items-center gap-2 rounded-full bg-secondary py-1 pr-3 pl-1.5 tabular-nums"><span aria-hidden className="size-5 rounded-full ring-1 ring-white/25" style={{ background: c }} />{LETTERS[i]}: {made.pic.counts[i].toLocaleString("en-US")} {toneName(c)}</li>)}
            </ul>
          )}
          <Button variant="secondary" className="h-12 w-full rounded-full text-base" disabled={!made} onClick={plan}><LuFileText aria-hidden />Building plan (PDF)</Button>
          <p className="text-[13px] leading-relaxed text-muted-foreground">A color letter for every domino, row by row, with the spacing and the number you need of each color. For standard 48 × 24 × 7.5 mm dominoes.</p>
        </div>
      </div>
    </main>
  );
}
