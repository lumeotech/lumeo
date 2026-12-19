import React from "react";
import { AbsoluteFill, Audio, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, MONO, io } from "./Ad";
import { CA } from "./Demo";
import { ALL, Grid, INK, SOFT, Type } from "./HolderFilm";
import { pop } from "./IdlexCollab";
import { At, Coin } from "./SceneOpenings";
import { LIGHT } from "./StyleStudy";

/**
 * A design becomes a brand video: 25 s, 16:9. Its own look: a cream ground, the coin top right, and an editor timeline
 * along the bottom that stays through the film (empty in the opening, one clip per chapter after it, full on the end
 * card). Chapters show the live /design recorded by scripts/record-canvas-materials.mjs (clips in
 * public/canvas-materials/, not committed) in a window top left with the words to its right. The cut: the next scene
 * pushes up from below like a clip laid on the track. Music: the design demo's own track.
 */
const T = { open: 105, scenes: 135, motion: 150, cuts: 150, export: 105, end: 105 };
export const CANVAS_VIDEO_FRAMES = Object.values(T).reduce((a, b) => a + b, 0);
const PUSH = 16;
const AT = { scenes: T.open, motion: T.open + T.scenes, cuts: T.open + T.scenes + T.motion, export: T.open + T.scenes + T.motion + T.cuts };
const END = AT.export + T.export;
const STEPS: [label: string, from: number, len: number][] = [["Scenes", AT.scenes, T.scenes], ["Motion", AT.motion, T.motion], ["Transitions", AT.cuts, T.cuts], ["Export MP4", AT.export, T.export]];

const rise = (f: number, d: number) => ({ opacity: io(f, d, d + 12), transform: `translateY(${(1 - io(f, d, d + 16)) * 24}px)` });
const clock = (s: number) => `00:${String(Math.floor(s)).padStart(2, "0")}`;

/** The editor track along the bottom: `g` is the film's frame; empty shows the opening's blank track. */
const Track: React.FC<{ g: number; empty?: boolean }> = ({ g, empty }) => {
  const X = 220, W = 1560, span = END - AT.scenes, head = empty ? 0 : Math.min(1, Math.max(0, (g - AT.scenes) / span));
  return (
    <div style={{ position: "absolute", left: 70, top: 800, width: 1780, height: 206, borderRadius: 20, background: INK, overflow: "hidden" }}>
      <div style={{ position: "absolute", left: 34, top: 30, fontFamily: MONO, fontSize: 20, letterSpacing: "0.12em", color: "#8F8A83" }}>TIMELINE</div>
      <div style={{ position: "absolute", left: 34, top: 64, fontFamily: MONO, fontSize: 30, color: C.cream }}>{empty ? "00:00" : clock(Math.min(g - AT.scenes, span) / 30)}</div>
      {/* ruler */}
      {Array.from({ length: 40 }, (_, i) => <span key={i} style={{ position: "absolute", left: X - 70 + (i * W) / 39, top: 22, width: 2, height: i % 5 ? 10 : 18, background: "rgba(244,241,234,.22)" }} />)}
      {STEPS.map(([label, from, len], i) => {
        const x = X - 70 + ((from - AT.scenes) / span) * W, w = (len / span) * W - 10, on = !empty && g >= from, now = on && g < from + len;
        return (
          <div key={label} style={{ position: "absolute", left: x, top: 62, width: w, height: 70, borderRadius: 12, boxSizing: "border-box", display: "flex", alignItems: "center", padding: "0 22px", gap: 14, fontFamily: LIGHT, fontWeight: 600, fontSize: 28, letterSpacing: "-0.02em", whiteSpace: "nowrap",
            background: now ? ALL : on ? "rgba(244,241,234,.14)" : "transparent", border: on ? "none" : "2px dashed rgba(244,241,234,.2)", color: now ? "#fff" : on ? C.cream : "rgba(244,241,234,.35)" }}>
            <span style={{ fontFamily: MONO, fontSize: 20, opacity: 0.8 }}>{String(i + 1).padStart(2, "0")}</span>{empty ? "" : label}
          </div>
        );
      })}
      <div style={{ position: "absolute", left: X - 70, top: 150, fontFamily: MONO, fontSize: 21, color: "#8F8A83" }}>{empty ? "No video yet. Export it from another tool?" : g >= END ? "1920 × 1080 · MP4 · made in the browser" : "lumeo.technology/design · live"}</div>
      {/* playhead */}
      <div style={{ position: "absolute", left: X - 70 + head * W - 2, top: 8, width: 4, height: 150, background: C.ember, opacity: empty ? 0.5 + 0.5 * Math.round((Math.sin(g / 6) + 1) / 2) : 1 }}>
        <span style={{ position: "absolute", left: -9, top: 0, width: 22, height: 14, borderRadius: 3, background: C.ember }} />
      </div>
    </div>
  );
};

