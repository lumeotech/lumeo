"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { LuCheck, LuDownload, LuExternalLink, LuImage, LuLink, LuLoaderCircle, LuShare2, LuSmartphone } from "react-icons/lu";
import { toast } from "sonner";
import { KitSwitcher } from "@/components/KitSwitcher";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { activeKitId, kitChoices, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { cleanGame, decodeGame, encodeGame, fitLogo } from "@/lib/game/link";
import { cardBox, cleanHeadline, follow, FORMATS, HEADLINE_MAX, holoLink, idleTilt, LAYOUT_NAME, LAYOUTS, LOOP_SECONDS, loopTilt, phoneTilt, pointerTilt, readHoloLink, type FormatId, type HoloLayout, type Tilt } from "@/lib/holo";
import { cn } from "@/lib/utils";
import { slug } from "../export";
import { castLogo, type Cast } from "../ar/cast";
import { deliver } from "../ar/capture";
import { Pills } from "../live/Live";
import { logoPixels, openLogo } from "../play/piece";
import { paintLayers, type HoloKit } from "./paint";
import { openHolo, type HoloLayers, type HoloStage } from "./stage";

const WORDS_KEY = "lumeo.holo.words.v1";
const STILL: Tilt = { x: 0.5, y: -0.3 };
const holoKit = (c: KitChoice): HoloKit => ({ name: c.kit.name, logo: c.kit.logo.src, colors: c.kit.colors.map((x) => x.value), display: c.kit.type.display, body: c.kit.type.text, scene: c.kit.scene ?? null });
const store = () => { try { return localStorage.getItem(STUDIO_STORE_KEY); } catch { return null; } };
type Permission = { requestPermission?: () => Promise<string> };
const askMotion = () => (globalThis.DeviceOrientationEvent as unknown as Permission | undefined)?.requestPermission;

type Shown = { kit: HoloKit; headline: string; layout: HoloLayout };

/** /holo: with nothing in the address, the maker; with a kit or a packed poster, that poster full screen to tilt. */
export default function Holo({ header, footer }: { header: React.ReactNode; footer: React.ReactNode }) {
  const [from, setFrom] = useState<{ shown: Shown | null; maker: boolean } | null>(null);
  useEffect(() => {
    const want = readHoloLink(location.search, location.hash);
    if (want.packed) {
      const s = decodeGame(want.packed);
      if (!s) return setFrom({ maker: false, shown: null });
      void openLogo(s.logo).then((src) => setFrom({ maker: false, shown: { layout: want.layout, headline: s.game.title, kit: { name: s.game.name, logo: (src.pic as HTMLCanvasElement).toDataURL(), colors: s.game.colors, display: s.game.display, body: s.game.body, scene: s.game.scene } } }));
    } else if (want.kit) {
      const c = kitChoices(store()).find((k) => k.id === want.kit);
      setFrom({ maker: false, shown: c ? { layout: want.layout, headline: want.headline, kit: holoKit(c) } : null });
    } else setFrom({ maker: true, shown: null });
  }, []);

  if (!from) return <div className="min-h-svh bg-[#0b0b0e]" />;
  if (from.maker) return <>{header}<Maker />{footer}</>;
  if (!from.shown) {
    return (
      <>
        {header}
        <main className="mx-auto max-w-xl px-6 py-32">
          <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This card link is not complete</h1>
          <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied, or the kit only lives in the browser that made it. Ask for the link again, or make a card from your own brand.</p>
          <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/holo">Make your own</a></Button>
        </main>
      </>
    );
  }
  return <Viewer shown={from.shown} />;
}

function Viewer({ shown }: { shown: Shown }) {
  const [sent, setSent] = useState(false);
  async function send() {
    const url = location.href;
    if (navigator.share) { try { await navigator.share({ title: `${shown.kit.name} holo card`, url }); return; } catch (e) { if ((e as Error).name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(url); setSent(true); toast.success("Link copied"); } catch { toast.error("The browser did not allow copying. Copy the address from the address bar."); }
  }
  const pill = "inline-flex h-11 items-center justify-center gap-2 rounded-full bg-black/60 px-4 text-sm font-medium text-white ring-1 ring-white/15 backdrop-blur-md transition hover:bg-black/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";
  return (
    <main className="bg-[#0b0b0e] text-white">
      <h1 className="sr-only">{shown.headline || shown.kit.name}</h1>
      <Card {...shown} full className="h-svh">
        {(motion) => (
          <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div className="flex flex-wrap justify-center gap-2">
              {motion}
              <button type="button" className={pill} onClick={send}>{sent ? <LuCheck className="size-4" aria-hidden /> : <LuShare2 className="size-4" aria-hidden />}Send it on</button>
              <a href="/holo" className={pill}>Make your own</a>
            </div>
            <p className="max-w-sm text-center text-[12px] leading-snug text-white/70">Made with <Link href="/" className="font-semibold underline underline-offset-2">Lumeo</Link>. Anyone can make a card like this; Lumeo has not checked who made it.</p>
          </div>
        )}
      </Card>
    </main>
  );
}

function Maker() {
  const [kits, setKits] = useState<KitChoice[]>([]);
  const [id, setId] = useState<string | null>(null);
  const [all, setAll] = useState<Record<string, string>>({});
  const [layout, setLayout] = useState<HoloLayout>("stack");
  const [format, setFormat] = useState<FormatId>("1:1");
  const [packed, setPacked] = useState<{ kit: string; bytes: Uint8Array } | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const layers = useRef<HoloLayers | null>(null);

  useEffect(() => {
    const raw = store(), list = kitChoices(raw);
    setKits(list); setId(list.find((k) => k.id === activeKitId(raw))?.id ?? list[0].id);
    try { setAll(JSON.parse(localStorage.getItem(WORDS_KEY) ?? "{}") ?? {}); } catch { /* none kept */ }
  }, []);
  const choice = kits.find((k) => k.id === id) ?? null, kit = choice ? holoKit(choice) : null, headline = (id && all[id]) || "";
  const setHeadline = (v: string) => {
    if (!id) return;
    const next = { ...all, [id]: v };
    setAll(next); setCopied(false);
    try { localStorage.setItem(WORDS_KEY, JSON.stringify(next)); } catch { /* kept until the page closes */ }
  };

  // An own kit travels inside the link, as /play's games do; a ready-made one by its id.
  useEffect(() => {
    if (!choice?.own) return;
    let gone = false;
    openLogo(choice.kit.logo.src).then((src) => { if (!gone) setPacked({ kit: choice.id, bytes: fitLogo((side) => logoPixels(src, side)).bytes }); }, () => {});
    return () => { gone = true; };
  }, [choice]);
  const words = cleanHeadline(headline);
  let link = "";
  if (kit && choice && typeof location !== "undefined") {
    if (!choice.own) link = holoLink(location.origin, layout, { id: choice.id, headline: words });
    else if (packed?.kit === choice.id) {
      const game = cleanGame({ name: kit.name, title: words, message: "", url: "", colors: kit.colors, display: kit.display, body: kit.body, scene: kit.scene });
      if (game) link = holoLink(location.origin, layout, { packed: encodeGame(game, packed.bytes) });
    }
  }

  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); toast.success("Link copied", { description: "It opens the card full screen. On a phone, tilt it." }); }
    catch { toast.error("The browser did not allow copying", { description: "Open it full screen and copy the address from there." }); }
  }

  async function save(kind: "video" | "picture") {
    const l = layers.current, f = FORMATS.find((x) => x.id === format)!;
    if (!l || !kit || busy !== null) return;
    setBusy(0);
    const canvas = document.createElement("canvas");
    canvas.width = f.w; canvas.height = f.h;
    let stage: HoloStage | null = null;
    try {
      stage = openHolo(canvas, true);
      stage.set(l);
      const box = cardBox(f.w, f.h), s = stage, name = `${slug(kit.name)}-holo-${f.id.replace(":", "x")}`;
      if (kind === "picture") {
        s.draw(STILL, box);
        const blob = await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("The browser could not make the picture."))), "image/png"));
        await deliver(blob, `${name}.png`);
      } else {
        const { canMakeVideo, encode } = await import("../video");
        if (!canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
        const made = await encode(canvas, LOOP_SECONDS, (t) => s.draw(loopTilt(t), box), setBusy);
        await deliver(made.blob, `${name}.${made.ext}`);
      }
    } catch (e) {
      toast.error((e as Error).message || "The file could not be made.");
    } finally {
      stage?.close();
      setBusy(null);
    }
  }

  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_23rem]">
      {kit ? <Card kit={kit} headline={words} layout={layout} layersRef={layers} className="h-[30rem] sm:h-[40rem] lg:h-[calc(100svh-4rem)]">{(motion) => motion && <div className="absolute inset-x-0 bottom-4 flex justify-center">{motion}</div>}</Card> : <div className="h-[30rem] bg-[#0b0b0e] sm:h-[40rem] lg:h-[calc(100svh-4rem)]" />}
      <div className="space-y-6 px-5 py-8 lg:h-[calc(100svh-4rem)] lg:overflow-y-auto lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Your brand,<br />as a holo card</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Your logo, your pattern and your words on a card printed in holographic foil. Tilt your phone or move the mouse and the foil catches the light. Send the link and people can tilt it on their own phone.</p>
        </div>
        <div className="space-y-2"><p className="text-sm font-medium">Kit</p><KitSwitcher items={kits.map((k) => ({ id: k.id, name: k.name, kit: k.kit, group: k.own ? "Your kits" : "Ready-made" }))} activeId={id} onPick={setId} align="end" className="h-11 w-full px-3 text-sm" /></div>
        <div className="space-y-2"><Label htmlFor="holo-headline">Headline</Label><Input id="holo-headline" className="h-11" maxLength={HEADLINE_MAX} value={headline} placeholder={kit?.name} onChange={(e) => setHeadline(e.target.value)} /></div>
        <div className="space-y-2"><p className="text-sm font-medium" id="holo-layout">Layout</p><Pills label="Layout" value={layout} options={LAYOUTS.map((l) => [l, LAYOUT_NAME[l]] as const)} onChange={(v) => { setLayout(v); setCopied(false); }} /></div>
        <div className="space-y-3 pt-1">
          <Button className="h-12 w-full rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the card's link"}</Button>
          <Button variant="secondary" className="h-11 w-full rounded-full" disabled={!link} asChild={!!link}>{link ? <a href={link} target="_blank" rel="noopener"><LuExternalLink aria-hidden />Open it full screen</a> : <span>Open it full screen</span>}</Button>
          {choice?.own && link && <p className="text-[13px] leading-relaxed text-muted-foreground">The whole card is inside the link, {link.length.toLocaleString("en-US")} characters long, with a small copy of your logo. Nothing is uploaded.</p>}
        </div>
        <div className="space-y-3 border-t border-white/10 pt-6">
          <p className="text-sm font-medium">Save it to post</p>
          <Pills label="Size" value={format} disabled={busy !== null} options={FORMATS.map((f) => [f.id, f.name] as const)} onChange={setFormat} />
          <div className="grid grid-cols-2 gap-2">
            <Button className="h-11 rounded-full" disabled={busy !== null} onClick={() => void save("video")}>{busy !== null ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuDownload aria-hidden />}{busy !== null ? `${Math.round(busy * 100)}%` : "Video loop"}</Button>
            <Button variant="secondary" className="h-11 rounded-full" disabled={busy !== null} onClick={() => void save("picture")}><LuImage aria-hidden />Picture</Button>
          </div>
          <p className="text-[13px] leading-relaxed text-muted-foreground" aria-live="polite">The video is a {LOOP_SECONDS} second loop of the card tilting, made in this browser. The picture is a PNG.</p>
        </div>
      </div>
    </main>
  );
}

