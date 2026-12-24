"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuDownload, LuLoaderCircle, LuPause, LuPlay, LuX } from "react-icons/lu";
import type { FrameReport } from "@/lib/design/checks";
import { LENGTHS, MIN_STEPS, makingAt, planMaking, stepsOf, type Length } from "@/lib/design/making";
import type { Doc } from "@/lib/design/model";
import { scenesOf } from "@/lib/design/timeline";
import type { Kit } from "@/lib/kit";
import { cn } from "@/lib/utils";
import { saveBlob, slug } from "../export";
import { canMakeVideo } from "../video";
import { makingSize, openMaking } from "./making-render";
import { Modal } from "./Overlays";
import { Seg } from "./Panels";
import { renderVideo } from "./video-render";

const note = "text-xs leading-relaxed text-muted-foreground";
const size = (bytes: number) => (bytes >= 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`);
type Open = Awaited<ReturnType<typeof openMaking>>;

/**
 * The making-of (lib/design/making.ts): the design's own steps played as a short video that ends on the finished frame.
 * `states` is every state the editor still knows, oldest first; `kept` is false when this browser would not store them.
 */
export default function MakingOf({ states, kit, first, reports, kept, onClose }: { states: Doc[]; kit: Kit; first: string; reports: Record<string, FrameReport>; kept: boolean; onClose: () => void }) {
  const doc = states[states.length - 1];
  const family = useMemo(() => scenesOf(doc, undefined, first).map((s) => s.frame), [doc, first]);
  const [all, setAll] = useState(false);
  const [length, setLength] = useState<Length>(10);
  const [pointer, setPointer] = useState(true);
  const frames = useMemo(() => (all ? family : [first]), [all, family, first]);
  const steps = useMemo(() => stepsOf(states, kit, frames), [states, kit, frames]);
  const making = useMemo(() => (steps.length >= MIN_STEPS ? planMaking(steps, doc, kit, frames, length) : null), [steps, doc, kit, frames, length]);
  const px = making && makingSize(making);

  const [player, setPlayer] = useState<Open | null>(null);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const [file, setFile] = useState<{ name: string; bytes: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [calm, setCalm] = useState(false);
  const screen = useRef<HTMLCanvasElement>(null), alive = useRef(true), show = useRef(pointer);
  show.current = pointer;
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); onClose(); }
      if (e.key !== "Tab") return;
      // Tab stays in the dialog.
      const all = [...(document.querySelector("[role=dialog][aria-label=Making-of]")?.querySelectorAll<HTMLElement>("button:enabled, input:enabled") ?? [])], at = all.indexOf(document.activeElement as HTMLElement), end = e.shiftKey ? 0 : all.length - 1;
      if (all.length && (at < 0 || at === end)) { e.preventDefault(); all[e.shiftKey ? all.length - 1 : 0].focus(); }
    };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [onClose]);

  // Another length or set of frames: load what it draws, then play it once from the start.
  useEffect(() => {
    let live = true;
    setPlayer(null); setPlaying(false); setT(0); setFile(null); setError(null);
    if (!making) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setCalm(still);
    openMaking(making, kit, show.current).then((p) => { if (!live) return; setPlayer(p); if (still) setT(p.total); else setPlaying(true); }, (e) => { if (live) setError((e as Error).message || "The making-of could not be drawn."); });
    return () => { live = false; };
  }, [making, kit]);
  useEffect(() => {
    const c = screen.current;
    if (!c || !player || busy !== null) return;
    const k = Math.min(1, 1280 / Math.max(player.width, player.height)), w = Math.round(player.width * k), h = Math.round(player.height * k);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    player.pointer = pointer;
    player.draw(c.getContext("2d")!, t);
  }, [player, t, pointer, busy]);
  useEffect(() => {
    if (!playing || !player) return;
    const from = t >= player.total - 0.05 ? 0 : t, t0 = performance.now();
    let raf = 0;
    const tick = () => {
      const now = from + (performance.now() - t0) / 1000;
      if (now >= player.total) { setT(player.total); setPlaying(false); return; }
      setT(now);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, player]);

  const failing = frames.filter((id) => !reports[id]?.pass).map((id) => doc.nodes[id]?.name ?? "A frame");
  async function save() {
    if (!player) return;
    setBusy(0); setPlaying(false); setFile(null); setError(null);
    try {
      player.pointer = pointer;
      const v = await renderVideo(player, null, (p) => { if (!alive.current) throw new Error("closed"); setBusy(Math.round(p * 100)); });
      const name = `${slug(doc.name)}-making-of.${v.ext}`;
      saveBlob(v.blob, name);
      setFile({ name, bytes: v.blob.size });
    } catch (e) {
      if (alive.current) setError((e as Error).message || "The video could not be made.");
    } finally {
      if (alive.current) setBusy(null);
    }
  }

  const shot = making && player ? makingAt(making, kit, t) : null, total = making?.total ?? 1;
  const canSave = canMakeVideo();
  return (
    <Modal onClose={onClose} label="Making-of" className="top-[4vh] max-h-[92dvh] w-[min(1120px,calc(100vw-24px))] overflow-y-auto">
      <div className="flex h-12 items-center justify-between border-b border-white/[0.07] pr-2 pl-4">
        <h2 className="text-sm font-medium">Making-of</h2>
        <button type="button" autoFocus onClick={onClose} aria-label="Close the making-of" className="grid size-11 place-items-center rounded-lg text-muted-foreground hover:bg-white/[0.06] hover:text-foreground"><LuX aria-hidden="true" className="size-4" /></button>
      </div>
      {!making ? (
        <div className="grid place-items-center gap-2 px-6 py-16 text-center">
          <p className="text-base font-medium">{steps.length ? `Only ${steps.length} step${steps.length > 1 ? "s" : ""} to show so far` : "No steps to show yet"}</p>
          <p className="max-w-md text-sm text-muted-foreground">A making-of needs at least {MIN_STEPS} changes you can see in this frame. Add, move or recolor a few things, then open it again.</p>
          {family.length > 1 && !all && <button type="button" onClick={() => setAll(true)} className="mt-2 h-11 rounded-lg bg-white/[0.08] px-4 text-sm font-medium hover:bg-white/[0.13]">Use all {family.length} frames</button>}
        </div>
      ) : (
        <div className="md:grid md:grid-cols-[minmax(0,1fr)_17.5rem]">
          <div className="min-w-0 p-3 md:p-4">
            <div className="relative grid h-[min(52dvh,560px)] grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] place-items-center overflow-hidden rounded-lg bg-black/45 max-md:h-[38dvh]">
              <canvas ref={screen} role="img" aria-label={shot && shot.index >= 0 ? `Step ${shot.index + 1}: ${making.steps[shot.index].name}` : "The finished design"} className="max-h-full max-w-full" />
              {!player && !error && <p role="status" className="absolute flex items-center gap-2 text-[13px] text-muted-foreground"><LuLoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" />Reading your steps</p>}
            </div>
            <div className="mt-3 flex items-center gap-3">
              <button type="button" aria-label={playing ? "Pause" : "Play"} disabled={!player || busy !== null} onClick={() => setPlaying((p) => !p)} className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground hover:bg-white disabled:opacity-40">
                {playing ? <LuPause aria-hidden="true" className="size-4" /> : <LuPlay aria-hidden="true" className="size-4 translate-x-px" />}
              </button>
              <div className="relative min-w-0 flex-1">
                {/* One notch per step, so the work reads on the bar. */}
                <div aria-hidden="true" className="pointer-events-none absolute inset-x-2 top-0 h-2.5">
                  {making.steps.map((s, i) => <span key={i} className={cn("absolute top-0 h-2.5 w-px", shot && shot.index >= i ? "bg-orange-300" : "bg-white/30")} style={{ left: `${(s.start / total) * 100}%` }} />)}
                </div>
                <input type="range" min={0} max={total} step={1 / 30} value={Math.min(t, total)} disabled={!player || busy !== null} aria-label="Scrub" aria-valuetext={`${t.toFixed(1)} of ${total} seconds`} onChange={(e) => { setPlaying(false); setT(Number(e.target.value)); }} className="block h-11 w-full accent-orange-400" />
              </div>
              <span className="w-[74px] shrink-0 text-right font-mono text-[11px] text-muted-foreground tabular-nums">{t.toFixed(1)} / {total.toFixed(1)}</span>
            </div>
            <p className="mt-1 flex h-5 items-center gap-2 truncate text-[13px]">
              {shot && (shot.index >= 0
                ? <><span className="font-mono text-[11px] text-muted-foreground tabular-nums">{shot.index + 1}/{making.steps.length}</span><span className="truncate">{making.steps[shot.index].name}</span></>
                : <span className="text-muted-foreground">Finished</span>)}
            </p>
          </div>
          <div className="flex flex-col gap-4 border-white/[0.07] p-4 max-md:border-t md:border-l">
            {family.length > 1 && <div className="space-y-1.5"><p className="text-xs font-medium">Shows</p><Seg label="Shows" value={all ? "all" : "one"} onChange={(v) => setAll(v === "all")} options={[["one", "This frame"], ["all", `All ${family.length} frames`]] as const} /></div>}
            <div className="space-y-1.5"><p className="text-xs font-medium">Length</p><Seg label="Length" value={String(length)} onChange={(v) => setLength(Number(v) as Length)} options={LENGTHS.map((s) => [String(s), `${s} s`] as const)} /></div>
            <label className="flex min-h-11 items-center gap-2 text-[13px] md:min-h-0">
              <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={pointer} onChange={(e) => setPointer(e.target.checked)} />Show the pointer and what changes
            </label>
            <p className={note}>
              {making.left ? `${making.steps.length} of your ${steps.length} steps fit in ${length} s, picked evenly.` : `${steps.length} steps.`} Undone work is left out; nudges and typing are joined.{" "}
              {kept ? "The steps stay in this browser after a reload, but do not travel in a .lumeo file." : "This browser would not store them, so they last until this tab closes."}
            </p>
            {calm && <p className={note}>Reduced motion is on, so it does not play by itself.</p>}
            <div className="mt-auto space-y-2">
              {failing.length > 0 && <p className="text-xs text-rose-200/90">{failing.join(", ")} {failing.length > 1 ? "break" : "breaks"} the kit&apos;s rules. Fix {failing.length > 1 ? "them" : "it"} in Checks to save the video.</p>}
              {!canSave && <p className="text-xs text-rose-200/90">This browser cannot make videos. Try a recent Chrome, Edge or Safari.</p>}
              <button type="button" disabled={!player || busy !== null || failing.length > 0 || !canSave} onClick={() => void save()} className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary text-[13px] font-semibold text-primary-foreground tabular-nums hover:bg-white disabled:opacity-40">
                {busy !== null ? <LuLoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" /> : <LuDownload aria-hidden="true" className="size-4" />}{busy !== null ? `Making the video ${busy}%` : "Save MP4"}
              </button>
              <p className={cn(note, "text-center tabular-nums")}>{px!.width} × {px!.height} · {length} s · no sound</p>
              <p aria-live="polite" className={cn("flex items-center justify-center gap-1.5 text-xs text-emerald-300", !file && "sr-only")}>{file && <><LuCheck aria-hidden="true" className="size-3.5 shrink-0" /><span className="min-w-0 [overflow-wrap:anywhere]">{file.name}</span><span className="shrink-0 font-mono">{size(file.bytes)}</span></>}</p>
              {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
