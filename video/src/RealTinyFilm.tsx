import React from "react";
import { AbsoluteFill, Audio, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { DISPLAY, MONO, TEXT, io } from "./Ad";
import { CoinShadow, pop } from "./Finish";
import { Coin, lin } from "./RealShared";
import takes from "./real-tiny-takes.json";

/**
 * Logo in a tweet (/tiny), from real takes of the page with a made-up kit, Kolme (scripts/record-real-tiny.mjs): one browser
 * packs the logo and copies the post, a second one that has never seen the logo gets the text pasted. 15 s at 30 frames
 * a second. Its look is a type foundry: warm ivory paper, deep black ink, cast metal sorts under one hard light from the
 * side, and a printing roller for every cut. The text in metal is the text the page made, and the logo on the end card
 * is the SVG the second browser saved. The coin is the only 3D.
 */
const T = takes as unknown as { code: string; says: string; svg: string; "tiny-pack": Record<string, number>; "tiny-paste": Record<string, number> };
export const TINY_FRAMES = 450, TINY_CUTS = [0, 88, 206, 350], ROLL = 20;
/** When letter `i` of the text lands in the opening; a third of them are already there. */
export const lands = (i: number) => Math.round(i * 1.25 - 26);
const COUNT = /(\d+) of 280/.exec(T.says)![1], INK = "#12100E", RED = "#D4321A", SVG = `data:image/svg+xml,${encodeURIComponent(T.svg)}`;
const after = (f: number, at: number, k = 170, d = 15) => (f < at ? 0 : pop(f, at, 30, k, d));

/** A sheet of proof paper: the light comes in from the left and stops at a hard edge; printer's marks in the corners. */
const Paper: React.FC<{ f: number; children: React.ReactNode }> = ({ f, children }) => {
  const s = 1180 + f * 0.9;
  return (
    <AbsoluteFill style={{ background: "#F4ECDC" }}>
      <div style={{ position: "absolute", inset: 0, background: "#E9DEC8", clipPath: `polygon(${s}px 0, 1920px 0, 1920px 100%, ${s - 420}px 100%)` }} />
      <div style={{ position: "absolute", inset: 0, background: "#FBF6EA", clipPath: `polygon(${s - 330}px 0, ${s - 60}px 0, ${s - 480}px 100%, ${s - 750}px 100%)` }} />
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}><g stroke={INK} strokeWidth={2} fill="none">{[[40, 40, 1, 1], [1880, 40, -1, 1], [40, 1040, 1, -1], [1880, 1040, -1, -1]].map(([x, y, a, b], i) => <path key={i} d={`M${x} ${y + b * 34}V${y}H${x + a * 34}`} />)}</g></svg>
      {children}
    </AbsoluteFill>
  );
};
/** A sort: a cast metal block with its letter in ink on the face, a bevel that catches the light, a nick, and a hard shadow. */
const Sort: React.FC<{ c: string; w: number; f: number; at: number }> = ({ c, w, f, at }) => {
  const k = after(f, at, 260, 20), h = w * 1.34;
  return (
    <div style={{ width: w, height: h, position: "relative", opacity: f < at ? 0 : 1, transform: `translateY(${(1 - k) * -150}px)` }}>
      <div style={{ position: "absolute", left: 5, top: 7, width: w, height: h, background: "rgba(0,0,0,.6)", borderRadius: 5 }} />
      <div style={{ position: "absolute", inset: 0, borderRadius: 5, background: "linear-gradient(120deg, #FFFFFF 0 10%, #C9CDD1 10% 90%, #6E757C 90%)", boxShadow: "inset 0 0 0 1px rgba(30,34,38,.6)" }} />
      <div style={{ position: "absolute", inset: `${w * 0.09}px ${w * 0.09}px ${w * 0.14}px`, borderRadius: 3, background: "linear-gradient(120deg, #F4F6F7 0 34%, #DDE0E3 34% 58%, #C6CACE 58%)", display: "grid", placeItems: "center", fontFamily: MONO, fontWeight: 500, fontSize: w * 0.74, lineHeight: 1, color: INK }}>{c}</div>
    </div>
  );
};
/** The composing stick the text is set in. */
const Stick: React.FC<{ x: number; y: number; w: number; per: number; f: number; from?: number }> = ({ x, y, w, per, f, from = 0 }) => {
  const gap = 4, s = (w - gap * (per - 1)) / per, rows = Math.ceil(T.code.length / per);
  return (
    <div style={{ position: "absolute", left: x - 30, top: y - 30, width: w + 60, height: rows * s * 1.34 + (rows - 1) * 12 + 60, borderRadius: 16, background: "linear-gradient(180deg, #5C636A 0 5%, #1C1F23 5% 90%, #0A0B0D 90%)", boxShadow: "inset 0 2px 0 rgba(255,255,255,.5), 22px 30px 0 rgba(60,44,20,.28)" }}>
      <div style={{ position: "absolute", left: 18, right: 18, top: 18, bottom: 22, borderRadius: 8, background: "#08090A", boxShadow: "inset 6px 8px 0 #000" }} />
      <div style={{ position: "absolute", left: 30, top: 30, width: w, display: "grid", gridTemplateColumns: `repeat(${per}, ${s}px)`, columnGap: gap, rowGap: 12 }}>{[...T.code].map((c, i) => <Sort key={i} c={c} w={s} f={f} at={from + lands(i)} />)}</div>
    </div>
  );
};
const Two: React.FC<{ f: number; lines: string[]; size: number; from?: number; second?: string }> = ({ f, lines, size, from = 0, second = RED }) => (
  <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.0, letterSpacing: "-0.045em", whiteSpace: "nowrap" }}>
    {lines.map((l, k) => <div key={k} style={{ overflow: "hidden", paddingBottom: size * 0.12 }}><div style={{ color: k ? second : INK, transform: `translateY(${(1 - io(f, from + k * 5, from + k * 5 + 16)) * 115}%)` }}>{l}</div></div>)}
  </div>
);
/** The page locked up in a black iron chase, held by steel wedges. */
const Chase: React.FC<{ x: number; y: number; w: number; f: number; children: React.ReactNode }> = ({ x, y, w, f, children }) => {
  const h = (w * 9) / 16, up = after(f, 0, 120, 18), b = 34;
  return (
    <div style={{ position: "absolute", left: x - b, top: y - b + (1 - up) * 70, width: w + b * 2, height: h + b * 2, borderRadius: 14, background: "linear-gradient(120deg, #4A4E53 0 3%, #1B1D20 3% 60%, #101113 60%)", boxShadow: "inset 0 2px 0 rgba(255,255,255,.35), 24px 32px 0 rgba(60,44,20,.28)" }}>
      {[0.22, 0.5, 0.78].map((p) => [6, h + b + 6].map((t) => <div key={`${p}${t}`} style={{ position: "absolute", left: (w + b * 2) * p - 60, top: t, width: 120, height: b - 12, borderRadius: 3, background: "linear-gradient(120deg, #FFFFFF 0 12%, #B9BFC4 12% 55%, #858C93 55%)", clipPath: "polygon(0 0, 100% 18%, 100% 82%, 0 100%)" }} />))}
      <div style={{ position: "absolute", left: b, top: b, width: w, height: h, overflow: "hidden", borderRadius: 4, boxShadow: "0 0 0 3px #000" }}>{children}</div>
    </div>
  );
};
const Take: React.FC<{ name: string; from: number; rate: number }> = ({ name, from, rate }) => <OffthreadVideo src={staticFile(`rec/real/${name}.mp4`)} trimBefore={from} playbackRate={rate} muted style={{ width: "100%", height: "100%", display: "block" }} />;

