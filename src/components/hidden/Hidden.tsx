"use client";

import { useEffect, useRef, useState } from "react";
import { LuCheck, LuDownload, LuEye, LuEyeOff, LuLink, LuLoaderCircle, LuShuffle } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cleanHiddenWord, DEPTHS, FORMATS, hiddenLink, MAX_SEED, PATTERNS, readHiddenLink, REPEATS, START, WORD_MAX, type DepthId, type FormatId, type Look, type PatternId, type RepeatId } from "@/lib/hidden";
import { markOf } from "@/lib/logo-mark";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { LogoPicker, Pills, useKitLogo, type KitLogo } from "../kit-logo";
import { coverOf, paintPicture, paintReveal, wordImage, type Picture } from "./draw";
import type { HiddenAnswer, HiddenAsk } from "./hidden.worker";

const names = <T extends string>(o: Record<T, { name: string }>) => (Object.keys(o) as T[]).map((k) => [k, o[k].name] as const);
type Made = { key: string; pic: Picture | null; bolder: boolean };

/** The picture for a logo, a word and a look, made again in a worker when any of them changes. */
function usePicture(logo: KitLogo | null, word: string, look: Look | null) {
  const [made, setMade] = useState<Made | null>(null);
  const [failed, setFailed] = useState(false);
  const key = logo?.mark && look ? `${logo.source.key}|${word}|${Object.values(look).join()}` : "";
  useEffect(() => {
    if (!logo?.mark || !look) return;
    const mark = logo.mark;
    let gone = false, worker: Worker | null = null;
    setFailed(false);
    const t = setTimeout(async () => {
      const img = word ? await wordImage(word, logo.source.display).catch(() => null) : null;
      if (gone) return;
      worker = new Worker(new URL("./hidden.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = ({ data }: MessageEvent<HiddenAnswer>) => { const f = FORMATS[look.format]; setMade({ key, bolder: data.bolder, pic: data.px && { px: data.px, w: f.w, h: f.h, repeat: data.repeat } }); worker?.terminate(); };
      worker.onerror = () => setFailed(true);
      worker.postMessage({ mark, word: img && markOf(img, ["#000000"]), look, colors: logo.colors } satisfies HiddenAsk);
    }, 120);
    return () => { gone = true; clearTimeout(t); worker?.terminate(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { made: made?.key === key ? made : null, failed };
}

/** /hidden: a picture with the logo hidden in it. A link opens only the picture, as a puzzle; the bare page is the maker. */
export default function Hidden() {
  const kit = useKitLogo(() => ({ kit: null, packed: readHiddenLink(location.search, location.hash).packed }));
  const [look, setLook] = useState<Look | null>(null);
  const [word, setWord] = useState("");
  const [dots, setDots] = useState(true);
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState(false);
  const puzzle = !!kit.linked;
  const { made, failed } = usePicture(kit.logo, puzzle ? cleanHiddenWord(kit.linked?.title) : word, look);

  useEffect(() => { setLook(readHiddenLink(location.search, location.hash).look); }, []);
  const change = (fn: () => void) => { fn(); setShown(false); setCopied(false); };
  const set = (v: Partial<Look>) => change(() => setLook((l) => ({ ...(l ?? START), ...v })));
  // A new logo, from the picker or a file, starts hidden again.
  useEffect(() => { setShown(false); setCopied(false); }, [kit.source?.key]);

  const shared = kit.logo && !puzzle ? kit.share(word, true) : null, link = shared && "packed" in shared && look && made?.pic ? hiddenLink(location.origin, look, shared.packed) : "";
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); toast.success("Link copied", { description: "It opens the picture without saying what is in it." }); }
    catch { toast.error("The browser did not allow copying."); }
  }
  async function save() {
    if (!made?.pic) return;
    const c = paintPicture(made.pic, dots), blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png"));
    c.width = 0;
    // The file's name keeps the secret too.
    if (blob) await deliver(blob, `hidden-logo-${made.pic.w}x${made.pic.h}.png`); else toast.error("The browser could not make the picture.");
  }

  if (kit.broken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This puzzle link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or hide a logo of your own.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/hidden">Hide your own</a></Button>
      </main>
    );
  }

  const status = failed ? "The picture could not be made in this browser. Reload the page and try again."
    : kit.logo && !kit.logo.mark ? "This logo has no clear shape to hide. Pick another kit, or upload a logo with a see-through background."
      : made && !made.pic ? "The lines of this logo are too fine and too close together to be seen in this kind of picture. Try a simpler version of it, or only its symbol."
        : !made ? "" : null;
  const stage = <Stage pic={made?.pic ?? null} dots={dots} shown={shown} status={status} className={puzzle ? "h-[60svh] lg:h-[calc(100svh-4rem)]" : cn("sm:h-[38rem] lg:h-[calc(100svh-4rem)]", look?.format === "square" ? "h-[25rem]" : "h-[17rem]")} />;
  const reveal = <Button className="h-12 w-full rounded-full text-base" disabled={!made?.pic} aria-pressed={shown} onClick={() => setShown((v) => !v)}>{shown ? <LuEyeOff aria-hidden /> : <LuEye aria-hidden />}{shown ? "Hide it again" : "Show me"}</Button>;
  const answer = (
    <p className="text-[13px] leading-relaxed text-muted-foreground" aria-live="polite">
      {shown && made?.pic ? <>The picture was moved {made.pic.repeat} pixels against itself. Where the two copies match, it went dark. The logo is what did not match.{puzzle ? <> It is <strong className="font-semibold text-foreground">{kit.linked!.name}</strong>.</> : null}</> : "Show me finds the logo from the picture alone, by sliding a copy over it."}
    </p>
  );
  const twoDots = (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium">
      <input type="checkbox" checked={dots} onChange={(e) => setDots(e.target.checked)} className="size-5 accent-orange-400" />Two dots at the top, to aim your eyes
    </label>
  );

  if (puzzle) {
    return (
      <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_23rem]">
        {stage}
        <div className="space-y-6 px-5 py-8 lg:h-[calc(100svh-4rem)] lg:overflow-y-auto lg:px-7">
          <div>
            <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">There is a logo in this picture</h1>
            <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Can you see it without pressing the button?</p>
          </div>
          <Guide open />
          {twoDots}
          <div className="space-y-3">{reveal}{answer}</div>
          <Button variant="secondary" className="h-11 w-full rounded-full" asChild><a href="/hidden">Hide your own logo</a></Button>
          <p className="text-[13px] leading-relaxed text-muted-foreground">Anyone can make one of these. Lumeo has not checked who made it.</p>
        </div>
      </main>
    );
  }
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_23rem]">
      {stage}
      <div className="space-y-6 px-5 py-8 lg:h-[calc(100svh-4rem)] lg:overflow-y-auto lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Your logo,<br />in plain sight</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">It looks like a pattern in your colors. Relax your eyes, look through the screen, and your logo floats up in front of it.</p>
        </div>
        <div className="space-y-3">{reveal}{answer}</div>
        <Guide />
        {twoDots}
        <LogoPicker of={kit} />
        <div className="space-y-2"><Label htmlFor="hidden-word">Short word under it (optional)</Label><Input id="hidden-word" className="h-11" maxLength={WORD_MAX} value={word} placeholder={`Up to ${WORD_MAX} letters`} onChange={(e) => change(() => setWord(e.target.value))} onBlur={() => setWord((w) => cleanHiddenWord(w))} /></div>
        {look && <>
          <Pills label="Pattern" value={look.pattern} options={names<PatternId>(PATTERNS)} onChange={(pattern) => set({ pattern })} />
          <Pills label="Depth" value={look.depth} options={names<DepthId>(DEPTHS)} onChange={(depth) => set({ depth })} />
          <Pills label="Repeat" value={look.repeat} options={names<RepeatId>(REPEATS)} onChange={(repeat) => set({ repeat })} />
          <p className="-mt-3 text-[13px] leading-relaxed text-muted-foreground">On a big screen, Narrow asks the least of your eyes. On a phone, try Broad.</p>
          <Pills label="Picture" value={look.format} options={names<FormatId>(FORMATS)} onChange={(format) => set({ format })} />
          <Button variant="secondary" className="h-11 w-full rounded-full" onClick={() => set({ seed: (look.seed % MAX_SEED) + 1 })}><LuShuffle aria-hidden />Shuffle the tiles</Button>
        </>}
        {made?.bolder && <p className="text-[13px] leading-relaxed text-muted-foreground">Parts of this logo are too thin for eyes to hold on to, so it is drawn a little bolder.</p>}
        <div className="space-y-3 border-t border-white/10 pt-6">
          <p className="text-sm font-medium">Send it as a puzzle</p>
          <div className="grid grid-cols-2 gap-2">
            <Button className="h-11 rounded-full" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the link"}</Button>
            <Button variant="secondary" className="h-11 rounded-full" disabled={!made?.pic} onClick={() => void save()}><LuDownload aria-hidden />PNG</Button>
          </div>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The link opens the picture and does not say what is in it. The PNG is {look ? `${FORMATS[look.format].w} x ${FORMATS[look.format].h}` : "full size"}: post it at that size, since shrinking or squeezing it can lose the logo. Everything is made in this browser and nothing is uploaded; a small copy of the logo travels inside the link.</p>
        </div>
      </div>
    </main>
  );
}

