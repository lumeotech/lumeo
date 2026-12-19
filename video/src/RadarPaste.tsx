import React from "react";
import { AbsoluteFill, Audio, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, MONO, io } from "./Ad";
import { CA } from "./Demo";
import { ALL, INK, Type } from "./HolderFilm";
import { pop } from "./IdlexCollab";
import { At, Coin } from "./SceneOpenings";
import { LIGHT } from "./StyleStudy";

/**
 * Paste any token link into Radar: 25 s, 16:9. Opens on plum with the coin and three link tickets (the problem: a token
 * link in a chat, is it the real project?), then four pastes recorded on the live /radar (scripts/record-radar-paste-api.mjs;
 * clips in public/radar-paste/, not committed): a contract (Limen), a GMGN link (Frontier Finance), a Pons link (Ebbdial)
 * and a contract that comes back Official (Spillway). Each recording fills the frame; a ticket shows what was pasted.
 * The cut is a cream strip that runs across on a slant. End card split on the same slant. Cuts on the beat (120 BPM).
 */
const T = { open: 120, contract: 150, gmgn: 135, pons: 135, official: 105, end: 105 };
export const RADAR_PASTE_FRAMES = Object.values(T).reduce((a, b) => a + b, 0);
const WIPE = 16, PLUM = "#1A1030", PAPER = "#F4F1EA";
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const TOKEN = { limen: "0x6f46a28b787fa9e1fc78ae23d73b83aa81dad809", frontier: "0x940f0e88b5212b509a8f8a868cd64214fc2198ba", ebbdial: "0xcb21943874301897fe4ccb1baf28968ab434dd24", spillway: "0xb8572ed2fee7b4433f5ecaab1b223bb82afa6176" };

/** A cream ticket: a torn-off stub with the kind of input, then the text as it is pasted. */
const Ticket: React.FC<{ kind: string; text: string; size?: number; sel?: number; style?: React.CSSProperties }> = ({ kind, text, size = 34, sel = 0, style }) => (
  <div style={{ display: "inline-flex", alignItems: "stretch", background: PAPER, borderRadius: 8, boxShadow: "0 30px 50px -24px rgba(0,0,0,.7), inset 0 1px 0 rgba(255,255,255,.9)", ...style }}>
    <span style={{ display: "flex", alignItems: "center", padding: `0 ${size * 0.6}px`, borderRight: "3px dashed rgba(20,18,17,.28)", fontFamily: MONO, fontWeight: 500, fontSize: size * 0.56, letterSpacing: "0.14em", color: C.ember }}>{kind}</span>
    <span style={{ position: "relative", padding: `${size * 0.5}px ${size * 0.7}px`, fontFamily: MONO, fontSize: size, color: INK, whiteSpace: "nowrap" }}>
      {/* a text selection running over the link, as before a copy */}
      <span style={{ position: "absolute", left: size * 0.55, top: size * 0.38, bottom: size * 0.38, width: `calc(${sel * 100}% - ${size * 1.1 * sel}px)`, background: "rgba(255,107,53,.28)" }} />
      <span style={{ position: "relative" }}>{text}</span>
    </span>
  </div>
);

/** Frame 0 is the thumbnail: the headline, the coin and the three tickets are in place at once. */
const Opening: React.FC = () => {
  const f = useCurrentFrame(), float = (d: number) => Math.sin((f + d) / 24) * 5;
  const tickets = [
    { kind: "CONTRACT", text: TOKEN.limen, rot: -2.5, x: 96, y: 560 },
    { kind: "GMGN", text: `gmgn.ai/robinhood/token/${short(TOKEN.frontier)}`, rot: 1.6, x: 150, y: 700 },
    { kind: "PONS", text: `ponsfamily.com/launchpad/${short(TOKEN.ebbdial)}`, rot: -1.2, x: 110, y: 840 },
  ];
  return (
    <AbsoluteFill style={{ background: PLUM, overflow: "hidden" }}>
      {/* a few crisp diagonal rules give the ground its slant, the same slant as the cut */}
      {[0, 1, 2].map((k) => <div key={k} style={{ position: "absolute", left: 1080 + k * 120, top: -200, width: 2, height: 1600, background: "rgba(244,241,234,.07)", transform: "rotate(18deg)" }} />)}
      <Coin f={f} x={1565} y={735} size={255} lean={-0.45} loses={false} glow="rgba(10,0,30,.7)" />
      <At x={96} y={84}>
        <Type size={118} color={PAPER}>Someone posts a token link.</Type>
        <Type size={118} sun={ALL}>Is it the real project?</Type>
      </At>
      {tickets.map((t, i) => (
        <div key={t.kind} style={{ position: "absolute", left: t.x, top: t.y, transform: `rotate(${t.rot}deg) translateY(${float(i * 20)}px)` }}>
          <Ticket kind={t.kind} text={t.text} sel={io(f, 26 + i * 12, 44 + i * 12)} />
        </div>
      ))}
      <div style={{ position: "absolute", right: 96, bottom: 52, fontFamily: MONO, fontSize: 22, color: "rgba(244,241,234,.55)", letterSpacing: "0.04em" }}>Robinhood Chain · Pons launches</div>
    </AbsoluteFill>
  );
};