/** Frame 0 is the thumbnail: the coin, the problem and an empty timeline, all in place. */
const Opening: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: C.cream }}>
      <Coin f={f} x={1660} y={330} size={200} lean={-0.42} loses={false} glow="rgba(120,60,20,.35)" />
      <At x={84} y={110}>
        <Type size={106}>Your post is designed.</Type>
        <Type size={106} sun={ALL}>The video is another job.</Type>
      </At>
      <div style={{ position: "absolute", left: 92, top: 420, display: "flex", gap: 16, fontFamily: MONO, fontSize: 24, color: SOFT }}>
        {["Export the PNG", "Open an editor", "Rebuild every layer"].map((t, i) => (
          <span key={t} style={{ padding: "12px 20px", borderRadius: 10, border: "2px solid rgba(20,18,17,.14)", ...rise(f, 30 + i * 8) }}>{String(i + 1).padStart(2, "0")} {t}</span>
        ))}
      </div>
      <Track g={f} empty />
    </AbsoluteFill>
  );
};

/** The cut: the next scene pushes up from below with a sunset edge, like a clip dropped on the track. */
const Push: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame(), p = io(f, 0, PUSH);
  return (
    <AbsoluteFill style={{ transform: `translateY(${(1 - p) * 1080}px)`, boxShadow: p < 1 ? "0 -40px 80px rgba(20,18,17,.35)" : undefined }}>
      {children}
      {p < 1 && <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 8, background: ALL }} />}
    </AbsoluteFill>
  );
};

