"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuDownload, LuImage, LuLink, LuLoaderCircle, LuMailOpen, LuPlus, LuRotateCcw, LuStamp, LuSticker } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { contrast } from "@/lib/color";
import { cleanLetter, LETTER_LIMITS, letterLink, lookOf, readable, readLetterLink, seedOf, stampOf, waxOf, type Letter, type Point } from "@/lib/seal";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { LogoPicker, useKitLogo } from "../kit-logo";
import { logoImage } from "../logo-image";
import { openLogo } from "../play/piece";
import { letterArt, loadFonts, type Logo } from "./art";
import type { Sealed, Show } from "./show";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const START = { text: "It is finished.\nYou see it first.\nFriday, nine o'clock.", from: "", to: "" };
type Kind = "video" | "png" | "seal";

/** /seal: a letter closed with a logo in wax. Making one, or breaking the seal of the one a link carries. */
export default function Seal() {
  const [opened, setOpened] = useState<ReturnType<typeof readLetterLink>>(null);
  const of = useKitLogo(() => { const got = readLetterLink(location.hash); return { kit: null, packed: got && got !== "broken" ? got.packed : null }; });
  const [own, setOwn] = useState(START);
  const [picked, setPicked] = useState<string | null>(null);
  const [staged, setStaged] = useState<"no" | "yes" | "no3d">("no");
  const [sealed, setSealed] = useState<Sealed | null>(null);
  const [bad, setBad] = useState<"none" | "fine" | null>(null);
  const [state, setState] = useState<"sealed" | "pressing" | "breaking" | "open">("sealed");
  const [pressed, setPressed] = useState(false);
  const [busy, setBusy] = useState<{ kind: Kind; at: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const host = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null), show = useRef<Show | null>(null), raf = useRef(0);
  const s = useRef({ was: 0, sharp: 1, ratio: 1, slow: 0, still: false, at: [0.16, 0.24] as Point });

  const seen = opened && opened !== "broken" ? opened : null, logo = of.logo;
  const wax = seen?.letter.wax ?? picked ?? (logo ? waxOf(logo.colors) : null);
  useEffect(() => { setOpened(readLetterLink(location.hash)); }, []);
  // Another link pasted into this tab may change only the part after the #, which does not load the page by itself.
  useEffect(() => { const again = () => location.reload(); addEventListener("hashchange", again); return () => removeEventListener("hashchange", again); }, []);

  // ---- the stage
  function size(ratio: number) {
    const h = host.current, c = show.current;
    if (!h || !c || !h.clientWidth || !h.clientHeight) return;
    s.current.ratio = ratio; c.size(Math.round(h.clientWidth * ratio), Math.round(h.clientHeight * ratio));
  }
  function wake() { if (!raf.current && show.current) { s.current.was = performance.now(); raf.current = requestAnimationFrame(tick); } }
  function tick(now: number) {
    const v = s.current, c = show.current; raf.current = 0;
    if (!c) return;
    const gone = now - v.was, before = c.mode; v.was = now;
    const moving = c.step(Math.min(0.08, Math.max(0.001, gone / 1000)));
    // A graphics chip that cannot keep up gets fewer pixels while things move, and all of them again for the last picture. One that still crawls goes straight to the end.
    v.slow = gone > 24 && gone < 3000 ? v.slow + (gone > 100 ? 3 : 1) : Math.max(0, v.slow - 0.5);
    if (moving && v.slow > 5) { v.slow = 0; if (v.ratio > 0.75) size(Math.max(0.75, v.ratio * 0.7)); else if (gone > 150) c.end(); }
    if (!moving && v.ratio !== v.sharp) size(v.sharp);
    c.draw();
    if (before === "press" && c.mode === "rest") { setState("sealed"); setPressed(true); }
    if (c.mode === "open" && c.done) setState("open");
    if (moving) raf.current = requestAnimationFrame(tick);
  }
  useEffect(() => {
    let left = false, watch: ResizeObserver | null = null;
    s.current.still = calm();
    void import("./show").then(({ openShow }) => {
      if (left || !canvas.current || !host.current) return;
      const small = matchMedia("(pointer: coarse)").matches || innerWidth < 768;
      try { show.current = openShow(canvas.current, { grid: small ? 280 : 380, shade: small ? 768 : 1024, fine: 48 }); } catch { return setStaged("no3d"); }
      const fit = () => { s.current.sharp = Math.min(2, Math.max(1.5, devicePixelRatio || 1)); size(s.current.sharp); wake(); };
      watch = new ResizeObserver(fit); watch.observe(host.current); fit();
      setStaged("yes");
    }, () => setStaged("no3d"));
    return () => { left = true; cancelAnimationFrame(raf.current); raf.current = 0; watch?.disconnect(); show.current?.close(); show.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- what lies on it
  const pressable = useMemo(() => { if (!logo?.mark) return null; const stamp = stampOf(logo.mark); return { stamp, reads: readable(logo.mark, stamp) }; }, [logo]);
  // The letterhead takes the logo as it was cut out for the wax, without the plate it may have come on. One color goes in the wax's; several stay as they are unless white paper would swallow one.
  const [cut, setCut] = useState<{ of: typeof logo; pic: Logo } | null>(null);
  useEffect(() => {
    if (!logo?.mark) return;
    let left = false; const { colors } = logo.mark;
    void logoImage(logo.source.logo).then((img) => img && openLogo({ w: img.w, h: img.h, rgba: new Uint8ClampedArray(img.rgba) })).then((pic) => { if (!left && pic) setCut({ of: logo, pic: { ...pic, flat: colors.length < 2 || colors.some((c) => contrast(c, "#ffffff") < 1.3) } }); }).catch(() => { if (!left) setBad("none"); });
    return () => { left = true; };
  }, [logo]);
  const { text, from, to } = seen?.letter ?? own;
  useEffect(() => {
    if (!logo || !wax) return;
    let left = false;
    if (!pressable || pressable.reads < 0.6) { setBad(pressable ? "fine" : "none"); if (!pressable || !seen) return setSealed(null); } else setBad(null);
    const name = seen?.shared.game.name ?? logo.source.name, letter = cleanLetter({ text, from, to, wax }), display = logo.source.display;
    if (cut?.of !== logo) return;
    void loadFonts(display, `${text}${from}${to}${name}ForFrom`).then(() => { if (!left) setSealed({ stamp: pressable.stamp, seed: seedOf(name), look: lookOf(logo.colors, wax), ink: letterArt(letter, name, cut.pic, display) }); });
    return () => { left = true; };
  }, [logo, pressable, cut, wax, seen, text, from, to]);
  useEffect(() => {
    const c = show.current;
    if (staged !== "yes" || !sealed || !c) return;
    c.wear(sealed); c.ready(); if (s.current.still) c.settle();
    if (c.mode === "rest") setState("sealed");
    wake();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staged, sealed]);

  // ---- pressing and breaking
  const blind = staged === "no3d" || (!!seen && bad === "none"), ready = !!sealed && staged === "yes";
  function pressIt() {
    const c = show.current; if (!c || !ready) return;
    if (s.current.still) { c.rest(); setState("sealed"); setPressed(true); } else { c.press(); setState("pressing"); }
    wake();
    if (host.current && host.current.getBoundingClientRect().bottom < 120) host.current.scrollIntoView({ block: "start", behavior: s.current.still ? "auto" : "smooth" });
  }
  function breakIt(at: Point) {
    if (blind) return setState("open");
    const c = show.current; if (!c || !ready || state !== "sealed") return;
    s.current.at = at; c.snap(at, s.current.still); setState("breaking"); wake();
  }
  /** The button has no place of its own on the seal, so it takes one: near the middle, another each time. */
  function anywhere() { const a = Math.random() * Math.PI * 2, r = 0.15 + Math.random() * 0.4; breakIt([r * Math.cos(a), r * Math.sin(a)]); }
  function whole() { show.current?.rest(); setState("sealed"); wake(); }
  const over = (e: React.MouseEvent): [number, number] => { const b = host.current!.getBoundingClientRect(); return [((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2]; };
  function hover(e: React.PointerEvent) {
    if (e.pointerType !== "mouse" || !show.current) return;
    const [x, y] = over(e); host.current!.style.cursor = state === "sealed" && show.current.pick(x, y) ? "pointer" : "";
    if (!s.current.still) { show.current.aim(x, y); wake(); }
  }

  // ---- taking it along
  const packed = of.share("", true), letter = useMemo(() => cleanLetter({ ...own, wax: wax ?? undefined }), [own, wax]), written = !!letter.text;
  const link = useMemo(() => (packed && "packed" in packed && written && typeof location !== "undefined" ? letterLink(location.origin, packed.packed, letter) : null), [packed, letter, written]);
  async function save(kind: Kind) {
    if (!sealed || busy) return;
    setBusy({ kind, at: 0 });
    const file = `${slug(of.logo?.source.name ?? "letter")}-${kind === "seal" ? "wax-seal" : "sealed-letter"}`;
    try {
      const [files, { canMakeVideo }] = await Promise.all([import("./files"), import("../video")]);
      if (kind === "video" && !canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      if (kind === "video") { const v = await files.video(sealed, s.current.at, letter.text.split(/\s+/).length, (at) => setBusy({ kind, at })); await deliver(v.blob, `${file}.${v.ext}`); }
      else await deliver(await (kind === "png" ? files.picture : files.sealOnly)(sealed), `${file}.png`);
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
    finally { setBusy(null); }
  }
  async function copy() {
    if (!link) return;
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "Whoever opens it finds the seal still whole." }); }
    catch { toast.error("The browser did not allow copying."); }
  }

  if (opened === "broken" || of.broken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or write your own letter.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/seal">Write your own</a></Button>
      </main>
    );
  }
  const who = seen ? seen.letter.from || seen.shared.game.name : "", paper = sealed?.look.paper ?? "#ffffff", ring = "focus-visible:ring-4 focus-visible:ring-white focus-visible:ring-offset-3 focus-visible:ring-offset-black", dark = cn("h-11 rounded-full bg-black/80 px-5 text-white hover:bg-black", ring), field = "h-12 rounded-xl px-3.5 text-base md:text-base", shut = state === "sealed";
  const count = [...own.text].length, swatches = [...new Set(logo?.colors ?? [])], custom = !!wax && !swatches.includes(wax);
  const said = seen && state === "open" ? seen.letter : null;
  return (
    <main className={seen ? "" : "lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]"}>
      <section ref={host} aria-label={seen ? `Sealed letter from ${who}` : "Preview"} style={{ background: sealed?.look.inside ?? "#1c1210" }}
        className={cn("relative scroll-mt-16 overflow-hidden select-none", seen ? "h-[calc(100svh-4rem)] min-h-80" : "h-[24rem] max-h-[calc(100svh-4rem)] min-h-64 sm:h-[34rem] lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]")}
        onPointerMove={hover} onPointerLeave={() => { if (!s.current.still) { show.current?.aim(0, 0); wake(); } }}
        onClick={(e) => { if ((e.target as HTMLElement).closest("button,a") || !shut) return; const at = show.current?.pick(...over(e)); if (at) breakIt(at); }}>
        <canvas ref={canvas} className={cn("absolute inset-0 size-full", !ready && "invisible")} role="img" aria-label={state === "open" ? "The seal is broken and the letter lies open." : "An envelope closed with a logo in wax."} />
        {!ready && (
          <div className="absolute inset-0 grid place-content-center p-8 text-center text-white" role="status">
            {bad && !seen ? <p className="max-w-sm rounded-2xl bg-black/80 px-6 py-5 text-[15px] leading-relaxed">{bad === "none" ? "This logo has no clear shape. Pick another kit, or upload a logo with a see-through background." : "The lines of this logo are too fine for wax. Upload a bolder version, or only its symbol."}</p>
              : !blind ? <LuLoaderCircle className="size-7 motion-safe:animate-spin" aria-label="Warming the wax" />
              : <p className="max-w-sm rounded-2xl bg-black/80 px-6 py-5 text-[15px] leading-relaxed">{seen ? state === "open" ? "The seal is broken. The letter is written out below." : "The seal could not be drawn here. The Break the seal button still opens the letter." : "This browser cannot draw the seal (it needs WebGL 2). The link still works for people whose browser can."}</p>}
          </div>
        )}
        {seen && <h1 style={ready ? { color: contrast(paper, "#ffffff") > contrast(paper, "#17120F") ? "#ffffff" : "#17120F" } : { color: "#ffffff" }}
          className={cn("pointer-events-none absolute inset-x-0 top-0 mx-auto max-w-3xl px-5 pt-6 text-center font-heading text-[1.75rem] leading-[1.05] font-extrabold tracking-[-0.03em] text-balance break-words transition-opacity duration-300 motion-reduce:transition-none sm:pt-8 sm:text-4xl", !shut && "opacity-0")}>{seen.letter.to ? `${seen.letter.to}, a letter from ${who}` : `A letter from ${who}`}</h1>}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-center gap-2 p-4 sm:pb-6 *:pointer-events-auto">
          {/* One button all along, so that the keyboard keeps its place. */}
          {(ready || blind) && !(blind && !seen) && <Button className={cn(dark, "transition-opacity motion-reduce:transition-none", !shut && state !== "open" && "opacity-0")} aria-disabled={!shut && state !== "open"} onClick={state === "open" ? whole : anywhere}>{state === "open" ? <LuRotateCcw aria-hidden /> : <LuMailOpen aria-hidden />}{state === "open" ? "Seal it again" : "Break the seal"}</Button>}
          {state === "open" && seen && <Button className={cn("h-11 rounded-full px-5", ring)} asChild><a href="/seal">Write your own</a></Button>}
        </div>
      </section>
      <p className="sr-only" role="status">{state === "open" ? "The seal is broken." : ""}</p>
      {seen && (
        <div className="mx-auto max-w-2xl px-6 py-8">
          {said && <article aria-label="The letter" className="mb-8 text-lg leading-relaxed">{said.to && <p className="mb-3 text-muted-foreground">For {said.to}</p>}<p className="break-words whitespace-pre-line">{said.text}</p>{said.from && <p className="mt-3 text-muted-foreground">From {said.from}</p>}</article>}
          <p className="text-[13px] leading-relaxed text-muted-foreground">Anyone can make a letter like this, and Lumeo has not checked who made it. The letter travels inside the link, so anyone with the link can read it.</p>
        </div>
      )}

      {!seen && (
        <div className="space-y-6 px-5 py-8 lg:px-7">
          <div>
            <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Seal it<br />with your logo</h1>
            <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Write a short letter, press your logo into wax and share the link. The seal snaps differently depending on where it is pressed.</p>
          </div>
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-baseline justify-between text-sm"><label htmlFor="seal-text" className="font-medium">Letter</label><span className="text-muted-foreground tabular-nums">{count}/{LETTER_LIMITS.text}</span></div>
              <Textarea id="seal-text" value={own.text} rows={4} maxLength={LETTER_LIMITS.text} aria-invalid={!written} aria-describedby={written ? undefined : "seal-need"} onChange={(e) => setOwn({ ...own, text: e.target.value })} className="min-h-28 rounded-xl px-3.5 py-3 text-base md:text-base" />
              {!written && <p id="seal-need" className="text-[13px] text-destructive">The letter needs a few words.</p>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              {(["from", "to"] as const).map((k) => (
                <div key={k} className="space-y-2">
                  <label htmlFor={`seal-${k}`} className="text-sm font-medium">{k === "from" ? "From" : "To"} <span className="font-normal text-muted-foreground">(optional)</span></label>
                  <Input id={`seal-${k}`} value={own[k]} maxLength={LETTER_LIMITS.name} autoComplete="off" onChange={(e) => setOwn({ ...own, [k]: e.target.value })} className={field} />
                </div>
              ))}
            </div>
          </div>
          <LogoPicker of={of} />
          <div className="space-y-2">
            <p className="text-sm font-medium" id="seal-wax">Wax</p>
            <div role="radiogroup" aria-labelledby="seal-wax" className="flex flex-wrap gap-2">
              {swatches.map((c) => <button key={c} type="button" role="radio" aria-checked={c === wax} aria-label={`Brand color ${c}`} onClick={() => setPicked(c)} style={{ background: c }} className={cn("grid size-11 place-content-center rounded-full border border-white/20 outline-none focus-visible:ring-3 focus-visible:ring-ring", c === wax && "ring-2 ring-foreground ring-offset-2 ring-offset-background")}>{c === wax && <LuCheck aria-hidden className="size-5" style={{ color: contrast(c, "#ffffff") > contrast(c, "#000000") ? "#ffffff" : "#000000" }} />}</button>)}
              <label style={custom ? { background: wax! } : undefined} className={cn("relative grid size-11 cursor-pointer place-content-center rounded-full border border-white/25 focus-within:ring-3 focus-within:ring-ring", custom && "ring-2 ring-foreground ring-offset-2 ring-offset-background")}>
                {!custom && <LuPlus aria-hidden className="size-5" />}<input type="color" value={wax ?? "#c8102e"} aria-label="Another wax color" onChange={(e) => setPicked(e.target.value.toUpperCase())} className="absolute inset-0 size-full cursor-pointer opacity-0" />
              </label>
            </div>
          </div>
          <div className="space-y-3">
            <Button variant={pressed ? "secondary" : "default"} className="h-12 w-full rounded-full text-base" disabled={!ready || !written || state === "pressing"} onClick={pressIt}><LuStamp aria-hidden />{pressed ? "Press it again" : "Press the seal"}</Button>
            <Button variant={pressed ? "default" : "secondary"} className="h-12 w-full rounded-full text-base" disabled={!link || !sealed} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the letter's link"}</Button>
            <div className="grid grid-cols-3 gap-2">
              {([["video", "Video", LuDownload], ["png", "Picture", LuImage], ["seal", "Seal", LuSticker]] as const).map(([k, name, Icon]) => (
                <Button key={k} variant="secondary" className="h-12 rounded-full px-2 text-[15px]" disabled={!ready || !!busy || !written} aria-label={k === "video" ? "Save the video" : k === "png" ? "Save the picture" : "Save the seal alone"} onClick={() => void save(k)}>{busy?.kind === k ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <Icon aria-hidden />}{busy?.kind === k && k === "video" ? `${Math.round(busy.at * 100)}%` : name}</Button>
              ))}
            </div>
            <p className="text-[13px] leading-relaxed text-muted-foreground">The letter travels inside the link, so anyone with the link can read it. Don&apos;t use it for secrets. Nothing is uploaded.</p>
            <p className="text-[13px] leading-relaxed text-muted-foreground">The video and the picture are 1920 × 1080. Seal is the wax alone on a see-through background.</p>
          </div>
        </div>
      )}
    </main>
  );
}
