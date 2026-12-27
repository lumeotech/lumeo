"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuDownload, LuFocus, LuImage, LuLink, LuLoaderCircle, LuPlay } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { contrast, hexToRgb } from "@/lib/color";
import { stl, threeMf } from "@/lib/print";
import { HEIGHT, LINE, readShadowLink, sculpt, shadowLink } from "@/lib/shadow";
import { deliver } from "../ar/capture";
import { saveBlob, slug } from "../export";
import { LogoPicker, useKitLogo, type KitLogo } from "../kit-logo";
import type { Stage } from "./stage";

const WALL = "#EFE8DD", CLIP = 9, SECOND = "starter_signal";
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const ease = (t: number) => 1 - (1 - t) ** 4;
/** The show: two loose turns while the shadows make no sense, a slow stop where both become logos, and a rest on them. */
const angleAt = (t: number) => (t >= 1 ? 0 : (1 - ease(t)) * -Math.PI * 1.5);
const vivid = (c: string) => { const rgb = hexToRgb(c); return Math.max(...rgb) - Math.min(...rgb); };
/** The logo's own color on the wall: its most vivid one that stands out there, or plain ink. */
const inkOf = (l: KitLogo) => l.colors.filter((c) => contrast(c, WALL) >= 1.9).sort((a, b) => vivid(b) - vivid(a))[0] ?? "#1B1D24";
const deg = (a: number) => Math.round((Math.atan2(Math.sin(a), Math.cos(a)) * 180) / Math.PI);
const pct = (v: number) => `${v > 0.995 ? 100 : Math.floor(v * 100)}%`;

