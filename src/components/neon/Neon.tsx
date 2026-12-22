"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { LuCheck, LuDownload, LuExternalLink, LuImage, LuLink, LuLoaderCircle, LuPower, LuShare2 } from "react-icons/lu";
import { toast } from "sonner";
import { KitSwitcher } from "@/components/KitSwitcher";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { activeKitId, kitChoices, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { cleanGame, decodeGame, encodeGame, fitLogo } from "@/lib/game/link";
import { FORMATS, type FormatId } from "@/lib/holo";
import { cleanSignWords, LOOP_SECONDS, loopPower, neonColors, neonLink, PARTS, PARTS_NAME, readNeonLink, strike, WALL_NAME, WALLS, WORDS_MAX, type Parts, type Wall } from "@/lib/neon";
import { cn } from "@/lib/utils";
import { slug } from "../export";
import { deliver } from "../ar/capture";
import { Pills } from "../live/Live";
import { logoPixels, openLogo } from "../play/piece";
import { closeLayers, drawNeon, paintNeon, planSign, traceLogo, traceWords, type Layers, type NeonKit, type Traced } from "./draw";

const WORDS_KEY = "lumeo.neon.words.v1";
const neonKit = (c: KitChoice): NeonKit => ({ name: c.kit.name, logo: c.kit.logo.src, colors: c.kit.colors.map((x) => x.value), display: c.kit.type.display });
const store = () => { try { return localStorage.getItem(STUDIO_STORE_KEY); } catch { return null; } };
const tubeColors = (kit: NeonKit) => { const c = neonColors(kit.colors); return [c.logo, c.words] as [string, string]; };

type Shown = { kit: NeonKit; words: string; wall: Wall; parts: Parts };

/** /neon: with nothing in the address, the maker; with a kit or a packed sign, that sign full screen. */
export default function Neon({ header, footer }: { header: React.ReactNode; footer: React.ReactNode }) {
  const [from, setFrom] = useState<{ shown: Shown | null; maker: boolean } | null>(null);
  useEffect(() => {
    const want = readNeonLink(location.search, location.hash);
    if (want.packed) {
      const s = decodeGame(want.packed);
      if (!s) return setFrom({ maker: false, shown: null });
      void openLogo(s.logo).then((src) => setFrom({ maker: false, shown: { wall: want.wall, parts: want.parts, words: s.game.title, kit: { name: s.game.name, logo: (src.pic as HTMLCanvasElement).toDataURL(), colors: s.game.colors, display: s.game.display } } }));
    } else if (want.kit) {
      const c = kitChoices(store()).find((k) => k.id === want.kit);
      setFrom({ maker: false, shown: c ? { wall: want.wall, parts: want.parts, words: want.words || c.kit.name, kit: neonKit(c) } : null });
    } else setFrom({ maker: true, shown: null });
  }, []);

  if (!from) return <div className="min-h-svh bg-[#08080a]" />;
  if (from.maker) return <>{header}<Maker />{footer}</>;
  if (!from.shown) {
    return (
      <>
        {header}
        <main className="mx-auto max-w-xl px-6 py-32">
          <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This sign link is not complete</h1>
          <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied, or the kit only lives in the browser that made it. Ask for the link again, or bend your own brand into neon.</p>
          <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/neon">Make your own</a></Button>
        </main>
      </>
    );
  }
  return <Viewer shown={from.shown} />;
}

/** The logo and words traced into tube paths, again when the kit or the words change. */
function useTraced(kit: NeonKit | null, words: string) {
  const [logo, setLogo] = useState<{ key: string; loops: Traced["logo"] } | null>(null);
  const [text, setText] = useState<{ key: string; loops: Traced["words"] } | null>(null);
  const logoKey = kit?.logo ?? "", textKey = `${words}|${kit?.display}`;
  useEffect(() => {
    if (!kit) return;
    let gone = false;
    openLogo(kit.logo).then((s) => traceLogo(s.pic, s.w, s.h), () => null).then((loops) => { if (!gone) setLogo({ key: logoKey, loops }); });
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logoKey]);
  useEffect(() => {
    if (!kit) return;
    let gone = false;
    // Typing changes the words letter by letter; trace once the typing stops.
    const t = setTimeout(() => void traceWords(words, kit.display).then((loops) => { if (!gone) setText({ key: textKey, loops }); }), 180);
    return () => { gone = true; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [textKey]);
  return logo?.key === logoKey && text ? { logo: logo.loops, words: text.loops } : null;
}

function Viewer({ shown }: { shown: Shown }) {
  const [sent, setSent] = useState(false);
  const [on, setOn] = useState(true);
  const traced = useTraced(shown.kit, shown.words);
  async function send() {
    const url = location.href;
    if (navigator.share) { try { await navigator.share({ title: `${shown.kit.name} neon sign`, url }); return; } catch (e) { if ((e as Error).name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(url); setSent(true); toast.success("Link copied"); } catch { toast.error("The browser did not allow copying. Copy the address from the address bar."); }
  }
  const pill = "inline-flex h-11 items-center justify-center gap-2 rounded-full bg-black/60 px-4 text-sm font-medium text-white ring-1 ring-white/15 backdrop-blur-md transition hover:bg-black/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";
  return (
    <main className="bg-[#08080a] text-white">
      <h1 className="sr-only">{shown.words || shown.kit.name} in neon</h1>
      <Sign traced={traced} kit={shown.kit} wall={shown.wall} parts={shown.parts} on={on} full className="h-svh" />
      <div className="fixed inset-x-0 bottom-0 flex flex-col items-center gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" className={pill} aria-pressed={on} onClick={() => setOn((v) => !v)}><LuPower className="size-4" aria-hidden />{on ? "Switch off" : "Switch on"}</button>
          <button type="button" className={pill} onClick={send}>{sent ? <LuCheck className="size-4" aria-hidden /> : <LuShare2 className="size-4" aria-hidden />}Send it on</button>
          <a href="/neon" className={pill}>Make your own</a>
        </div>
        <p className="max-w-sm text-center text-[12px] leading-snug text-white/70">Made with <Link href="/" className="font-semibold underline underline-offset-2">Lumeo</Link>. Anyone can make a sign like this; Lumeo has not checked who made it.</p>
      </div>
    </main>
  );
}

function Maker() {
  const [kits, setKits] = useState<KitChoice[]>([]);
  const [id, setId] = useState<string | null>(null);
  const [all, setAll] = useState<Record<string, string>>({});
  const [wall, setWall] = useState<Wall>("brick");
  const [parts, setParts] = useState<Parts>("both");
  const [format, setFormat] = useState<FormatId>("16:9");
  const [packed, setPacked] = useState<{ kit: string; bytes: Uint8Array } | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [strikes, setStrikes] = useState(0);

  useEffect(() => {
    const raw = store(), list = kitChoices(raw);
    setKits(list); setId(list.find((k) => k.id === activeKitId(raw))?.id ?? list[0].id);
    try { setAll(JSON.parse(localStorage.getItem(WORDS_KEY) ?? "{}") ?? {}); } catch { /* none kept */ }
  }, []);
  const choice = kits.find((k) => k.id === id) ?? null, kit = choice ? neonKit(choice) : null;
  const typed = id && id in all ? all[id] : null, words = cleanSignWords(typed ?? kit?.name ?? "");
  const setWords = (v: string) => {
    if (!id) return;
    const next = { ...all, [id]: v };
    setAll(next); setCopied(false);
    try { localStorage.setItem(WORDS_KEY, JSON.stringify(next)); } catch { /* kept until the page closes */ }
  };
  const traced = useTraced(kit, words);

  // An own kit travels inside the link, as /play's games do; a ready-made one by its id.
  useEffect(() => {
    if (!choice?.own) return;
    let gone = false;
    openLogo(choice.kit.logo.src).then((src) => { if (!gone) setPacked({ kit: choice.id, bytes: fitLogo((side) => logoPixels(src, side)).bytes }); }, () => {});
    return () => { gone = true; };
  }, [choice]);
  let link = "";
  if (kit && choice && typeof location !== "undefined") {
    if (!choice.own) link = neonLink(location.origin, { wall, parts }, { id: choice.id, words: words === kit.name ? "" : words });
    else if (packed?.kit === choice.id) {
      const game = cleanGame({ name: kit.name, title: words, message: "", url: "", colors: kit.colors, display: kit.display, body: choice.kit.type.text, scene: null });
      if (game) link = neonLink(location.origin, { wall, parts }, { packed: encodeGame(game, packed.bytes) });
    }
  }

  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); toast.success("Link copied", { description: "It opens the sign full screen and switches it on." }); }
    catch { toast.error("The browser did not allow copying", { description: "Open it full screen and copy the address from there." }); }
  }

  async function save(kind: "video" | "picture") {
    const f = FORMATS.find((x) => x.id === format)!, plan = traced && planSign(traced, parts, f.w > f.h);
    if (!plan || !kit || busy !== null) return;
    setBusy(0);
    let layers: Layers | null = null;
    try {
      const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d")!, name = `${slug(kit.name)}-neon-${f.id.replace(":", "x")}`;
      canvas.width = f.w; canvas.height = f.h;
      const l = (layers = paintNeon(plan, wall, tubeColors(kit), f.w, f.h));
      if (kind === "picture") {
        drawNeon(ctx, l, [1, 1]);
        const blob = await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("The browser could not make the picture."))), "image/png"));
        await deliver(blob, `${name}.png`);
      } else {
        const { canMakeVideo, encode } = await import("../video");
        if (!canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
        const made = await encode(canvas, LOOP_SECONDS, (t) => drawNeon(ctx, l, [loopPower(t, 0), loopPower(t, 1)]), setBusy);
        await deliver(made.blob, `${name}.${made.ext}`);
      }
    } catch (e) {
      toast.error((e as Error).message || "The file could not be made.");
    } finally {
      closeLayers(layers);
      setBusy(null);
    }
  }

  const look = (fn: () => void) => () => { fn(); setCopied(false); };
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_23rem]">
      <Sign key={strikes} traced={traced} kit={kit} wall={wall} parts={parts} on className="h-[30rem] sm:h-[40rem] lg:h-[calc(100svh-4rem)]" />
      <div className="space-y-6 px-5 py-8 lg:h-[calc(100svh-4rem)] lg:overflow-y-auto lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Your brand,<br />bent in neon</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Lumeo follows the outline of your logo and your words and bends them into glass tubes in your colors, on clips, with the cable and the light it throws on the wall. Pick the wall, switch it on, save it or send the link.</p>
        </div>
        <div className="space-y-2"><p className="text-sm font-medium">Kit</p><KitSwitcher items={kits.map((k) => ({ id: k.id, name: k.name, kit: k.kit, group: k.own ? "Your kits" : "Ready-made" }))} activeId={id} onPick={(v) => { setId(v); setCopied(false); }} align="end" className="h-11 w-full px-3 text-sm" /></div>
        <div className="space-y-2"><Label htmlFor="neon-words">Words</Label><Input id="neon-words" className="h-11" maxLength={WORDS_MAX} value={typed ?? kit?.name ?? ""} placeholder={kit?.name} onChange={(e) => setWords(e.target.value)} /></div>
        <div className="space-y-2"><p className="text-sm font-medium">In the sign</p><Pills label="In the sign" value={parts} options={PARTS.map((p) => [p, PARTS_NAME[p]] as const)} onChange={(v) => look(() => setParts(v))()} /></div>
        <div className="space-y-2"><p className="text-sm font-medium">Wall</p><Pills label="Wall" value={wall} options={WALLS.map((w) => [w, WALL_NAME[w]] as const)} onChange={(v) => look(() => setWall(v))()} /></div>
        <Button variant="secondary" className="h-11 w-full rounded-full" onClick={() => setStrikes((n) => n + 1)}><LuPower aria-hidden />Switch it on again</Button>
        <div className="space-y-3 pt-1">
          <Button className="h-12 w-full rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the sign's link"}</Button>
          <Button variant="secondary" className="h-11 w-full rounded-full" disabled={!link} asChild={!!link}>{link ? <a href={link} target="_blank" rel="noopener"><LuExternalLink aria-hidden />Open it full screen</a> : <span>Open it full screen</span>}</Button>
          {choice?.own && link && <p className="text-[13px] leading-relaxed text-muted-foreground">The whole sign is inside the link, {link.length.toLocaleString("en-US")} characters long, with a small copy of your logo. Nothing is uploaded.</p>}
        </div>
        <div className="space-y-3 border-t border-white/10 pt-6">
          <p className="text-sm font-medium">Save it to post</p>
          <Pills label="Size" value={format} disabled={busy !== null} options={FORMATS.map((f) => [f.id, f.name] as const)} onChange={setFormat} />
          <div className="grid grid-cols-2 gap-2">
            <Button className="h-11 rounded-full" disabled={busy !== null || !traced} onClick={() => void save("video")}>{busy !== null ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuDownload aria-hidden />}{busy !== null ? `${Math.round(busy * 100)}%` : "Video loop"}</Button>
            <Button variant="secondary" className="h-11 rounded-full" disabled={busy !== null || !traced} onClick={() => void save("picture")}><LuImage aria-hidden />Picture</Button>
          </div>
          <p className="text-[13px] leading-relaxed text-muted-foreground" aria-live="polite">The video is a {LOOP_SECONDS} second loop: the sign flickers on, burns, and goes dark again, made in this browser. The picture is a PNG with the sign on.</p>
        </div>
      </div>
    </main>
  );
}

