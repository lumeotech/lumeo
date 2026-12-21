import React from "react";
import { AbsoluteFill, Audio, Img, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, MONO, io } from "./Ad";
import { CA } from "./Demo";
import { ALL, INK, Type } from "./HolderFilm";
import { pop } from "./IdlexCollab";
import { At, Coin } from "./SceneOpenings";
import { LIGHT } from "./StyleStudy";

/**
 * Word-by-word captions on /design videos: 25 s, 16:9. Its own look: white over black. The opening is a sound wave that
 * goes flat when the video is muted (the music stops with it, and comes back with the captions); then the MP4 the editor
 * made plays in a black column on the left while the recording beside it shows what was pressed, under a title that
 * lights up word by word as a caption does. The cut is four rows filling like karaoke. The end card is a captioned frame.
 * Takes and exports: scripts/record-captions.mjs, copied to public/captions/ (not committed). Render: index-captions.tsx.
 */
const T = { open: 90, type: 120, fix: 90, style: 150, move: 90, sizes: 105, end: 105 };
export const CAPTIONS_FRAMES = Object.values(T).reduce((a, b) => a + b, 0);
const S = (() => { let t = 0; return Object.fromEntries(Object.entries(T).map(([k, n]) => { const s = t; t += n; return [k, s]; })) as Record<keyof typeof T, number>; })();
const CUT = 11, MUTE = 24, SEAM = 600;
const clip = (n: string) => staticFile(`captions/${n}.mp4`);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** The words said, one at a time: the one being said sits on a sunset block, as in the editor's Line style. */
const Said: React.FC<{ a: string; b: string; size: number; at?: number; step?: number; ink?: string }> = ({ a, b, size, at = 8, step = 6, ink = INK }) => {
  const f = useCurrentFrame(), first = a.split(" "), all = [...first, ...b.split(" ")], now = Math.floor((f - at) / step);
  const row = (ws: string[], from: number, sun: boolean) => (
    <div style={{ display: "flex", gap: size * 0.25, height: size * 1.16 }}>
      {ws.map((w, i) => {
        const k = from + i, on = now === k, p = Math.min(1, pop(f, at + k * step - 2, 18));
        return (
          <span key={k} style={{ position: "relative", opacity: f < at + k * step - 2 ? 0.16 : 1, transform: `scale(${on ? 0.94 + 0.06 * p : 1})` }}>
            {on && <span style={{ position: "absolute", inset: `${size * 0.04}px ${-size * 0.12}px ${size * -0.02}px`, borderRadius: size * 0.15, background: ALL }} />}
            <span style={{ position: "relative", fontFamily: LIGHT, fontWeight: 600, fontSize: size, letterSpacing: "-0.045em", lineHeight: 1.12, whiteSpace: "nowrap", color: on ? "#fff" : ink,
              ...(sun && !on ? { backgroundImage: ALL, backgroundSize: `${100 * ws.length}% 100%`, backgroundPosition: `${ws.length > 1 ? (i / (ws.length - 1)) * 100 : 0}% 0`, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", paddingBottom: size * 0.1 } : {}) }}>{w}</span>
          </span>
        );
      })}
    </div>
  );
  return <div>{row(first, 0, false)}{row(all.slice(first.length), first.length, true)}</div>;
};

const Tag: React.FC<{ x: number; y: number; color?: string; children: React.ReactNode }> = ({ x, y, color = "#A7A29B", children }) => (
  <div style={{ position: "absolute", left: x, top: y, fontFamily: MONO, fontWeight: 500, fontSize: 22, letterSpacing: "0.1em", color, whiteSpace: "nowrap" }}>{children}</div>
);

/* ---------- opening ---------- */

const BARS = 74;
/** Frame 0 is the thumbnail: the headline, the coin and the wave in full color. Then the sound goes off. */
const Opening: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: "#fff" }}>
      <div style={{ position: "absolute", left: 0, right: 0, top: SEAM, bottom: 0, background: C.ink }} />
      <At x={96} y={92}>
        <Type size={158}>Videos autoplay on mute.</Type>
        <Type size={158} sun={ALL}>Your words go unheard.</Type>
      </At>
      {Array.from({ length: BARS }, (_, i) => {
        const x = 24 + i * 25.6, off = io(f, MUTE + i * 0.28, MUTE + 7 + i * 0.28);
        const loud = 0.28 + 0.72 * Math.abs(Math.sin(i * 0.61 + f * 0.16) * Math.cos(i * 0.23 - f * 0.07)), h = 300 * loud * (1 - off) + 8;
        const k = i / (BARS - 1), color = [C.amber, "#FF8A45", C.ember, "#EE4B62", C.rose, "#AE3CBE", C.violet][Math.min(6, Math.floor(k * 7))];
        return <span key={i} style={{ position: "absolute", left: x, top: 830 - h / 2, width: 14, height: h, borderRadius: 7, background: off > 0.6 ? "#4A4642" : color }} />;
      })}
      <div style={{ position: "absolute", left: 96, top: 968, display: "flex", alignItems: "center", gap: 18, opacity: io(f, MUTE + 4, MUTE + 12) }}>
        <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke={C.cream} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 5 6.5 9H3v6h3.5L11 19z" fill={C.cream} /><path d="m16 9 5 6M21 9l-5 6" /></svg>
        <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 30, letterSpacing: "0.1em", color: C.cream }}>SOUND OFF</span>
      </div>
      <Coin f={f} x={1620} y={772} size={225} lean={-0.42} loses={false} glow="rgba(0,0,0,.5)" />
    </AbsoluteFill>
  );
};

