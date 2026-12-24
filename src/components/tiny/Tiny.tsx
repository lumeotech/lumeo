"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FaXTwitter } from "react-icons/fa6";
import { LuCheck, LuCopy, LuDownload, LuLink, LuLoaderCircle, LuUpload } from "react-icons/lu";
import { toast } from "sonner";
import { KitSwitcher } from "@/components/KitSwitcher";
import { Button } from "@/components/ui/button";
import { activeKitId, kitChoices, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { contrast } from "@/lib/color";
import type { Pixels } from "@/lib/game/link";
import { cleanTinyWords, decodeTiny, layerPath, postOf, readTinyHash, tinyLink, tinySvg, WORDS_MAX, X_LIMIT, type TinyLogo } from "@/lib/tiny";
import { bestTiny, fitSide, prepareAll, type Prepared, type Tiny as Fitted } from "@/lib/tiny-fit";
import { xLength } from "@/lib/x-text";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { logoPixels, openLogo } from "../play/piece";

const MAX_LOGO = 8 * 1024 * 1024;
const store = () => { try { return localStorage.getItem(STUDIO_STORE_KEY); } catch { return null; } };

/** Runs a long calculation in slices, so the page answers in between. Null when it was called off. */
async function inSlices<T>(work: Generator<number, T>, alive: () => boolean, tell?: (done: number) => void): Promise<T | null> {
  for (;;) {
    const until = performance.now() + 24;
    while (performance.now() < until) { const r = work.next(); if (r.done) return r.value; tell?.(r.value); }
    await new Promise((r) => setTimeout(r));
    if (!alive()) return null;
  }
}

/** What did not make it into the text, in plain words. */
function lost(t: Fitted): string {
  const out: string[] = [], [kept, found] = t.colors, [shapes, all] = t.shapes;
  if (kept < found) out.push(`${found} colors became ${kept}`);
  else if (t.shaded) out.push("its shading became flat color");
  // With merged colors most of the shapes are bands of shading, not parts of the logo, so counting them says nothing.
  else if (shapes < all) out.push(`${all - shapes} of ${all} shapes are left out, the smallest first`);
  const rough = t.close < 0.9;
  if (rough && !out.length) return "Every color and shape is in there, but small curves are drawn a bit rougher than in the file.";
  if (rough && kept === found && !t.shaded) out.push("small curves are rougher");
  return out.length ? `Too detailed to fit whole: ${out.join(", ")}.` : "Every color and shape is in there. The outlines are redrawn, so an edge can sit a pixel off.";
}

/** /tiny: a kit's logo as text short enough for one post, and a box that turns such a text back into a logo. */
export default function Tiny() {
  const [kits, setKits] = useState<KitChoice[]>([]);
  const [id, setId] = useState<string | null>(null);
  const [upload, setUpload] = useState<{ key: string; name: string; src: string } | null>(null);
  const [words, setWords] = useState("");
  const [read, setRead] = useState<{ key: string; px: Pixels; all: Prepared[] } | "none" | null>(null);
  const [fit, setFit] = useState<{ key: string; room: number; tiny: Fitted } | null>(null);
  const [done, setDone] = useState(0);
  const [paste, setPaste] = useState("");
  const [copied, setCopied] = useState<"post" | "link" | null>(null);
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const raw = store(), list = kitChoices(raw), want = new URLSearchParams(location.search).get("kit");
    setKits(list);
    setId(list.find((k) => k.id === want)?.id ?? list.find((k) => k.id === activeKitId(raw))?.id ?? list[0].id);
    const open = () => { const code = readTinyHash(location.hash); if (code) setPaste(code); };
    open();
    addEventListener("hashchange", open);
    return () => removeEventListener("hashchange", open);
  }, []);

  const choice = kits.find((k) => k.id === id) ?? null, source = upload ?? (choice ? { key: choice.id, name: choice.kit.name, src: choice.kit.logo.src } : null);
  useEffect(() => {
    if (!source) return;
    let alive = true;
    setRead(null); setDone(0);
    (async () => {
      const pic = await openLogo(source.src), small = logoPixels(pic, 256), px = logoPixels(pic, fitSide(small.w, small.h)), all = await inSlices(prepareAll(px), () => alive, (v) => setDone(Math.round(v * 20) * 5));
      if (alive && all) setRead(all.length ? { key: source.key, px, all } : "none");
    })().catch(() => { if (alive) setRead("none"); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source?.key]);

  // The words in front only change how much room is left. A fit made for more room still stands while it is short enough.
  const room = X_LIMIT - (words.trim() ? xLength(words.trim()) + 1 : 0), mine = read && read !== "none" && fit?.key === read.key ? fit : null, stands = !!mine && mine.room >= room && mine.tiny.code.length <= room;
  const best = stands && (mine.room === room || mine.tiny.code.length < mine.room - 6);
  useEffect(() => {
    if (!read || read === "none" || best) return;
    let alive = true;
    const t = setTimeout(async () => {
      const tiny = await inSlices(bestTiny(read.all, room), () => alive);
      if (alive && tiny) setFit({ key: read.key, room, tiny });
      else if (alive) setRead("none");
    }, mine ? 350 : 0);
    return () => { alive = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [read, room, best]);

  const opened = useMemo(() => (paste.trim() ? decodeTiny(paste) : null), [paste]), theirs = opened && "logo" in opened ? opened : null;
  const tiny = mine && mine.tiny.code.length <= room ? mine.tiny : null, post = tiny ? postOf(words, tiny.code) : "";
  const shown = theirs ? { logo: theirs.logo, code: theirs.code } : tiny ? { logo: tiny.logo, code: tiny.code } : null, name = theirs ? "logo-from-text" : slug(source?.name ?? "logo");

  function onLogo(f: File | undefined) {
    if (!f) return;
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(f.type)) return void toast.error("Pick a PNG, JPG, WebP or SVG file.");
    if (f.size > MAX_LOGO) return void toast.error("That file is over 8 MB. Use a smaller logo file.");
    const r = new FileReader();
    r.onload = () => { setUpload({ key: `up:${f.name}:${f.size}:${f.lastModified}`, name: f.name.replace(/\.[a-z]+$/i, "") || "Logo", src: String(r.result) }); setPaste(""); };
    r.onerror = () => toast.error("The file could not be read.");
    r.readAsDataURL(f);
  }
  async function copy(what: "post" | "link", text: string) {
    try { await navigator.clipboard.writeText(text); setCopied(what); setTimeout(() => setCopied(null), 2000); }
    catch { toast.error("The browser did not allow copying."); }
  }
  const saveSvg = () => shown && void deliver(new Blob([tinySvg(shown.logo)], { type: "image/svg+xml" }), `${name}.svg`);
  async function savePng() {
    if (!shown) return;
    const { logo } = shown, k = 2048 / Math.max(logo.w, logo.h), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(logo.w * k)); c.height = Math.max(1, Math.round(logo.h * k));
    const ctx = c.getContext("2d")!;
    ctx.scale(k, k);
    for (const l of logo.layers) { ctx.fillStyle = l.color; ctx.fill(new Path2D(layerPath(l.shapes)), "evenodd"); }
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
    if (blob) await deliver(blob, `${name}.png`); else toast.error("The PNG could not be made.");
  }

  const wait = !shown && read !== "none", dark = !!shown && onDark(shown.logo);
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div ref={stage} className="scroll-mt-16 bg-[#1A1613] lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]">
        <div className="flex h-full min-h-[34rem] flex-col gap-4 p-4 sm:p-6 lg:gap-6 lg:p-8">
          <div className={cn("grid min-h-52 flex-1 gap-3 sm:gap-4", !theirs && "grid-cols-2")}>
            {!theirs && <Plate label="The file" dark={dark}><Original px={read && read !== "none" ? read.px : null} name={source?.name ?? ""} /></Plate>}
            <Plate label={theirs ? "Rebuilt from the pasted text" : "Rebuilt from the text"} dark={dark}>{shown && <Drawing logo={shown.logo} label={theirs ? "The logo in the pasted text" : `The ${source?.name} logo, rebuilt from the text`} />}{wait && <p role="status" className="flex items-center gap-2 text-sm"><LuLoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />{read ? "Packing" : `Tracing ${done}%`}</p>}</Plate>
          </div>
          {read === "none" && !theirs ? <p role="status" className="py-10 text-center text-white">There is no shape to pack in this logo. Pick another kit, or upload a logo with something in it.</p> : <Sorts code={shown?.code ?? ""} />}
        </div>
      </div>

      <div className="space-y-6 px-5 py-8 lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Your whole logo<br />in one tweet</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Those letters are the logo itself: its colors and every curve, packed into text. No link and no image. Whoever pastes the text here gets the logo back.</p>
        </div>

        <div className="space-y-3">
          <div className="space-y-2">
            <label htmlFor="tiny-words" className="block text-sm font-medium">Your words before it</label>
            <input id="tiny-words" value={words} maxLength={WORDS_MAX * 2} placeholder="Our logo, as text:" onChange={(e) => setWords(cleanTinyWords(e.target.value))} className="h-11 w-full rounded-xl border border-white/15 bg-transparent px-3 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button className="h-12 rounded-full text-base" disabled={!post} onClick={() => void copy("post", post)}>{copied === "post" ? <LuCheck aria-hidden /> : <LuCopy aria-hidden />}{copied === "post" ? "Copied" : "Copy the post"}</Button>
            <a aria-disabled={!post} href={post ? `https://x.com/intent/post?text=${encodeURIComponent(post)}` : undefined} target="_blank" rel="noopener noreferrer" className={cn("flex h-12 items-center justify-center gap-2 rounded-full bg-secondary text-base font-medium transition-colors outline-none hover:bg-secondary/80 focus-visible:ring-3 focus-visible:ring-ring/60", !post && "pointer-events-none opacity-50")}><FaXTwitter className="size-4" aria-hidden />Open on X</a>
          </div>
          <div aria-live="polite" className="space-y-2 text-[13px] leading-relaxed text-muted-foreground">
            {tiny ? <>
              <dl className="grid grid-cols-2 gap-2 text-foreground">
                <div className="rounded-2xl bg-secondary px-4 py-3"><dt className="text-[13px] text-muted-foreground">Characters</dt><dd className="text-2xl font-semibold tabular-nums">{xLength(post)}<span className="text-base font-normal text-muted-foreground"> of {X_LIMIT}</span></dd></div>
                <div className="rounded-2xl bg-secondary px-4 py-3"><dt className="text-[13px] text-muted-foreground">Pixels that match</dt><dd className="text-2xl font-semibold tabular-nums">{(Math.floor(tiny.close * 1000) / 10).toFixed(1)}%</dd></div>
              </dl>
              <p>{lost(tiny)}</p>
            </> : <p>{read === "none" ? " " : "Working out the closest version that fits."}</p>}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">Logo</p>
          {upload && <p className="text-[13px] text-muted-foreground">Your upload: {upload.name}. Pick a kit to go back.</p>}
          <KitSwitcher items={kits.map((k) => ({ id: k.id, name: k.name, kit: k.kit, group: k.own ? "Your kits" : "Ready-made" }))} activeId={id} onPick={(v) => { setId(v); setUpload(null); setPaste(""); }} align="end" className="h-11 w-full px-3 text-sm" />
          <label className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-secondary text-sm font-medium transition-colors hover:bg-secondary/80 focus-within:ring-3 focus-within:ring-ring/60">
            <LuUpload className="size-4" aria-hidden />Upload a logo
            <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" onChange={(e) => { onLogo(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
        </div>

        <div className="space-y-2 border-t border-white/10 pt-6">
          <label htmlFor="tiny-paste" className="block text-sm font-medium">Got a post like this? Paste it</label>
          <textarea id="tiny-paste" value={paste} rows={4} spellCheck={false} autoCapitalize="off" autoCorrect="off" aria-invalid={!!opened && !theirs} aria-describedby="tiny-said" placeholder="lumeo1(…)"
            onChange={(e) => { setPaste(e.target.value.slice(0, 5000)); if (e.target.value.trim() && "logo" in decodeTiny(e.target.value)) stage.current?.scrollIntoView({ block: "nearest" }); }}
            className="w-full resize-y rounded-xl border border-white/15 bg-transparent p-3 font-mono text-[13px] leading-relaxed break-all outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-orange-400" />
          <p id="tiny-said" aria-live="polite" className={cn("text-[13px] leading-relaxed", opened && !theirs ? "text-orange-300" : "text-muted-foreground")}>{opened && "error" in opened ? opened.error : theirs ? "Here it is. The buttons below save this logo." : "The text is read in this browser and sent nowhere."}</p>
          {paste && <Button variant="secondary" className="h-11 w-full rounded-full" onClick={() => setPaste("")}>Back to my logo</Button>}
        </div>

        <div className="space-y-3 border-t border-white/10 pt-6">
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className="h-11 rounded-full" disabled={!shown} onClick={saveSvg}><LuDownload aria-hidden />SVG</Button>
            <Button variant="secondary" className="h-11 rounded-full" disabled={!shown} onClick={() => void savePng()}><LuDownload aria-hidden />PNG</Button>
          </div>
          <Button variant="secondary" className="h-11 w-full rounded-full" disabled={!shown} onClick={() => shown && void copy("link", tinyLink(location.origin, shown.code))}>{copied === "link" ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied === "link" ? "Copied" : "Copy a link that opens it"}</Button>
          <p className="text-[13px] leading-relaxed text-muted-foreground">Works best for flat marks and short words. Up to four colors: gradients, photos and long names lose detail, and the page tells you how much. Keep your original file; this is a redrawing of it.</p>
        </div>
      </div>
    </main>
  );
}

