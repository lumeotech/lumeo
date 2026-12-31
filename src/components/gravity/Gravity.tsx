"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuArrowRight, LuCheck, LuCircleDashed, LuDownload, LuImage, LuLink, LuLoaderCircle } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { colorsOf, CRITICAL, FAR, FRAME, gravityLink, panelOf, REACH, readGravityLink, SIZE, START, type Setup } from "@/lib/gravity";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { LogoPicker, Pills, useKitLogo } from "../kit-logo";
import type { Panel, Stage, View } from "./stage";

const CLIP = 8, FPS = 30, GRID = 0.125, FOOT = 84;
/** How a moving picture is drawn, best first: looks per pixel and pixels per screen pixel. A still one always gets the best. */
const TIERS = [{ samples: 4, dpr: 1.5 }, { samples: 2, dpr: 1 }, { samples: 1, dpr: 0.75 }];
const calmly = () => matchMedia("(prefers-reduced-motion: reduce)").matches, keep = (v: number) => Math.min(REACH, Math.max(-REACH, v));
const io = (v: number) => { const k = Math.min(1, Math.max(0, v)); return k * k * (3 - 2 * k); };
/** The whole logo above the `foot` pixels the button takes. The disc of matter starts at the last orbit that holds, 6 GM/c². */
const viewOf = (s: Setup, w: number, h: number, foot = 0): View => { const tall = Math.max((1.62 * h) / (h - foot), (1.62 * h) / w); return { at: [0, (tall * foot) / h / 2], tall, hole: [s.x, s.y], m: s.size / (2 * CRITICAL), far: s.far, grid: s.grid ? GRID : 0, lines: 0.42, disc: s.disc ? { from: 6, to: 14, lean: 1.38, roll: -0.3 } : null }; };
/** The saved video: the bare logo, then the hole comes past, slowest in the middle, and is gone again, so it loops. */
const pass = (t: number, s: Setup): Setup => { const u = (t / CLIP) * 2 - 1, x = u * (0.35 + 1.9 * u * u); return { ...s, x, y: s.y * (1 - Math.exp(-6 * u * u)), size: Math.max(1e-4, s.size * io((1 - Math.abs(u)) / 0.09)) }; };