/* ---------- chapters ---------- */

type View = [at: number, zoom: number, ox: number, oy: number];
/** A take in its window; the camera moves between views (zoom and its center, in % of the recording). */
const Screen: React.FC<{ file: string; from: number; rate?: number; len: number; views: View[]; box: { x: number; y: number; w: number; h: number } }> = ({ file, from, rate = 1, len, views, box }) => {
  const f = useCurrentFrame(), at = views.map((v) => v[0]);
  const k = (i: 1 | 2 | 3) => (views.length < 2 ? views[0][i] : interpolate(f, at, views.map((v) => v[i]), { ...clamp, easing: (t) => t * t * (3 - 2 * t) }));
  return (
    <div style={{ position: "absolute", left: box.x, top: box.y, width: box.w, height: box.h, borderRadius: 18, overflow: "hidden", background: C.ink, boxShadow: "0 40px 70px -30px rgba(0,0,0,.45)" }}>
      <OffthreadVideo src={clip(file)} trimBefore={Math.round(from * 30)} trimAfter={Math.round(from * 30 + len * rate) + 2} playbackRate={rate} muted
        style={{ position: "absolute", width: box.w, height: (box.w * 9) / 16, left: 0, top: (box.h - (box.w * 9) / 16) / 2, transform: `scale(${k(1)})`, transformOrigin: `${k(2)}% ${k(3)}%` }} />
    </div>
  );
};

