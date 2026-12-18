import React from "react";
import { AbsoluteFill, Audio, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, MONO, io } from "./Ad";
import { CA } from "./Demo";
import { ALL, Grid, INK, MUTED, SOFT, Type } from "./HolderFilm";
import { pop } from "./IdlexCollab";
import { At, Coin } from "./SceneOpenings";
import { LIGHT } from "./StyleStudy";

/**
 * The new Radar Page: 43 s, 16:9. Opens on black with the coin and the problem (a copy of a logo, launched again), then
 * four numbered chapters on the house paper, each a recording of the live /radar page (scripts/record-radar-page.mjs;
 * clips in public/radar-page/, not committed), and an end card with the CA. Its own layout: headline on top, the
 * recording on the right, notes down the left, a scan line as the cut. No prices, charts or buy buttons.
 * Every cut sits on a beat of the 120 BPM track (15 frames).
 */
const T = { open: 150, trace: 240, latest: 210, case: 270, byorig: 240, end: 180 };
export const RADAR_PAGE_FRAMES = Object.values(T).reduce((a, b) => a + b, 0);
const WIPE = 14;

const SQ: Record<string, string> = { copy: "#F43F5E", lift: "#FBBF24", ok: "#34D399", gray: "#A1A1AA" };
const Square: React.FC<{ c: string; size?: number }> = ({ c, size = 16 }) => <span style={{ display: "inline-block", width: size, height: size, background: c, flexShrink: 0 }} />;

/** A made-up mark for the opening (one sign, no name): the same tile twice is the whole problem. */
const Tile: React.FC<{ size: number; ring: string }> = ({ size, ring }) => (
  <div style={{ width: size, height: size, borderRadius: 10, background: "linear-gradient(145deg,#1FC79A,#0E7C66)", boxShadow: `0 0 0 4px ${ring}, 0 40px 60px -30px rgba(0,0,0,.8), inset 0 2px 0 rgba(255,255,255,.35)`, display: "grid", placeItems: "center" }}>
    <svg width={size * 0.56} height={size * 0.56} viewBox="0 0 100 100"><path d="M50 8 92 88H70L50 48 30 88H8z" fill="#F4FFF9" /><path d="M50 8 92 88H70L50 48z" fill="rgba(0,0,0,.14)" /></svg>
  </div>
);
const Tag: React.FC<{ c: string; children: React.ReactNode }> = ({ c, children }) => (
  <span style={{ display: "inline-flex", alignItems: "center", gap: 12, padding: "10px 16px", borderRadius: 5, background: "rgba(255,255,255,.08)", fontFamily: LIGHT, fontWeight: 600, fontSize: 30, color: "#F4F1EA", letterSpacing: "-0.02em" }}><Square c={c} />{children}</span>
);

/** Frame 0 is the thumbnail, so everything is in place from the first frame; only the scan and the float move. */
const Opening: React.FC = () => {
  const f = useCurrentFrame(), scan = io(f, 40, 84), float = (d: number) => Math.sin((f + d) / 22) * 6;
  return (
    <AbsoluteFill style={{ background: "#0B0A0A" }}>
      <Grid dark />
      <Coin f={f} x={330} y={500} size={250} lean={0.5} glow="rgba(255,107,53,.25)" />
      <At x={640} y={190}>
        <Type size={88} color="#F4F1EA">A copycat takes your logo</Type>
        <Type size={88} sun={ALL}>and launches it again.</Type>
      </At>
      <div style={{ position: "absolute", left: 650, top: 520, display: "flex", alignItems: "center", gap: 54 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 22, transform: `translateY(${float(0)}px)` }}>
          <Tile size={230} ring="rgba(52,211,153,.75)" />
          <Tag c={SQ.ok}>Original</Tag>
        </div>
        <span style={{ fontFamily: MONO, fontSize: 90, color: C.ember, marginTop: -70 }}>=</span>
        <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 22, transform: `translateY(${float(30)}px)` }}>
          <Tile size={230} ring={`rgba(244,63,94,${0.25 + 0.6 * scan})`} />
          <Tag c={SQ.copy}>Copycat</Tag>
          {/* the radar's scan passing over the copy */}
          <div style={{ position: "absolute", left: -10 + scan * 250, top: -14, width: 4, height: 258, background: ALL, opacity: scan > 0 && scan < 1 ? 1 : 0, boxShadow: "0 0 18px rgba(255,107,53,.8)" }} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16, marginLeft: 20, fontFamily: MONO, fontSize: 26, lineHeight: 1.45, color: "#B9B2A9", opacity: 0.6 + 0.4 * scan }}>
          <span>Same picture.</span><span>New contract.</span><span>Launched minutes later.</span>
        </div>
      </div>
      <div style={{ position: "absolute", right: 110, bottom: 56, fontFamily: MONO, fontSize: 22, color: "#8F8A83", letterSpacing: "0.04em" }}>Robinhood Chain · Pons launches</div>
    </AbsoluteFill>
  );
};

