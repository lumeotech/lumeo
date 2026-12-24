"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { LuCheck, LuDownload, LuExternalLink, LuImageUp, LuLink, LuLoaderCircle, LuMaximize, LuScissors, LuShare2, LuX } from "react-icons/lu";
import { toast } from "sonner";
import { KitSwitcher } from "@/components/KitSwitcher";
import { Button } from "@/components/ui/button";
import { activeKitId, kitChoices, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { cleanGame, decodeGame, encodeGame, fitLogo } from "@/lib/game/link";
import { LOOP_SECONDS, pyramidLink, readPyramidLink, SIZES, templateSvg, type SizeId } from "@/lib/pyramid";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { Pills } from "../live/Live";
import { logoPixels, openLogo } from "../play/piece";
import { closePieces, cutPieces, drawHologram, type Pieces, type PyramidKit } from "./draw";

const MAX_UPLOAD = 2_000_000;
const VIDEO = [{ id: "1:1", name: "Square", w: 1080, h: 1080 }, { id: "16:9", name: "Wide", w: 1920, h: 1080 }] as const;
type VideoId = (typeof VIDEO)[number]["id"];
const store = () => { try { return localStorage.getItem(STUDIO_STORE_KEY); } catch { return null; } };
const kitOf = (c: KitChoice): PyramidKit => ({ name: c.kit.name, logo: c.kit.logo.src, colors: c.kit.colors.map((x) => x.value) });
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** /pyramid: with nothing in the address, the maker; with a kit or a packed logo, the hologram full screen. */
export default function Pyramid({ header, footer }: { header: React.ReactNode; footer: React.ReactNode }) {
  const [from, setFrom] = useState<{ kit: PyramidKit | null; maker: boolean } | null>(null);
  useEffect(() => {
    const want = readPyramidLink(location.search, location.hash);
    if (want.packed) {
      const s = decodeGame(want.packed);
      if (!s) return setFrom({ maker: false, kit: null });
      void openLogo(s.logo).then((src) => setFrom({ maker: false, kit: { name: s.game.name, logo: (src.pic as HTMLCanvasElement).toDataURL(), colors: s.game.colors } }));
    } else if (want.kit) {
      const c = kitChoices(store()).find((k) => k.id === want.kit);
      setFrom({ maker: false, kit: c ? kitOf(c) : null });
    } else setFrom({ maker: true, kit: null });
  }, []);

  if (!from) return <div className="min-h-svh bg-black" />;
  if (from.maker) return <>{header}<Maker />{footer}</>;
  if (!from.kit) {
    return (
      <>
        {header}
        <main className="mx-auto max-w-xl px-6 py-32">
          <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This hologram link is not complete</h1>
          <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied, or the kit only lives in the browser that made it. Ask for the link again, or make your own.</p>
          <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/pyramid">Make your own</a></Button>
        </main>
      </>
    );
  }
  return <Viewer kit={from.kit} />;
}

/** The logo cut into its glossy pieces, again when the logo or the colors change. */
function usePieces(kit: PyramidKit | null) {
  const [state, setState] = useState<{ key: string; pieces: Pieces | null } | null>(null);
  const key = kit ? `${kit.colors.join()}|${kit.logo}` : "";
  useEffect(() => {
    if (!kit) return;
    let gone = false, made: Pieces | null = null;
    openLogo(kit.logo).then((s) => (made = cutPieces(s.pic, s.w, s.h, kit.colors)), () => null).then((pieces) => { if (gone) closePieces(pieces); else setState({ key, pieces }); });
    return () => { gone = true; closePieces(made); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state?.key === key ? state : null;
}

/** Full screen for the stage (or covering the page where the browser cannot), with the screen kept awake. */
function useFull(box: React.RefObject<HTMLDivElement | null>) {
  const [full, setFull] = useState(false);
  const enter = useCallback(() => { setFull(true); void box.current?.requestFullscreen?.().catch(() => null); }, [box]);
  const leave = useCallback(() => { setFull(false); if (document.fullscreenElement) void document.exitFullscreen().catch(() => null); }, []);
  useEffect(() => {
    const change = () => { if (!document.fullscreenElement) setFull(false); };
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);
  useEffect(() => {
    if (!full) return;
    let lock: { release: () => Promise<void> } | null = null, on = true;
    // The hologram plays for minutes on a phone lying flat: the screen must not go to sleep.
    navigator.wakeLock?.request("screen").then((l) => { if (on) lock = l; else void l.release(); }, () => null);
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") leave(); };
    window.addEventListener("keydown", key);
    document.body.style.overflow = "hidden";
    return () => { on = false; void lock?.release().catch(() => null); window.removeEventListener("keydown", key); document.body.style.overflow = ""; };
  }, [full, leave]);
  return { full, enter, leave };
}

function Viewer({ kit }: { kit: PyramidKit }) {
  const [sent, setSent] = useState(false);
  const made = usePieces(kit), box = useRef<HTMLDivElement>(null), { full, enter, leave } = useFull(box);
  async function send() {
    const url = location.href;
    if (navigator.share) { try { await navigator.share({ title: `${kit.name} hologram`, url }); return; } catch (e) { if ((e as Error).name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(url); setSent(true); toast.success("Link copied"); } catch { toast.error("The browser did not allow copying. Copy the address from the address bar."); }
  }
  const pill = "inline-flex h-11 items-center justify-center gap-2 rounded-full bg-white/10 px-4 text-sm font-medium text-white ring-1 ring-white/15 transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";
  return (
    <main className="flex h-svh flex-col bg-black text-white">
      <h1 className="sr-only">{kit.name} as a phone hologram</h1>
      <Stage ref={box} made={made} kit={kit} full={full} onLeave={leave} className="min-h-0 flex-1" />
      <div className="flex shrink-0 flex-col items-center gap-3 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" className={pill} onClick={enter}><LuMaximize className="size-4" aria-hidden />Full screen</button>
          <button type="button" className={pill} onClick={send}>{sent ? <LuCheck className="size-4" aria-hidden /> : <LuShare2 className="size-4" aria-hidden />}Send it on</button>
          <a href="/pyramid" className={pill}>Make your own</a>
        </div>
        <p className="max-w-sm text-center text-[12px] leading-snug text-white/70">Made with <Link href="/" className="font-semibold underline underline-offset-2">Lumeo</Link>. Put a clear pyramid upside down on the middle of the screen. Anyone can make one of these; Lumeo has not checked who made it.</p>
      </div>
    </main>
  );
}

function Maker() {
  const [kits, setKits] = useState<KitChoice[]>([]);
  const [id, setId] = useState<string | null>(null);
  const [upload, setUpload] = useState<{ src: string; name: string } | null>(null);
  const [packed, setPacked] = useState<{ logo: string; bytes: Uint8Array } | null>(null);
  const [format, setFormat] = useState<VideoId>("1:1");
  const [size, setSize] = useState<SizeId>("phone");
  const [busy, setBusy] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null), { full, enter, leave } = useFull(box);

  useEffect(() => {
    const raw = store(), list = kitChoices(raw);
    setKits(list); setId(list.find((k) => k.id === activeKitId(raw))?.id ?? list[0].id);
  }, []);
  const choice = kits.find((k) => k.id === id) ?? null;
  // An uploaded logo takes the picked kit's colors.
  const kit: PyramidKit | null = choice ? (upload ? { ...kitOf(choice), name: upload.name, logo: upload.src } : kitOf(choice)) : null;
  const made = usePieces(kit);

  // A ready-made kit travels in the link by its id; an own kit or an uploaded logo inside it, as /play's games do.
  const own = !!upload || !!choice?.own, logoSrc = kit?.logo ?? "";
  useEffect(() => {
    if (!own || !logoSrc) return;
    let gone = false;
    openLogo(logoSrc).then((src) => { if (!gone) setPacked({ logo: logoSrc, bytes: fitLogo((side) => logoPixels(src, side)).bytes }); }, () => {});
    return () => { gone = true; };
  }, [own, logoSrc]);
  let link = "";
  if (kit && choice && typeof location !== "undefined") {
    if (!own) link = pyramidLink(location.origin, { id: choice.id });
    else if (packed?.logo === kit.logo) {
      const game = cleanGame({ name: kit.name, title: kit.name, message: "", url: "", colors: kit.colors, display: choice.kit.type.display, body: choice.kit.type.text, scene: null });
      if (game) link = pyramidLink(location.origin, { packed: encodeGame(game, packed.bytes) });
    }
  }

  function file(f: File | undefined) {
    if (!f) return;
    if (!/^image\/(png|svg\+xml|jpeg|webp)$/.test(f.type)) return void toast.error("Use an SVG, PNG, JPG or WebP file.");
    if (f.size > MAX_UPLOAD) return void toast.error("That file is over 2 MB. A logo file is usually much smaller.");
    const r = new FileReader();
    r.onload = () => { setUpload({ src: String(r.result), name: f.name.replace(/\.[^.]+$/, "").slice(0, 40) || "My logo" }); setCopied(false); };
    r.readAsDataURL(f);
  }

  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); toast.success("Link copied", { description: "Open it on the phone that holds the pyramid." }); }
    catch { toast.error("The browser did not allow copying", { description: "Open it full screen and copy the address from there." }); }
  }

  async function saveVideo() {
    const f = VIDEO.find((x) => x.id === format)!, p = made?.pieces;
    if (!p || !kit || busy !== null) return;
    setBusy(0);
    try {
      const { canMakeVideo, encode } = await import("../video");
      if (!canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d", { alpha: false })!;
      canvas.width = f.w; canvas.height = f.h;
      const out = await encode(canvas, LOOP_SECONDS, (t) => drawHologram(ctx, p, f.w, f.h, t), setBusy);
      await deliver(out.blob, `${slug(kit.name)}-hologram-${f.id.replace(":", "x")}.${out.ext}`);
    } catch (e) {
      toast.error((e as Error).message || "The video could not be made.");
    } finally {
      setBusy(null);
    }
  }

  async function saveTemplate() {
    const blob = new Blob([templateSvg(size, kit?.name ?? "Lumeo")], { type: "image/svg+xml" });
    await deliver(blob, `hologram-pyramid-${size}.svg`);
  }

  const s = SIZES[size];
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_23rem]">
      <Stage ref={box} made={made} kit={kit} full={full} onLeave={leave} className="h-[30rem] sm:h-[40rem] lg:h-[calc(100svh-4rem)]" />
      <div className="space-y-6 px-5 py-8 lg:h-[calc(100svh-4rem)] lg:overflow-y-auto lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Your logo,<br />floating on a phone</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Cut a small pyramid from clear plastic, stand it upside down on the screen and play this. Each face reflects one copy of your logo, so it seems to turn in the air inside.</p>
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium">Kit</p>
          <KitSwitcher items={kits.map((k) => ({ id: k.id, name: k.name, kit: k.kit, group: k.own ? "Your kits" : "Ready-made" }))} activeId={id} onPick={(v) => { setId(v); setUpload(null); setCopied(false); }} align="end" className="h-11 w-full px-3 text-sm" />
          <div className="flex gap-2">
            <label className="flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-secondary px-4 text-sm font-medium transition hover:bg-secondary/80 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/60">
              <input type="file" accept="image/svg+xml,image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => { file(e.target.files?.[0]); e.target.value = ""; }} />
              {upload ? <><img src={upload.src} alt="" className="h-6 max-w-16 object-contain" />Change the logo</> : <><LuImageUp className="size-4" aria-hidden />Use your own logo</>}
            </label>
            {upload && <Button variant="secondary" size="icon" className="size-11 rounded-full" aria-label="Back to the kit's logo" onClick={() => { setUpload(null); setCopied(false); }}><LuX aria-hidden /></Button>}
          </div>
          {upload && <p className="text-[13px] leading-relaxed text-muted-foreground">Drawn in the colors of {choice?.name}.</p>}
        </div>
        <div className="space-y-3">
          <Button className="h-12 w-full rounded-full text-base" disabled={!made?.pieces} onClick={enter}><LuMaximize aria-hidden />Play full screen</Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className="h-11 rounded-full" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy link"}</Button>
            <Button variant="secondary" className="h-11 rounded-full" disabled={!link} asChild={!!link}>{link ? <a href={link} target="_blank" rel="noopener"><LuExternalLink aria-hidden />Open it</a> : <span>Open it</span>}</Button>
          </div>
          <p className="text-[13px] leading-relaxed text-muted-foreground">Open the link on the phone or tablet that holds the pyramid. {own && link ? "Your logo is packed inside the link. Nothing is uploaded." : ""}</p>
        </div>
        <div className="space-y-3 border-t border-white/10 pt-6">
          <p className="text-sm font-medium">The pyramid</p>
          <Pills label="Pyramid size" value={size} options={(Object.keys(SIZES) as SizeId[]).map((k) => [k, SIZES[k].name] as const)} onChange={setSize} />
          <Button variant="secondary" className="h-11 w-full rounded-full" onClick={() => void saveTemplate()}><LuScissors aria-hidden />Cut template (SVG)</Button>
          <ol className="list-decimal space-y-1 pl-5 text-[13px] leading-relaxed text-muted-foreground">
            <li>Print it at actual size on A4 or Letter.</li>
            <li>Trace it on a clear sheet: a CD case or an overhead sheet. Each face is {s.top / 10} cm at the small end, {s.bottom / 10} cm at the open end, {s.height / 10} cm tall.</li>
            <li>Cut, fold, tape the seam, and stand the small end on the middle of the screen.</li>
          </ol>
        </div>
        <div className="space-y-3 border-t border-white/10 pt-6">
          <p className="text-sm font-medium">Save the loop</p>
          <Pills label="Video size" value={format} disabled={busy !== null} options={VIDEO.map((f) => [f.id, f.name] as const)} onChange={setFormat} />
          <Button className="h-11 w-full rounded-full" disabled={busy !== null || !made?.pieces} onClick={() => void saveVideo()}>{busy !== null ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuDownload aria-hidden />}{busy !== null ? `${Math.round(busy * 100)}%` : "Video loop"}</Button>
          <p className="text-[13px] leading-relaxed text-muted-foreground" aria-live="polite">An {LOOP_SECONDS} second loop, made in this browser: play it on repeat on any screen under the pyramid.</p>
        </div>
      </div>
    </main>
  );
}

/** The hologram playing live in its box, painted for the box's size; standing still with reduced motion. */
function Stage({ ref, made, kit, full, onLeave, className }: { ref: React.RefObject<HTMLDivElement | null>; made: { pieces: Pieces | null } | null; kit: PyramidKit | null; full: boolean; onLeave: () => void; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const pieces = made?.pieces ?? null;
  useEffect(() => {
    const c = canvas.current, host = ref.current;
    if (!c || !host || !pieces) return;
    const ctx = c.getContext("2d", { alpha: false })!, start = performance.now();
    let raf = 0;
    const draw = () => {
      const dpr = Math.min(2, devicePixelRatio || 1), w = Math.max(2, Math.round(host.clientWidth * dpr)), h = Math.max(2, Math.round(host.clientHeight * dpr));
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      const still = calm();
      drawHologram(ctx, pieces, w, h, (performance.now() - start) / 1000, still);
      raf = still ? 0 : requestAnimationFrame(draw);
    };
    draw();
    // Still frames are drawn again only when the box changes size.
    const ro = new ResizeObserver(() => { if (!raf) draw(); });
    ro.observe(host);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [pieces, ref]);

  const label = kit ? `${kit.name}'s logo four times around the center of a black screen, turning slowly, for a hologram pyramid.` : "Hologram";
  return (
    <div ref={ref} className={cn("relative overflow-hidden bg-black", full ? "fixed inset-0 z-[100] h-dvh" : className)}>
      <canvas ref={canvas} className="absolute inset-0 size-full" role="img" aria-label={label} />
      {!made && <div className="absolute inset-0 grid place-content-center text-white" role="status"><p className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm"><LuLoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />Cutting the logo</p></div>}
      {made && !made.pieces && <div className="absolute inset-0 grid place-content-center p-6 text-center text-white" role="status"><p className="max-w-sm text-base">This logo has no shape to show. Try a logo file with a clear outline.</p></div>}
      {full && <button type="button" onClick={onLeave} aria-label="Leave full screen" className="absolute top-[max(0.75rem,env(safe-area-inset-top))] right-3 grid size-11 place-content-center rounded-full text-white/40 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><LuX className="size-5" aria-hidden /></button>}
    </div>
  );
}
