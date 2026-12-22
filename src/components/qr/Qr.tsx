"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { LuCircleCheck, LuCircleX, LuDownload, LuLoaderCircle, LuRotateCcw } from "react-icons/lu";
import { toast } from "sonner";
import { KitSwitcher } from "@/components/KitSwitcher";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { logoShape } from "@/lib/cast";
import { activeKitId, kitChoices, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { colorOf, textPair, type FontKey } from "@/lib/kit";
import { codeFor, CTA_MAX, qrInks, quietInk, readCode, scene as makeScene, stampPath, TEXT_MAX, toSvg, verdict, type Fill, type Inks, type Layout, type Measure, type Read, type Scene, type Shape, type Verdict } from "@/lib/qr-style";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { Pills } from "../live/Live";
import { openLogo } from "../play/piece";
import { FONT_VAR } from "../render";

type Fonts = { display: string; body: string };
type Art = { id: string; logo: { pic: CanvasImageSource; w: number; h: number }; href: string; stamp: string | null; fonts: Fonts };

/** A scanner at arm's length on a small print sees a module as a few pixels: the second read is made there. */
const PHONE_PX = 3.5;
const store = () => { try { return localStorage.getItem(STUDIO_STORE_KEY); } catch { return null; } };

async function dataUrl(src: string) {
  if (src.startsWith("data:")) return src;
  const blob = await (await fetch(src)).blob();
  return new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
}

/** The logo's silhouette as one module's shape, or null when it has none to cut (a photo, an empty file). */
function stampOf(pic: CanvasImageSource, w: number, h: number) {
  const n = 48, c = document.createElement("canvas"), k = (n * 0.8) / Math.max(w, h);
  c.width = c.height = n;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(pic, (n - w * k) / 2, (n - h * k) / 2, w * k, h * k);
  const mask = logoShape(ctx.getImageData(0, 0, n, n).data, n);
  return mask ? stampPath(mask, n) : null;
}

async function artOf(c: KitChoice): Promise<Art> {
  const css = getComputedStyle(document.documentElement), family = (f: FontKey) => css.getPropertyValue(FONT_VAR[f]).trim() || "sans-serif";
  const fonts = { display: family(c.kit.type.display), body: family(c.kit.type.text) };
  const [logo, href] = await Promise.all([openLogo(c.kit.logo.src), dataUrl(c.kit.logo.src).catch(() => ""), document.fonts.load(`800 100px ${fonts.display}`).catch(() => {}), document.fonts.load(`600 40px ${fonts.body}`).catch(() => {})]);
  return { id: c.id, logo, href, stamp: stampOf(logo.pic, logo.w, logo.h), fonts };
}

const measureWith = (fonts: Fonts): Measure => {
  const ruler = document.createElement("canvas").getContext("2d")!;
  return (t, size, font, weight) => { ruler.font = `${weight} ${size}px ${fonts[font]}`; return ruler.measureText(t).width; };
};

/** Paints the scene at its full size; this canvas is the PNG and what the check reads. */
function paint(c: HTMLCanvasElement, sc: Scene, art: Art) {
  c.width = sc.w; c.height = sc.h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const fill = (f: Fill) => {
    if (typeof f === "string") return f;
    const g = ctx.createLinearGradient(f.x0, f.y0, f.x1, f.y1);
    for (const [o, col] of f.stops) g.addColorStop(o, col);
    return g;
  };
  ctx.clearRect(0, 0, sc.w, sc.h);
  for (const op of sc.ops) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (op.k === "rect") { ctx.beginPath(); ctx.roundRect(op.x, op.y, op.w, op.h, op.r ?? 0); ctx.fillStyle = fill(op.fill); ctx.fill(); }
    else if (op.k === "logo") { ctx.imageSmoothingQuality = "high"; ctx.drawImage(art.logo.pic, op.x, op.y, op.w, op.h); }
    else if (op.k === "text") { ctx.font = `${op.weight} ${op.size}px ${art.fonts[op.font]}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = op.fill; ctx.fillText(op.text, op.x, op.y); }
    else {
      const p = new Path2D(op.d);
      ctx.fillStyle = fill(op.fill);
      for (const [x, y] of op.at) { ctx.setTransform(op.s, 0, 0, op.s, x, y); ctx.fill(p, op.evenodd ? "evenodd" : "nonzero"); }
    }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

type Detector = { detect: (s: CanvasImageSource) => Promise<{ rawValue: string }[]> };
type DetectorClass = { new (o: { formats: string[] }): Detector; getSupportedFormats: () => Promise<string[]> };

/** Reads the painted code back three ways and checks its inks and quiet zone. */
async function check(c: HTMLCanvasElement, sc: Scene, text: string, inks: Inks): Promise<Verdict> {
  const full = c.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height).data;
  const reads: Read[] = [{ by: "Read at full size", got: readCode(full, c.width, c.height) }];
  const k = PHONE_PX / sc.code.module, s = document.createElement("canvas");
  s.width = Math.round(c.width * k); s.height = Math.round(c.height * k);
  const sx = s.getContext("2d", { willReadFrequently: true })!;
  sx.imageSmoothingQuality = "high"; sx.drawImage(c, 0, 0, s.width, s.height);
  reads.push({ by: "Read small, as a phone sees a sticker", got: readCode(sx.getImageData(0, 0, s.width, s.height).data, s.width, s.height) });
  const B = (globalThis as unknown as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
  if (B) {
    try {
      if ((await B.getSupportedFormats()).includes("qr_code")) reads.push({ by: "This browser's own scanner", got: (await new B({ formats: ["qr_code"] }).detect(c))[0]?.rawValue ?? null });
    } catch { /* the browser has the class but no scanner behind it */ }
  }
  return verdict(text, inks, quietInk(full, c.width, sc.code, inks), reads);
}

function Swatches({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium" id={`sw-${label}`}>{label}</p>
      <div role="radiogroup" aria-labelledby={`sw-${label}`} className="flex flex-wrap gap-2">
        {options.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={c === value} aria-label={c} title={c} onClick={() => onChange(c)}
            className={cn("size-11 rounded-full ring-1 ring-white/15 transition-shadow outline-none focus-visible:ring-3 focus-visible:ring-ring/60", c === value && "ring-2 ring-foreground ring-offset-2 ring-offset-background")}
            style={{ background: c }} />
        ))}
      </div>
    </div>
  );
}

/** /qr: a QR code in the kit's colors, modules in the logo's own shape, checked by reading it back before it can be saved. */
export default function Qr() {
  const [kits, setKits] = useState<KitChoice[]>([]);
  const [kitId, setKitId] = useState<string | null>(null);
  const [art, setArt] = useState<Art | null>(null);
  const [text, setText] = useState("https://lumeo.technology");
  const [shape, setShape] = useState<Shape>("round");
  const [withLogo, setWithLogo] = useState<"yes" | "no">("yes");
  const [inks, setInks] = useState<Inks | null>(null);
  const [cta, setCta] = useState("");
  const [layout, setLayout] = useState<Layout>("code");
  const [result, setResult] = useState<{ sc: Scene; v: Verdict } | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const raw = store(), list = kitChoices(raw);
    setKits(list); setKitId(list.find((k) => k.id === activeKitId(raw))?.id ?? list[0].id);
  }, []);
  const choice = kits.find((k) => k.id === kitId) ?? null;
  const kitInks = useMemo(() => (choice ? qrInks(choice.kit.colors.map((c) => c.value), colorOf(choice.kit, "accent")) : null), [choice]);
  useEffect(() => {
    if (!choice) return;
    let gone = false;
    setInks(kitInks);
    void artOf(choice).then((a) => { if (!gone) setArt(a); }, () => { if (!gone) toast.error("This kit's logo could not be opened."); });
    return () => { gone = true; };
  }, [choice, kitInks]);

  const value = text.trim();
  const m = useMemo(() => (value ? codeFor(value) : null), [value]);
  const measure = useMemo(() => (art ? measureWith(art.fonts) : null), [art]);
  const sc = useMemo(() => {
    if (!art || !choice || !m || !inks || !measure || art.id !== choice.id) return null;
    const pair = textPair(choice.kit), brand = { ...pair, accent: colorOf(choice.kit, "accent") ?? pair.text, name: choice.kit.name };
    return makeScene(layout, m, { shape, inks, stamp: art.stamp, logo: withLogo === "yes" ? { aspect: art.logo.w / art.logo.h } : null }, brand, cta, value, measure);
  }, [art, choice, m, inks, measure, layout, shape, withLogo, cta, value]);

  // Paint at once, read it back a moment later (typing would otherwise read every keystroke).
  useEffect(() => {
    const c = canvas.current;
    if (!c || !sc || !art || !inks) return;
    paint(c, sc, art);
    let gone = false;
    const t = setTimeout(() => { void check(c, sc, value, inks).then((v) => { if (!gone) setResult({ sc, v }); }); }, 250);
    return () => { gone = true; clearTimeout(t); };
  }, [sc, art, inks, value]);

  const fresh = !!sc && result?.sc === sc, ok = fresh && result!.v.ok;
  const name = `${slug(choice?.kit.name ?? "brand")}-qr-${layout}`;
  const swatches = choice ? [...new Set([...choice.kit.colors.map((c) => c.value.toUpperCase()), "#FFFFFF", "#000000"])] : [];

  async function save(kind: "png" | "svg") {
    if (!ok || !sc || !art || !canvas.current) return;
    const blob = kind === "png"
      ? await new Promise<Blob | null>((done) => canvas.current!.toBlob(done, "image/png"))
      : new Blob([toSvg(sc, art.href || null, art.fonts)], { type: "image/svg+xml" });
    if (!blob) return void toast.error("The browser could not make the file.");
    const how = await deliver(blob, `${name}.${kind}`);
    if (how !== "kept") toast.success(kind === "png" ? "PNG saved" : "SVG saved", { description: "The same code that passed the check." });
  }

  return (
    <div className={cn("transition-opacity duration-500", !art && "opacity-0")}>
      <section className="max-w-3xl">
        <h1 className="font-heading text-5xl leading-[0.95] font-extrabold tracking-[-0.04em] text-balance sm:text-7xl">Your brand on the code.<br /><span className="text-sunset-live">It still scans.</span></h1>
        <p className="mt-5 max-w-xl text-lg text-muted-foreground">Most styled QR codes are a gamble until someone points a phone at the print. This one is read back in your browser before you can save it, at full size and at sticker size, and it tells you plainly when it would fail.</p>
      </section>

      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-start">
        <section className="order-2 space-y-6 rounded-3xl bg-white/[0.03] p-5 ring-1 ring-white/10 sm:p-6 lg:order-1" aria-label="Code settings">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><p className="text-sm font-medium">Kit</p><KitSwitcher items={kits.map((k) => ({ id: k.id, name: k.name, kit: k.kit, group: k.own ? "Your kits" : "Ready-made" }))} activeId={kitId} onPick={setKitId} className="h-11 w-full px-3 text-sm" /></div>
            <div className="space-y-2"><Label htmlFor="qr-text">Link or text</Label><Input id="qr-text" className="h-11" maxLength={TEXT_MAX} value={text} placeholder="https://your.site" onChange={(e) => setText(e.target.value)} /></div>
          </div>
          {m && m.version > 10 && <p className="text-sm text-amber-300">That much text makes a dense code ({m.size} modules a side). A shorter link prints smaller and scans faster.</p>}
          <div className="space-y-2"><p className="text-sm font-medium">Modules</p><Pills label="Module shape" value={shape} onChange={setShape} options={[["square", "Square"], ["round", "Round"], ["logo", "Logo shape"]]} /></div>
          {shape === "logo" && art && !art.stamp && <p className="text-sm text-muted-foreground">This logo has no clean outline to cut, so its modules are drawn round.</p>}
          <div className="space-y-2"><p className="text-sm font-medium">Logo in the middle</p><Pills label="Logo in the middle" value={withLogo} onChange={setWithLogo} options={[["yes", "Show"], ["no", "Leave out"]]} /></div>
          {inks && (
            <div className="space-y-4">
              <Swatches label="Ground" value={inks.ground} options={swatches} onChange={(c) => setInks({ ...inks, ground: c })} />
              <Swatches label="Code" value={inks.ink} options={swatches} onChange={(c) => setInks({ ...inks, ink: c })} />
              <Swatches label="Corner eyes" value={inks.eye} options={swatches} onChange={(c) => setInks({ ...inks, eye: c })} />
              <Button variant="ghost" className="h-11 rounded-full px-4" disabled={!kitInks || (kitInks.ground === inks.ground && kitInks.ink === inks.ink && kitInks.eye === inks.eye)} onClick={() => kitInks && setInks(kitInks)}><LuRotateCcw aria-hidden />Back to the kit&apos;s colors</Button>
            </div>
          )}
          <div className="space-y-2"><Label htmlFor="qr-cta">Call to action <span className="font-normal text-muted-foreground">(optional, puts a frame round the code)</span></Label><Input id="qr-cta" className="h-11" maxLength={CTA_MAX} value={cta} placeholder="Scan to join" onChange={(e) => setCta(e.target.value)} /></div>
          <div className="space-y-2"><p className="text-sm font-medium">Layout</p><Pills label="Layout" value={layout} onChange={setLayout} options={[["code", "Code"], ["sticker", "Sticker"], ["poster", "Poster"]]} /></div>
        </section>

        <section className="order-1 space-y-4 lg:sticky lg:top-24 lg:order-2" aria-label="Preview and check">
          <div className="flex min-h-64 items-center justify-center rounded-3xl bg-white/[0.03] p-4 ring-1 ring-white/10 sm:p-6">
            {value ? <canvas ref={canvas} role="img" aria-label={`QR code for ${value}`} className="block h-auto max-h-[62svh] w-auto max-w-full" />
              : <p className="text-muted-foreground">Type a link or some text to make a code.</p>}
          </div>
          {value && (
            <div role="status" aria-live="polite" className={cn("rounded-2xl p-4 ring-1 sm:p-5", !fresh ? "ring-white/10" : ok ? "bg-emerald-400/[0.06] ring-emerald-400/30" : "bg-rose-400/[0.07] ring-rose-400/35")}>
              <p className="flex items-center gap-2 font-heading text-xl font-bold">
                {!fresh ? <><LuLoaderCircle aria-hidden className="size-5 animate-spin text-muted-foreground" />Reading it back</>
                  : ok ? <><LuCircleCheck aria-hidden className="size-5 text-emerald-400" />Scans</>
                  : <><LuCircleX aria-hidden className="size-5 text-rose-400" />Will not scan reliably</>}
              </p>
              {fresh && (
                <ul className="mt-3 space-y-1.5 text-sm">
                  {result!.v.lines.map((l) => (
                    <li key={l.text} className="flex gap-2">{l.ok ? <LuCircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-emerald-400" /> : <LuCircleX aria-hidden className="mt-0.5 size-4 shrink-0 text-rose-400" />}<span className={l.ok ? "text-muted-foreground" : "text-foreground"}><span className="sr-only">{l.ok ? "Passed: " : "Failed: "}</span>{l.text}</span></li>
                  ))}
                </ul>
              )}
              {m && <p className="mt-3 text-xs text-muted-foreground">Version {m.version}, {m.size} × {m.size} modules, error correction H (about 30% of it can be covered and still read).</p>}
            </div>
          )}
          <div className="flex flex-wrap gap-3">
            <Button className="h-12 rounded-full px-6 text-base" disabled={!ok} onClick={() => save("png")}><LuDownload aria-hidden />Save PNG</Button>
            <Button variant="outline" className="h-12 rounded-full px-6 text-base" disabled={!ok} onClick={() => save("svg")}><LuDownload aria-hidden />Save SVG</Button>
          </div>
          {value && fresh && !ok && <p className="text-sm text-muted-foreground">Saving opens once the check passes. Fix what is marked above.</p>}
        </section>
      </div>

      <section className="mt-24 border-t border-white/10 pt-8 text-sm text-muted-foreground">
        <p className="max-w-2xl">The code is made and checked in this browser; the link is not sent anywhere. The SVG keeps its words as live text in the kit&apos;s fonts, so a design app can still edit them. <Link href="/studio" className="text-foreground underline decoration-white/30 underline-offset-4 hover:decoration-white">Make a kit for your brand</Link></p>
      </section>
    </div>
  );
}
