"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuDownload, LuFileText, LuImage, LuLink, LuLoaderCircle, LuPlay, LuTable } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { bricksLink, buildOf, FEWEST, matchWords, partsCsv, partsOf, PITCH, readBricksLink, SIZE, SIZES, tableFor, type Build, type Size } from "@/lib/bricks";
import { colorName } from "@/lib/color";
import { pdfFile } from "@/lib/pdf";
import { deliver } from "../ar/capture";
import { saveBlob, slug } from "../export";
import { LogoPicker, Pills, useKitLogo } from "../kit-logo";
import { partsPages, pdfPage, stepPage, type PaperId } from "./guide";
import { home, type Poses, type Stage, type View } from "./stage";

/** Seconds: the build on the page and in the video, and how long the finished set turns at the end of it. */
const SHOW = 7, CLIP = { wait: 0.4, build: 8, turn: 3.6 }, TURN0 = -0.38, LEAN0 = 0.93;
const whole = (n: number) => n.toLocaleString("en-US");

/** The set while it is built: brick i touches down when `at` reaches i + 1; the last few before that are in the air. */
function falling(b: Build, homes: Poses, at: number, out: Poses): Poses {
  const n = b.bricks.length, air = Math.max(6, n / 26);
  out.set(homes);
  for (let i = Math.max(0, Math.floor(at) - 1); i < n; i++) {
    const k = 1 - (i + 1 - at) / air;
    if (k >= 1) continue;
    if (k <= 0) { out[i * 7] = NaN; continue; }
    const a = (i * 2.4) % 6.283, h = (1 - k) ** 1.4 * 0.7;
    out[i * 7 + 1] += 14 * (1 - k ** 1.8);
    out.set([Math.sin(h) * Math.cos(a), 0, Math.sin(h) * Math.sin(a), Math.cos(h)], i * 7 + 3);
  }
  return out;
}
function viewOf(plate: number, turn: number, lean: number, aspect: number): View {
  const fov = 26, far = (plate * 0.68) / (Math.tan((fov * Math.PI) / 360) * Math.min(1, aspect * 0.92));
  return { at: [0, 1.2, 0], eye: [far * Math.sin(turn) * Math.cos(lean), 1.2 + far * Math.sin(lean), far * Math.cos(turn) * Math.cos(lean)], fov };
}