/* 1. The question, and the text setting itself. */
const Opening: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <Paper f={f}>
      <div style={{ position: "absolute", left: 96, top: 96 }}><Two f={f + 18} lines={["Can a whole logo", "fit in one tweet?"]} size={162} /></div>
      <CoinShadow x={1664} y={290} size={200} color="rgba(60,44,20,.42)" />
      <Coin x={1664} y={290} size={200} turn={[0.18 + Math.sin(f / 24) * 0.05, -0.7 + f * 0.015]} />
      <Stick x={120} y={640} w={1680} per={31} f={f} />
      <div style={{ position: "absolute", left: 96, top: 936, fontFamily: DISPLAY, fontWeight: 800, fontSize: 60, letterSpacing: "-0.035em", color: INK, opacity: io(f, -14, 2) }}>This is a logo. All {T.code.length} characters of it.</div>
    </Paper>
  );
};

/* 2. The real page packs the logo and copies the post. */
const Pack: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <Paper f={f + 88}>
      <div style={{ position: "absolute", left: 88, top: 62 }}><Two f={f} from={4} lines={["Its colors and curves, packed as text."]} size={98} /></div>
      <Chase x={520} y={236} w={1290} f={f}><Take name="tiny-pack" from={0} rate={1.24} /></Chase>
      <div style={{ position: "absolute", left: 88, top: 330, color: INK, opacity: io(f, 8, 20) }}>
        <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 330, lineHeight: 0.8, letterSpacing: "-0.07em", color: RED, marginLeft: -12 }}>{COUNT}</div>
        <div style={{ marginTop: 54, fontFamily: DISPLAY, fontWeight: 800, fontSize: 60, lineHeight: 1.06, letterSpacing: "-0.035em" }}>of 280<br />characters</div>
        <div style={{ marginTop: 34, width: 330, height: 6, background: INK }} />
        <div style={{ marginTop: 30, width: 350, fontFamily: TEXT, fontWeight: 600, fontSize: 32, lineHeight: 1.35 }}>With your own line in front.</div>
      </div>
    </Paper>
  );
};