/** A logo whose main color ivory paper would swallow is shown on black instead. */
const onDark = (logo: TinyLogo) => contrast(logo.layers[0].color, "#F3EBDC") < 1.5;
/** A sheet of proof paper with a logo printed on it. */
function Plate({ label, dark, children }: { label: string; dark: boolean; children: React.ReactNode }) {
  return (
    <figure className={cn("relative grid min-h-0 place-items-center overflow-hidden rounded-[1.25rem]", dark ? "bg-[#0F0D0C] text-white shadow-[inset_0_1px_0_#4a4038]" : "bg-[#F3EBDC] text-[#3A322B] shadow-[inset_0_1px_0_#fff,inset_0_-2px_0_#cdbfa6,0_18px_40px_-18px_rgb(0_0_0/0.9)]")}>
      <div className="absolute inset-x-[10%] top-[10%] bottom-14 grid place-items-center">{children}</div>
      <figcaption className="absolute inset-x-0 bottom-0 px-3 pb-3 text-center text-[13px] font-medium sm:pb-4 sm:text-sm">{label}</figcaption>
    </figure>
  );
}
function Drawing({ logo, label }: { logo: TinyLogo; label: string }) {
  const src = useMemo(() => `data:image/svg+xml,${encodeURIComponent(tinySvg(logo))}`, [logo]);
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={label} className="absolute inset-0 size-full object-contain" />;
}
/** The very pixels the text was fitted to. */
function Original({ px, name }: { px: Pixels | null; name: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const c = canvas.current; if (!c || !px) return; c.width = px.w; c.height = px.h; c.getContext("2d")!.putImageData(new ImageData(px.rgba, px.w, px.h), 0, 0); }, [px]);
  return <canvas ref={canvas} width={1} height={1} role="img" aria-label={`The ${name} logo`} className="absolute inset-0 size-full object-contain" />;
}

/** The text set in metal type, one sort a letter, in a tray that has room for a whole post. */
function Sorts({ code }: { code: string }) {
  return (
    <div className="rounded-[1.25rem] bg-[#0D0B0A] p-2 shadow-[inset_0_3px_8px_rgb(0_0_0/0.9),0_1px_0_#3b332c] sm:p-3">
      <p className="sr-only">{code}</p>
      <div aria-hidden className="grid grid-cols-[repeat(20,minmax(0,1fr))] gap-[2px] sm:grid-cols-[repeat(28,minmax(0,1fr))] sm:gap-[3px] xl:grid-cols-[repeat(40,minmax(0,1fr))]">
        {[...code].map((c, i) => (
          <span key={`${i}${c}`} className="tiny-sort grid aspect-[4/5] place-items-center rounded-[3px] font-mono text-[clamp(9px,2.6vw,15px)] font-medium text-[#17120E] sm:rounded-[4px]" style={{ animationDelay: `${Math.min(i * 5, 900)}ms` }}>{c}</span>
        ))}
        {!code && Array.from({ length: 80 }, (_, i) => <span key={i} className="aspect-[4/5] rounded-[4px] bg-white/[0.03]" />)}
      </div>
    </div>
  );
}
