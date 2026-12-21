"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { LuDownload, LuLoaderCircle, LuSparkles } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { activeKitId, kitChoices, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { picture } from "@/lib/picture";
import { CHARACTERS, fontName } from "@/lib/type/name";
import { readLogo, startFrom, type Start } from "@/lib/type/logo-read";
import { another, cleanSpec, RANGE, STYLES, type Detail, type StyleId, type TypeSpec } from "@/lib/type/spec";
import { cn } from "@/lib/utils";
import { saveBlob } from "../export";
import { KitSwitcher } from "../KitSwitcher";
import { openLetters, type Letters } from "./letters";

const ROWS = ["ABCDEFGHIJKLMNOPQRSTUVWXYZ", "abcdefghijklmnopqrstuvwxyz", "0123456789", "$€£¥%&@#!?.,:;“”‘’()[]{}/*+=<>-–—"];
const DETAILS: { id: Detail; name: string }[] = [{ id: "none", name: "Plain" }, { id: "trap", name: "Traps" }, { id: "slice", name: "Slit" }, { id: "notch", name: "Notch" }, { id: "blade", name: "Slant" }];
const SLIDERS: { key: "weight" | "width" | "contrast" | "square" | "soft"; name: string; ends: [string, string]; step: number }[] = [
  { key: "weight", name: "Weight", ends: ["light", "heavy"], step: 1 }, { key: "width", name: "Width", ends: ["narrow", "wide"], step: 0.01 },
  { key: "contrast", name: "Thick and thin", ends: ["even", "strong"], step: 0.01 }, { key: "square", name: "Shoulders", ends: ["round", "square"], step: 0.01 }, { key: "soft", name: "Stroke ends", ends: ["sharp", "round"], step: 0.01 },
];
/** What a person settled on for a kit: a style, which drawing of it, and the settings as they stand. */
type Take = { style: StyleId; n: number; spec: TypeSpec };
const KEY = "lumeo.type.v1";
const stored = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const takes = (): Record<string, Take> => { try { return JSON.parse(stored(KEY) ?? "{}") ?? {}; } catch { return {}; } };
function savedTake(id: string): Take | null {
  const t = takes()[id], style = STYLES.find((s) => s.id === t?.style)?.id;
  return style ? { style, n: Number.isInteger(t.n) ? t.n : 0, spec: cleanSpec(t.spec) } : null;
}
const nameOf = (c: KitChoice) => (c.id === "kit_sample" ? "Lumeo" : c.name);

async function look(src: string): Promise<Start> {
  const img = await picture(src), k = 480 / Math.max(img.naturalWidth || 1, img.naturalHeight || 1), c = document.createElement("canvas"), ctx = c.getContext("2d", { willReadFrequently: true })!;
  c.width = Math.max(1, Math.round((img.naturalWidth || 1) * k)); c.height = Math.max(1, Math.round((img.naturalHeight || 1) * k));
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return startFrom(readLogo(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height));
}

/** The font maker: asks a worker for one file at a time, in order. */
function openPress() {
  const worker = new Worker(new URL("./font.worker.ts", import.meta.url), { type: "module" }), waiting: { ok: (f: Uint8Array<ArrayBuffer>) => void; no: (e: Error) => void }[] = [];
  worker.onmessage = ({ data }: MessageEvent<Uint8Array<ArrayBuffer>>) => waiting.shift()?.ok(data);
  worker.onerror = () => waiting.shift()?.no(new Error("The font could not be drawn in this browser. Reload the page to try again."));
  return { make: (spec: TypeSpec, name: string) => new Promise<Uint8Array<ArrayBuffer>>((ok, no) => { waiting.push({ ok, no }); worker.postMessage({ spec, name }); }), close: () => worker.terminate() };
}