/** /gravity: the logo behind a black hole. */
export default function Gravity() {
  const of = useKitLogo(() => readGravityLink(location.search, location.hash)), { logo } = of, mark = logo?.mark ?? null;
  const [set, setSet] = useState<Setup>(START);
  const [state, setState] = useState<"wait" | "yes" | "no3d">("wait");
  const [again, setAgain] = useState(0);
  const [centered, setCentered] = useState(false);
  const [busy, setBusy] = useState<{ kind: "video" | "png"; done: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const host = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  /** What moves between frames: the hole `at` a place on its way `to` another, or along `path` since `from`. */
  const run = useRef({ stage: null as Stage | null, set, at: { x: -REACH, y: 0 }, to: { x: START.x, y: START.y }, path: null as ((s: number) => { x: number; y: number } | null) | null, from: 0, raf: 0, last: 0, ease: 160, tier: 0, slow: 0, w: 0, h: 0, drag: null as { x: number; y: number } | null, met: false });
  const look = useMemo(() => colorsOf(mark?.colors ?? ["#FFFFFF"], logo?.colors ?? []), [mark, logo]);
  const [made, setMade] = useState<{ mark: typeof mark; panel: Panel | null } | null>(null), panel = made && made.mark === mark ? made.panel : null;
  // In a task of its own: reading the logo has just kept the page busy.
  useEffect(() => { if (!mark) return; const id = setTimeout(() => { const { soft, ...pixels } = panelOf(mark); setMade({ mark, panel: mark.field.some((d) => d < 0) ? { pixels, soft, x: -FRAME / 2, y: -FRAME / 2, w: FRAME, h: FRAME } : null }); }); return () => clearTimeout(id); }, [mark]);
  const held = useRef({ look, panel }); held.current = { look, panel };

  // Another link pasted into this tab may change only the part after the #, which does not load the page by itself.
  useEffect(() => { const l = readGravityLink(location.search, location.hash), over = () => location.reload(); const s = { x: l.x, y: l.y, size: l.size, far: l.far, grid: l.grid, disc: l.disc }; setSet(s); run.current.set = s; run.current.to = { x: s.x, y: s.y }; addEventListener("hashchange", over); return () => removeEventListener("hashchange", over); }, []);

  function draw(fine: boolean) {
    const r = run.current; if (!r.stage || !r.w || !held.current.panel) return;
    const t = TIERS[r.tier], k = fine ? Math.min(2, Math.max(1, devicePixelRatio || 1)) : Math.min(t.dpr, Math.max(1, devicePixelRatio || 1) * (t.dpr < 1 ? t.dpr : 1));
    r.stage.size(Math.round(r.w * k), Math.round(r.h * k)); r.stage.draw(viewOf({ ...r.set, ...r.at }, r.w, r.h, FOOT), fine ? 9 : t.samples);
  }
  /** Runs while the hole is on its way; the frame it comes to rest on is drawn finer. */
  function go() {
    const r = run.current; if (r.raf || !r.stage) return;
    r.last = performance.now();
    const tick = () => {
      const now = performance.now(), gap = now - r.last; r.last = now;
      // Under 35 frames a second for a while: draw it lighter from here on.
      if (gap > 28 && gap < 400) { if (++r.slow > 9 && r.tier < TIERS.length - 1) { r.tier++; r.slow = 0; } } else r.slow = Math.max(0, r.slow - 0.3);
      const on = r.path?.((now - r.from) / 1000);
      if (on) { r.at = on; r.to = on; } else { r.path = null; const k = 1 - Math.exp(-Math.min(gap, 60) / (r.drag ? 45 : r.ease)); r.at = { x: r.at.x + (r.to.x - r.at.x) * k, y: r.at.y + (r.to.y - r.at.y) * k }; }
      const rest = !r.path && Math.hypot(r.to.x - r.at.x, r.to.y - r.at.y) < 6e-4; if (rest) r.at = { ...r.to };
      draw(rest); r.raf = rest ? 0 : requestAnimationFrame(tick);
      if (rest) { setCentered(Math.hypot(r.at.x, r.at.y) < 0.004); setSet((s) => ({ ...s, ...r.at })); }
    };
    r.raf = requestAnimationFrame(tick);
  }
  function send(x: number, y: number, ease = 160) { const r = run.current; r.path = null; r.ease = ease; r.to = { x: keep(x), y: keep(y) }; if (calmly() && !r.drag) r.at = { ...r.to }; setCentered(false); go(); }

  const dress = () => { const r = run.current, { look: l, panel: p } = held.current; if (!r.stage || !p) return; r.stage.look(l); r.stage.panel(p); if (!r.raf) draw(true); };
  useEffect(() => {
    const h = host.current, r = run.current; if (!h) return;
    if (matchMedia("(pointer: coarse)").matches) r.tier = 1;
    const read = () => { r.w = h.clientWidth; r.h = h.clientHeight; if (!r.raf) draw(true); }, watch = new ResizeObserver(read);
    watch.observe(h); read(); return () => { watch.disconnect(); cancelAnimationFrame(r.raf); r.raf = 0; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    let gone = false; const r = run.current, el = canvas.current;
    // A phone may take the graphics away from a tab in the background: start on a fresh canvas, a few times at most.
    const lost = () => { if (gone) return; if (again < 3) setAgain(again + 1); else setState("no3d"); };
    el?.addEventListener("webglcontextlost", lost);
    void import("./stage").then(({ openStage }) => (gone || !el ? null : openStage(el))).then((stage) => { if (!stage) return; if (gone) return stage.close(); r.stage = stage; setState("yes"); dress(); })
      .catch(() => { if (!gone && !el?.getContext("webgl2")?.isContextLost()) setState("no3d"); });
    return () => { gone = true; el?.removeEventListener("webglcontextlost", lost); cancelAnimationFrame(r.raf); r.raf = 0; r.stage?.close(); r.stage = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [again]);
  useEffect(() => {
    if (state !== "yes" || !panel) return;
    dress(); const r = run.current; if (r.met) return;
    // Once, on arrival, it drifts in over the logo, so it is clear what there is to drag.
    r.met = true; if (calmly()) { r.at = { ...r.to }; draw(true); return; }
    const end = { ...r.to }; r.from = performance.now() + 250; r.path = (s) => (s < 3.6 ? { x: -REACH + (end.x + REACH) * (1 - (1 - Math.max(0, s) / 3.6) ** 3), y: end.y * io(s / 3.6) } : null); go();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, panel, look]);
  function change(more: Partial<Setup>) { const r = run.current; r.set = { ...r.set, ...more }; setSet((s) => ({ ...s, ...more })); if (!r.raf) draw(true); }

  /** Where in the scene a point of the screen is. */
  function place(e: React.PointerEvent) { const b = canvas.current!.getBoundingClientRect(), { at, tall } = viewOf(START, b.width, b.height, FOOT), k = tall / b.height; return { x: (e.clientX - b.left - b.width / 2) * k, y: at[1] + (e.clientY - b.top - b.height / 2) * k }; }
  function grab(e: React.PointerEvent) {
    const r = run.current, p = place(e), near = Math.hypot(p.x - r.at.x, p.y - r.at.y) < Math.max(0.12, r.set.size * 0.75);
    e.currentTarget.setPointerCapture(e.pointerId); r.drag = near ? { x: r.at.x - p.x, y: r.at.y - p.y } : { x: 0, y: 0 }; send(p.x + r.drag.x, p.y + r.drag.y);
  }
  const drag = (e: React.PointerEvent) => { const d = run.current.drag; if (!d) return; const p = place(e); send(p.x + d.x, p.y + d.y); };
  const drop = () => { run.current.drag = null; };
  function nudge(e: React.KeyboardEvent) {
    const d = { ArrowLeft: [-0.04, 0], ArrowRight: [0.04, 0], ArrowUp: [0, -0.04], ArrowDown: [0, 0.04] }[e.key], t = run.current.to; if (!d) return;
    e.preventDefault(); const f = e.shiftKey ? 0.25 : 1; send(t.x + d[0] * f, t.y + d[1] * f);
  }

  const name = of.source?.name ?? "Logo", file = `${slug(name)}-black-hole`, shared = of.share(), link = shared && typeof location !== "undefined" ? gravityLink(location.origin, shared, set) : "";
  async function save(kind: "video" | "png") {
    if (!panel || busy) return;
    const out = document.createElement("canvas"), now = { ...run.current.set, ...run.current.to }; let own: Stage | null = null;
    const tell = (done: number) => setBusy({ kind, done }); tell(0);
    try {
      const [{ openStage }, video] = await Promise.all([import("./stage"), import("../video")]);
      if (kind === "video" && !video.canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      own = await openStage(out); own.size(1920, 1080); own.look(look); own.panel(panel); const s = own;
      if (kind === "video") { const got = await video.encode(out, CLIP, (t) => s.draw(viewOf(pass(t, now), 16, 9), 6), tell, null, FPS, 16_000_000); await deliver(got.blob, `${file}.${got.ext}`); }
      else { s.draw(viewOf(now, 16, 9), 16); await deliver(await new Promise<Blob>((ok, no) => out.toBlob((x) => (x ? ok(x) : no(new Error("The browser could not make the picture."))), "image/png")), `${file}.png`); }
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
    finally { own?.close(true); setBusy(null); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "It opens this logo with the hole where you left it." }); }
    catch { toast.error("The browser did not allow copying."); }
  }

  if (of.broken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or start with your own logo.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/gravity">Use your logo</a></Button>
      </main>
    );
  }
  const empty = !!logo && (!mark || (made?.mark === mark && !panel)), locked = busy !== null, ready = !!panel && state === "yes";
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
      <section ref={host} aria-label="Preview" className="relative h-[min(27rem,75svh)] overflow-hidden select-none sm:h-[min(38rem,80svh)] lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]" style={{ background: logo ? look.ground : undefined }}>
        <canvas key={again} ref={canvas} tabIndex={ready ? 0 : -1} role="application" aria-label={`The ${name} logo behind a black hole. The arrow keys move the hole; with Shift, in small steps.`} data-real={ready || undefined}
          className={cn("peer absolute inset-0 size-full cursor-grab touch-none outline-none active:cursor-grabbing", !ready && "invisible")}
          onPointerDown={grab} onPointerMove={drag} onPointerUp={drop} onPointerCancel={drop} onKeyDown={nudge} />
        <span aria-hidden className="pointer-events-none absolute inset-0 peer-focus-visible:ring-4 peer-focus-visible:ring-white peer-focus-visible:ring-inset" />
        {(state === "no3d" || empty) && (
          <p className="absolute top-1/2 left-1/2 w-max max-w-[min(26rem,calc(100%-2rem))] -translate-1/2 rounded-3xl bg-neutral-950 px-6 py-5 text-center text-white" role="status">
            {state === "no3d" ? "This browser cannot show the hole (it needs WebGL 2). Try a recent Chrome, Edge, Firefox or Safari." : "This logo has no clear shape. Pick another kit, or upload a logo with a see-through background."}
          </p>
        )}
        {ready && (
          <button type="button" onClick={() => (centered ? send(0.5, -0.14, 380) : send(0, 0, 380))}
            className="absolute bottom-5 left-1/2 flex h-16 -translate-x-1/2 items-center gap-3 rounded-full bg-neutral-950 px-8 font-heading text-xl font-extrabold tracking-[-0.02em] whitespace-nowrap text-white outline-none transition-transform focus-visible:ring-4 focus-visible:ring-white motion-safe:active:scale-95">
            {centered ? <LuArrowRight className="size-6" aria-hidden /> : <LuCircleDashed className="size-6" aria-hidden />}{centered ? "Pull it away" : "Close the ring"}
          </button>
        )}
      </section>

      <div className="space-y-6 px-5 py-8 lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Your logo behind<br />a black hole</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Drag the hole. The light from your logo has to go around it, so the strokes bend, then double. Dead center, they close into a ring.</p>
        </div>
        <LogoPicker of={of} />
        <div className="space-y-1">
          <div className="flex items-baseline justify-between text-sm"><label htmlFor="hole-size" className="font-medium">Size of the hole</label><span className="text-muted-foreground tabular-nums">{Math.round(set.size * 100)}% of the logo</span></div>
          <input id="hole-size" type="range" min={SIZE[0] * 100} max={SIZE[1] * 100} step={1} value={Math.round(set.size * 100)} disabled={locked} onChange={(e) => change({ size: +e.target.value / 100 })} className="h-11 w-full accent-orange-500" />
        </div>
        <div className="space-y-1">
          <div className="flex items-baseline justify-between text-sm"><label htmlFor="hole-far" className="font-medium">Distance to the logo</label><span className="text-muted-foreground tabular-nums">{(set.far / (2 * CRITICAL)).toFixed(1)} holes behind</span></div>
          <input id="hole-far" type="range" min={FAR[0]} max={FAR[1]} step={2} value={set.far} disabled={locked} onChange={(e) => change({ far: +e.target.value })} className="h-11 w-full accent-orange-500" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Pills label="Behind it" value={set.grid ? "grid" : "plain"} options={[["grid", "Grid"], ["plain", "Plain"]] as const} onChange={(v) => change({ grid: v === "grid" })} disabled={locked} />
          <Pills label="Around it" value={set.disc ? "disc" : "bare"} options={[["bare", "Nothing"], ["disc", "Disc"]] as const} onChange={(v) => change({ disc: v === "disc" })} disabled={locked} />
        </div>

        <div className="space-y-3 border-t border-white/10 pt-6">
          <Button className="h-12 w-full rounded-full text-base" disabled={!ready || locked} onClick={() => void save("video")}>{busy?.kind === "video" ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuDownload aria-hidden />}{busy?.kind === "video" ? `Making the video, ${Math.round(busy.done * 100)}%` : "Save the video"}</Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!ready || locked} onClick={() => void save("png")}>{busy?.kind === "png" ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuImage aria-hidden />}Picture</Button>
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the link"}</Button>
          </div>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The video is 1920 × 1080, {CLIP} seconds, and loops: the hole drifts past your logo and is gone. The picture shows it where you left it. Both are made in this browser and nothing is uploaded.</p>
        </div>
        <p className="text-[13px] leading-relaxed text-muted-foreground">How it is drawn: the light paths are solved from Einstein&apos;s equation for a black hole that does not spin, seen from far away. The thin ring inside the dark edge is light that went once around the hole. The logo hangs as a flat, glowing panel, and the disc&apos;s brightness is worked out from its speed. Its colors are your brand&apos;s.</p>
      </div>
      <p className="sr-only" role="status">{ready ? (centered ? "The hole is dead center. The logo closes into a ring." : "") : ""}</p>
    </main>
  );
}