/**
 * The card on screen, moved by the mouse, a drag or the phone's tilt; left alone it drifts slowly. `children` gets the
 * button that turns on the phone's tilt where the browser asks first (iPhone), or null.
 */
function Card({ kit, headline, layout, full = false, layersRef, className, children }: Shown & { full?: boolean; layersRef?: React.RefObject<HoloLayers | null>; className?: string; children: (motion: React.ReactNode) => React.ReactNode }) {
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), stage = useRef<HoloStage | null>(null);
  const input = useRef<{ pointer: Tilt | null; phone: Tilt | null; base: { beta: number; gamma: number } | null; down: boolean }>({ pointer: null, phone: null, base: null, down: false });
  const [cast, setCast] = useState<{ key: string; cast: Cast | null } | null>(null);
  const [progress, setProgress] = useState(0);
  const [problem, setProblem] = useState("");
  const [ready, setReady] = useState(false);
  const [ask, setAsk] = useState<"no" | "ask" | "on">("no");

  // The cast logo: drawn once for every step of its turn, so a phone only blends two pictures per frame.
  const colors = kit.colors.join(), key = `${kit.logo}|${colors}|${kit.scene}`;
  useEffect(() => {
    let gone = false, made: Cast | null = null;
    setProgress(0); setReady(false);
    const coarse = matchMedia("(pointer: coarse)").matches;
    castLogo(kit.logo, "chrome", kit.colors, kit.scene, coarse ? 384 : 640, (p) => { if (!gone) setProgress(p); }).then(
      (c) => { made = c; if (gone) c.close(); else setCast({ key, cast: c }); },
      () => { if (!gone) setCast({ key, cast: null }); }, // no outline to cast: the flat logo stands in
    );
    return () => { gone = true; made?.close(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // The card's pictures, again whenever the words, the layout or the cast change.
  useEffect(() => {
    // A closed cast (the kit just changed) is never drawn: its key no longer matches.
    if (!cast || cast.key !== key || !canvas.current) return;
    let gone = false;
    (async () => {
      const logo = await openLogo(kit.logo), l = await paintLayers(kit, logo, headline, layout, cast.cast);
      if (gone) return;
      stage.current ??= openHolo(canvas.current!);
      stage.current.set(l);
      if (layersRef) layersRef.current = l;
      setReady(true);
    })().catch((e) => { if (!gone) setProblem((e as Error).message || "The card could not be drawn."); });
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cast, key, headline, layout, kit.name, kit.display, kit.body]);

  // The loop: the card eases towards the tilt asked for, and stops drawing when the tab is hidden (rAF pauses).
  useEffect(() => {
    const c = canvas.current, h = host.current;
    if (!c || !h) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, dpr = Math.min(2, devicePixelRatio || 1);
    const size = () => { c.width = Math.round(h.clientWidth * dpr); c.height = Math.round(h.clientHeight * dpr); };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(h);
    const shown: Tilt = { x: 0, y: 0 }, t0 = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const i = input.current, want = i.pointer ?? i.phone ?? idleTilt((now - t0) / 1000, calm);
      shown.x += (want.x - shown.x) * 0.16; shown.y += (want.y - shown.y) * 0.16;
      // The buttons keep a strip at the bottom; the card stands above them.
      stage.current?.draw(shown, cardBox(c.width, c.height - (full ? 170 : 64) * dpr, full ? 0.92 : 0.86));
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [full]);
  useEffect(() => () => { stage.current?.close(); stage.current = null; }, []);

  // The phone's tilt: straight away where the browser allows it, after a tap where it asks first (iPhone).
  useEffect(() => {
    if (!matchMedia("(pointer: coarse)").matches || typeof DeviceOrientationEvent === "undefined") return;
    if (typeof askMotion() === "function") setAsk("ask");
    else listen();
    return () => removeEventListener("deviceorientation", onTilt);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  function onTilt(e: DeviceOrientationEvent) {
    if (e.beta == null || e.gamma == null) return;
    const i = input.current, now = { beta: e.beta, gamma: e.gamma }, angle = screen.orientation?.angle ?? 0;
    i.base = i.base ? follow(i.base, now) : now;
    i.phone = phoneTilt(now, i.base, angle);
  }
  function listen() { addEventListener("deviceorientation", onTilt); setAsk("on"); }
  async function turnOn() {
    const state = await askMotion()?.().catch(() => "denied");
    if (state === "granted") listen();
    else { setAsk("no"); toast("Tilt is off for this page", { description: "Drag the card instead. To use tilt, allow motion for this site in Safari's settings and open the link again." }); }
  }

  const move = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" || input.current.down) input.current.pointer = pointerTilt(e.clientX, e.clientY, host.current!.getBoundingClientRect());
  };
  const motion = ask === "ask" ? <button type="button" onClick={turnOn} className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-black transition hover:bg-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"><LuSmartphone className="size-4" aria-hidden />Tilt with your phone</button> : null;

  return (
    <div ref={host} className={cn("relative overflow-hidden bg-[#0b0b0e] select-none", full ? "touch-none" : "touch-pan-y", className)}
      onPointerMove={move} onPointerDown={(e) => { input.current.down = true; move(e); }}
      onPointerUp={() => { input.current.down = false; input.current.pointer = null; }} onPointerCancel={() => { input.current.down = false; input.current.pointer = null; }}
      onPointerLeave={() => { input.current.down = false; input.current.pointer = null; }}>
      <canvas ref={canvas} className="absolute inset-0 size-full" role="img" aria-label={`${kit.name} holo card${headline ? `: ${headline}` : ""}. Tilt or move the pointer to move the foil.`} />
      {!ready && (
        <div className="absolute inset-0 grid place-content-center p-6 text-center text-white" role="status">
          {problem ? <p className="max-w-sm text-base">{problem}</p> : <p className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm tabular-nums"><LuLoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />Casting your logo in chrome · {Math.round(progress * 100)}%</p>}
        </div>
      )}
      {ready && children(motion)}
    </div>
  );
}
