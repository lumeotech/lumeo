"use client";

import { useEffect, useRef, useState } from "react";
import { LuDownload, LuFilm, LuLoaderCircle, LuRotateCcw, LuVolume2, LuVolumeX } from "react-icons/lu";
import { toast } from "sonner";
import { contrast } from "@/lib/color";
import type { Shared } from "@/lib/game/link";
import { lookOf, type Look } from "@/lib/game/look";
import { wrongShapes } from "@/lib/game/shape";
import type { FontKey } from "@/lib/kit";
import { dominantColors } from "@/lib/palette-extract";
import { cn } from "@/lib/utils";
import { saveBlob, slug } from "../export";
import { FONT_VAR } from "../render";
import { canMakeVideo } from "../video";
import type { Engine, Result } from "./engine";
import { readWords } from "./hud";
import { makePiece, openLogo } from "./piece";

const bestKey = (seed: number) => `lumeo.play.best.${seed}`;
const readBest = (seed: number) => { try { return Number(localStorage.getItem(bestKey(seed))) || 0; } catch { return 0; } };
const later = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const family = (f: FontKey) => `var(${FONT_VAR[f]})`;

/** The game itself, in the kit's own colors and type: the same for the brand that made it and for whoever opens the link. */
export default function GameStage({ shared, className, children }: { shared: Shared; className?: string; /** Shown with the start and end screens. */ children?: React.ReactNode }) {
  const { game, logo } = shared;
  const gl = useRef<HTMLCanvasElement>(null), top = useRef<HTMLCanvasElement>(null), engine = useRef<Engine | null>(null), again = useRef<HTMLButtonElement>(null);
  const [look, setLook] = useState<Look>(() => lookOf(game.name, game.colors, game.scene, dominantColors(logo.rgba)[0]?.hex ?? game.colors[1]));
  const [phase, setPhase] = useState<"loading" | "ready" | "playing" | "over" | "failed">("loading");
  const [result, setResult] = useState<(Result & { best: number; record: boolean }) | null>(null);
  const [sound, setSound] = useState(false);
  const [busy, setBusy] = useState<{ what: string; done: number } | null>(null);
  const [mark, setMark] = useState("");

  const world = JSON.stringify([game.name, game.colors, game.scene]), words = JSON.stringify(game);
  useEffect(() => {
    let gone = false, mine: Engine | null = null;
    const next = lookOf(game.name, game.colors, game.scene, dominantColors(logo.rgba)[0]?.hex ?? game.colors[1]);
    setPhase("loading"); setLook(next); setSound(false); setResult(null); setBusy(null);
    (async () => {
      const src = await openLogo(logo);
      setMark((src.pic as HTMLCanvasElement).toDataURL());
      await later(60); // the loading picture is on screen before the work starts
      if (gone) return;
      const { piece, ink } = makePiece(src, game.colors[1]), [{ openEngine }, w] = await Promise.all([import("./engine"), readWords(game, next)]);
      if (gone || !gl.current || !top.current) return;
      mine = await openEngine(gl.current, top.current, { look: next, piece, ink, wrong: wrongShapes(piece.field) }, w, (r) => {
        const had = readBest(next.seed), best = Math.max(had, r.score);
        try { localStorage.setItem(bestKey(next.seed), String(best)); } catch { /* a browser that keeps nothing: the best score lasts as long as the page */ }
        setResult({ ...r, best, record: r.score > had && had > 0 });
        setPhase("over");
      });
      if (gone) return mine.dispose();
      engine.current = mine;
      setPhase("ready");
    })().catch((e) => { console.warn("[play]", e); if (!gone) setPhase("failed"); });
    return () => { gone = true; engine.current = null; mine?.dispose(); };
    // The words can change without building the world again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world, logo]);
  useEffect(() => { let gone = false; void readWords(game, look).then((w) => { if (!gone) engine.current?.words(w); }); return () => { gone = true; }; /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [words, look, phase]);

  const start = () => { if (!engine.current || busy) return; engine.current.start(); setPhase("playing"); (document.activeElement as HTMLElement | null)?.blur(); };
  const live = useRef({ phase, start });
  useEffect(() => { live.current = { phase, start }; });
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || !["Space", "Enter", "ArrowUp"].includes(e.code) || (e.target as HTMLElement).closest?.("input, textarea, select, button, a, [contenteditable], [role=dialog]")) return;
      if (live.current.phase === "playing") { e.preventDefault(); engine.current?.tap(); } else if (live.current.phase === "ready" && e.code !== "ArrowUp") { e.preventDefault(); live.current.start(); }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  // The next run is one key away, but not by the tap that was meant for the last wall.
  useEffect(() => { if (phase !== "over") return; const t = setTimeout(() => again.current?.focus({ preventScroll: true }), 650); return () => clearTimeout(t); }, [phase]);

  async function make(what: string, f: (e: Engine, r: Result) => Promise<{ blob: Blob; name: string }>) {
    if (!engine.current || !result || busy) return;
    setBusy({ what, done: 0 });
    await later(50); // the button shows it is working before the drawing starts
    try {
      const { blob, name } = await f(engine.current, result), file = new File([blob], name, { type: blob.type });
      // On a phone the share sheet can post it or put it in the photos; a download would only land in a folder.
      const sheet = matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] });
      if (sheet) await navigator.share({ files: [file] }).catch((e: Error) => { if (e.name !== "AbortError") saveBlob(blob, name); });
      else { saveBlob(blob, name); toast.success("Saved to your downloads", { description: name }); }
    } catch (e) { toast.error("That did not work", { description: (e as Error).message }); } finally { setBusy(null); }
  }
  const file = `${slug(game.name)}-game-${result?.score ?? 0}`;
  const clip = (name: string, size: [number, number]) => make(name, async (e, r) => { const v = await e.clip(r, size, (done) => setBusy({ what: name, done })); return { blob: v.blob, name: `${file}-${name.replace(":", "x")}.${v.ext}` }; });

  const on = contrast("#FFFFFF", look.walls[0]) >= 4.5 || contrast("#FFFFFF", look.walls[0]) > contrast("#0B0A0A", look.walls[0]) ? "#FFFFFF" : "#0B0A0A";
  const main = "inline-flex h-14 items-center justify-center gap-2.5 rounded-full bg-[var(--wall)] px-8 text-lg font-semibold text-[var(--on)] outline-none transition active:scale-[0.97] hover:brightness-110 focus-visible:ring-4 focus-visible:ring-[var(--ink)] disabled:opacity-60";
  const side = "inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[color-mix(in_srgb,var(--ink)_14%,var(--ground))] px-5 text-sm font-medium text-[var(--ink)] outline-none transition active:scale-[0.97] hover:bg-[color-mix(in_srgb,var(--ink)_22%,var(--ground))] focus-visible:ring-2 focus-visible:ring-[var(--ink)] disabled:opacity-60";
  const work = (what: string, icon: React.ReactNode) => (busy?.what === what ? <LuLoaderCircle className="size-4 animate-spin" aria-hidden /> : icon);
  const host = game.url ? new URL(game.url).host : "";

  return (
    <section aria-label={`${game.title}, a game`} onPointerDown={(e) => { if (phase === "playing" && e.isPrimary && !(e.target as HTMLElement).closest("button, a")) { e.preventDefault(); engine.current?.tap(); } }}
      className={cn("relative isolate overflow-hidden select-none", phase === "playing" ? "cursor-pointer touch-none" : "touch-pan-y", className)}
      style={{ "--ground": look.ground, "--ink": look.text, "--wall": look.walls[0], "--on": on, background: look.ground, color: look.text, fontFamily: family(game.body) } as React.CSSProperties}>
      <canvas ref={gl} className="absolute inset-0 size-full" aria-hidden="true" />
      <canvas ref={top} className="pointer-events-none absolute inset-0 size-full" aria-hidden="true" />

      {(phase === "loading" || phase === "failed") && (
        <div className="absolute inset-0 grid place-content-center justify-items-center gap-6 bg-[var(--ground)] p-6 text-center" role="status">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {mark && <img src={mark} alt="" className={cn("h-24 max-w-52 object-contain", phase === "loading" && "motion-safe:animate-pulse")} />}
          <p className="max-w-xs text-base">{phase === "loading" ? "Building the game…" : "This browser could not start the game. It needs WebGL 2: try a recent Chrome, Edge, Firefox or Safari."}</p>
        </div>
      )}

      {phase === "ready" && (
        <div className="absolute inset-0 flex flex-col justify-end bg-[linear-gradient(to_top,var(--ground)_8%,color-mix(in_srgb,var(--ground)_70%,transparent)_38%,transparent_66%)] p-6 sm:p-10">
          <h2 className="max-w-3xl text-[clamp(2.5rem,7vw,5.5rem)] leading-[0.95] font-extrabold tracking-[-0.035em] text-balance break-words" style={{ fontFamily: family(game.display) }}>{game.title}</h2>
          <p className="mt-3 max-w-md text-base text-balance sm:text-lg">Tap when the logo fits the opening. You have 40 seconds.</p>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3"><button type="button" className={main} onClick={start}>Play</button><span className="hidden text-sm opacity-80 [@media(hover:hover)]:inline">or press Space</span></div>
          {children}
        </div>
      )}

      {phase === "over" && result && (
        <div className="absolute inset-0 flex flex-col justify-end overflow-y-auto bg-[color-mix(in_srgb,var(--ground)_82%,transparent)] p-6 sm:p-10">
          <p className="text-base font-medium sm:text-lg" aria-live="polite">{result.record ? "Your best yet" : result.best > result.score ? `Your best is ${result.best.toLocaleString("en-US")}` : "Your score"}</p>
          <p className="mt-1 text-[clamp(4rem,15vw,10rem)] leading-[0.9] font-extrabold tracking-[-0.04em] tabular-nums" style={{ fontFamily: family(game.display) }}>{result.score.toLocaleString("en-US")}</p>
          <p className="mt-3 text-base sm:text-lg">{result.passed} {result.passed === 1 ? "wall" : "walls"}, {result.perfect} perfect</p>
          {(game.message || host) && (
            <div className="mt-5 max-w-xl text-xl leading-snug font-medium text-balance break-words sm:text-2xl">
              {game.message && <p>{game.message}</p>}
              {host && <a href={game.url} target="_blank" rel="noopener noreferrer nofollow ugc" className="mt-1.5 inline-block break-all underline decoration-2 underline-offset-4 hover:decoration-4">{host}</a>}
            </div>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <button ref={again} type="button" className={main} onClick={start} disabled={!!busy}><LuRotateCcw className="size-5" aria-hidden />Play again</button>
            <button type="button" className={side} disabled={!!busy} onClick={() => make("card", async (e, r) => ({ blob: await e.card(r), name: `${file}.png` }))}>{work("card", <LuDownload className="size-4" aria-hidden />)}Score card</button>
            {canMakeVideo() && ([["16:9", [1920, 1080]], ["9:16", [1080, 1920]]] as [string, [number, number]][]).map(([name, size]) => (
              <button key={name} type="button" className={side} disabled={!!busy} onClick={() => clip(name, size)}>{work(name, <LuFilm className="size-4" aria-hidden />)}{busy?.what === name ? <span className="tabular-nums">{Math.round(busy.done * 100)}%</span> : `Clip ${name}`}</button>
            ))}
          </div>
          {children}
        </div>
      )}

      {phase !== "loading" && phase !== "failed" && (
        <button type="button" aria-label="Sound" aria-pressed={sound} title={sound ? "Sound is on" : "Sound is off"} onClick={(e) => { engine.current?.sound(!sound); setSound(!sound); if (e.detail) e.currentTarget.blur(); }}
          className="absolute right-3 bottom-3 grid size-11 place-items-center rounded-full bg-[color-mix(in_srgb,var(--ink)_14%,var(--ground))] text-[var(--ink)] outline-none transition hover:brightness-125 focus-visible:ring-2 focus-visible:ring-[var(--ink)] sm:right-5 sm:bottom-5">
          {sound ? <LuVolume2 className="size-5" aria-hidden /> : <LuVolumeX className="size-5" aria-hidden />}
        </button>
      )}
    </section>
  );
}
