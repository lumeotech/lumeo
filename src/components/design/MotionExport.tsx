"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuDownload, LuLoaderCircle } from "react-icons/lu";
import type { FrameReport } from "@/lib/design/checks";
import { GIF_DEFAULT, GIF_FPS, GIF_WIDTHS, exportName, gifAdvice, gifSize } from "@/lib/design/gif";
import { MATERIALS, isCastLook, type CastLook } from "@/lib/design/materials";
import type { Doc } from "@/lib/design/model";
import { STICKERS, STICKER_LABEL, STICKER_PX, STICKER_SECONDS, STICKER_SIDE, lostOn, type Sticker, type StickerFile } from "@/lib/design/sticker";
import { planOf, scenesOf, timeline, videoSizeFor, type VideoPlan } from "@/lib/design/timeline";
import type { Kit, LogoInk } from "@/lib/kit";
import { cn } from "@/lib/utils";
import { saveBlob } from "../export";
import { Section, Seg } from "./Panels";

/** Moving pictures beside the MP4: the video as a GIF, and the kit's logo as a looping sticker. */

const note = "text-xs text-muted-foreground";
const size = (bytes: number) => (bytes >= 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`);

function Make({ label, busy, primary, icon, disabled, onClick }: { label: string; busy: number | null; primary?: boolean; icon?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled || busy !== null}
      className={cn("flex h-8 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-medium tabular-nums transition disabled:opacity-40 max-md:h-11",
        primary ? "bg-primary font-semibold text-primary-foreground hover:bg-white" : "bg-white/[0.06] text-foreground/90 ring-1 ring-white/10 hover:bg-white/[0.1]")}>
      {busy !== null ? <LuLoaderCircle aria-hidden="true" className="size-3.5 animate-spin motion-reduce:animate-none" /> : icon && <LuDownload aria-hidden="true" className="size-3.5" />}{busy !== null ? `${busy}%` : label}
    </button>
  );
}

const Saved = ({ file }: { file: { name: string; bytes: number } | null }) => (
  <p aria-live="polite" className={cn("flex items-center gap-1.5 text-xs text-emerald-300", !file && "sr-only")}>
    {file && <><LuCheck aria-hidden="true" className="size-3.5 shrink-0" /><span className="min-w-0 [overflow-wrap:anywhere]">{file.name}</span><span className="shrink-0 font-mono">{size(file.bytes)}</span></>}
  </p>
);

export function GifPanel({ doc, kit, frameId, reports }: { doc: Doc; kit: Kit; frameId: string | null; reports: Record<string, FrameReport> }) {
  const [play, setPlay] = useState<"all" | "one">("all");
  const [width, setWidth] = useState(GIF_DEFAULT.width);
  const [fps, setFps] = useState(GIF_DEFAULT.fps);
  const [guess, setGuess] = useState<{ bytes: number } | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [file, setFile] = useState<{ name: string; bytes: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const count = useMemo(() => scenesOf(doc, doc.video, frameId).length, [doc, frameId]);
  const plan = useMemo<VideoPlan | undefined>(() => {
    if (play === "all" || !frameId) return doc.video;
    const own = scenesOf(doc, doc.video, frameId).find((s) => s.frame === frameId);
    // On its own, a frame's captions are its own words: the voice-over tells the whole story from its start.
    return { ...planOf(doc), voice: null, scenes: [{ frame: frameId, seconds: own?.seconds ?? null, transition: "cut" }] };
  }, [doc, frameId, play]);
  const { scenes, total } = useMemo(() => timeline(doc, plan, frameId), [doc, plan, frameId]);
  const failing = scenes.filter((s) => !reports[s.frame]?.pass);
  const shown = doc.nodes[scenes[0]?.frame];
  const full = shown ? videoSizeFor(shown.w, shown.h) : null;
  const px = full ? gifSize(full.width, full.height, width) : null;
  const ready = scenes.length > 0 && !failing.length;

  // The size, from a sample of the frames encoded for real, once the design has been still for a moment.
  useEffect(() => {
    setGuess(null); setFile(null); setError(null);
    if (!ready) return;
    let live = true;
    const id = window.setTimeout(async () => {
      try {
        const [v, g] = await Promise.all([import("./video-render"), import("./gif-render")]);
        const player = await v.openPlayer(doc, kit, plan, frameId);
        const bytes = live ? await g.estimateVideoGif(player, width, fps, () => live) : null;
        if (live && bytes) setGuess({ bytes });
      } catch (e) {
        if (live) setError((e as Error).message);
      }
    }, 500);
    return () => { live = false; window.clearTimeout(id); };
  }, [doc, kit, plan, frameId, width, fps, ready]);

  async function save() {
    setBusy(0); setError(null); setFile(null);
    try {
      const [v, g] = await Promise.all([import("./video-render"), import("./gif-render")]);
      const made = await g.videoGif(await v.openPlayer(doc, kit, plan, frameId), width, fps, (p) => setBusy(Math.round(p * 100)));
      const name = exportName(kit.name, made, "video", "gif");
      saveBlob(made.blob, name);
      setFile({ name, bytes: made.blob.size });
    } catch (e) {
      setError((e as Error).message || "The GIF could not be made.");
    } finally {
      setBusy(null);
    }
  }

  if (!scenes.length) return null;
  const advice = guess && px ? gifAdvice({ bytes: guess.bytes, frames: Math.round(total * fps), width, seconds: total, fps }) : null;
  return (
    <Section title="GIF">
      {count > 1 && frameId && <Seg label="What plays" value={play} onChange={setPlay} options={[["all", `All ${count} scenes`], ["one", "This frame"]] as const} />}
      <Seg label="Width" value={String(width)} onChange={(v) => setWidth(Number(v))} options={GIF_WIDTHS.map((w) => [String(w), `${w} px`] as const)} />
      <Seg label="Frames a second" value={String(fps)} onChange={(v) => setFps(Number(v))} options={GIF_FPS.map((f) => [String(f), `${f} fps`] as const)} />
      {failing.length > 0
        ? <p className="text-xs text-rose-200/90">{failing.map((s) => doc.nodes[s.frame].name).join(", ")} {failing.length > 1 ? "break" : "breaks"} the kit&apos;s rules. Fix {failing.length > 1 ? "them" : "it"} in Checks to export.</p>
        : <p aria-live="polite" className={cn(note, "tabular-nums")}>{px && `${px.width} × ${px.height}`} · {total.toFixed(1)} s · {guess ? `about ${size(guess.bytes)}` : error ? "size unknown" : "estimating the size…"}</p>}
      {advice && <p className="text-xs text-amber-200/90">{advice}</p>}
      <div className="grid"><Make primary icon label="Save GIF" busy={busy} disabled={!ready} onClick={() => void save()} /></div>
      <Saved file={file} />
      {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
      <p className={note}>Loops, without sound. Same scenes and motion as the video.</p>
    </Section>
  );
}

const FINISHES = MATERIALS.flatMap((m) => (isCastLook(m.look) ? [[m.look, m.name] as const] : []));
const KIND: Record<StickerFile, string> = { webm: "telegram", webp: "sticker", gif: "sticker" };

export function StickerPanel({ kit }: { kit: Kit }) {
  const [kind, setKind] = useState<Sticker>("draw");
  const [look, setLook] = useState<CastLook>("holo");
  const [busy, setBusy] = useState<{ file: StickerFile; p: number } | null>(null);
  const [file, setFile] = useState<{ name: string; bytes: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ink, setInk] = useState<LogoInk>();
  const [telegram, setTelegram] = useState<boolean | null>(null);
  const light = useRef<HTMLCanvasElement>(null), dark = useRef<HTMLCanvasElement>(null);
  useEffect(() => { void import("./sticker-render").then((m) => m.canTelegram()).then(setTelegram, () => setTelegram(false)); }, []);

  // The loop itself, on a light and a dark chat. Reduced motion: the logo at rest.
  const making = busy !== null;
  useEffect(() => {
    if (!kit.logo.src || making) return;
    let live = true, raf = 0, close = () => {};
    void import("./sticker-render").then((m) => m.openSticker(kit, kind, 256, look)).then((art) => {
      if (!live) return art.close();
      close = art.close;
      setInk(art.ink);
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches, t0 = performance.now();
      const tick = () => {
        const a = light.current?.getContext("2d"), b = dark.current?.getContext("2d");
        if (!a || !b) return;
        const { top, bottom } = a.canvas.getBoundingClientRect();
        if (still || (bottom > 0 && top < window.innerHeight)) { // scrolled away: nothing to draw
          art.draw(a, still ? 0 : ((performance.now() - t0) / 1000) % art.seconds);
          b.clearRect(0, 0, b.canvas.width, b.canvas.height);
          b.drawImage(a.canvas, 0, 0);
        }
        if (!still) raf = requestAnimationFrame(tick);
      };
      tick();
    }).catch((e) => { if (live) setError((e as Error).message); });
    return () => { live = false; cancelAnimationFrame(raf); close(); };
  }, [kit, kind, look, making]);
  useEffect(() => { setFile(null); setError(null); }, [kit, kind, look]);

  async function save(as: StickerFile) {
    setBusy({ file: as, p: 0 }); setError(null); setFile(null);
    try {
      const { makeSticker } = await import("./sticker-render");
      const blob = await makeSticker(kit, kind, look, as, (p) => setBusy({ file: as, p: Math.round(p * 100) }));
      const name = exportName(kit.name, { width: STICKER_PX[as], height: STICKER_PX[as] }, `${KIND[as]}-${kind}${kind === "turn" ? `-${look}` : ""}`, as);
      saveBlob(blob, name);
      setFile({ name, bytes: blob.size });
    } catch (e) {
      setError((e as Error).message || "The sticker could not be made.");
    } finally {
      setBusy(null);
    }
  }

  if (!kit.logo.src) return <Section title="Logo sticker"><p className={note}>Add a logo to this kit first.</p></Section>;
  const lost = kind === "turn" ? [] : lostOn(ink), at = (f: StickerFile) => (busy?.file === f ? busy.p : null);
  return (
    <Section title="Logo sticker">
      <Seg label="Motion" value={kind} onChange={(k) => { if (!busy) setKind(k); }} options={STICKERS.map((k) => [k, STICKER_LABEL[k]] as const)} />
      {kind === "turn" && <Seg label="Finish" value={look} onChange={(l) => { if (!busy) setLook(l); }} options={FINISHES} />}
      <div className="grid grid-cols-2 gap-1.5">
        <canvas ref={light} width={256} height={256} role="img" aria-label={`${STICKER_LABEL[kind]} on a light chat`} className="aspect-square w-full rounded-md bg-white p-3" />
        <canvas ref={dark} width={256} height={256} role="img" aria-label={`${STICKER_LABEL[kind]} on a dark chat`} className="aspect-square w-full rounded-md bg-[#17212B] p-3" />
      </div>
      {lost.length > 0 && <p className="text-xs text-amber-200/90">This logo is hard to see on {lost.join(" and ")} chats. Glossy turn shows on both.</p>}
      <div className="grid grid-cols-3 gap-1.5">
        <Make primary label="Telegram" busy={at("webm")} disabled={!telegram || making} onClick={() => void save("webm")} />
        <Make label="WebP" busy={at("webp")} disabled={making} onClick={() => void save("webp")} />
        <Make label="GIF" busy={at("gif")} disabled={making} onClick={() => void save("gif")} />
      </div>
      <Saved file={file} />
      {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
      {telegram === false && <p className="text-xs text-amber-200/90">This browser cannot make the see-through WebM that Telegram asks for. Use a recent Chrome or Edge on a computer.</p>}
      <p className={note}>{STICKER_SECONDS[kind]} s, see-through, {STICKER_SIDE} × {STICKER_SIDE}. Telegram gets a WebM under 256 KB for its @Stickers bot. GIF plays everywhere, at {STICKER_PX.gif} × {STICKER_PX.gif} and with hard edges; WebP keeps them soft.</p>
    </Section>
  );
}
