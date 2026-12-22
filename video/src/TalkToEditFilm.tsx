import React from "react";
import { loadFont } from "@remotion/google-fonts/BricolageGrotesque";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, MONO, io } from "./Ad";
import { CAMERA } from "./AlarmPicture";
import { CA } from "./Demo";
import { Coin3D, Env, R } from "./Logo3D";
import { CUTS, END_AT, OPEN, TYPE_RATE, WIPE, WIPES, keys, type Cut } from "./talk-to-edit-plan";

/**
 * Talk to edit (/design), 25 s at 30 fps. Its one idea is the voice level: a row of ink bars that moves like a meter
 * under the opening, rises into a waveform that wipes between chapters, and settles under the end card. The takes are the
 * live page (scripts/record-talk-to-edit.mjs), each change typed in the voice box, shown in a window with the words said
 * beside it and the page's own answer under them. Lavender ground, ink type, a hard ink shadow.
 */
const { fontFamily: SANS } = loadFont("normal", { weights: ["500", "600"], subsets: ["latin"] });
export { TOTAL as TALK_TO_EDIT_FRAMES } from "./talk-to-edit-plan";
const LAV = "#E6E0FA", INK = "#16121F", MUTED = "#5B5378", OKC = "#1F9D61";
const SUNSET = `linear-gradient(90deg, ${C.amber}, ${C.ember} 38%, ${C.rose} 70%, ${C.violet})`;
const rnd = (n: number) => { const x = Math.sin(n * 91.7 + 4.3) * 43758.5453; return x - Math.floor(x); };
const ease = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };

/** The meter: how tall bar `i` stands at frame `f`, like a voice level (a few slow waves times a bar's own weight). */
const N = 30, SLOT = 1920 / N;
const level = (i: number, f: number, k = 1) => 16 + k * 110 * Math.abs(Math.sin(f * 0.19 + i * 0.7) * Math.sin(f * 0.07 + i * 1.9)) * (0.45 + 0.55 * rnd(i));
type Rest = { cy: number; k: number } | null;
/** The wave at wipe `w`: from `from` (a meter, or nothing) up to bars that cover the frame, then down to `to`. */
const Wave: React.FC<{ w: number; from: Rest; to: Rest }> = ({ w, from, to }) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {Array.from({ length: N }, (_, i) => {
        const d = Math.round(4 * rnd(i + 11)), p = ease((f - (w - WIPE) - d) / (WIPE - 4)), q = ease((f - w - d) / (WIPE - 4));
        const a = from ? { h: level(i, f, from.k), cy: from.cy } : { h: 0, cy: 540 }, b = to ? { h: level(i, f, to.k), cy: to.cy } : { h: 0, cy: 540 };
        const h = f < w ? a.h + (1240 - a.h) * p : 1240 + (b.h - 1240) * q, cy = f < w ? a.cy + (540 - a.cy) * p : 540 + (b.cy - 540) * q;
        // thin pills as a meter, as wide as their slot (and a pixel over) once they stand tall enough to cover
        const bw = 16 + (SLOT + 2 - 16) * ease((h - 260) / 700);
        return h < 1 ? null : <div key={i} style={{ position: "absolute", left: i * SLOT + (SLOT - bw) / 2, width: bw, top: cy - h / 2, height: h, borderRadius: SLOT, background: INK }} />;
      })}
    </AbsoluteFill>
  );
};

/** The coin, turning, at film pixels x, y with radius r. */
const Coin: React.FC<{ x: number; y: number; r: number }> = ({ x, y, r }) => {
  const f = useCurrentFrame();
  return (
    <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0 }}>
      <Env /><ambientLight intensity={0.35} /><directionalLight position={[-1300, 1100, 1500]} intensity={1.8} />
      <group position={[x - 960, 540 - y + Math.sin(f / 22) * 10, 200]} scale={r / R} rotation={[0.12 + Math.sin(f / 30) * 0.05, -0.55 + f * 0.022, 0]}><Coin3D /></group>
    </ThreeCanvas>
  );
};

/** 1. The coin over a meter, and the problem in two lines. */
const Opening: React.FC = () => {
  const f = useCurrentFrame(), line = (a: number) => ({ display: "block", transform: `translateY(${(1 - io(f, a, a + 14)) * 110}%)` });
  return (
    <AbsoluteFill style={{ background: LAV }}>
      <Coin x={1560} y={310} r={190} />
      <div style={{ position: "absolute", left: 100, top: 92, fontFamily: MONO, fontWeight: 500, fontSize: 26, letterSpacing: "0.06em", color: MUTED }}>LUMEO / DESIGN</div>
      <div style={{ position: "absolute", left: 100, top: 470, fontFamily: SANS, fontWeight: 600, fontSize: 124, lineHeight: 1.08, letterSpacing: "-0.035em", color: INK }}>
        <div style={{ overflow: "hidden", paddingBottom: 6 }}><span style={line(4)}>You know the change.</span></div>
        <div style={{ overflow: "hidden", paddingBottom: 14 }}><span style={{ ...line(14), backgroundImage: SUNSET, WebkitBackgroundClip: "text", color: "transparent" }}>Not where the button is.</span></div>
      </div>
    </AbsoluteFill>
  );
};

