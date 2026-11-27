"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";
import { PauseIcon, PlayIcon } from "lucide-react";
import { Player, type PlayerRef } from "@remotion/player";
import { cn } from "@/lib/utils";

/**
 * A Remotion Player tuned for the landing page: no built-in controls, loops, plays only while on screen, and has its
 * own small play/pause button (looping motion must be pausable). People who ask for reduced motion get the finished
 * last frame and a Play button instead of autoplay. All client-side; no server work.
 */
export default function ScenePlayer<P extends Record<string, unknown>>({ component, inputProps, width, height, frames, fps = 30, loop = true, onFrame, onEnded, label, className, controls = true, stillFrame }: {
  component: ComponentType<P>;
  inputProps: P;
  width: number;
  height: number;
  frames: number;
  fps?: number;
  loop?: boolean;
  onFrame?: (frame: number) => void;
  onEnded?: () => void;
  label: string;
  className?: string;
  controls?: boolean;
  /** Frame shown when the scene is not playing on its own (reduced motion). Defaults to the last frame. */
  stillFrame?: number;
}) {
  const ref = useRef<PlayerRef>(null);
  const box = useRef<HTMLDivElement>(null);
  const [reduced, setReduced] = useState<boolean | null>(null);
  const [wanted, setWanted] = useState<boolean | null>(null); // the visitor's own choice, if they made one
  const [playing, setPlaying] = useState(false);
  const cb = useRef({ onFrame, onEnded });
  cb.current = { onFrame, onEnded };

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const set = () => setReduced(mq.matches);
    set();
    mq.addEventListener("change", set);
    return () => mq.removeEventListener("change", set);
  }, []);

  useEffect(() => {
    const p = ref.current;
    if (!p) return;
    const onF = (e: { detail: { frame: number } }) => cb.current.onFrame?.(e.detail.frame);
    // "ended" also fires when the still frame is the last one; only report an end that real playback reached
    let ran = false;
    const onE = () => { if (ran) { ran = false; cb.current.onEnded?.(); } };
    const onPlay = () => { ran = true; setPlaying(true); };
    const onPause = () => setPlaying(false);
    p.addEventListener("frameupdate", onF);
    p.addEventListener("ended", onE);
    p.addEventListener("play", onPlay);
    p.addEventListener("pause", onPause);
    return () => {
      p.removeEventListener("frameupdate", onF);
      p.removeEventListener("ended", onE);
      p.removeEventListener("play", onPlay);
      p.removeEventListener("pause", onPause);
    };
  }, []);

  // autoplay while on screen, unless the visitor paused it or asked for reduced motion
  const auto = wanted ?? (reduced === false);
  useEffect(() => {
    const p = ref.current, el = box.current;
    if (!p || !el || reduced === null) return;
    if (!auto) {
      p.pause();
      const still = stillFrame ?? frames - 1;
      if (wanted === null) { p.seekTo(still); cb.current.onFrame?.(still); }
      return;
    }
    const io = new IntersectionObserver(([en]) => (en.isIntersecting ? p.play() : p.pause()), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, [auto, reduced, wanted, frames, stillFrame]);

  const toggle = () => {
    const p = ref.current;
    if (!p) return;
    if (playing) { setWanted(false); p.pause(); }
    else {
      if (p.getCurrentFrame() >= frames - 1) p.seekTo(0);
      setWanted(true);
      p.play();
    }
  };

  return (
    <div ref={box} className={cn("group/player relative", className)} style={{ aspectRatio: `${width} / ${height}` }}>
      <div role="img" aria-label={label} className="absolute inset-0">
        <Player
          ref={ref}
          component={component}
          inputProps={inputProps}
          durationInFrames={frames}
          compositionWidth={width}
          compositionHeight={height}
          fps={fps}
          loop={loop}
          controls={false}
          clickToPlay={false}
          doubleClickToFullscreen={false}
          spaceKeyToPlayOrPause={false}
          moveToBeginningWhenEnded={false}
          style={{ width: "100%", height: "100%" }}
        />
      </div>
      {controls && reduced !== null && (
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? "Pause animation" : "Play animation"}
          className={cn(
            "absolute right-2 bottom-2 flex items-center gap-1.5 rounded-full bg-black/55 px-2 py-1 font-mono text-[10px] tracking-wider text-white uppercase ring-1 ring-white/15 backdrop-blur transition-opacity hover:bg-black/75",
            playing ? "opacity-0 group-hover/player:opacity-100 focus-visible:opacity-100" : "opacity-100",
          )}
        >
          {playing ? <PauseIcon className="size-3" /> : <PlayIcon className="size-3" />}
          {playing ? "Pause" : "Play"}
        </button>
      )}
    </div>
  );
}
