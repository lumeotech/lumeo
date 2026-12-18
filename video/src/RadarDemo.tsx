import React from "react";
import { AbsoluteFill, Audio, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, MONO, io } from "./Ad";
import { CA } from "./Demo";
import { ALL, Grid, INK, MUTED, SOFT, Type } from "./HolderFilm";
import { pop } from "./IdlexCollab";
import { At, Coin } from "./SceneOpenings";
import { LIGHT } from "./StyleStudy";

/**
 * Copycat radar, how to use it: 40 s, 16:9, in the house look (warm paper, faint grid, numbered chapters, a two-line
 * headline with the sunset on line 2, mono captions). The three screens are recordings of the live /radar page with real
 * launches (scripts/record-radar.mjs; clips in public/radar-demo/, not committed). No prices, charts or buy buttons.
 */
const T = { open: 165, counts: 285, filter: 330, panel: 270, end: 150 };
export const RADAR_DEMO_FRAMES = T.open + T.counts + T.filter + T.panel + T.end;

const SHADOW = "0 50px 90px -34px rgba(20,18,17,.55), 0 0 0 1px rgba(20,18,17,.12)";
const CALLS = [
  { label: "Copycat", note: "Same logo as an earlier launch", bg: "#E11D48", fg: "#FFFFFF", ring: "none" },
  { label: "Borrowed logo", note: "Logo is another account's picture", bg: "#FBBF24", fg: "#141211", ring: "none" },
  { label: "Official", note: "Its own X or site shows the contract", bg: "#022C22", fg: "#6EE7B7", ring: "inset 0 0 0 2px rgba(16,185,129,.55)" },
  { label: "Not confirmed", note: "No proof either way", bg: "transparent", fg: SOFT, ring: "inset 0 0 0 2px rgba(20,18,17,.3)" },
];