/** The crop of the 1920 x 1080 take that holds the canvas and the voice bar, and the window it shows in. */
const CROP = { x: 100, y: 64, w: 1460, h: 936 }, WIN = { x: 644, w: 1196 }, S = WIN.w / CROP.w, WIN_H = Math.round(CROP.h * S), WIN_Y = Math.round((1080 - WIN_H) / 2) - 8;
const Clip: React.FC<{ n: number; at: number; rate: number }> = ({ n, at, rate }) => (
  <OffthreadVideo muted src={staticFile(`talk-to-edit/${n}.mp4`)} trimBefore={Math.round(at * 30)} playbackRate={rate} style={{ position: "absolute", left: -CROP.x * S, top: -CROP.y * S, width: 1920 * S, height: 1080 * S }} />
);
/** 2. One change: the words said type on beside the window, then the page's answer lands under them. */
const Scene: React.FC<{ c: Cut }> = ({ c }) => {
  const f = useCurrentFrame() + c.from, shown = keys(c).filter((k) => k <= f).length, typing = f < c.answerAt, back = io(f, c.answerAt, c.answerAt + 9);
  return (
    <AbsoluteFill style={{ background: LAV }}>
      <div style={{ position: "absolute", left: WIN.x, top: WIN_Y, width: WIN.w, height: WIN_H, borderRadius: 26, overflow: "hidden", border: `3px solid ${INK}`, boxShadow: `18px 18px 0 ${INK}`, background: INK }}>
        <Sequence durationInFrames={c.typing}><Clip n={c.n} at={c.srcStart} rate={TYPE_RATE} /></Sequence>
        <Sequence from={c.typing}><Clip n={c.n} at={c.answered} rate={c.rate ?? 1} /></Sequence>
      </div>
      <div style={{ position: "absolute", left: 96, top: 214, width: 500 }}>
        <div style={{ fontFamily: MONO, fontWeight: 500, fontSize: 24, letterSpacing: "0.08em", color: MUTED }}>YOU SAY</div>
        <div style={{ marginTop: 14, fontFamily: SANS, fontWeight: 600, fontSize: 64, lineHeight: 1.04, letterSpacing: "-0.03em", color: INK, minHeight: 200 }}>
          “{c.said.slice(0, shown)}{typing ? <span style={{ display: "inline-block", width: 5, height: 56, marginLeft: 4, background: C.ember, verticalAlign: -6, opacity: f % 16 < 9 ? 1 : 0 }} /> : "”"}
        </div>
        <div style={{ marginTop: 40, opacity: back, transform: `translateY(${(1 - back) * 30}px)` }}>
          <div style={{ fontFamily: MONO, fontWeight: 500, fontSize: 24, letterSpacing: "0.08em", color: MUTED }}>LUMEO</div>
          <div style={{ marginTop: 10, fontFamily: SANS, fontWeight: 500, fontSize: 36, lineHeight: 1.18, letterSpacing: "-0.015em", color: INK }}>{c.answer}</div>
          <div style={{ display: "inline-block", marginTop: 22, padding: "10px 22px 12px", borderRadius: 40, background: c.ok ? OKC : C.ember, color: c.ok ? "#fff" : INK, fontFamily: MONO, fontWeight: 500, fontSize: 26 }}>{c.ok ? "6/6 brand checks pass" : "Nothing changed"}</div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/** 3. The coin beside the name, the link and the CA, the meter settled under them. */
const End: React.FC = () => {
  const f = useCurrentFrame(), show = (a: number) => ({ opacity: io(f, a, a + 12), transform: `translateY(${(1 - io(f, a, a + 12)) * 26}px)` });
  return (
    <AbsoluteFill style={{ background: LAV }}>
      <Coin x={430} y={440} r={230} />
      <div style={{ position: "absolute", left: 800, top: 236 }}>
        <div style={{ ...show(8), fontFamily: SANS, fontWeight: 600, fontSize: 132, lineHeight: 1, letterSpacing: "-0.04em", color: INK }}>Talk to edit</div>
        <div style={{ ...show(14), marginTop: 26, fontFamily: SANS, fontWeight: 500, fontSize: 46, letterSpacing: "-0.02em", color: MUTED }}>Hold M and say the change. Or type it.</div>
        <div style={{ ...show(22), display: "inline-block", marginTop: 52, padding: "18px 38px 22px", borderRadius: 60, background: INK, color: LAV, fontFamily: SANS, fontWeight: 600, fontSize: 50, letterSpacing: "-0.02em" }}>lumeo.technology/design</div>
        <div style={{ ...show(28), marginTop: 26 }}><span style={{ display: "inline-block", padding: "13px 24px", borderRadius: 40, background: "#fff", color: INK, fontFamily: MONO, fontWeight: 500, fontSize: 25 }}>CA {CA}</span></div>
      </div>
    </AbsoluteFill>
  );
};

// a wave in its own Sequence that starts WIPE frames before the cut, so it covers at its own frame WIPE
const METER = 930;
export const TalkToEditFilm: React.FC = () => (
  <AbsoluteFill style={{ background: LAV }}>
    <Sequence durationInFrames={OPEN}><Opening /></Sequence>
    {CUTS.map((c) => <Sequence key={c.n} from={c.from} durationInFrames={c.typing + c.hold}><Scene c={c} /></Sequence>)}
    <Sequence from={END_AT}><End /></Sequence>
    <Sequence durationInFrames={OPEN + WIPE}><Wave w={OPEN} from={{ cy: METER, k: 1 }} to={null} /></Sequence>
    {WIPES.slice(1, -1).map((w) => <Sequence key={w} from={w - WIPE} durationInFrames={2 * WIPE}><Wave w={WIPE} from={null} to={null} /></Sequence>)}
    <Sequence from={END_AT - WIPE}><Wave w={WIPE} from={null} to={{ cy: METER + 20, k: 0.45 }} /></Sequence>
    <Audio src={staticFile("audio/lumeo-talk-to-edit.wav")} />
  </AbsoluteFill>
);