/** The cut: a sunset line sweeps left to right and the next scene opens behind it. */
const Scan: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame(), p = io(f, 0, WIPE);
  return (
    <AbsoluteFill style={{ clipPath: `inset(0 ${(1 - p) * 100}% 0 0)` }}>
      {children}
      {p < 1 && <div style={{ position: "absolute", top: 0, bottom: 0, left: `calc(${p * 100}% - 6px)`, width: 6, background: ALL, boxShadow: "0 0 30px rgba(255,107,53,.9)" }} />}
    </AbsoluteFill>
  );
};

type Ch = { n: number; kicker: string; a: string; b: string; notes: [string, string][]; file: string; from: number; rate: number; frames: number; zoom: number; origin: string; fade?: number };
// fade: the bottom part of the recording (a share of its height) goes dark, for a row that must stay out of the picture.
const Chapter: React.FC<Ch> = ({ n, kicker, a, b, notes, file, from, rate, frames, zoom, origin, fade }) => {
  const f = useCurrentFrame(), p = Math.min(1, pop(f, 4, 20));
  const rise = (d: number) => ({ opacity: io(f, d, d + 14), transform: `translateY(${(1 - io(f, d, d + 18)) * 26}px)` });
  return (
    <AbsoluteFill>
      <Grid />
      <div style={{ position: "absolute", left: 110, top: 64, fontFamily: MONO, fontWeight: 500, fontSize: 26, letterSpacing: "0.14em", color: C.ember, ...rise(4) }}>{String(n).padStart(2, "0")} · {kicker.toUpperCase()}</div>
      <At x={104} y={104}>
        <div style={rise(8)}><Type size={76}>{a}</Type></div>
        <div style={rise(13)}><Type size={76} sun={ALL}>{b}</Type></div>
      </At>
      <div style={{ position: "absolute", left: 560, top: 316, width: 1250, height: 703, borderRadius: 14, overflow: "hidden", background: "#0B0A0A", boxShadow: "0 50px 90px -34px rgba(20,18,17,.55)", transform: `translateY(${(1 - p) * 60}px)`, opacity: Math.min(1, f / 6) }}>
        <OffthreadVideo src={staticFile(`radar-page/${file}.mp4`)} trimBefore={from} trimAfter={from + Math.ceil(frames * rate) + 2} playbackRate={rate} muted style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${zoom})`, transformOrigin: origin }} />
        {fade ? <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: `${fade * 100}%`, background: "linear-gradient(to top, #0B0A0A 0%, #0B0A0A 55%, rgba(11,10,10,0) 100%)" }} /> : null}
      </div>
      <div style={{ position: "absolute", left: 110, top: 340, width: 400, display: "flex", flexDirection: "column", gap: 30 }}>
        {notes.map(([c, t], i) => (
          <div key={t} style={{ display: "flex", gap: 16, alignItems: "baseline", fontFamily: MONO, fontSize: 25, lineHeight: 1.45, color: SOFT, ...rise(20 + i * 6) }}><Square c={c} size={14} />{t}</div>
        ))}
      </div>
      <div style={{ position: "absolute", left: 110, bottom: 62, display: "flex", flexDirection: "column", gap: 18, ...rise(18) }}>
        <div style={{ display: "flex", gap: 10 }}>{[1, 2, 3, 4].map((k) => <span key={k} style={{ width: 54, height: 6, background: k <= n ? C.ember : "rgba(20,18,17,.14)" }} />)}</div>
        <span style={{ fontFamily: MONO, fontSize: 21, color: MUTED, letterSpacing: "0.04em" }}>Live · lumeo.technology/radar</span>
      </div>
    </AbsoluteFill>
  );
};

const End: React.FC = () => {
  const f = useCurrentFrame(), p = Math.min(1, pop(f, 4, 20)), rise = (d: number) => ({ opacity: io(f, d, d + 14), transform: `translateY(${(1 - io(f, d, d + 18)) * 26}px)` });
  return (
    <AbsoluteFill>
      <Grid />
      <div style={{ position: "absolute", left: 110, top: 290, display: "flex", flexDirection: "column", gap: 40 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 24, fontFamily: LIGHT, fontWeight: 500, fontSize: 150, letterSpacing: "-0.06em", color: INK, lineHeight: 1, opacity: p, transform: `translateY(${(1 - p) * 30}px)` }}>
          lumeo<span style={{ fontFamily: MONO, fontSize: 84, letterSpacing: "0", color: C.ember }}>/ radar</span>
        </div>
        <div style={rise(10)}><Type size={64}>Who copied <span style={{ backgroundImage: ALL, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>whom.</span></Type></div>
        <div style={{ display: "flex", gap: 20, alignItems: "center", ...rise(18) }}>
          <span style={{ padding: "18px 40px", borderRadius: 99, background: INK, color: C.cream, fontFamily: MONO, fontSize: 38, letterSpacing: "0.02em" }}>lumeo.technology/radar</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 14, alignSelf: "flex-start", padding: "8px 26px 8px 8px", borderRadius: 999, background: INK, ...rise(30) }}>
          <span style={{ padding: "6px 14px", borderRadius: 999, background: ALL, fontFamily: MONO, fontWeight: 500, fontSize: 20, letterSpacing: "0.12em", color: "#fff" }}>CA</span>
          <span style={{ fontFamily: MONO, fontSize: 26, color: C.cream }}>{CA}</span>
        </div>
      </div>
      <div style={{ position: "absolute", right: 150, top: 300, display: "flex", flexDirection: "column", gap: 26, ...rise(22) }}>
        {([[SQ.copy, "Copycat"], [SQ.lift, "Borrowed logo"], [SQ.ok, "Official"], [SQ.gray, "Not confirmed"]] as const).map(([c, t]) => (
          <span key={t} style={{ display: "flex", alignItems: "center", gap: 18, fontFamily: LIGHT, fontWeight: 600, fontSize: 40, color: INK, letterSpacing: "-0.03em" }}><Square c={c} size={20} />{t}</span>
        ))}
        <span style={{ marginTop: 18, maxWidth: 440, fontFamily: MONO, fontSize: 22, lineHeight: 1.5, color: SOFT }}>A flag is not proof. Open the case file and look.</span>
      </div>
    </AbsoluteFill>
  );
};

/** Clip timing: the frame each recording starts from and the speed that fits it in its chapter (set after recording). */
export const CLIPS = {
  trace: { file: "p-trace", from: 226, rate: 0.8, zoom: 1.8, origin: "100% 10%" },
  latest: { file: "p-latest", from: 6, rate: 1, zoom: 1.3, origin: "0% 24%", fade: 0.24 },
  case: { file: "p-case", from: 0, rate: 0.96, zoom: 1.4, origin: "100% 0%" },
  byorig: { file: "p-byorig", from: 6, rate: 0.9, zoom: 1.3, origin: "0% 0%" },
};

export const RadarPage: React.FC<{ music?: boolean }> = ({ music = true }) => {
  let at = 0;
  // Each scene but the first starts on its beat and wipes in over the scene before it, which runs WIPE frames longer.
  const seq = (len: number, node: React.ReactNode, first = false) => {
    const from = at; at += len;
    return <Sequence from={from} durationInFrames={len + WIPE}>{first ? node : <Scan>{node}</Scan>}</Sequence>;
  };
  return (
    <AbsoluteFill style={{ background: "#F5F2EC" }}>
      {music && <Audio src={staticFile("audio/lumeo-radar-page.wav")} />}
      {seq(T.open, <Opening />, true)}
      {seq(T.trace, <Chapter n={1} kicker="Live trace" a="Every launch, as it lands." b="The next check, counting down." notes={[[SQ.ok, "Every Pons launch, newest first"], [SQ.copy, "New ones slide in while you watch"], [SQ.gray, "Checked every 5 minutes, on the clock"]]} frames={T.trace} {...CLIPS.trace} />)}
      {seq(T.latest, <Chapter n={2} kicker="Latest catch" a="The newest copy" b="waits at the top." notes={[[SQ.copy, "The last flagged launch"], [SQ.ok, "Next to what it copied"], [SQ.gray, "One click opens the case"]]} frames={T.latest} {...CLIPS.latest} />)}
      {seq(T.case, <Chapter n={3} kicker="Case file" a="The verdict in big type." b="Both logos side by side." notes={[[SQ.copy, "Copy of …, or Borrows …'s logo"], [SQ.ok, "Its X, site and Pons links"], [SQ.gray, "Report it from the same view"]]} frames={T.case} {...CLIPS.case} />)}
      {seq(T.byorig, <Chapter n={4} kicker="By original" a="Every copy, grouped" b="under what it copied." notes={[[SQ.copy, "Same logo, a new contract"], [SQ.copy, "Same name, a new contract"], [SQ.gray, "Counts from the last 7 days"]]} frames={T.byorig} {...CLIPS.byorig} />)}
      {seq(T.end, <End />)}
    </AbsoluteFill>
  );
};