/** Only ever rendered in the browser (TypeLoader loads it without SSR), so the kits are read on the first render. */
export default function BrandType() {
  const [choices] = useState<KitChoice[]>(() => kitChoices(stored(STUDIO_STORE_KEY))), [kitId, setKitId] = useState(() => activeKitId(stored(STUDIO_STORE_KEY)));
  const choice = choices.find((c) => c.id === kitId) ?? choices[0], kit = choice.kit;
  const [starts, setStarts] = useState<Record<string, Start>>({}), start = starts[choice.id];
  const [picked, setPicked] = useState<Record<string, Take>>({}), take = start ? (picked[choice.id] ?? savedTake(choice.id) ?? { style: start.style, n: 0, spec: start.spec }) : null;
  const [typed, setTyped] = useState<string | null>(null), words = typed?.trim() ? typed : nameOf(choice);
  const [named, setNamed] = useState<Record<string, string>>({}), name = named[choice.id] ?? fontName(`${nameOf(choice)} Display`);
  const [face, setFace] = useState<string | null>(null), [tiles, setTiles] = useState<Partial<Record<StyleId, string>>>({}), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const view = useRef<HTMLCanvasElement>(null), press = useRef<ReturnType<typeof openPress> | null>(null), letters = useRef<Letters | null>(null), lamp = useRef({ x: 0, y: 0, held: 0 }), count = useRef(0);

  const load = useCallback(async (file: Uint8Array<ArrayBuffer>) => {
    const family = `lumeo-type-${++count.current}`, f = new FontFace(family, file.buffer);
    document.fonts.add(await f.load());
    return { family, drop: () => { document.fonts.delete(f); } };
  }, []);
  useEffect(() => { const p = (press.current = openPress()); return () => { p.close(); press.current = null; }; }, []);
  useEffect(() => {
    let gone = false;
    const keep = (s: Start) => !gone && setStarts((o) => ({ ...o, [choice.id]: s }));
    look(kit.logo.src).then(keep, () => keep(startFrom(null)));
    return () => { gone = true; };
  }, [choice.id, kit.logo.src]);

  // The font in use. While one is being drawn only the newest wish waits, so dragging a slider never piles up work.
  const wish = useRef<TypeSpec | null>(null), drawing = useRef(false), shown = useRef<(() => void) | null>(null), key = take && JSON.stringify(take.spec);
  useEffect(() => {
    if (!key) return;
    wish.current = JSON.parse(key) as TypeSpec;
    if (drawing.current) return;
    drawing.current = true;
    void (async () => {
      try {
        while (wish.current && press.current) {
          const spec = wish.current;
          wish.current = null;
          const next = await load(await press.current.make(spec, "Preview")), old = shown.current;
          shown.current = next.drop; setFace(next.family); setError(null);
          if (old) setTimeout(old, 400);
        }
      } catch (e) { setError((e as Error).message); } finally { drawing.current = false; }
    })();
  }, [key, load]);

  // The five styles on their own buttons, the logo's one as the logo asks for it.
  const ready = !!face;
  useEffect(() => {
    if (!start || !ready) return;
    let gone = false;
    const drops: (() => void)[] = [];
    void (async () => {
      for (const s of STYLES) {
        if (gone || !press.current) return;
        const f = await load(await press.current.make(s.id === start.style ? start.spec : s.spec, "Preview")).catch(() => null);
        if (!f) return;
        drops.push(f.drop);
        if (!gone) setTiles((t) => ({ ...t, [s.id]: f.family }));
      }
    })();
    return () => { gone = true; drops.forEach((d) => d()); };
  }, [start, ready, load]);

  // ---- the post ----
  const paint = useCallback(() => {
    const c = view.current, l = letters.current;
    if (!c || !l || !face) return;
    const k = Math.min(devicePixelRatio || 1, 2000 / Math.max(1, c.clientWidth)), w = Math.round(c.clientWidth * k), h = Math.round(c.clientHeight * k);
    if (!w || !h) return;
    l.set(words, face, w, h);
    l.draw(lamp.current.x, lamp.current.y);
  }, [words, face]);
  const latest = useRef(paint);
  useEffect(() => { latest.current = paint; paint(); }, [paint]);
  useEffect(() => {
    const c = view.current!, l = (letters.current = openLetters(c, kit)), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0, seen = true;
    latest.current();
    const size = new ResizeObserver(() => latest.current()), eye = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !frame && !still) frame = requestAnimationFrame(tick); });
    // The lamp drifts by itself and leans to the pointer when there is one.
    const tick = (now: number) => {
      frame = 0;
      if (!seen) return;
      const t = lamp.current, free = now - t.held > 1600;
      if (free) { t.x += (Math.sin(now / 2600) * 0.9 - t.x) * 0.03; t.y += (Math.cos(now / 3400) * 0.7 - t.y) * 0.03; }
      l.draw(t.x, t.y);
      frame = requestAnimationFrame(tick);
    };
    size.observe(c); eye.observe(c);
    return () => { cancelAnimationFrame(frame); seen = false; size.disconnect(); eye.disconnect(); letters.current = null; };
  }, [kit]);

  const choose = (next: Take) => {
    setPicked((p) => ({ ...p, [choice.id]: next }));
    try { localStorage.setItem(KEY, JSON.stringify({ ...takes(), [choice.id]: next })); } catch { /* storage is off: the font lasts as long as the page */ }
  };
  const from = (id: StyleId) => (id === start!.style ? start!.spec : STYLES.find((s) => s.id === id)!.spec);
  const set = (patch: Partial<TypeSpec>) => { if (take) choose({ ...take, spec: cleanSpec({ ...take.spec, ...patch }) }); };
  const download = async () => {
    if (!take || !press.current || busy) return;
    setBusy(true);
    try {
      const family = fontName(name), file = await press.current.make(take.spec, family);
      saveBlob(new Blob([file], { type: "font/otf" }), `${family.replace(/ /g, "")}-Regular.otf`);
      toast.success(`${family} is downloaded`, { description: "Open the file and press Install. Your apps list it by that name." });
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const missing = [...new Set(words)].filter((c) => !/\s/.test(c) && !CHARACTERS.includes(c));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <KitSwitcher className="h-11 w-full text-sm sm:w-52" activeId={choice.id} onPick={setKitId}
          items={choices.map((c) => ({ id: c.id, name: c.name, kit: c.kit, group: c.own ? "Your kits" : "Ready-made" }))}
          footer={<Link href="/studio" className="inline-flex h-7 items-center rounded-md px-2 text-[11px] text-muted-foreground hover:text-foreground">Edit kits in Studio</Link>} />
        <label className="min-w-0 flex-1 basis-60">
          <span className="sr-only">Your words</span>
          <input value={typed ?? ""} onChange={(e) => setTyped(e.target.value)} maxLength={60} placeholder="Type your own words" autoComplete="off" spellCheck={false}
            className="h-11 w-full rounded-lg bg-white/[0.05] px-3.5 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-orange-400" />
        </label>
        <Button className="h-11 max-sm:w-full" disabled={!take} onClick={() => choose({ style: take!.style, n: take!.n + 1, spec: another(take!.style, from(take!.style), take!.n + 1) })}><LuSparkles aria-hidden /> Another one</Button>
      </div>
      {missing.length > 0 && <p className="text-sm text-muted-foreground" role="status">{missing.join(" ")} {missing.length === 1 ? "is" : "are"} not in the font yet, so you see a stand-in.</p>}

      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_18.5rem]">
        {/* On a phone the post stays in view while the controls scroll under it. */}
        <div className="relative max-lg:sticky max-lg:top-[4.5rem] max-lg:z-10 max-lg:rounded-2xl max-lg:shadow-[0_0.75rem_1rem_-0.25rem_var(--background)] lg:min-h-[32rem]">
          <canvas ref={view} role="img" aria-label={`“${words}” set in the new font, in ${choice.name} colors`} className="block aspect-[16/10] w-full rounded-2xl lg:absolute lg:inset-0 lg:aspect-auto lg:h-full" style={{ background: kit.colors[0].value }}
            onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); lamp.current = { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: 1 - ((e.clientY - r.top) / r.height) * 2, held: performance.now() }; letters.current?.draw(lamp.current.x, lamp.current.y); }} />
          {/* The logo the font came from, on the post like on any other. */}
          <img src={kit.logo.src} alt="" className="pointer-events-none absolute top-[6%] left-[4%] h-[11%] max-w-[30%] object-contain object-left" />
        </div>
        <div className="max-lg:order-last">
          <div className="grid gap-x-10 gap-y-2.5 max-lg:sm:grid-cols-2">
            {SLIDERS.map((s) => {
              const v = take?.spec[s.key] ?? 0, [lo, hi] = RANGE[s.key], at = (v - lo) / (hi - lo);
              return (
                <label key={s.key} className="block">
                  <span className="flex items-baseline justify-between gap-3"><span className="text-sm font-medium">{s.name}</span><span aria-hidden="true" className="text-xs text-muted-foreground">{s.ends[0]} to {s.ends[1]}</span></span>
                  <input type="range" min={lo} max={hi} step={s.step} value={v} disabled={!take} onChange={(e) => set({ [s.key]: +e.target.value })} className="block h-11 w-full accent-orange-500"
                    aria-valuetext={at < 0.34 ? s.ends[0] : at > 0.66 ? s.ends[1] : `between ${s.ends[0]} and ${s.ends[1]}`} />
                </label>
              );
            })}
          </div>
          <fieldset className="mt-4">
            <legend className="text-sm font-medium">Signature</legend>
            <div className="mt-2 flex rounded-xl bg-white/[0.05] p-1">
              {DETAILS.map((d) => (
                <label key={d.id} className={cn("grid h-11 flex-1 cursor-pointer place-items-center rounded-lg px-1 text-sm whitespace-nowrap transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-orange-400", take?.spec.detail === d.id ? "bg-foreground font-medium text-background" : "text-muted-foreground hover:text-foreground")}>
                  <input type="radio" name="detail" className="sr-only" checked={take?.spec.detail === d.id} disabled={!take} onChange={() => set({ detail: d.id })} />{d.name}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        <fieldset className="grid grid-cols-5 gap-1 sm:gap-2 lg:col-span-2">
          <legend className="sr-only">Style</legend>
          {STYLES.map((s) => (
            <label key={s.id} className={cn("flex min-w-0 cursor-pointer flex-col items-center rounded-xl pt-4 pb-3 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-orange-400 sm:rounded-2xl sm:pt-6 sm:pb-4", take?.style === s.id ? "bg-foreground text-background" : "text-foreground/80 hover:bg-white/[0.05] hover:text-foreground")}>
              <input type="radio" name="style" className="sr-only" checked={take?.style === s.id} disabled={!take} onChange={() => choose({ style: s.id, n: 0, spec: from(s.id) })} />
              <span aria-hidden="true" className={cn("text-3xl leading-none transition-opacity duration-300 sm:text-6xl", !tiles[s.id] && "opacity-0")} style={{ fontFamily: tiles[s.id] ? `"${tiles[s.id]}"` : undefined }}>Ra<span className="max-sm:hidden">g</span></span>
              <span className="mt-3 text-xs font-medium sm:mt-4 sm:text-sm">{s.name}</span>
            </label>
          ))}
        </fieldset>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <div className="grid gap-x-16 gap-y-10 pt-6 md:grid-cols-2">
        <section>
          <h2 className="font-heading text-xl font-bold tracking-tight">Why it starts like this</h2>
          <ul className="mt-3 space-y-2.5">{start?.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
        </section>
        <form onSubmit={(e) => { e.preventDefault(); void download(); }}>
          <label className="font-heading text-xl font-bold tracking-tight" htmlFor="font-name">Name your font</label>
          <div className="mt-3 flex flex-wrap gap-2">
            <input id="font-name" value={name} maxLength={31} autoComplete="off" spellCheck={false} onChange={(e) => setNamed((o) => ({ ...o, [choice.id]: e.target.value }))} aria-describedby="font-note"
              className="h-12 min-w-0 flex-1 basis-44 rounded-lg bg-white/[0.05] px-3.5 text-base outline-none focus-visible:ring-2 focus-visible:ring-orange-400" />
            <Button type="submit" className="h-12 px-6 text-base max-sm:w-full" disabled={!take || busy}>{busy ? <LuLoaderCircle aria-hidden className="animate-spin" /> : <LuDownload aria-hidden />} Download the font</Button>
          </div>
          <p id="font-note" className="mt-3 text-sm text-muted-foreground">An OpenType file (.otf) for Windows and macOS. Your apps list it as {fontName(name)}.</p>
        </form>
      </div>

      <section className="pt-16">
        <h2 className="font-heading text-3xl leading-none font-extrabold tracking-[-0.035em] sm:text-4xl">Every letter in it</h2>
        <p className="mt-3 max-w-2xl text-muted-foreground">Capitals, a real lowercase, figures and punctuation, with kerning for pairs like AV and To. Accented letters are not in it yet.</p>
        <div className="mt-8 space-y-3 text-[clamp(2.25rem,6.4vw,4.75rem)] leading-[1.12] break-all" style={{ fontFamily: face ? `"${face}"` : undefined }}>
          {ROWS.map((r) => <p key={r} className={cn("transition-opacity", !face && "opacity-0")}>{r}</p>)}
        </div>
      </section>
    </div>
  );
}