function Guide({ open }: { open?: boolean }) {
  return (
    <details open={open} className="group rounded-2xl bg-white/[0.04] px-4">
      <summary className="flex min-h-12 cursor-pointer items-center rounded-lg text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/60">Look closer: how to see it</summary>
      <div className="space-y-3 pb-4 text-[14px] leading-relaxed text-muted-foreground">
        <ol className="list-decimal space-y-1.5 pl-5">
          <li>Sit an arm&apos;s length away, with the picture as big as it goes.</li>
          <li>Look through the screen, as if at something far behind it. Let the picture go blurry.</li>
          <li>Watch the two dots. When you see three, hold it there.</li>
          <li>Wait a few seconds, then look down slowly. The logo stands out in front.</li>
        </ol>
        <p>Crossing your eyes works too, but then the logo looks cut into the pattern.</p>
        <p>Not everyone can see this kind of picture, and it needs both eyes to work together. If it never shows up, press Show me.</p>
      </div>
    </details>
  );
}

/** The picture at its own size, fitted to the box, and the reveal played over it once when `shown` turns on. */
function Stage({ pic, dots, shown, status, className }: { pic: Picture | null; dots: boolean; shown: boolean; status: string | null; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current;
    if (!c || !pic) return;
    const ctx = c.getContext("2d", { alpha: false })!, plain = paintPicture(pic, dots && !shown);
    if (c.width !== pic.w || c.height !== pic.h) { c.width = pic.w; c.height = pic.h; }
    if (!shown) { ctx.drawImage(plain, 0, 0); return; }
    const cover = coverOf(pic), start = performance.now(), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const draw = () => {
      const t = (performance.now() - start) / 1000, part = still ? 2 : t < 1.9 ? t / 1.9 : Math.min(2, 1 + Math.max(0, t - 2.3) / 0.5);
      paintReveal(ctx, plain, cover, pic, part);
      if (part < 2) raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [pic, dots, shown]);
  return (
    <div className={cn("relative grid place-items-center overflow-hidden bg-[#0b0b0e] p-3 sm:p-6", className)}>
      <canvas ref={canvas} width={1920} height={1080} className={cn("max-h-full max-w-full rounded-[3px] shadow-[0_30px_80px_rgba(0,0,0,.7)]", !pic && "opacity-0")} role="img" aria-label={shown ? "The hidden logo, shown bright against a dark ground." : "A mosaic of small tiles with a logo hidden in it."} />
      {status !== null && <div className="absolute inset-0 grid place-content-center p-6 text-center text-white" role="status">{status ? <p className="max-w-sm">{status}</p> : <p className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm"><LuLoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />Hiding the logo</p>}</div>}
    </div>
  );
}
