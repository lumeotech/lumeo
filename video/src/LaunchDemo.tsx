import React from "react";
import { AbsoluteFill, OffthreadVideo, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Backdrop, Burst, C, MONO, io } from "./Ad";
import { Chip, Eyebrow, Floor, Scene, Words } from "./Teaser";
import { EndCard, Label, Panel } from "./LaunchKit";

/**
 * Lumeo Studio demo in the launch-video format (LaunchKit: backdrop, floor grid, sunset words, glass panels, end card),
 * 16:9 at 30 fps. Every chapter plays a real screen recording of the live studio, made by scripts/record-demo.mjs, in a
 * tilted glass panel; the speed chip says how much it is sped up. Nothing is mocked.
 * The clips are not in git under public/: copy them first with  cp ../brand/video/demo/0*.mp4 public/rec/
 */

export const DEMO_REC_FPS = 30;

type Chapter = { n: string; label: string; title: string; accent: string[]; chips: string[]; file: string; frames: number; rate: number };

/** frames = the clip's length at 30 fps; rate = playback speed. The recorder leaves ~0.4 s before and ~0.7 s after. */
const CHAPTERS: Chapter[] = [
  { n: "01", label: "Brand kit", title: "Set your brand once.", accent: ["once"], chips: ["Logo", "Kit colors", "Background styles"], file: "01-brand-kit.mp4", frames: 689, rate: 2 },
  { n: "02", label: "Formats and batch", title: "Every format, every line.", accent: ["format", "line"], chips: ["8 formats", "Batch", "ZIP export"], file: "02-formats-batch.mp4", frames: 712, rate: 2 },
  { n: "03", label: "Editor", title: "Move anything. Auto-fix.", accent: ["Auto-fix"], chips: ["Layers", "Brand checks", "Auto-fix"], file: "03-editor.mp4", frames: 534, rate: 1.5 },
  { n: "04", label: "Short video", title: "Video, made in your browser.", accent: ["Video"], chips: ["Rise · Reveal · Zoom", "MP4", "30 fps"], file: "04-video.mp4", frames: 477, rate: 2 },
  { n: "05", label: "API v1", title: "Same engine, over HTTP.", accent: ["HTTP"], chips: ["POST /api/v1/layouts", "SVG + checks"], file: "05-api.mp4", frames: 257, rate: 1.25 },
];

const TRIM_START = 12;
const TRIM_END = 18;
const LEAD = 14; // the panel settles before the clip runs
const TAIL = 12;
const OVERLAP = 12;
const HOOK = 110;
const END = 130;

const clipLen = (c: Chapter) => Math.ceil((c.frames - TRIM_START - TRIM_END) / c.rate);
const chapterLen = (c: Chapter) => LEAD + clipLen(c) + TAIL;

/** Start frame of every chapter, and the total length. */
const TIMELINE = (() => {
  let at = HOOK - OVERLAP;
  const starts = CHAPTERS.map((c) => {
    const s = at;
    at += chapterLen(c) - OVERLAP;
    return s;
  });
  return { starts, end: at, total: at + END };
})();
export const DEMO_REC_FRAMES = TIMELINE.total;

const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const g = io(frame, 0, 34);
  return (
    <Scene len={HOOK}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ position: "absolute", opacity: 0.14 * g, transform: `scale(${1.6 + frame * 0.004}) rotate(${frame * 0.15}deg)` }}>
          <Burst size={760} grow={g} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 26, perspective: 900 }}>
          <Label t={io(frame, 0, 14)}>Lumeo Studio · live demo</Label>
          <Words text={"Real studio.\nReal clicks."} at={6} size={160} accent={["clicks"]} align="center" lh={0.98} />
          <div style={{ fontFamily: MONO, fontSize: 26, letterSpacing: "0.1em", color: "#A29D95", textTransform: "uppercase", opacity: io(frame, 40, 56) }}>
            Recorded in the browser · no mock-ups
          </div>
        </div>
      </AbsoluteFill>
    </Scene>
  );
};

const W = 1340;
const H = Math.round((W * 9) / 16);

const ChapterScene: React.FC<{ c: Chapter }> = ({ c }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const len = chapterLen(c);
  const s = spring({ frame: frame - 2, fps, config: { damping: 18, stiffness: 80 } });
  const tilt = (1 - s) * 20 + 3 + Math.sin(frame / 50) * 0.8;
  const speed = `${c.rate}×`;
  return (
    <Scene len={len}>
      {/* title row */}
      <div style={{ position: "absolute", left: 120, right: 120, top: 70, display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 40 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 18, perspective: 800 }}>
          <Eyebrow n={c.n} label={c.label} at={2} />
          <Words text={c.title} at={6} size={68} accent={c.accent} />
        </div>
        <div style={{ display: "flex", gap: 12, paddingBottom: 6 }}>
          {c.chips.map((t, i) => (
            <Chip key={t} t={io(frame, 20 + i * 8, 34 + i * 8)} style={{ fontSize: 20, padding: "10px 18px" }}>{t}</Chip>
          ))}
        </div>
      </div>
      {/* the recording in a glass panel */}
      <AbsoluteFill style={{ perspective: 2200, perspectiveOrigin: "50% 20%" }}>
        <div style={{ position: "absolute", left: (1920 - W) / 2, top: 262, width: W, transform: `rotateX(${tilt}deg) translateY(${(1 - s) * 140}px)`, transformOrigin: "50% 0%", opacity: s }}>
          <Panel glow style={{ padding: 10 }}>
            <div style={{ position: "relative", width: W - 20, height: H - 11, borderRadius: 18, overflow: "hidden", background: "#0B0A0A" }}>
              <Sequence from={LEAD} layout="none">
                <OffthreadVideo src={staticFile(`rec/${c.file}`)} trimBefore={TRIM_START} trimAfter={c.frames - TRIM_END} playbackRate={c.rate} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              </Sequence>
              <div style={{ position: "absolute", right: 16, bottom: 16, display: "flex", alignItems: "center", gap: 8, padding: "8px 14px", borderRadius: 999, background: "rgba(11,10,10,.78)", boxShadow: "0 0 0 1px rgba(255,255,255,.14)", fontFamily: MONO, fontSize: 17, letterSpacing: "0.06em", color: C.cream, opacity: io(frame, LEAD + 6, LEAD + 18) }}>
                <span style={{ width: 9, height: 9, borderRadius: 99, background: "#FF4D4D", boxShadow: "0 0 10px rgba(255,77,77,.8)" }} />
                Real recording · {speed}
              </div>
            </div>
          </Panel>
        </div>
      </AbsoluteFill>
    </Scene>
  );
};

export const LaunchDemo: React.FC = () => (
  <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
    <Backdrop />
    <Floor />
    <Sequence durationInFrames={HOOK}><Hook /></Sequence>
    {CHAPTERS.map((c, i) => (
      <Sequence key={c.file} from={TIMELINE.starts[i]} durationInFrames={chapterLen(c)}><ChapterScene c={c} /></Sequence>
    ))}
    <Sequence from={TIMELINE.end}>
      <EndCard line="Try it at lumeo.technology" accent={["lumeotechnology"]} note="Studio is open · official links only from @lumeotechnology" />
    </Sequence>
  </AbsoluteFill>
);