const COL = 640, CARD = { x: 78, y: 64, w: 484, h: 860 };
/** The MP4 the editor made, in the black column. Without a file: its picture before any words (a frame of the export between two lines). */
const Result: React.FC<{ file?: string; from?: number; note: string }> = ({ file, from = 0, note }) => (
  <>
    <div style={{ position: "absolute", left: 0, top: 0, width: COL, height: 1080, background: C.ink }} />
    <div style={{ position: "absolute", left: CARD.x, top: CARD.y, width: CARD.w, height: CARD.h, borderRadius: 26, overflow: "hidden", boxShadow: "0 0 0 2px rgba(244,241,234,.14)" }}>
      {file ? <OffthreadVideo src={clip(file)} trimBefore={Math.round(from * 30)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <Img src={staticFile("captions/no-words.png")} style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
    </div>
    <Tag x={CARD.x} y={956}>{note}</Tag>
  </>
);
const WIN = { x: COL + 70, y: 64, w: 1140, h: 640 };
const Title: React.FC<{ n: number; kicker: string; a: string; b: string }> = ({ n, kicker, a, b }) => (
  <>
    <Tag x={COL + 74} y={746} color={C.ember}>{`${String(n).padStart(2, "0")}  ${kicker.toUpperCase()}`}</Tag>
    <At x={COL + 70} y={790}><Said a={a} b={b} size={96} /></At>
  </>
);

const TypeIt: React.FC = () => (
  <AbsoluteFill style={{ background: "#fff" }}>
    <Result note="9:16 · NO WORDS YET" />
    <Screen file="on" from={1.2} rate={1.35} len={T.type + CUT} box={WIN} views={[[0, 1.35, 42, 100], [30, 1.9, 42, 92], [T.type, 1.9, 42, 92]]} />
    <Title n={1} kicker="Captions" a="Type what it says." b="Words find their time." />
  </AbsoluteFill>
);
const FixIt: React.FC = () => {
  const on = 42; // Auto-fix is pressed 1.27 s into the take: Export MP4 comes on with it
  return (
    <AbsoluteFill style={{ background: "#fff" }}>
      <Result note="9:16 · EXPORT LOCKED" />
      <Sequence from={on}><Result file="pop" from={0.7} note="9:16 · EXPORTED MP4" /></Sequence>
      <Screen file="fix" from={0} len={T.fix + CUT} box={WIN} views={[[0, 1.65, 88, 100], [T.fix, 1.72, 88, 100]]} />
      <Title n={2} kicker="Check" a="Hard to read?" b="Auto-fix adds a panel." />
    </AbsoluteFill>
  );
};
const Styles: React.FC = () => {
  const half = T.style / 2, v: View[] = [[0, 1.75, 62, 94], [22, 1.75, 62, 94], [44, 1.75, 0, 100]];
  return (
    <AbsoluteFill style={{ background: "#fff" }}>
      <Result file="line" from={0.3} note="STYLE · LINE" />
      <Screen file="style" from={0.45} len={half + 2} box={WIN} views={v} />
      <Sequence from={half}>
        <Result file="karaoke" from={0.3} note="STYLE · KARAOKE" />
        <Screen file="style" from={5.85} len={half + CUT} box={WIN} views={v} />
      </Sequence>
      <Title n={3} kicker="Styles" a="Pop, Line, Karaoke." b="Always your kit's font." />
    </AbsoluteFill>
  );
};
/** The track on its own, across the whole width. */
const MoveIt: React.FC = () => (
  <AbsoluteFill style={{ background: "#fff" }}>
    <Screen file="move" from={0.15} len={T.move + CUT} box={{ x: 70, y: 64, w: 1780, h: 640 }} views={[[0, 2.05, 41, 94], [T.move, 2.12, 41, 94]]} />
    <Tag x={74} y={746} color={C.ember}>04  TIMING</Tag>
    <At x={70} y={790}><Said a="Drag a word later." b="The rest move with it." size={96} /></At>
  </AbsoluteFill>
);
const Sizes: React.FC = () => {
  const f = useCurrentFrame(), H = 500;
  const all: [string, number, string][] = [["size-9x16", 9 / 16, "9:16"], ["size-4x5", 4 / 5, "4:5"], ["size-1x1", 1, "1:1"]];
  let x = 70;
  // the four end on one line; 16:9 is lower so the row fits the width
  const cards = [...all, ["size-16x9", 16 / 9, "16:9"] as [string, number, string]].map(([file, r, label]) => { const h = label === "16:9" ? 296 : H, w = h * r, c = { file, label, x, w, h }; x += w + 24; return c; });
  return (
    <AbsoluteFill style={{ background: "#fff" }}>
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 740, background: C.ink }} />
      {cards.map((c, i) => {
        const p = Math.min(1.02, pop(f, 3 + i * 4, 18));
        return (
          <div key={c.file} style={{ position: "absolute", left: c.x, top: 120 + (H - c.h), width: c.w, height: c.h, transform: `translateY(${(1 - p) * 120}px)`, opacity: Math.min(1, p * 1.5) }}>
            <div style={{ width: "100%", height: "100%", borderRadius: 16, overflow: "hidden" }}><OffthreadVideo src={clip(c.file)} trimBefore={118} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} /></div>
            <div style={{ position: "absolute", left: 2, top: c.h + 18, fontFamily: MONO, fontWeight: 500, fontSize: 22, letterSpacing: "0.1em", color: "#A7A29B" }}>{c.label}</div>
          </div>
        );
      })}
      <Tag x={74} y={776} color={C.ember}>05  EVERY SIZE</Tag>
      <At x={70} y={816}><Said a="One line, four sizes." b="Clear of the app's buttons." size={92} /></At>
    </AbsoluteFill>
  );
};

/* ---------- end ---------- */

