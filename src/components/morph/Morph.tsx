"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { LuArrowLeftRight, LuCheck, LuFilm, LuImagePlay, LuLink, LuLoaderCircle, LuPause, LuPlay, LuShieldAlert } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { Side } from "@/lib/collab";
import { gifSize } from "@/lib/design/gif";
import { activeKitId, kitChoices, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { fitLogo, packLogo, type Pixels } from "@/lib/game/link";
import type { FontKey } from "@/lib/kit";
import { decodeMorph, encodeMorph, FORMATS, pairUp, progress, SECONDS, STYLES, type FormatId, type Loop, type StyleId } from "@/lib/morph";
import { cn } from "@/lib/utils";
import { encodeGif } from "../design/gif-render";
import { saveBlob, slug } from "../export";
import { KitSwitcher } from "../KitSwitcher";
import { logoPixels, openLogo } from "../play/piece";
import { FONT_VAR } from "../render";
import { canMakeVideo, encode } from "../video";
import { drawMorph, outlinesOf, type Art } from "./draw";

/** Where a side comes from: a kit in this browser, a logo file, or a morph link someone sent. */
type Source =
  | { kind: "kit"; id: string }
  | { kind: "upload"; src: string; name: string; colors: [string, string] }
  | { kind: "link"; side: Side; logo: Pixels };
type Loaded = { side: Side; loops: Loop[]; bytes: Uint8Array; font: FontKey };
type State = { for: Source; ok: Loaded } | { for: Source; error: string } | null;

const stored = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const nameOf = (c: KitChoice) => (c.id === "kit_sample" ? "Lumeo" : c.name);
const family = (f: FontKey) => getComputedStyle(document.documentElement).getPropertyValue(FONT_VAR[f]).trim() || "sans-serif";
const MAX_UPLOAD = 2_000_000, GIF_FPS = 15, GIF_WIDTH = 800;

async function load(s: Source, kits: KitChoice[]): Promise<Loaded> {
  if (s.kind === "link") return { side: s.side, loops: outlinesOf(await openLogo(s.logo)), bytes: packLogo(s.logo, 16), font: "display" };
  let side: Side, src: string, font: FontKey = "display";
  if (s.kind === "kit") {
    const kit = kits.find((k) => k.id === s.id) ?? kits[0];
    side = { name: nameOf(kit), colors: kit.kit.colors.map((c) => c.value.toUpperCase()), hub: null }; src = kit.kit.logo.src; font = kit.kit.type.display;
  } else {
    side = { name: s.name.trim() || "New logo", colors: s.colors.map((c) => c.toUpperCase()), hub: null }; src = s.src;
  }
  const l = await openLogo(src);
  return { side, loops: outlinesOf(l), bytes: fitLogo((n) => logoPixels(l, n)).bytes, font };
}

/** Loads a side whenever its source changes; a slower answer for an older source is dropped. */
function useSide(source: Source, kits: KitChoice[]): State {
  const [state, setState] = useState<State>(null);
  useEffect(() => {
    if (source.kind === "upload" && !source.src) { setState(null); return; }
    let gone = false;
    load(source, kits).then((ok) => !gone && setState({ for: source, ok }), (e: Error) => !gone && setState({ for: source, error: e.message || "This logo could not be read." }));
    return () => { gone = true; };
  }, [source, kits]);
  return state?.for === source ? state : null;
}

/** Only ever rendered in the browser (MorphLoader loads it without SSR), so the kits and the link are read on the first render. */
export default function Morph() {
  const [kits] = useState(() => kitChoices(stored(STUDIO_STORE_KEY)));
  const [opened] = useState(() => (location.hash.length > 1 ? decodeMorph(location.hash) ?? ("broken" as const) : null));
  const fromLink = opened && opened !== "broken" ? opened : null;
  const [srcA, setA] = useState<Source>(() => fromLink ? { kind: "link", side: fromLink.morph.a, logo: fromLink.logos.a } : { kind: "kit", id: kits.find((k) => k.id === activeKitId(stored(STUDIO_STORE_KEY)))?.id ?? kits[0].id });
  // A ready-made kit stands in as the other logo, so the page morphs something before anything is picked.
  const [srcB, setB] = useState<Source>(() => fromLink ? { kind: "link", side: fromLink.morph.b, logo: fromLink.logos.b } : { kind: "kit", id: kits.find((k) => !k.own && k.id !== (srcA as { id?: string }).id)?.id ?? kits[0].id });
  const [style, setStyle] = useState<StyleId>(fromLink?.morph.style ?? "chrome");
  const [seconds, setSeconds] = useState<number>(fromLink?.morph.seconds ?? SECONDS.start);
  const [showNames, setShowNames] = useState(fromLink?.morph.names ?? true);
  const [format, setFormat] = useState<FormatId>("16x9");
  const [busy, setBusy] = useState<string | null>(null), [done, setDone] = useState(0), [copied, setCopied] = useState(false);
  const a = useSide(srcA, kits), b = useSide(srcB, kits);
  const A = a && "ok" in a ? a.ok : null, B = b && "ok" in b ? b.ok : null;
  const fmt = FORMATS.find((f) => f.id === format)!;

  const pairs = useMemo(() => (A && B ? pairUp(A.loops, B.loops) : null), [A, B]);
  const art = useMemo<Art | null>(() => (A && B && pairs ? { pairs, a: { name: A.side.name, colors: A.side.colors, font: family(A.font) }, b: { name: B.side.name, colors: B.side.colors, font: family(B.font) }, style, names: showNames } : null), [A, B, pairs, style, showNames]);
  const link = A && B ? `${location.origin}/morph#${encodeMorph({ a: A.side, b: B.side, style, seconds, names: showNames }, { a: A.bytes, b: B.bytes })}` : "";
  const name = A && B ? `${slug(A.side.name)}-to-${slug(B.side.name)}` : "morph";
  useEffect(() => setCopied(false), [link]);
  // A morph link pasted into an open /morph tab only changes the #: start over from it.
  useEffect(() => { const again = () => location.reload(); addEventListener("hashchange", again); return () => removeEventListener("hashchange", again); }, []);

  // ---- the preview: it plays A to B and back; the slider holds it at one point ----
  const view = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(() => !matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [at, setAt] = useState(0);
  useEffect(() => {
    const c = view.current;
    if (!c || !art) return;
    const ctx = c.getContext("2d")!;
    let raf = 0, gone = false;
    if (!playing) { drawMorph(ctx, c.width, c.height, art, at, 0); }
    else {
      const start = performance.now(), loop = seconds * 2;
      const tick = (now: number) => {
        const t = ((now - start) / 1000) % loop, p = progress(t, loop, true);
        drawMorph(ctx, c.width, c.height, art, p, t);
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }
    // The kits' fonts may still be on their way; draw again once they are in.
    void Promise.all([document.fonts.load(`800 40px ${art.a.font}`, art.a.name), document.fonts.load(`800 40px ${art.b.font}`, art.b.name)]).catch(() => null).then(() => !gone && !playing && drawMorph(ctx, c.width, c.height, art, at, 0));
    return () => { gone = true; cancelAnimationFrame(raf); };
  }, [art, format, playing, at, seconds]);

  // ---- exports ----
  async function run(what: string, job: () => Promise<void>) {
    if (busy || !art) return;
    setBusy(what);
    try { await job(); } catch (e) { toast.error((e as Error).message || "That did not work. Try again."); } finally { setBusy(null); setDone(0); }
  }
  const saveVideo = () => run("video", async () => {
    if (!canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
    const c = document.createElement("canvas");
    c.width = fmt.w; c.height = fmt.h;
    const ctx = c.getContext("2d", { alpha: false })!, s = art!;
    const v = await encode(c, seconds, (t) => drawMorph(ctx, fmt.w, fmt.h, s, progress(t, seconds), t), setDone);
    saveBlob(v.blob, `${name}-${fmt.id}.${v.ext}`);
  });
  const saveGif = () => run("gif", async () => {
    const size = gifSize(fmt.w, fmt.h, GIF_WIDTH), loop = seconds * 2, s = art!;
    const blob = await encodeGif({ ...size, frames: Math.round(loop * GIF_FPS), fps: GIF_FPS, paint: (ctx, i) => { const t = i / GIF_FPS; drawMorph(ctx, size.width, size.height, s, progress(t, loop, true), t); } }, setDone);
    saveBlob(blob, `${name}-${size.width}x${size.height}.gif`);
  });
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); toast.success("Link copied", { description: "It opens this same morph, ready to export." }); }
    catch { toast.error("The browser did not allow copying", { description: "Open the link and copy the address from there." }); }
  }
  const swap = () => { setA(srcB); setB(srcA); };

  const problem = a && "error" in a ? `First logo: ${a.error}` : b && "error" in b ? `Second logo: ${b.error}` : [srcA, srcB].some((s) => s.kind === "upload" && !s.src) ? "Add a logo file to see the morph." : "Tracing both logos…";

  return (
    <div className="space-y-10">
      {opened === "broken" && <p role="alert" className="rounded-xl bg-amber-400/10 px-4 py-3 text-sm text-amber-200 ring-1 ring-amber-400/30">This morph link is not complete. Part of it was probably cut off when it was copied. Ask for the link again, or start your own below.</p>}
      {fromLink && <p className="flex gap-2.5 rounded-xl bg-white/[0.04] px-4 py-3 text-sm text-muted-foreground ring-1 ring-white/10"><LuShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0" />You opened a morph link. Lumeo has not checked who made it: both logos are pictures the sender put in the link.</p>}

      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-4">
          <div className="relative mx-auto overflow-hidden rounded-2xl bg-white/[0.04] ring-1 ring-white/10" style={{ aspectRatio: `${fmt.w} / ${fmt.h}`, width: `min(100%, calc(66svh * ${fmt.w / fmt.h}))` }}>
            <canvas key={format} ref={view} width={fmt.w} height={fmt.h} role="img" aria-label={A && B ? `${A.side.name} logo turning into the ${B.side.name} logo` : "Preview"} className={cn("block h-full w-full transition-opacity", !art && "opacity-0")} />
            {!art && <div role="status" className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-muted-foreground">{problem}</div>}
          </div>
          <div className="flex items-center gap-3">
            <Button variant="secondary" size="icon" className="size-11 shrink-0 rounded-full" disabled={!art} onClick={() => setPlaying((v) => !v)} aria-label={playing ? "Pause" : "Play"}>{playing ? <LuPause aria-hidden /> : <LuPlay aria-hidden />}</Button>
            <label className="flex min-w-0 flex-1 items-center gap-3 text-sm text-muted-foreground">
              <span className="w-14 shrink-0 truncate text-right">{A?.side.name ?? "A"}</span>
              <input type="range" min={0} max={1} step={0.01} value={at} disabled={!art} aria-label="How far the morph is"
                onChange={(e) => { setPlaying(false); setAt(Number(e.target.value)); }} className="h-11 min-w-0 flex-1 cursor-pointer accent-orange-400" />
              <span className="w-14 shrink-0 truncate">{B?.side.name ?? "B"}</span>
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Segments label="Size" value={format} onChange={setFormat} items={FORMATS.map((f) => ({ id: f.id, name: f.name }))} />
            <Segments label="Style" value={style} onChange={setStyle} items={STYLES.map((s) => ({ id: s.id, name: s.name }))} />
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button className="h-12 rounded-full text-base" disabled={!art || !!busy} onClick={saveVideo}>{busy === "video" ? <LuLoaderCircle aria-hidden className="animate-spin" /> : <LuFilm aria-hidden />}{busy === "video" ? `Video ${Math.round(done * 100)}%` : `${seconds} s video, ${fmt.w} × ${fmt.h}`}</Button>
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!art || !!busy} onClick={saveGif}>{busy === "gif" ? <LuLoaderCircle aria-hidden className="animate-spin" /> : <LuImagePlay aria-hidden />}{busy === "gif" ? `GIF ${Math.round(done * 100)}%` : "Looping GIF, there and back"}</Button>
          </div>
          <p aria-live="polite" className="sr-only">{busy ? `Making the ${busy === "gif" ? "GIF" : "video"}` : ""}</p>
        </div>

        <div className="space-y-7">
          <SidePanel title="From" source={srcA} set={setA} state={a} kits={kits} />
          <div className="flex justify-center"><Button variant="ghost" className="h-11 rounded-full px-4" onClick={swap}><LuArrowLeftRight aria-hidden />Swap the two</Button></div>
          <SidePanel title="To" source={srcB} set={setB} state={b} kits={kits} />
          <label className="block space-y-2">
            <span className="flex justify-between text-sm font-medium"><span>Length</span><span className="text-muted-foreground">{seconds} s</span></span>
            <input type="range" min={SECONDS.least} max={SECONDS.most} step={0.5} value={seconds} onChange={(e) => setSeconds(Number(e.target.value))} className="h-11 w-full cursor-pointer accent-orange-400" />
          </label>
          <label className="flex h-11 cursor-pointer items-center gap-3 text-sm">
            <input type="checkbox" checked={showNames} onChange={(e) => setShowNames(e.target.checked)} className="size-5 accent-orange-400" />
            Show the names under the logo
          </label>
          <div className="space-y-2">
            <Button className="h-12 w-full rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the link"}</Button>
            <p className="text-[13px] leading-relaxed text-muted-foreground">The link opens this same morph with both kits&apos; colors, the style and the length, so a partner team can export it too. Nothing is uploaded: each logo travels inside the link as a small picture, up to 160 pixels wide, and is traced again when the link opens.</p>
          </div>
        </div>
      </div>

      <section aria-labelledby="how" className="max-w-3xl space-y-3">
        <h2 id="how" className="font-heading text-2xl font-extrabold tracking-tight">How the shapes line up</h2>
        <p className="text-muted-foreground">Both logos are traced into outlines in this browser. Each outline gets the same number of points, spaced evenly, and the points of the second logo are turned round until every point has the shortest way to go. Holes turn into holes and outer shapes into outer shapes; a shape with no partner grows from its own middle or shrinks into it. The color goes from one kit to the other at the same pace.</p>
      </section>
    </div>
  );
}

function Segments<T extends string>({ label, value, onChange, items }: { label: string; value: T | null; onChange: (v: T) => void; items: { id: T; name: string }[] }) {
  return (
    <fieldset className="flex rounded-xl bg-white/[0.05] p-1">
      <legend className="sr-only">{label}</legend>
      {items.map((it) => (
        <label key={it.id} className={cn("grid h-11 cursor-pointer place-items-center rounded-lg px-3 text-sm whitespace-nowrap transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-orange-400", value === it.id ? "bg-foreground font-medium text-background" : "text-muted-foreground hover:text-foreground")}>
          <input type="radio" name={label} className="sr-only" checked={value === it.id} onChange={() => onChange(it.id)} />{it.name}
        </label>
      ))}
    </fieldset>
  );
}

const KINDS = [{ id: "kit", name: "Kit" }, { id: "upload", name: "Logo file" }] as const;

function SidePanel({ title, source, set, state, kits }: { title: string; source: Source; set: (s: Source) => void; state: State; kits: KitChoice[] }) {
  const [upload, setUpload] = useState<Extract<Source, { kind: "upload" }>>(source.kind === "upload" ? source : { kind: "upload", src: "", name: "", colors: ["#0B0B0F", "#F5F5F5"] });
  const [problem, setProblem] = useState<string | null>(null);
  const id = `side-${title.toLowerCase()}`;
  const pick = (k: (typeof KINDS)[number]["id"]) => { if (k === source.kind) return; setProblem(null); set(k === "kit" ? { kind: "kit", id: kits[0].id } : upload); };
  const changeUpload = (u: typeof upload) => { setUpload(u); set(u); };
  const file = (f: File | undefined) => {
    if (!f) return;
    if (!/^image\/(png|svg\+xml|jpeg|webp)$/.test(f.type)) { setProblem("Use an SVG, PNG, JPG or WebP file."); return; }
    if (f.size > MAX_UPLOAD) { setProblem("That file is over 2 MB. A logo file is usually much smaller."); return; }
    setProblem(null);
    const r = new FileReader();
    r.onload = () => changeUpload({ ...upload, src: String(r.result), name: upload.name || f.name.replace(/\.[^.]+$/, "").slice(0, 32) });
    r.readAsDataURL(f);
  };

  return (
    <section aria-labelledby={id} className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id={id} className="text-sm font-medium">{title}</h2>
        {source.kind === "link" && <span className="text-xs text-muted-foreground">From the link</span>}
      </div>
      <Segments label={`${title}: where from`} value={source.kind === "link" ? null : source.kind} onChange={pick} items={[...KINDS]} />
      {source.kind === "kit" && (
        <KitSwitcher className="h-11 w-full px-3 text-sm" align="end" activeId={source.id} onPick={(k) => set({ kind: "kit", id: k })}
          items={kits.map((c) => ({ id: c.id, name: c.name, kit: c.kit, group: c.own ? "Your kits" : "Ready-made" }))}
          footer={<Link href="/studio" className="inline-flex h-7 items-center rounded-md px-2 text-[11px] text-muted-foreground hover:text-foreground">Edit kits in Studio</Link>} />
      )}
      {source.kind === "upload" && (
        <div className="space-y-3">
          <label className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-white/[0.05] px-3 text-sm ring-1 ring-white/10 transition hover:bg-white/[0.08] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-orange-400">
            <input type="file" accept="image/svg+xml,image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => file(e.target.files?.[0])} />
            {upload.src ? <><img src={upload.src} alt="" className="h-6 max-w-16 object-contain" />Change the logo</> : "Add a logo file (SVG or PNG)"}
          </label>
          <label className="block"><span className="sr-only">Name</span>
            <input value={upload.name} maxLength={32} onChange={(e) => changeUpload({ ...upload, name: e.target.value })} placeholder="Name" className="h-11 w-full rounded-lg bg-white/[0.05] px-3.5 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-orange-400" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            {(["Background", "Logo color"] as const).map((n, i) => (
              <label key={n} className="flex h-11 items-center gap-2.5 rounded-lg bg-white/[0.05] px-2 text-sm">
                <input type="color" value={upload.colors[i]} onChange={(e) => { const c = [...upload.colors] as [string, string]; c[i] = e.target.value; changeUpload({ ...upload, colors: c }); }} className="size-8 cursor-pointer rounded-md border-0 bg-transparent p-0" />
                {n}
              </label>
            ))}
          </div>
        </div>
      )}
      {source.kind === "link" && <p className="text-sm text-muted-foreground">{source.side.name}, with the logo the sender put in the link. If it is yours, pick your kit or logo file for a sharper outline.</p>}
      {(problem || (state && "error" in state)) && <p role="alert" className="text-sm text-amber-300">{problem ?? (state as { error: string }).error}</p>}
    </section>
  );
}