/** The cut: a cream strip on a slant runs across, and the next scene is behind it. */
const Slant: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame(), p = io(f, 0, WIPE), lean = 420, x = -lean + p * (1920 + lean * 2);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ clipPath: `polygon(0 0, ${x + lean}px 0, ${x}px 1080px, 0 1080px)` }}>{children}</AbsoluteFill>
      {p < 1 && <div style={{ position: "absolute", top: 0, left: 0, width: 1920, height: 1080, clipPath: `polygon(${x + lean}px 0, ${x + lean + 70}px 0, ${x + 70}px 1080px, ${x}px 1080px)`, background: PAPER }} />}
    </AbsoluteFill>
  );
};

// One take per chapter, cut in two: A is the click, the paste and Search (the search box, filmed close, so the trace column
// stays out of frame), B starts when the case file is open (it covers the trace) and runs to the rest. Seconds in the clip.
type Take = { file: string; a: [number, number]; b: number; paste: number };
const TAKES: Record<string, Take> = {
  contract: { file: "e-contract", a: [1.4, 3.3], b: 5.68, paste: 1.87 },
  gmgn: { file: "e-gmgn", a: [1.4, 3.3], b: 5.72, paste: 1.85 },
  pons: { file: "e-pons", a: [1.4, 3.3], b: 6.66, paste: 1.85 },
  official: { file: "e-official", a: [1.4, 3.3], b: 5.56, paste: 1.84 },
};
const fr = (s: number) => Math.round(s * 30);

const Chapter: React.FC<{ n: number; take: Take; kind: string; pasted: string; a: string; b: string; frames: number }> = ({ n, take, kind, pasted, a, b, frames }) => {
  const f = useCurrentFrame(), cut = fr(take.a[1] - take.a[0]);
  const inB = f >= cut, k = inB ? io(f, cut, cut + 24) : 0;
  // A: the search box at 1.6 (x 280-1480 of the clip; the trace starts at 1512); B: the case file at 1.25 from the top right, easing in from 1.4.
  const vid = (from: number, to: number, style: React.CSSProperties) => (
    <OffthreadVideo src={staticFile(`radar-paste/${take.file}.mp4`)} trimBefore={fr(from)} trimAfter={fr(to) + 2} muted style={{ position: "absolute", left: 0, top: 0, width: 1920, height: 1080, ...style }} />
  );
  const stamped = f >= fr(take.paste - take.a[0]);
  const rise = (d: number) => ({ opacity: io(f, d, d + 12), transform: `translateY(${(1 - io(f, d, d + 16)) * 24}px)` });
  return (
    <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
      <Sequence durationInFrames={cut}>{vid(take.a[0], take.a[1], { transform: "scale(1.6)", transformOrigin: "746.7px 0px" })}</Sequence>
      <Sequence from={cut}>{vid(take.b, take.b + (frames - cut) / 30, { transform: `scale(${1.4 - 0.15 * k})`, transformOrigin: "100% 0%" })}</Sequence>
      {/* what was pasted, as a ticket over the dim side of the page */}
      <div style={{ position: "absolute", left: 70, top: inB ? 470 : 690, transform: `rotate(-2deg) scale(${inB ? 0.8 : 1})`, transformOrigin: "0 0", ...rise(6) }}>
        <Ticket kind={kind} text={pasted} size={30} sel={stamped ? 1 : 0} />
        <span style={{ position: "absolute", right: -26, top: -26, padding: "8px 16px", borderRadius: 6, background: C.ember, color: "#fff", fontFamily: MONO, fontWeight: 500, fontSize: 20, letterSpacing: "0.12em", transform: `rotate(6deg) scale(${stamped ? Math.min(1, pop(f, fr(take.paste - take.a[0]), 12)) : 0})` }}>PASTED</span>
      </div>
      <div style={{ position: "absolute", left: 0, bottom: 0, width: 1010, padding: "30px 0 44px 70px", background: PLUM, clipPath: "polygon(0 0, 92% 0, 100% 100%, 0 100%)" }}>
        <div style={{ fontFamily: MONO, fontWeight: 500, fontSize: 24, letterSpacing: "0.14em", color: C.ember, marginBottom: 10, ...rise(4) }}>{String(n).padStart(2, "0")} / 04 · {kind}</div>
        <div style={rise(8)}><Type size={66} color={PAPER}>{a}</Type></div>
        <div style={rise(13)}><Type size={66} sun={ALL}>{b}</Type></div>
      </div>
      <div style={{ position: "absolute", right: 40, bottom: 26, padding: "8px 14px", borderRadius: 6, background: "rgba(11,10,10,.82)", fontFamily: MONO, fontSize: 19, color: "rgba(244,241,234,.75)", letterSpacing: "0.04em" }}>Live · lumeo.technology/radar · 19 Dec 2026</div>
    </AbsoluteFill>
  );
};