/** /bricks: the logo as a set of toy bricks, with the building steps and the parts to buy. */
export default function Bricks() {
  const kit = useKitLogo(() => readBricksLink(location.search, location.hash));
  const [size, setSize] = useState<Size>("medium");
  const [paper, setPaper] = useState<PaperId>("letter");
  const [step, setStep] = useState(0);
  const [running, setRunning] = useState(false);
  const [staged, setStaged] = useState<"no" | "yes" | "no3d">("no");
  const [busy, setBusy] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [still, setStill] = useState(false);
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), stage = useRef<Stage | null>(null), raf = useRef(0), rest = useRef(0), at = useRef(0), turn = useRef([TURN0, LEAN0]), grab = useRef<[number, number] | null>(null);

  useEffect(() => { const q = matchMedia("(prefers-reduced-motion: reduce)"), read = () => setStill(q.matches); read(); q.addEventListener("change", read); return () => q.removeEventListener("change", read); }, []);
  useEffect(() => { setSize(readBricksLink(location.search, location.hash).size); }, []);
  useEffect(() => { const again = () => location.reload(); addEventListener("hashchange", again); return () => removeEventListener("hashchange", again); }, []);
  // Working out a large set takes a moment: the choice shows first, then the set.
  const wanted = useDeferredValue(size), mark = kit.logo?.mark ?? null, build = useMemo(() => (mark ? buildOf(mark, wanted) : null), [mark, wanted]);
  const made = useMemo(() => {
    if (!build) return null;
    const homes = new Float32Array(build.bricks.length * 7);
    build.bricks.forEach((b, i) => home(b, build.plate, homes, i));
    return { build, homes, poses: new Float32Array(homes.length), set: { plate: build.plate, plateHex: build.plateColor.hex, bricks: build.bricks, hexes: build.colors.map((c) => c.hex) }, floor: tableFor(build), parts: partsOf(build) };
  }, [build]);
  const madeNow = useRef(made);
  madeNow.current = made;

  /** A quick picture while things move, and a clean one with soft edges once they rest. */
  function paint() {
    const m = madeNow.current, s = stage.current, h = host.current;
    if (!m || !s || !h || !h.clientHeight) return;
    const poses = falling(m.build, m.homes, at.current, m.poses), view = viewOf(m.build.plate, turn.current[0], turn.current[1], h.clientWidth / h.clientHeight), t0 = performance.now();
    s.draw(2, () => ({ poses, view }));
    clearTimeout(rest.current);
    rest.current = window.setTimeout(() => s.draw(performance.now() - t0 > 400 ? 8 : 28, () => ({ poses, view })), 160);
  }
  const stop = () => { cancelAnimationFrame(raf.current); setRunning(false); };
  const shown = (n: number) => { const s = madeNow.current?.build.steps ?? []; return s.filter((x) => x.to <= n).length; };
  function run() {
    const m = madeNow.current;
    if (!m) return;
    cancelAnimationFrame(raf.current);
    const n = m.build.bricks.length;
    if (still) return goTo(step >= m.build.steps.length ? 1 : step + 1);
    const from = at.current >= n ? 0 : at.current, began = performance.now();
    setRunning(true);
    const tick = (now: number) => {
      at.current = Math.min(n, from + ((now - began) / 1000 / SHOW) * n);
      setStep(shown(at.current)); paint();
      if (at.current < n) raf.current = requestAnimationFrame(tick); else setRunning(false);
    };
    raf.current = requestAnimationFrame(tick);
  }
  function goTo(s: number) { stop(); setStep(s); at.current = s ? (madeNow.current?.build.steps[s - 1].to ?? 0) : 0; paint(); }
  function spin(dx: number, dy: number) { turn.current = [turn.current[0] - dx, Math.min(1.5, Math.max(0.35, turn.current[1] + dy))]; paint(); }

  useEffect(() => {
    let gone = false, watch: ResizeObserver | null = null;
    void import("./stage").then(({ openStage }) => {
      const h = host.current;
      if (gone || !canvas.current || !h) return;
      try { stage.current = openStage(canvas.current); } catch { return setStaged("no3d"); }
      const fit = () => { const k = Math.min(2, devicePixelRatio || 1); if (h.clientWidth && h.clientHeight) { stage.current?.size(Math.round(h.clientWidth * k), Math.round(h.clientHeight * k)); paint(); } };
      watch = new ResizeObserver(fit);
      watch.observe(h);
      fit();
      setStaged("yes");
    }, () => setStaged("no3d"));
    return () => { gone = true; cancelAnimationFrame(raf.current); clearTimeout(rest.current); watch?.disconnect(); stage.current?.close(); stage.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (staged !== "yes" || !made) return;
    stop();
    stage.current?.show(made.set, { floor: made.floor });
    at.current = made.build.bricks.length; setStep(made.build.steps.length);
    paint();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staged, made]);

  const name = kit.source?.name ?? "Logo", file = `${slug(name)}-${build?.bricks.length ?? 0}-bricks`, shared = kit.share(), link = shared && typeof location !== "undefined" ? bricksLink(location.origin, size, shared) : "";
  async function save(kind: "video" | "png") {
    if (!made || busy !== null) return;
    const c = document.createElement("canvas"), n = made.build.bricks.length, plate = made.build.plate, poses = new Float32Array(made.homes.length);
    let own: Stage | null = null;
    stop(); at.current = n; setStep(made.build.steps.length); paint();
    setBusy(0);
    try {
      const [{ openStage }, video] = await Promise.all([import("./stage"), import("../video")]);
      if (kind === "video" && !video.canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      const [w, h] = kind === "png" ? [2560, 1440] : [1920, 1080];
      own = openStage(c, true);
      const s = own;
      s.size(w, h); s.show(made.set, { floor: made.floor });
      if (kind === "png") {
        s.draw(48, () => ({ poses: made.homes, view: viewOf(plate, turn.current[0], turn.current[1], w / h) }));
        const blob = await new Promise<Blob>((ok, no) => c.toBlob((x) => (x ? ok(x) : no(new Error("The browser could not make the picture."))), "image/png"));
        await deliver(blob, `${file}.png`);
      } else {
        const out = await video.encode(c, CLIP.wait + CLIP.build + CLIP.turn, (t) => {
          const k = Math.min(1, Math.max(0, (t - CLIP.wait) / CLIP.build)), after = Math.max(0, t - CLIP.wait - CLIP.build) / CLIP.turn;
          falling(made.build, made.homes, k * n, poses);
          s.draw(10, () => ({ poses, view: viewOf(plate, TURN0 - 0.35 + 0.35 * k + 0.5 * after * after * (3 - 2 * after), LEAN0, w / h) }));
        }, setBusy, null, 30, 16_000_000);
        await deliver(out.blob, `${file}.${out.ext}`);
      }
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
    finally { own?.close(); setBusy(null); }
  }
  function guide() {
    if (!made) return;
    const pages = [...partsPages(made.build, paper, name), ...made.build.steps.map((_, i) => stepPage(made.build, i, paper))].map(pdfPage);
    saveBlob(new Blob([pdfFile(pages).slice()], { type: "application/pdf" }), `${file}-steps.pdf`);
  }
  const table = () => { if (made) saveBlob(new Blob([partsCsv(made.build)], { type: "text/csv" }), `${file}-parts.csv`); };
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "It opens this set with this logo." }); }
    catch { toast.error("The browser did not allow copying."); }
  }

  if (kit.broken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or make your own.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/bricks">Make your own</a></Button>
      </main>
    );
  }
  const empty = !!kit.logo && !made, locked = busy !== null, ready = !!made && staged === "yes", steps = made?.build.steps.length ?? 0, across = ((made?.build.plate ?? 0) * PITCH) / 25.4, asked = SIZE[wanted].plate;
  const wide = "h-12 rounded-full text-base";
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
      <section ref={host} aria-label="Brick set" className="relative h-[26rem] overflow-hidden select-none sm:h-[36rem] lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]" style={{ background: made?.floor ?? "#0B62E0" }}>
        <canvas ref={canvas} role="img" tabIndex={0} aria-label={made ? `The ${name} logo in ${whole(made.build.bricks.length)} toy bricks, at step ${step} of ${steps}. Turn it with the arrow keys.` : "Brick set"}
          className="absolute inset-0 size-full cursor-grab touch-pan-y outline-none focus-visible:ring-4 focus-visible:ring-white focus-visible:ring-inset active:cursor-grabbing"
          onPointerDown={(e) => { grab.current = [e.clientX, e.clientY]; e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={(e) => { const g = grab.current; if (g) { spin((e.clientX - g[0]) * 0.008, (e.clientY - g[1]) * 0.006); grab.current = [e.clientX, e.clientY]; } }}
          onPointerUp={() => { grab.current = null; }} onPointerCancel={() => { grab.current = null; }}
          onKeyDown={(e) => { const d = { ArrowLeft: [0.12, 0], ArrowRight: [-0.12, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[e.key]; if (d) { e.preventDefault(); spin(d[0], d[1]); } }} />
        {(staged === "no3d" || empty || !ready) && (
          <p className={`absolute inset-0 grid place-content-center p-8 text-center text-white ${empty ? "bg-neutral-950" : "bg-neutral-950/80"}`} role="status">
            {staged === "no3d" ? "This browser cannot show the bricks (it needs WebGL). The steps and the parts list still download." : empty ? "This logo has no shape big enough for bricks. Try another kit, or a logo with a see-through background." : <LuLoaderCircle className="size-7 motion-safe:animate-spin" aria-label="Sorting the bricks" />}
          </p>
        )}
        {ready && (
          <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-2 p-4">
            <span className="rounded-full bg-neutral-950 px-4 py-2 text-[13px] font-medium text-white tabular-nums">Step {step} of {steps}</span>
            <Button className="h-12 rounded-full bg-white px-6 text-base text-neutral-950 hover:bg-neutral-200 focus-visible:ring-neutral-950" disabled={running || locked} onClick={run}><LuPlay aria-hidden />{still ? "Next step" : "Build it"}</Button>
          </div>
        )}
      </section>

      <div className="space-y-6 px-5 py-8 lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Brick build</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Your logo as a set of toy bricks. Every brick is worked out, with the building steps and the parts to get, so you can put it on a real shelf.</p>
        </div>
        <LogoPicker of={kit} />
        <Pills<Size> label="Size" value={size} options={SIZES.map((s) => [s, SIZE[s].name] as const)} onChange={setSize} disabled={locked} />
        <div className="space-y-1">
          <label htmlFor="bricks-step" className="flex justify-between text-sm font-medium">Building step<span className="text-muted-foreground tabular-nums">{Math.min(step, steps)} of {steps}</span></label>
          <input id="bricks-step" type="range" min={0} max={steps || 1} value={step} disabled={!ready || locked} onChange={(e) => goTo(+e.target.value)} className="h-11 w-full accent-orange-500" />
        </div>

        {made && (
          <div className="space-y-4 border-t border-white/10 pt-6">
            <dl className="grid grid-cols-3 gap-3 text-sm">
              {[["Bricks", whole(made.build.bricks.length)], ["Kinds", String(made.parts.length)], ["Across", `${across.toFixed(1)} in`]].map(([k, v]) => (
                <div key={k}><dt className="text-muted-foreground">{k}</dt><dd className="mt-1 font-heading text-2xl font-extrabold tracking-[-0.03em] whitespace-nowrap tabular-nums">{v}</dd></div>
              ))}
            </dl>
            {(made.build.plate > asked || made.build.bricks.length < FEWEST) && (
              <p className="text-[13px] leading-relaxed">
                {made.build.plate > asked && `This logo covers little of a ${asked} x ${asked} plate, so it moved up to ${made.build.plate} x ${made.build.plate}. `}
                {made.build.bricks.length < FEWEST && `It is still a small set of ${made.build.bricks.length} bricks, so fine details are lost.`}
              </p>
            )}
            <ul className="space-y-3 text-[13px] leading-snug">
              {made.build.colors.map((c, i) => (
                <li key={i} className="flex items-center gap-2 tabular-nums">
                  <span aria-hidden className="flex h-6 w-11 shrink-0 overflow-hidden rounded-full ring-1 ring-white/25"><span className="flex-1" style={{ background: c.from }} /><span className="flex-1" style={{ background: c.hex }} /></span>
                  <span>{c.name} bricks stand in for your {colorName(c.from).replace("grey", "gray")} ({kit.upload || kit.linked ? "about " : ""}{c.from.toUpperCase()}). <span className="text-muted-foreground">{matchWords(c.off)}</span></span>
                </li>
              ))}
            </ul>
            <p className="text-[13px] leading-relaxed text-muted-foreground">Left is your color, right is the brick. The set needs one {made.build.plate} x {made.build.plate} base plate in {made.build.plateColor.name.toLowerCase()}.</p>
          </div>
        )}

        <div className="space-y-3 border-t border-white/10 pt-6">
          <Pills<PaperId> label="Paper" value={paper} options={[["letter", "US Letter"], ["a4", "A4"]]} onChange={setPaper} />
          <Button className={`${wide} w-full`} disabled={!made} onClick={guide}><LuFileText aria-hidden />Building steps (PDF)</Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className={wide} disabled={!made} onClick={table}><LuTable aria-hidden />Parts (CSV)</Button>
            <Button variant="secondary" className={wide} disabled={!ready || locked} onClick={() => void save("png")}><LuImage aria-hidden />Picture</Button>
            <Button variant="secondary" className={wide} disabled={!ready || locked} onClick={() => void save("video")}>{locked ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuDownload aria-hidden />}{locked ? `${Math.round(busy! * 100)}%` : "Video"}</Button>
            <Button variant="secondary" className={wide} disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy link"}</Button>
          </div>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The bricks have a stud every 8 mm, the common size. Color names differ from shop to shop, so compare before you order. Everything is made in this browser and nothing is uploaded; the link carries the logo inside it.</p>
        </div>
      </div>
    </main>
  );
}
