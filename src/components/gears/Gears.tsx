"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuDownload, LuImage, LuLink, LuLoaderCircle, LuRotateCw, LuScissors, LuShuffle } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { contrast, hexToRgb } from "@/lib/color";
import type { Img } from "@/lib/embroider";
import { decodeGame } from "@/lib/game/link";
import { COUNTS, cutFiles, cutSize, gearsLink, packing, readGearsLink, tip, type Train } from "@/lib/gears";
import { markOf, type Mark } from "@/lib/logo-mark";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug, zipBlobs } from "../export";
import { logoImage } from "../logo-image";
import { LogoPicker, useKitLogo, type KitLogo } from "../kit-logo";
import type { Look, Pose, Stage } from "./stage";

const TAU = Math.PI * 2, ARM = 0.5, FPS = 30, TURN = 1.3;
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const vivid = (c: string) => { const rgb = hexToRgb(c); return Math.max(...rgb) - Math.min(...rgb); };
const shade = (c: string, k: number) => `#${hexToRgb(c).map((v) => Math.round(v * k).toString(16).padStart(2, "0")).join("")}`;
const ease = (v: number) => (v < 0.5 ? 4 * v ** 3 : 1 - 4 * (1 - v) ** 3);

/** Wall, enamel and knob in the brand's colors: the logo has to stand off from both the wall and the gears. */
function lookOf({ colors, mark }: KitLogo): Look {
  const used = mark?.colors ?? [], off = (c: string) => Math.min(...used.map((u) => contrast(c, u))), best = (list: string[]) => list.sort((a, b) => off(b) - off(a)).at(0), strong = ["#4F14D2", "#2C49FF", "#FF2F78", "#10C3B4", "#FFC61A", "#FF5A1F"].filter((c) => off(c) >= 1.7), spare = [...colors].sort((a, b) => vivid(b) - vivid(a));
  const wall = spare.find((c) => vivid(c) > 60 && off(c) >= 1.8) ?? strong[used.reduce((n, c) => n + parseInt(c.slice(1), 16), 0) % strong.length] ?? best(["#ECEFF3", "#22262E"])!;
  const enamel = best([shade(wall, 0.34), "#14161F", "#FFF6E4"])!, knob = [...used, ...spare].find((c) => contrast(c, wall) > 1.6 && contrast(c, enamel) > 1.6) ?? "#FF4B2B";
  return { wall, enamel, knob };
}
/** A camera that has the whole train in the picture. */
function viewOf(t: Train, aspect: number): Pose["view"] {
  const g = t.gears, m = t.module, reach = g[0].r * 1.95, side = [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([x, y]) => Math.max(...g.map((q, i) => x * q.x + y * q.y + (i ? tip(q, m) : reach)))), [l, r, b, u] = side, x = (r - l) / 2, y = (u - b) / 2;
  const tall = Math.max(u + b, (r + l) / aspect) * 1.1, far = tall / 2 / Math.tan((24 * Math.PI) / 360);
  return { eye: [x, y - far * 0.17, far], at: [x, y, 0], fov: 24 };
}

const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
type Job = "video" | "png" | "cut";