/** /shadow: two logos in one solid. The light from the front casts one, the light from the side the other. */
export default function Shadow() {
  const a = useKitLogo(() => readShadowLink(location.search, location.hash).a);
  // The second logo starts on another ready-made kit, so a first visit shows two different shadows.
  const b = useKitLogo(() => { const want = readShadowLink(location.search, location.hash).b; return want.kit || want.packed ? want : { kit: SECOND, packed: null }; });
  const [height, setHeight] = useState<number>(HEIGHT.start);
  const [angle, setAngle] = useState(0);
  const [staged, setStaged] = useState<"no" | "yes" | "no3d">("no");
  const [busy, setBusy] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), stage = useRef<Stage | null>(null), now = useRef(0), raf = useRef(0), greeted = useRef(false), grab = useRef<number | null>(null);

  useEffect(() => setHeight(readShadowLink(location.search, location.hash).height), []);
  // Another link pasted into this tab may change only the part after the #, which does not load the page by itself.
  useEffect(() => { const again = () => location.reload(); addEventListener("hashchange", again); return () => removeEventListener("hashchange", again); }, []);
  const markA = a.logo?.mark ?? null, markB = b.logo?.mark ?? null;
  const made = useMemo(() => (markA && markB ? sculpt(markA, markB, height) : null), [markA, markB, height]);
  const inkA = a.logo && inkOf(a.logo), inkB = b.logo && inkOf(b.logo);

  const go = (v: number) => { now.current = v; stage.current?.turn(v); setAngle(v); };
  /** Runs `at` over `seconds`, until someone takes over. */
  function run(seconds: number, at: (t: number) => number) {
    cancelAnimationFrame(raf.current);
    const start = performance.now(), tick = () => { const t = Math.min(1, (performance.now() - start) / 1000 / seconds); go(at(t)); if (t < 1) raf.current = requestAnimationFrame(tick); };
    tick();
  }
  const lineUp = () => { const from = Math.atan2(Math.sin(now.current), Math.cos(now.current)); if (calm()) { cancelAnimationFrame(raf.current); go(0); } else run(0.9, (t) => from * (1 - ease(t))); };

  useEffect(() => {
    let gone = false, watch: ResizeObserver | null = null;
    void import("./stage").then(({ openStage }) => {
      const h = host.current;
      if (gone || !canvas.current || !h) return;
      try { stage.current = openStage(canvas.current); } catch { return setStaged("no3d"); }
      const fit = () => { if (h.clientWidth && h.clientHeight) { stage.current?.size(h.clientWidth, h.clientHeight, Math.min(2, devicePixelRatio || 1)); stage.current?.turn(now.current); } };
      watch = new ResizeObserver(fit);
      watch.observe(h);
      fit();
      setStaged("yes");
    }, () => setStaged("no3d"));
    return () => { gone = true; cancelAnimationFrame(raf.current); watch?.disconnect(); stage.current?.close(); stage.current = null; };
  }, []);
  useEffect(() => {
    if (staged !== "yes" || !made || !inkA || !inkB) return;
    stage.current?.show(made, { a: inkA, b: inkB });
    if (greeted.current || calm()) go(now.current); else run(4.2, angleAt);
    greeted.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staged, made, inkA, inkB]);

  const nameA = a.source?.name ?? "Logo", nameB = b.source?.name ?? "Logo", file = `${slug(nameA)}-${slug(nameB)}-shadow`;
  const shareA = a.share(), shareB = b.share(), link = shareA && shareB && typeof location !== "undefined" ? shadowLink(location.origin, shareA, shareB, height) : "";
  async function save(kind: "video" | "png") {
    if (!made || !inkA || !inkB || busy !== null) return;
    const c = document.createElement("canvas");
    let own: Stage | null = null;
    setBusy(0);
    try {
      const [{ openStage }, video] = await Promise.all([import("./stage"), import("../video")]);
      if (kind === "video" && !video.canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      c.width = 1920; c.height = 1080;
      own = openStage(c);
      own.size(1920, 1080);
      own.show(made, { a: inkA, b: inkB });
      const s = own;
      if (kind === "png") {
        s.turn(now.current);
        const blob = await new Promise<Blob>((ok, no) => c.toBlob((x) => (x ? ok(x) : no(new Error("The browser could not make the picture."))), "image/png"));
        await deliver(blob, `${file}.png`);
      } else {
        const out = await video.encode(c, CLIP, (t) => s.turn(angleAt(t / (CLIP * 0.72))), setBusy, null, 60, 12_000_000);
        await deliver(out.blob, `${file}.${out.ext}`);
      }
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
    finally { own?.close(); setBusy(null); }
  }
  const print = (kind: "stl" | "3mf") => {
    if (!made) return;
    const data = kind === "stl" ? stl(made.model) : threeMf(made.model, `${nameA} and ${nameB}`, null);
    saveBlob(new Blob([data.slice()], { type: kind === "stl" ? "model/stl" : "model/3mf" }), `${file}.${kind}`);
  };
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "It opens this object with both logos." }); }
    catch { toast.error("The browser did not allow copying."); }
  }

  if (a.broken || b.broken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or make your own.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/shadow">Make your own</a></Button>
      </main>
    );
  }
  const empty = (a.logo && !markA) || (b.logo && !markB), turned = deg(angle), locked = busy !== null, stop = () => cancelAnimationFrame(raf.current);
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
      <section ref={host} aria-label="Preview" className="relative h-[24rem] touch-pan-y overflow-hidden bg-[#d9d0c3] select-none sm:h-[36rem] lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]"
        onPointerDown={(e) => { if ((e.target as HTMLElement).closest("button")) return; stop(); grab.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (grab.current === null) return; go(now.current + (e.clientX - grab.current) * 0.009); grab.current = e.clientX; }}
        onPointerUp={() => { grab.current = null; }} onPointerCancel={() => { grab.current = null; }}>
        <canvas ref={canvas} className="absolute inset-0 size-full cursor-grab active:cursor-grabbing" role="img" aria-label={made ? `One object that casts two shadows: the ${nameA} logo on the right wall and the ${nameB} logo on the left wall.` : "3D preview"} />
        {(staged === "no3d" || empty || !made) && (
          <p className="absolute inset-0 grid place-content-center p-8 text-center text-neutral-900" role="status">
            {staged === "no3d" ? "This browser cannot show the 3D preview (it needs WebGL). The files for the printer still download." : empty ? "One of these logos has no clear shape. Pick another kit, or upload a logo with a see-through background." : <LuLoaderCircle className="size-7 motion-safe:animate-spin" aria-label="Building the object" />}
          </p>
        )}
        {made && staged === "yes" && (
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 p-4">
            <span className="rounded-full bg-neutral-900 px-4 py-2 text-[13px] font-medium text-white">{turned ? `Turned ${Math.abs(turned)}°` : "Drag to turn it"}</span>
            {turned ? <Button className="h-11 rounded-full bg-neutral-900 text-white hover:bg-neutral-800" onClick={lineUp}><LuFocus aria-hidden />Line it up</Button>
              : <Button className="h-11 rounded-full bg-neutral-900 text-white hover:bg-neutral-800" onClick={() => run(4.2, angleAt)}><LuPlay aria-hidden />Play</Button>}
          </div>
        )}
      </section>

      <div className="space-y-6 px-5 py-8 lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">One object,<br />two shadows</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Light it from the front and the shadow is one logo. Light it from the side and it is another. Turn it a little and both fall apart.</p>
        </div>
        <LogoPicker of={a} label="Shadow on the right wall" />
        <LogoPicker of={b} label="Shadow on the left wall" />

        {made && (
          <div className="space-y-3 border-t border-white/10 pt-6">
            <dl className="grid grid-cols-2 gap-3 text-sm" aria-live="polite">
              {([[nameA, made.match.a, inkA], [nameB, made.match.b, inkB]] as const).map(([name, v, ink], i) => (
                <div key={i}>
                  <dt className="flex min-w-0 items-center gap-2 text-muted-foreground"><span aria-hidden className="size-3 shrink-0 rounded-full ring-1 ring-white/25" style={{ background: ink ?? undefined }} /><span className="truncate">{name}</span></dt>
                  <dd className="mt-1 font-heading text-3xl font-extrabold tracking-[-0.03em] tabular-nums">{pct(v)}</dd>
                </div>
              ))}
            </dl>
            <p className="text-[13px] leading-relaxed text-muted-foreground">
              How closely each shadow follows its logo.{made.posts ? ` ${made.posts === 1 ? "One thin post holds a part" : `${made.posts} thin posts hold the parts`} that would float, and ${made.posts === 1 ? "it shows" : "they show"} in the shadows.` : " Nothing floats, so it needs no posts."}{made.bolder ? ` Lines under ${LINE} mm are drawn bolder so they can print.` : ""}
            </p>
          </div>
        )}

        <div className="space-y-1 border-t border-white/10 pt-6">
          <div className="flex items-baseline justify-between text-sm"><label htmlFor="shadow-turn" className="font-medium">Turn</label><span className="text-muted-foreground tabular-nums">{turned}°</span></div>
          <input id="shadow-turn" type="range" min={-180} max={180} value={turned} onChange={(e) => { stop(); go((+e.target.value * Math.PI) / 180); }} className="h-11 w-full accent-orange-500" />
          <div className="flex items-baseline justify-between text-sm"><label htmlFor="shadow-height" className="font-medium">Logo height</label><span className="text-muted-foreground tabular-nums">{height} mm</span></div>
          <input id="shadow-height" type="range" min={HEIGHT.min} max={HEIGHT.max} step={5} value={height} onChange={(e) => setHeight(+e.target.value)} className="h-11 w-full accent-orange-500" />
        </div>

        <div className="space-y-3 border-t border-white/10 pt-6">
          <div className="grid grid-cols-2 gap-2">
            <Button className="h-12 rounded-full text-base" disabled={!made || locked || staged !== "yes"} onClick={() => void save("video")}>{locked ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuDownload aria-hidden />}{locked ? `${Math.round(busy! * 100)}%` : "Video"}</Button>
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!made || locked || staged !== "yes"} onClick={() => void save("png")}><LuImage aria-hidden />Picture</Button>
          </div>
          <Button variant="secondary" className="h-12 w-full rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the link"}</Button>
          <p className="text-[13px] leading-relaxed text-muted-foreground">Both are 1920 × 1080. Everything is made in this browser and nothing is uploaded. The link carries the logos inside it.</p>
        </div>

        <div className="space-y-3 border-t border-white/10 pt-6">
          <p className="text-sm font-medium">For a 3D printer</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!made} onClick={() => print("3mf")}><LuDownload aria-hidden />3MF</Button>
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!made} onClick={() => print("stl")}><LuDownload aria-hidden />STL</Button>
          </div>
          {made && <p className="text-[13px] leading-relaxed text-muted-foreground tabular-nums">{made.size.map((v) => Math.round(v)).join(" × ")} mm, {made.model.triangles.toLocaleString("en-US")} triangles. Turn supports on in your slicer: parts of it hang over empty space.</p>}
        </div>
      </div>
    </main>
  );
}