/**
 * The sign on screen, painted for the box it sits in. When it turns on, it strikes with a short flicker (none with
 * reduced motion); then it holds and nothing is drawn until something changes.
 */
function Sign({ traced, kit, wall, parts, on, full = false, className }: { traced: Traced | null; kit: NeonKit | null; wall: Wall; parts: Parts; on: boolean; full?: boolean; className?: string }) {
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), layers = useRef<Layers | null>(null);
  const power = useRef<[number, number]>([0, 0]), since = useRef<number | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [empty, setEmpty] = useState(false);

  useEffect(() => {
    const h = host.current;
    if (!h) return;
    const dpr = Math.min(2, devicePixelRatio || 1), read = () => setSize({ w: Math.max(2, Math.round(h.clientWidth * dpr)), h: Math.max(2, Math.round(h.clientHeight * dpr)) });
    read();
    let t = 0;
    const ro = new ResizeObserver(() => { clearTimeout(t); t = window.setTimeout(read, 120); });
    ro.observe(h);
    return () => { ro.disconnect(); clearTimeout(t); };
  }, []);

  // The loop runs while the sign is striking or fading, and draws once otherwise.
  const frame = useRef<() => void>(() => {});
  frame.current = () => {
    const c = canvas.current, l = layers.current;
    if (!c || !l) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, s = since.current === null ? 0 : (performance.now() - since.current) / 1000;
    const want: [number, number] = on ? (calm ? [1, 1] : [strike(s, 0), strike(s - 0.5, 1)]) : [0, 0];
    const next: [number, number] = on ? want : [Math.max(0, power.current[0] - 0.12), Math.max(0, power.current[1] - 0.12)];
    power.current = next;
    drawNeon(c.getContext("2d")!, l, next);
    if (on ? next[0] < 1 || next[1] < 1 : next[0] > 0 || next[1] > 0) requestAnimationFrame(() => frame.current());
  };

  const colors = kit ? tubeColors(kit).join() : "";
  useEffect(() => {
    const c = canvas.current;
    if (!c || !size || !traced || !kit) return;
    const plan = planSign(traced, parts, size.w > size.h * 1.15);
    setEmpty(!plan);
    closeLayers(layers.current);
    layers.current = null;
    if (!plan) return;
    c.width = size.w; c.height = size.h;
    layers.current = paintNeon(plan, wall, tubeColors(kit), size.w, size.h, full ? Math.round(150 * Math.min(2, devicePixelRatio || 1)) : 0);
    frame.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [traced, size, wall, parts, colors, full]);
  useEffect(() => { if (on) since.current = performance.now(); frame.current(); }, [on]);
  useEffect(() => () => { closeLayers(layers.current); layers.current = null; }, []);

  const label = kit ? `${kit.name} as a glass neon sign on a ${WALL_NAME[wall].toLowerCase()} wall, ${on ? "switched on" : "switched off"}.` : "Neon sign";
  return (
    <div ref={host} className={cn("relative overflow-hidden bg-[#08080a]", className)}>
      <canvas ref={canvas} className="absolute inset-0 size-full" role="img" aria-label={label} />
      {(!traced || empty) && (
        <div className="absolute inset-0 grid place-content-center p-6 text-center text-white" role="status">
          {empty ? <p className="max-w-sm text-base">This logo has no outline to bend, and there are no words. Type some words for the sign.</p>
            : <p className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm"><LuLoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />Bending the glass</p>}
        </div>
      )}
      {full && <span className="sr-only">{on ? "The sign is on." : "The sign is off."}</span>}
    </div>
  );
}