/** /gears: turn the crank, the logo falls apart, and after an exact number of turns it is whole again. */
export default function Gears() {
  const of = useKitLogo(() => readGearsLink(location.search, location.hash)), { logo } = of, mark = logo?.mark ?? null;
  const [count, setCount] = useState(8);
  const [seed, setSeed] = useState(1);
  const [print, setPrint] = useState<{ of: KitLogo; img: Img } | null>(null);
  const [staged, setStaged] = useState<"no" | "yes" | "no3d">("no");
  const [turns, setTurns] = useState(0);
  const [busy, setBusy] = useState<{ job: Job; done: number } | null>(null);
  const [plan, setPlan] = useState<{ of: string; mark: Mark | null } | null>(null);
  const [made, setMade] = useState<{ of: Mark; count: number; seed: number; train: Train | null } | null>(null);
  const [turned, setTurned] = useState(false);
  const [copied, setCopied] = useState(false);
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const run = useRef({ stage: null as Stage | null, at: 0, from: 0, to: 0, since: 0, raf: 0, grab: null as number | null });

  useEffect(() => { const l = readGearsLink(location.search, location.hash); setCount(l.count); setSeed(l.seed); }, []);
  useEffect(() => { const again = () => location.reload(); addEventListener("hashchange", again); return () => removeEventListener("hashchange", again); }, []);
  useEffect(() => {
    if (!logo?.mark) return;
    let gone = false;
    void logoImage(logo.source.logo).then((img) => { if (!gone && img) setPrint({ of: logo, img }); }, () => null);
    return () => { gone = true; };
  }, [logo]);
  const skin = print?.of === logo ? print?.img ?? null : null, look = useMemo(() => (logo ? lookOf(logo) : null), [logo]);
  // A link carries a smaller copy of an uploaded logo. The gears are laid out on that copy, so the link gives the same ones.
  const shared = of.share(), packed = shared && "packed" in shared ? shared.packed : null;
  useEffect(() => {
    if (!packed) return;
    let gone = false;
    const s = decodeGame(packed);
    void (s ? logoImage(s.logo) : Promise.resolve(null)).then((img) => { if (!gone) setPlan({ of: packed, mark: img && s && markOf(img, s.game.colors) }); }, () => { if (!gone) setPlan({ of: packed, mark: null }); });
    return () => { gone = true; };
  }, [packed]);
  const base = !shared ? null : packed ? (plan?.of === packed ? plan.mark : null) : mark;
  useEffect(() => {
    if (!base) return;
    let gone = false;
    void (async () => {
      // The slider may still be moving.
      await pause(120);
      const work = packing(base, { count, seed });
      while (!gone) {
        const end = performance.now() + 10;
        let step = work.next();
        while (!step.done && performance.now() < end) step = work.next();
        if (step.done) { if (!gone) setMade({ of: base, count, seed, train: step.value }); return; }
        await pause(0);
      }
    })();
    return () => { gone = true; };
  }, [base, count, seed]);
  const fresh = !!base && made?.of === base && made.count === count && made.seed === seed, train = fresh ? made.train : null;

  const draw = () => { const r = run.current, h = host.current; if (r.stage && train && h) r.stage.draw(() => ({ turns: r.at, arm: ARM, view: viewOf(train, h.clientWidth / Math.max(1, h.clientHeight)) })); };
  /** Tells the page where the crank is: on the way only when the counter has something new to say. */
  const say = (moving = false) => { const { at } = run.current, step = (v: number) => { const n = Math.abs(v); return Math.abs(n - Math.round(n)) < 1e-6 ? Math.round(n) : Math.floor(n) + 0.5; }; setTurns((old) => (moving && step(old) === step(at) ? old : at)); };
  function stop() { const r = run.current; cancelAnimationFrame(r.raf); r.raf = 0; }
  /** Turns the crank to `to`; clockwise is below zero. */
  function go(to: number) {
    const r = run.current;
    stop();
    if (calm()) { r.at = to; draw(); return say(); }
    r.from = r.at; r.to = to; r.since = performance.now();
    const long = Math.max(0.25, Math.min(1, Math.abs(to - r.at))) * TURN * 1000, tick = () => { const k = Math.min(1, (performance.now() - r.since) / long); r.at = k === 1 ? r.to : r.from + (r.to - r.from) * ease(k); draw(); say(k < 1); r.raf = k < 1 ? requestAnimationFrame(tick) : 0; };
    r.raf = requestAnimationFrame(tick);
  }
  const step = (by: number) => { const r = run.current, now = r.raf ? r.to : r.at; go(by < 0 ? Math.ceil(now - 1e-6) - 1 : Math.floor(now + 1e-6) + 1); };

  useEffect(() => {
    let gone = false, watch: ResizeObserver | null = null;
    const r = run.current;
    void import("./stage").then(({ openStage }) => {
      const h = host.current;
      if (gone || !canvas.current || !h) return;
      try { r.stage = openStage(canvas.current); } catch { return setStaged("no3d"); }
      setStaged("yes");
      watch = new ResizeObserver(() => { if (h.clientWidth && h.clientHeight) { r.stage?.size(h.clientWidth, h.clientHeight, Math.min(2, devicePixelRatio || 1)); canvas.current?.dispatchEvent(new Event("again")); } });
      watch.observe(h);
    }, () => setStaged("no3d"));
    return () => { gone = true; stop(); watch?.disconnect(); r.stage?.close(); r.stage = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (staged !== "yes" || !train || !skin || !look) return;
    const r = run.current, c = canvas.current;
    stop(); r.at = 0; say(); setTurned(true);
    r.stage?.wear(train, skin, look); draw();
    c?.addEventListener("again", draw);
    return () => c?.removeEventListener("again", draw);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staged, train, skin, look]);

  /** Where a finger or pointer is around the crank's axle, in turns, and whether it is on the crank. */
  function around(e: { clientX: number; clientY: number }): { turn: number; on: boolean } {
    const box = canvas.current!.getBoundingClientRect(), v = viewOf(train!, box.width / box.height), tall = 2 * Math.hypot(v.eye[1] - v.at[1], v.eye[2]) * Math.tan((v.fov * Math.PI) / 360), [g] = train!.gears;
    const x = ((e.clientX - box.left - box.width / 2) / box.height) * tall + v.at[0] - g.x, y = -((e.clientY - box.top - box.height / 2) / box.height) * tall + v.at[1] - g.y;
    return { turn: Math.atan2(y, x) / TAU, on: Math.hypot(x, y) < Math.max(g.r * 2.4, (56 / box.height) * tall) };
  }
  const down = (e: React.PointerEvent) => { if (!train || busy !== null || e.button) return; const a = around(e); if (e.pointerType === "touch" && !a.on) return; stop(); run.current.grab = a.turn; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e: React.PointerEvent) => { const r = run.current; if (r.grab === null || !train) return; const { turn: a } = around(e), d = a - r.grab; r.at += d - Math.round(d); r.grab = a; draw(); say(true); };
  // Let go near a whole turn, and the crank drops into it.
  const up = () => { const r = run.current; if (r.grab === null) return; r.grab = null; const n = Math.round(r.at); if (Math.abs(r.at - n) < 0.06) go(n); else say(); };

  // A finger on the crank turns it; anywhere else on the picture it scrolls the page.
  useEffect(() => {
    const c = canvas.current, hold = (e: TouchEvent) => { if (train && e.touches.length === 1 && around(e.touches[0]).on) e.preventDefault(); };
    c?.addEventListener("touchstart", hold, { passive: false });
    return () => c?.removeEventListener("touchstart", hold);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [train]);

  const N = train?.turns ?? 0, done = Math.abs(turns) % (N || 1), whole = !!N && (Math.abs(done) < 1e-6 || Math.abs(done - N) < 1e-6), left = Math.ceil(N - done - 1e-6);
  const name = of.source?.name ?? "Logo", file = `${slug(name)}-gears`, link = shared && typeof location !== "undefined" ? gearsLink(location.origin, shared, count, seed) : "";
  async function save(kind: Job) {
    if (!train || !skin || !look || !mark || busy !== null) return;
    let own: Stage | null = null;
    setBusy({ job: kind, done: 0 }); stop();
    try {
      if (kind === "cut") {
        const { parts, plan } = cutFiles(train, mark, name), svg = (t: string) => new Blob([t], { type: "image/svg+xml" });
        await deliver(await zipBlobs([{ name: `${file}-to-cut.svg`, blob: svg(parts) }, { name: `${file}-assembly.svg`, blob: svg(plan) }]), `${file}.zip`);
        return;
      }
      const out = document.createElement("canvas"), [{ openStage }, video] = await Promise.all([import("./stage"), import("../video")]), s = (own = openStage(out)), view = viewOf(train, 16 / 9);
      if (kind === "video" && !video.canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      s.size(1920, 1080); s.wear(train, skin, look, 2048);
      if (kind === "video") {
        // Whole, all its turns, whole: the last frame runs on into the first.
        const hold = 1.5, run_ = Math.min(14, 2 + N * 1.05), at = (t: number) => { const k = Math.min(1, Math.max(0, (t - hold) / run_)), edge = 0.12; return -N * (k < edge ? k * k / (2 * edge) : k > 1 - edge ? 1 - edge - (1 - k) ** 2 / (2 * edge) : k - edge / 2) / (1 - edge); };
        const got = await video.encode(out, hold + run_, (t) => s.draw((k) => ({ turns: at(t + (k * 0.5) / FPS), arm: ARM, view }), 10), (done) => setBusy({ job: kind, done }), null, FPS, 14_000_000);
        await deliver(got.blob, `${file}.${got.ext}`);
      } else {
        s.draw(() => ({ turns: run.current.at, arm: ARM, view }), 16);
        const blob = await new Promise<Blob>((ok, no) => out.toBlob((x) => (x ? ok(x) : no(new Error("The browser could not make the picture."))), "image/png"));
        await deliver(blob, `${file}.png`);
      }
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
    finally { own?.close(); setBusy(null); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "It opens this logo on these gears." }); }
    catch { toast.error("The browser did not allow copying."); }
  }

  if (of.broken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or put your own logo on gears.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/gears">Use your logo</a></Button>
      </main>
    );
  }
  const empty = !!logo && (!mark || (fresh && !train)), size = train && cutSize(train), locked = busy !== null, ready = !!train && !!skin && staged === "yes", cutting = !empty && !ready, state = cutting ? "Cutting new gears" : whole ? (done || turns ? "Whole again" : `Whole. Back in ${N} turns`) : `${left} more ${left === 1 ? "turn" : "turns"}`;
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
      <section ref={host} aria-label="Preview" className="relative h-[29rem] overflow-hidden select-none sm:h-[38rem] lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]" style={{ background: look?.wall ?? "#22262E" }}>
        <canvas ref={canvas} className={cn("absolute inset-0 size-full touch-manipulation cursor-grab -outline-offset-4 outline-white focus-visible:outline-4 active:cursor-grabbing", (empty || !turned) && "invisible")}
          tabIndex={0} role="slider" aria-label="Crank" aria-valuemin={0} aria-valuemax={N} aria-valuenow={Math.round(done * 100) / 100} aria-valuetext={state}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
          onKeyDown={(e) => { const by = { ArrowRight: -1, ArrowUp: -1, ArrowLeft: 1, ArrowDown: 1 }[e.key]; if (!by || locked) return; e.preventDefault(); if (e.shiftKey) { stop(); run.current.at += by / 24; draw(); say(); } else step(by); }} />
        {(staged === "no3d" || empty || !turned) && (
          <p className="absolute top-1/2 left-1/2 w-max max-w-[min(26rem,calc(100%-2rem))] -translate-1/2 rounded-3xl bg-neutral-950 px-6 py-5 text-center text-white" role="status">
            {staged === "no3d" ? "This browser cannot show the gears (it needs WebGL 2). Try a recent Chrome, Edge, Firefox or Safari." : !mark && empty ? "This logo could not be read. Its shapes may be too small, or it needs a see-through or plain white background." : empty ? "No set of gears takes this logo apart. Its shapes may be too small. Try another number of gears, or a bolder logo." : <LuLoaderCircle className="size-7 motion-safe:animate-spin" aria-label="Cutting the gears" />}
          </p>
        )}
        {turned && !empty && staged !== "no3d" && (
          <>
            <span className="absolute top-4 left-4 rounded-full bg-neutral-950 px-5 py-2.5 font-heading text-lg font-extrabold tracking-[-0.02em] text-white tabular-nums">{state}</span>
            <Button className="absolute bottom-6 left-1/2 h-14 -translate-x-1/2 rounded-full bg-neutral-950 px-8 font-heading text-lg font-extrabold tracking-[-0.02em] text-white hover:bg-neutral-800" disabled={locked || !ready} onClick={() => step(-1)}><LuRotateCw aria-hidden />Turn the crank</Button>
          </>
        )}
      </section>

      <div className="space-y-6 px-5 py-8 lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Your logo,<br />on gears</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Turn the crank and the logo falls apart.{N ? ` After exactly ${N} turns every piece is back in place.` : ""} Drag the crank around, press the button, or use the arrow keys.</p>
        </div>
        <LogoPicker of={of} />
        <div className="space-y-1">
          <div className="flex items-baseline justify-between text-sm"><label htmlFor="gears-count" className="font-medium">Gears</label><span className="text-muted-foreground tabular-nums">{count}</span></div>
          <input id="gears-count" type="range" min={COUNTS[0]} max={COUNTS[1]} value={count} disabled={locked} onChange={(e) => setCount(+e.target.value)} className="h-11 w-full accent-orange-500" />
        </div>
        <Button variant="secondary" className="h-12 w-full rounded-full text-base" disabled={!fresh || locked} onClick={() => setSeed((s) => (s % 99) + 1)}><LuShuffle aria-hidden />Another set of gears</Button>

        <div className="space-y-3 border-t border-white/10 pt-6">
          <Button className="h-12 w-full rounded-full text-base" disabled={!ready || locked} onClick={() => void save("video")}>{busy?.job === "video" ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuDownload aria-hidden />}{busy?.job === "video" ? `Making the video, ${Math.round(busy.done * 100)}%` : "Save the video"}</Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!ready || locked} onClick={() => void save("png")}><LuImage aria-hidden />Picture</Button>
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!ready || locked} onClick={() => void save("cut")}><LuScissors aria-hidden />Cutting files</Button>
          </div>
          <Button variant="secondary" className="h-12 w-full rounded-full text-base" disabled={!link || !ready} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the link"}</Button>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The video is 1920 × 1080 and loops without a seam. The cutting files are two SVG drawings in millimeters: every gear flat with the board they sit on, for 4 mm pins, and a drawing of where each one goes.{size ? ` The board is ${Math.ceil(size.w)} × ${Math.ceil(size.h)} mm.` : ""} Nobody has cut one yet, so try it in cardboard first. All of it is made in this browser and nothing is uploaded.</p>
        </div>
      </div>
      <p className="sr-only" role="status">{ready && whole ? "The logo is whole." : ""}</p>
    </main>
  );
}