/* 3. Another browser gets only the text. */
const Paste: React.FC = () => {
  const f = useCurrentFrame(), back = T["tiny-paste"].paste + 3;
  return (
    <Paper f={f + 206}>
      <div style={{ position: "absolute", left: 88, top: 62 }}><Two f={f} from={4} lines={["Paste it, and the logo is back."]} size={106} /></div>
      <Chase x={94} y={236} w={1290} f={f}><Take name="tiny-paste" from={0} rate={1} /></Chase>
      <div style={{ position: "absolute", left: 1476, top: 262, width: 380, color: INK }}>
        <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 60, lineHeight: 1.06, letterSpacing: "-0.035em", opacity: io(f, 8, 20) }}>Another browser.</div>
        <div style={{ marginTop: 26, fontFamily: TEXT, fontWeight: 600, fontSize: 34, lineHeight: 1.35, opacity: io(f, 14, 26) }}>It never saw the file. It only gets the text.</div>
        <div style={{ marginTop: 40, width: 330, height: 6, background: INK, opacity: io(f, 14, 26) }} />
        <div style={{ position: "relative", marginTop: 44, width: 330, height: 348, opacity: f >= back ? 1 : 0, transform: `scale(${1.12 - after(f, back, 260, 20) * 0.12})` }}><img src={SVG} alt="" style={{ width: "100%", height: "100%", objectFit: "contain" }} /></div>
      </div>
    </Paper>
  );
};

/* 4. The end card: the saved SVG, printed. */
const End: React.FC = () => {
  const f = useCurrentFrame(), pill = after(f, 22);
  return (
    <Paper f={f + 350}>
      <img src={SVG} alt="" style={{ position: "absolute", left: 112, top: 118, width: 640, height: 676, objectFit: "contain" }} />
      <Stick x={126} y={896} w={1668} per={62} f={f} from={0} />
      <CoinShadow x={1740} y={168} size={88} color="rgba(60,44,20,.42)" />
      <Coin x={1740} y={168} size={88} turn={[0.18, -0.55 + f * 0.014]} />
      <div style={{ position: "absolute", left: 880, top: 166 }}><Two f={f} from={3} lines={["One logo,", `${T.code.length} characters.`]} size={132} /></div>
      <div style={{ position: "absolute", left: 880, top: 552, opacity: Math.min(1, pill * 1.6), transform: `translateY(${(1 - pill) * 26}px)` }}>
        <div style={{ display: "inline-block", borderRadius: 14, padding: "22px 44px 28px", background: "linear-gradient(177deg, #55504A 0 4%, #221E1A 4% 50%, #12100E 50% 100%)", boxShadow: "inset 0 2px 0 rgba(255,255,255,.5), 14px 18px 0 rgba(60,44,20,.28)", fontFamily: DISPLAY, fontWeight: 800, fontSize: 62, letterSpacing: "-0.025em", color: "#FBF6EA" }}>lumeo.technology/tiny</div>
        <div style={{ marginTop: 40, fontFamily: TEXT, fontWeight: 600, fontSize: 32, color: INK }}>Best for flat marks and short words.</div>
      </div>
    </Paper>
  );
};

/** The cut: an inked roller crosses the sheet with the next print behind it; left to right, then back. */
const R = 170;
const Roller: React.FC<{ i: number; children: React.ReactNode }> = ({ i, children }) => {
  const f = useCurrentFrame(), t = i ? lin(f, 0, ROLL) : 1, k = t * t * (3 - 2 * t), back = i % 2 === 0, x = (back ? 1 - k : k) * (1920 + R * 2) - R;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ clipPath: k >= 1 ? undefined : back ? `inset(0 0 0 ${Math.max(0, Math.min(1920, x))}px)` : `inset(0 ${Math.max(0, Math.min(1920, 1920 - x))}px 0 0)` }}>{children}</AbsoluteFill>
      {k < 1 && (
        <div style={{ position: "absolute", left: x - R, top: -20, width: R * 2, height: 1120, overflow: "hidden", background: "linear-gradient(90deg, #000 0%, #1A1817 10%, #0B0A09 22%, #FFFFFF 27%, #FFFFFF 31%, #2A2725 32%, #161412 58%, #5A5550 74%, #5A5550 77%, #0E0D0C 78%, #000 100%)", boxShadow: "36px 0 0 rgba(60,44,20,.3), -10px 0 0 rgba(60,44,20,.18)" }}>
          {Array.from({ length: 9 }, (_, j) => { const a = ((x / R + (j * Math.PI * 2) / 9) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2); return Math.cos(a) > 0.1 ? <div key={j} style={{ position: "absolute", left: R + Math.sin(a) * R, top: 0, width: 5 * Math.cos(a), height: "100%", background: "rgba(212,50,26,.85)" }} /> : null; })}
        </div>
      )}
    </AbsoluteFill>
  );
};

const SHOTS = [<Opening key="o" />, <Pack key="p" />, <Paste key="b" />, <End key="e" />];
export const RealTinyFilm: React.FC = () => (
  <AbsoluteFill style={{ background: "#F4ECDC", overflow: "hidden" }}>
    {SHOTS.map((shot, i) => (
      <Sequence key={i} from={TINY_CUTS[i]} durationInFrames={(TINY_CUTS[i + 1] ?? TINY_FRAMES) - TINY_CUTS[i] + (i < SHOTS.length - 1 ? ROLL : 0)}><Roller i={i}>{shot}</Roller></Sequence>
    ))}
    <Audio src={staticFile("audio/lumeo-real-tiny.wav")} />
  </AbsoluteFill>
);