/** The end card, split on the slant: plum with the coin and the name, paper with the address, the CA and what to paste. */
const End: React.FC = () => {
  const f = useCurrentFrame(), p = Math.min(1, pop(f, 4, 20)), rise = (d: number) => ({ opacity: io(f, d, d + 14), transform: `translateY(${(1 - io(f, d, d + 18)) * 26}px)` });
  return (
    <AbsoluteFill style={{ background: PAPER }}>
      <AbsoluteFill style={{ background: PLUM, clipPath: "polygon(0 0, 1060px 0, 760px 1080px, 0 1080px)" }} />
      <Coin f={f * 0.3} x={400} y={360} size={210} lean={-0.3} loses={false} turns={false} glow="rgba(10,0,30,.7)" />
      <div style={{ position: "absolute", left: 96, top: 640, display: "flex", alignItems: "baseline", gap: 22, fontFamily: LIGHT, fontWeight: 500, fontSize: 138, letterSpacing: "-0.06em", color: PAPER, lineHeight: 1, opacity: p, transform: `translateY(${(1 - p) * 30}px)` }}>
        lumeo<span style={{ fontFamily: MONO, fontSize: 76, letterSpacing: "0", color: C.ember }}>/ radar</span>
      </div>
      <div style={{ position: "absolute", left: 1040, top: 150, display: "flex", flexDirection: "column", gap: 20 }}>
        <div style={rise(8)}><Type size={74}>Paste a contract,</Type></div>
        <div style={rise(12)}><Type size={74}>a GMGN link</Type></div>
        <div style={rise(16)}><Type size={74} sun={ALL}>or a Pons link.</Type></div>
        <span style={{ marginTop: 34, alignSelf: "flex-start", padding: "18px 40px", borderRadius: 99, background: INK, color: PAPER, fontFamily: MONO, fontSize: 38, letterSpacing: "0.02em", ...rise(22) }}>lumeo.technology/radar</span>
        <div style={{ display: "flex", alignItems: "center", gap: 14, alignSelf: "flex-start", padding: "8px 24px 8px 8px", borderRadius: 999, background: INK, ...rise(30) }}>
          <span style={{ padding: "6px 14px", borderRadius: 999, background: ALL, fontFamily: MONO, fontWeight: 500, fontSize: 19, letterSpacing: "0.12em", color: "#fff" }}>CA</span>
          <span style={{ fontFamily: MONO, fontSize: 24, color: PAPER }}>{CA}</span>
        </div>
        <span style={{ marginTop: 10, fontFamily: MONO, fontSize: 21, color: "#5F5A53", ...rise(36) }}>Every call shows its reason. A flag is not proof.</span>
      </div>
    </AbsoluteFill>
  );
};

export const RadarPaste: React.FC<{ music?: boolean }> = ({ music = true }) => {
  let at = 0;
  // Each scene but the first starts on its beat and slants in over the one before, which runs WIPE frames longer.
  const seq = (len: number, node: React.ReactNode, first = false) => {
    const from = at; at += len;
    return <Sequence from={from} durationInFrames={len + WIPE}>{first ? node : <Slant>{node}</Slant>}</Sequence>;
  };
  const total = RADAR_PASTE_FRAMES;
  return (
    <AbsoluteFill style={{ background: PLUM }}>
      {music && <Audio src={staticFile("audio/lumeo-alarm-demo.wav")} volume={(f) => interpolate(f, [total - 24, total], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} />}
      {seq(T.open, <Opening />, true)}
      {seq(T.contract, <Chapter n={1} take={TAKES.contract} kind="CONTRACT" pasted={TOKEN.limen} a="Paste a contract." b="Its case file opens." frames={T.contract + WIPE} />)}
      {seq(T.gmgn, <Chapter n={2} take={TAKES.gmgn} kind="GMGN" pasted={`gmgn.ai/robinhood/token/${short(TOKEN.frontier)}`} a="Paste a GMGN link." b="Same case file." frames={T.gmgn + WIPE} />)}
      {seq(T.pons, <Chapter n={3} take={TAKES.pons} kind="PONS" pasted={`ponsfamily.com/launchpad/${short(TOKEN.ebbdial)}`} a="Or a Pons link." b="Whose logo it wears." frames={T.pons + WIPE} />)}
      {seq(T.official, <Chapter n={4} take={TAKES.official} kind="CONTRACT" pasted={TOKEN.spillway} a="Some are the real one." b="Official, and why." frames={T.official + WIPE} />)}
      {seq(T.end, <End />)}
    </AbsoluteFill>
  );
};