type Clip = { file: string; from: number; rate: number; views: [at: number, zoom: number, ox: number, oy: number][] };
type Ch = { n: number; kicker: string; a: string; b: string; notes: string[]; start: number; len: number; clip: Clip };
const Chapter: React.FC<Ch> = ({ n, kicker, a, b, notes, start, len, clip }) => {
  const f = useCurrentFrame(), p = Math.min(1, pop(f, 4, 20));
  // the camera inside the window moves between views (zoom and its center, in % of the recording)
  const v = clip.views, at = v.map((x) => x[0]), k = (i: 1 | 2 | 3) => interpolate(f, at, v.map((x) => x[i]), { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill>
      <Grid />
      <div style={{ position: "absolute", left: 70, top: 70, width: 1160, height: 652, borderRadius: 16, overflow: "hidden", background: C.ink, boxShadow: "0 40px 80px -30px rgba(20,18,17,.5)", transform: `scale(${0.96 + 0.04 * p})` }}>
        <OffthreadVideo src={staticFile(`canvas-materials/${clip.file}.mp4`)} trimBefore={clip.from} trimAfter={clip.from + Math.ceil((len + PUSH) * clip.rate) + 2} playbackRate={clip.rate} muted
          style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${k(1)})`, transformOrigin: `${k(2)}% ${k(3)}%` }} />
      </div>
      <div style={{ position: "absolute", left: 1290, top: 92, fontFamily: MONO, fontWeight: 500, fontSize: 24, letterSpacing: "0.14em", color: C.ember, ...rise(f, 6) }}>{String(n).padStart(2, "0")} · {kicker.toUpperCase()}</div>
      <At x={1284} y={136}>
        <div style={rise(f, 10)}><Type size={54}>{a}</Type></div>
        <div style={rise(f, 15)}><Type size={54} sun={ALL}>{b}</Type></div>
      </At>
      <div style={{ position: "absolute", left: 1292, top: 330, width: 540, display: "flex", flexDirection: "column", gap: 22 }}>
        {notes.map((t, i) => (
          <div key={t} style={{ display: "flex", gap: 14, fontFamily: MONO, fontSize: 23, lineHeight: 1.4, color: SOFT, ...rise(f, 24 + i * 7) }}>
            <span style={{ width: 12, height: 12, marginTop: 9, flexShrink: 0, background: C.ember }} />{t}
          </div>
        ))}
      </div>
      <Track g={start + f} />
    </AbsoluteFill>
  );
};

const End: React.FC = () => {
  const f = useCurrentFrame(), p = Math.min(1, pop(f, 4, 20));
  return (
    <AbsoluteFill style={{ background: C.cream }}>
      <div style={{ position: "absolute", left: 0, right: 0, top: 150, display: "flex", flexDirection: "column", alignItems: "center", gap: 34 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 24, fontFamily: LIGHT, fontWeight: 500, fontSize: 150, letterSpacing: "-0.06em", color: INK, lineHeight: 1, opacity: p, transform: `translateY(${(1 - p) * 30}px)` }}>
          lumeo<span style={{ fontFamily: MONO, fontSize: 84, letterSpacing: "0", color: C.ember }}>/ design</span>
        </div>
        <div style={rise(f, 10)}><Type size={60}>Your design, <span style={{ backgroundImage: ALL, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>now a video.</span></Type></div>
        <div style={{ display: "flex", gap: 20, alignItems: "center", ...rise(f, 18) }}>
          <span style={{ padding: "18px 40px", borderRadius: 99, background: INK, color: C.cream, fontFamily: MONO, fontSize: 38 }}>lumeo.technology/design</span>
          <span style={{ display: "flex", alignItems: "center", gap: 14, padding: "8px 26px 8px 8px", borderRadius: 999, background: INK }}>
            <span style={{ padding: "6px 14px", borderRadius: 999, background: ALL, fontFamily: MONO, fontWeight: 500, fontSize: 20, letterSpacing: "0.12em", color: "#fff" }}>CA</span>
            <span style={{ fontFamily: MONO, fontSize: 25, color: C.cream }}>{CA}</span>
          </span>
        </div>
      </div>
      <Track g={END + 400} />
    </AbsoluteFill>
  );
};

/** Clip timing (set after recording): where each take starts, its speed, and the camera views inside the window. */
export const CLIPS: Record<"scenes" | "motion" | "cuts" | "export", Clip> = {
  scenes: { file: "a-frames", from: 0, rate: 1.7, views: [[0, 1, 50, 50], [100, 1, 50, 50], [128, 1.3, 60, 100]] },
  motion: { file: "a-motion", from: 0, rate: 1.4, views: [[0, 1.55, 0, 100]] },
  cuts: { file: "a-scenes", from: 0, rate: 1.7, views: [[0, 1.45, 30, 100]] },
  export: { file: "a-export", from: 0, rate: 1.9, views: [[0, 1.6, 100, 100]] },
};

export const CanvasVideo: React.FC<{ music?: boolean }> = ({ music = true }) => {
  const seq = (from: number, len: number, node: React.ReactNode, first = false) => <Sequence from={from} durationInFrames={len + PUSH}>{first ? node : <Push>{node}</Push>}</Sequence>;
  return (
    <AbsoluteFill style={{ background: C.cream }}>
      {music && <Audio src={staticFile("audio/lumeo-design-demo.wav")} volume={(t) => 0.8 * Math.min(1, t / 10, (CANVAS_VIDEO_FRAMES - t) / 24)} />}
      {seq(0, T.open, <Opening />, true)}
      {seq(AT.scenes, T.scenes, <Chapter n={1} kicker="Scenes" a="Press Video." b="Frames become scenes." notes={["The timeline opens under the canvas", "Each frame plays as one scene", "Set how long each scene runs"]} start={AT.scenes} len={T.scenes} clip={CLIPS.scenes} />)}
      {seq(AT.motion, T.motion, <Chapter n={2} kicker="Motion" a="Every layer moves." b="Type on, draw, rise." notes={["The headline types itself on", "The kit logo draws in", "Drag a bar to set when a layer enters"]} start={AT.motion} len={T.motion} clip={CLIPS.motion} />)}
      {seq(AT.cuts, T.cuts, <Chapter n={3} kicker="Transitions" a="Cut, fade, slide" b="or a pixel wipe." notes={["Pick how each scene comes in", "Music is optional: Pulse or Air", "The preview plays right there"]} start={AT.cuts} len={T.cuts} clip={CLIPS.cuts} />)}
      {seq(AT.export, T.export, <Chapter n={4} kicker="Export" a="Export MP4." b="1920 × 1080." notes={["Made in your browser", "Every scene passes its brand checks first", "Same design, now a video"]} start={AT.export} len={T.export} clip={CLIPS.export} />)}
      {seq(END, T.end, <End />)}
      {[AT.scenes, AT.motion, AT.cuts, AT.export, END].map((at) => <Sequence key={at} from={at - 4} layout="none"><Audio src={staticFile("v2/sfx/whoosh.wav")} volume={0.25} /></Sequence>)}
    </AbsoluteFill>
  );
};