const Opening: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill>
      <Grid />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 60% 40% at 50% 0%, rgba(255,107,53,.16), transparent 70%)" }} />
      <Coin f={f} x={1560} y={330} size={230} lean={-0.5} glow="rgba(20,18,17,.4)" />
      <At x={110} y={110}>
        <Type size={128}>Every new launch,</Type>
        <Type size={128} sun={ALL}>called in minutes.</Type>
      </At>
      <div style={{ position: "absolute", left: 110, top: 640, display: "flex", gap: 34 }}>
        {CALLS.map((c, i) => {
          const p = Math.min(1, pop(f, 14 + i * 6, 18));
          return (
            <div key={c.label} style={{ width: 400, display: "flex", flexDirection: "column", gap: 22, opacity: 0.12 + 0.88 * p, transform: `translateY(${(1 - p) * 26}px)` }}>
              <span style={{ alignSelf: "flex-start", padding: "16px 34px", borderRadius: 14, background: c.bg, color: c.fg, boxShadow: c.ring, fontFamily: LIGHT, fontWeight: 600, fontSize: 46, letterSpacing: "-0.03em", whiteSpace: "nowrap" }}>{c.label}</span>
              <span style={{ fontFamily: MONO, fontSize: 25, lineHeight: 1.4, color: SOFT }}>{c.note}</span>
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", right: 110, bottom: 56, fontFamily: MONO, fontSize: 22, color: MUTED, letterSpacing: "0.04em" }}>Source: lumeo.technology/radar · Robinhood Chain · Pons launches</div>
    </AbsoluteFill>
  );
};

type Chapter = { n: string; kicker: string; a: string; b: string; file: string; rate: number; from: number; frames: number; zoom: number; origin: string; caption: string; at: string };
const Chapter: React.FC<Chapter> = ({ n, kicker, a, b, file, rate, from, frames, zoom, origin, caption, at }) => {
  const f = useCurrentFrame(), p = Math.min(1, pop(f, 2, 22));
  const rise = (d: number) => ({ opacity: io(f, d, d + 14), transform: `translateY(${(1 - io(f, d, d + 18)) * 34}px)` });
  return (
    <AbsoluteFill>
      <Grid />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 60% 40% at 50% 0%, rgba(255,107,53,.14), transparent 70%)" }} />
      <div style={{ position: "absolute", left: 320, top: 30, width: 1280, height: 720, borderRadius: 30, overflow: "hidden", background: "#0B0A0A", boxShadow: SHADOW, opacity: Math.min(1, f / 8), transform: `translateY(${(1 - p) * 70}px) scale(${0.96 + 0.04 * p})` }}>
        <OffthreadVideo src={staticFile(`radar-demo/${file}.mp4`)} trimBefore={from} trimAfter={from + Math.round(frames * rate)} playbackRate={rate} muted style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${zoom})`, transformOrigin: origin }} />
      </div>
      <div style={{ position: "absolute", left: 110, right: 110, top: 780, height: 2, background: "rgba(20,18,17,.16)", transform: `scaleX(${io(f, 0, 16)})`, transformOrigin: "left" }} />
      <div style={{ position: "absolute", left: 110, top: 800, fontFamily: MONO, fontWeight: 500, fontSize: 26, letterSpacing: "0.14em", color: C.ember, ...rise(6) }}>{n} · {kicker.toUpperCase()}</div>
      <At x={110} y={838}>
        <div style={rise(10)}><Type size={86}>{a}</Type></div>
        <div style={rise(16)}><Type size={86} sun={ALL}>{b}</Type></div>
      </At>
      <div style={{ position: "absolute", right: 110, top: 806, textAlign: "right", fontFamily: MONO, fontSize: 22, lineHeight: 1.5, color: SOFT, ...rise(14) }}>{caption}<br /><span style={{ color: MUTED }}>{at}</span></div>
    </AbsoluteFill>
  );
};

const End: React.FC = () => {
  const f = useCurrentFrame(), p = Math.min(1, pop(f, 4, 20));
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <Grid />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 60% 40% at 50% 0%, rgba(255,107,53,.16), transparent 70%)" }} />
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 40, opacity: p, transform: `translateY(${(1 - p) * 30}px)` }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 26, fontFamily: LIGHT, fontWeight: 500, fontSize: 168, letterSpacing: "-0.06em", color: INK, lineHeight: 1 }}>
          lumeo<span style={{ fontFamily: MONO, fontSize: 96, letterSpacing: "0", color: C.ember }}>/ radar</span>
        </div>
        <span style={{ padding: "20px 46px", borderRadius: 99, background: INK, color: C.cream, fontFamily: MONO, fontSize: 42, letterSpacing: "0.02em" }}>lumeo.technology/radar</span>
        <span style={{ fontFamily: MONO, fontSize: 26, color: SOFT, letterSpacing: "0.04em" }}>A flag is not proof. It tells you where to look first.</span>
        <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "8px 26px 8px 8px", borderRadius: 999, background: INK, opacity: io(f, 30, 44) }}>
          <span style={{ padding: "6px 14px", borderRadius: 999, background: "linear-gradient(90deg,#FFB02E,#FF6B35 40%,#E0338A 75%,#8B3FE0)", fontFamily: MONO, fontWeight: 500, fontSize: 20, letterSpacing: "0.12em", color: "#fff" }}>CA</span>
          <span style={{ fontFamily: MONO, fontSize: 26, color: C.cream }}>{CA}</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const RadarDemo: React.FC = () => {
  let at = 0;
  const seq = (len: number, node: React.ReactNode) => { const from = at; at += len; return <Sequence from={from} durationInFrames={len}>{node}</Sequence>; };
  return (
    <AbsoluteFill style={{ background: "#F5F2EC" }}>
      <Audio src={staticFile("audio/lumeo-radar-demo.wav")} />
      {seq(T.open, <Opening />)}
      {seq(T.counts, <Chapter n="01" kicker="One call per launch" a="Four calls, and the" b="last day's counts." file="r-counts" rate={1} from={9} frames={T.counts} zoom={1.2} origin="50% 0%" caption="Tap a count to filter" at="Live data · lumeo.technology/radar" />)}
      {seq(T.filter, <Chapter n="02" kicker="Filter, no reload" a="Flagged, Official, All." b="Search as you type." file="r-filter" rate={1.5} from={12} frames={T.filter} zoom={1.2} origin="50% 0%" caption="Last hour keeps only the new ones" at="Live data · lumeo.technology/radar" />)}
      {seq(T.panel, <Chapter n="03" kicker="Open a launch" a="Both logos side by side." b="The reason in one line." file="r-open" rate={1.25} from={14} frames={T.panel} zoom={1} origin="50% 0%" caption="Links to Pons, X, the site and Report" at="Live data · lumeo.technology/radar" />)}
      {seq(T.end, <End />)}
    </AbsoluteFill>
  );
};