/** The end card is itself a captioned frame: the design's own picture, the name set as its caption. */
const End: React.FC = () => {
  const f = useCurrentFrame(), p = Math.min(1, pop(f, 5, 17)), lit = io(f, 18, 26);
  const rise = (d: number) => ({ opacity: io(f, d, d + 10), transform: `translateY(${(1 - io(f, d, d + 14)) * 26}px)` });
  const big: React.CSSProperties = { fontFamily: LIGHT, fontWeight: 600, fontSize: 230, letterSpacing: "-0.055em", lineHeight: 1.1 };
  return (
    <AbsoluteFill style={{ background: C.ink }}>
      <Img src={staticFile("captions/launch-video-16x9.png")} style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${1.06 + f / 2600})` }} />
      <AbsoluteFill style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 34 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 46, padding: "18px 62px 34px", borderRadius: 46, background: "rgba(11,10,10,.94)", opacity: Math.min(1, p * 1.5), transform: `scale(${0.84 + 0.16 * p})` }}>
          <span style={{ ...big, color: C.cream }}>lumeo</span>
          <span style={{ position: "relative" }}>
            <span style={{ position: "absolute", left: -30, top: 18, bottom: -6, width: `calc((100% + 60px) * ${lit})`, borderRadius: 32, background: ALL }} />
            <span style={{ ...big, position: "relative", color: "#fff" }}>/ design</span>
          </span>
        </div>
        <div style={{ padding: "10px 34px 16px", borderRadius: 20, background: "rgba(11,10,10,.94)", fontFamily: LIGHT, fontWeight: 600, fontSize: 60, letterSpacing: "-0.035em", color: C.cream, ...rise(24) }}>Captions in your own brand font.</div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18, marginTop: 22 }}>
          <span style={{ padding: "18px 44px", borderRadius: 99, background: "#fff", color: INK, fontFamily: MONO, fontWeight: 500, fontSize: 40, ...rise(32) }}>lumeo.technology/design</span>
          <span style={{ display: "flex", alignItems: "center", gap: 14, padding: "8px 28px 8px 8px", borderRadius: 999, background: C.ink, ...rise(38) }}>
            <span style={{ padding: "6px 14px", borderRadius: 999, background: ALL, fontFamily: MONO, fontWeight: 500, fontSize: 20, letterSpacing: "0.12em", color: "#fff" }}>CA</span>
            <span style={{ fontFamily: MONO, fontSize: 26, color: C.cream }}>{CA}</span>
          </span>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/* ---------- the film ---------- */

/** The cut: four rows fill from the left like karaoke, the scene changes under them, and they run out the same way. */
const ROWS = 4;
const Fill: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill>
      {Array.from({ length: ROWS }, (_, i) => {
        const a = io(f, i * 1.4, i * 1.4 + 7), b = io(f, CUT + 1 + i * 1.4, CUT + 9 + i * 1.4), W = 2040;
        return <div key={i} style={{ position: "absolute", left: -60 + b * W, top: (i * 1080) / ROWS - 1, width: Math.max(0, (a - b) * W), height: 1080 / ROWS + 2, borderRadius: 60 * (1 - a) + 60 * b, backgroundImage: ALL, backgroundSize: "1920px 100%", backgroundPosition: `${60 - b * W}px 0` }} />;
      })}
    </AbsoluteFill>
  );
};

export const CaptionsFilm: React.FC = () => {
  const scenes: [keyof typeof T, React.ReactNode][] = [["open", <Opening key="o" />], ["type", <TypeIt key="t" />], ["fix", <FixIt key="f" />], ["style", <Styles key="s" />], ["move", <MoveIt key="m" />], ["sizes", <Sizes key="z" />], ["end", <End key="e" />]];
  return (
    <AbsoluteFill style={{ background: "#fff" }}>
      {/* the music goes off with the sound in the opening, and comes back with the captions */}
      <Audio src={staticFile("audio/lumeo-ecosystem.wav")} volume={(t) => 0.8 * Math.max(interpolate(t, [0, MUTE, MUTE + 3], [1, 1, 0], clamp), interpolate(t, [S.type - 6, S.type + 2], [0, 1], clamp)) * interpolate(t, [CAPTIONS_FRAMES - 26, CAPTIONS_FRAMES - 1], [1, 0], clamp)} />
      <Sequence from={MUTE} layout="none"><Audio src={staticFile("v2/sfx/click.wav")} volume={0.7} /></Sequence>
      {scenes.map(([k, node]) => <Sequence key={k} from={S[k]} durationInFrames={T[k]}>{node}</Sequence>)}
      {scenes.slice(1).map(([k]) => <Sequence key={k} from={S[k] - CUT} durationInFrames={CUT * 2 + 4}><Fill /><Audio src={staticFile("v2/sfx/whoosh.wav")} volume={0.22} /></Sequence>)}
    </AbsoluteFill>
  );
};
