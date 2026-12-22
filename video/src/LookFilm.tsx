import React from "react";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, MONO, io } from "./Ad";
import { CAMERA } from "./AlarmPicture";
import { CA } from "./Demo";
import { Say, Type } from "./HolderFilm";
import { pop, slide } from "./IdlexCollab";
import { Coin3D, Env, R } from "./Logo3D";
import data from "./look-takes.json";

/**
 * First look (/look): 25 s, 16:9. Its own look, a light table: the coin and the film's words lie on backlit white with
 * a fine grid, numbered boxes mark them in the order an eye would take, and every cut opens the next scene out of one
 * such box. Between the two tables, the live page: a frame sent from Design, its first-glance replay, the one fix, the
 * fix applied, and both versions side by side. Recorded by scripts/record-look.mjs (public/look/, not committed).
 * 120 BPM, a beat is 15 frames; scripts/look-music.mjs counts from the same starts.
 */
const B = 15, T = { open: 8 * B, send: 6 * B, glance: 8 * B, fix: 4 * B, applied: 5 * B, after: 12 * B, end: 7 * B };
type Key = keyof typeof T;
const KEYS = Object.keys(T) as Key[];
const START = Object.fromEntries(KEYS.map((k, i) => [k, KEYS.slice(0, i).reduce((s, n) => s + T[n], 0)])) as Record<Key, number>;
export const LOOK_FRAMES = KEYS.reduce((s, k) => s + T[k], 0);
/** Frames a cut takes, from the box showing up to the box filling the picture. */
const CUT = 15;
const INK = "#0B0A0A", TABLE = "#F5F7FA", AMBER = "#FFB627";

const { takes } = data as unknown as { takes: Record<string, { width: number; height: number } & Record<string, number>> };

/* ---------- parts ---------- */

/** Backlit white with a fine grid and a brushed metal rim. */
const Table: React.FC<{ children?: React.ReactNode }> = ({ children }) => (
  <AbsoluteFill style={{ background: TABLE, overflow: "hidden" }}>
    <AbsoluteFill style={{ backgroundImage: "linear-gradient(#D3D8DF 1.5px, transparent 1.5px), linear-gradient(90deg, #D3D8DF 1.5px, transparent 1.5px), linear-gradient(#E6E9EE 1px, transparent 1px), linear-gradient(90deg, #E6E9EE 1px, transparent 1px)", backgroundSize: "240px 240px, 240px 240px, 48px 48px, 48px 48px", backgroundPosition: "0 12px, 0 0, 0 12px, 0 0" }} />
    {children}
    <AbsoluteFill style={{ border: "22px solid transparent", borderImage: "linear-gradient(160deg, #F4F5F7, #A7ADB6 30%, #EDEFF2 52%, #9299A3 78%, #E3E6EA) 1", boxShadow: "inset 0 0 0 1px rgba(20,30,45,.25)" }} />
  </AbsoluteFill>
);

/** A numbered box as the page draws one: amber and solid in the top three, dashed with a white number after. */
const Mark: React.FC<{ n: number; box: [number, number, number, number]; at: number; dashed?: boolean; dark?: boolean }> = ({ n, box: [x, y, w, h], at, dashed, dark }) => {
  const f = useCurrentFrame(), k = pop(f, at, 14), b = pop(f, at + 3, 11);
  if (f < at) return null;
  const line = dashed ? (dark ? "#FFFFFF" : INK) : AMBER;
  return (
    <div style={{ position: "absolute", left: x - 10 * (1 - k), top: y - 10 * (1 - k), width: w + 20 * (1 - k), height: h + 20 * (1 - k), opacity: Math.min(1, k * 1.6), border: `5px ${dashed ? "dashed" : "solid"} ${line}`, borderRadius: 12 }}>
      <span style={{ position: "absolute", right: "100%", top: -5, marginRight: 12, width: 58, height: 58, borderRadius: 12, display: "grid", placeItems: "center", background: dashed ? "#FFFFFF" : AMBER, boxShadow: `0 0 0 2px ${INK}`, fontFamily: MONO, fontWeight: 500, fontSize: 36, color: INK, transform: `scale(${b})` }}>{n}</span>
    </div>
  );
};

/** The page through a full-bleed window. A view is in the page's own pixels: frame, left, top, width (and glide frames). */
type View = [at: number, left: number, top: number, width: number, ease?: number];
const Page: React.FC<{ take: string; from?: number; rate?: number; views: View[] }> = ({ take, from = 0, rate = 1, views }) => {
  const f = useCurrentFrame(), { width, height } = takes[take];
  let v = views[0];
  for (let i = 1; i < views.length; i++) { const k = slide(f, views[i][0], views[i][0] + (views[i][4] ?? 26)); v = [0, ...[1, 2, 3].map((j) => (v[j] as number) + ((views[i][j] as number) - (v[j] as number)) * k)] as unknown as View; }
  const s = 1920 / v[3];
  return (
    <AbsoluteFill style={{ background: INK, overflow: "hidden" }}>
      <OffthreadVideo src={staticFile(`look/${take}.mp4`)} trimBefore={from} playbackRate={rate} muted style={{ position: "absolute", left: -v[1] * s, top: -v[2] * s, width: width * s, height: height * s }} />
    </AbsoluteFill>
  );
};

/** What a scene shows, on a chip bottom left, numbered like the box it came out of. */
const Chip: React.FC<{ n: number; children: string }> = ({ n, children }) => {
  const f = useCurrentFrame(), k = pop(f, CUT - 2, 16);
  return (
    <div style={{ position: "absolute", left: 56, bottom: 52, display: "flex", alignItems: "center", gap: 18, padding: "14px 30px 14px 14px", borderRadius: 18, background: "#FFFFFF", boxShadow: "0 24px 50px -20px rgba(0,0,0,.6), 0 0 0 2px rgba(11,10,10,.9)", transform: `translateY(${(1 - k) * 140}px)` }}>
      <span style={{ width: 58, height: 58, borderRadius: 12, display: "grid", placeItems: "center", background: AMBER, fontFamily: MONO, fontWeight: 500, fontSize: 36, color: INK }}>{n}</span>
      <Say size={42} color={INK}>{children}</Say>
    </div>
  );
};

/** The cut: an amber box marks a spot, then opens out to the frame with the next scene inside it. */
const Open: React.FC<{ n?: number; x: number; y: number; children: React.ReactNode }> = ({ n, x, y, children }) => {
  const f = useCurrentFrame();
  if (f >= CUT) return <AbsoluteFill>{children}</AbsoluteFill>;
  const show = pop(f, -2, 14), grow = slide(f, 4, CUT), w0 = 300 * show, h0 = 190 * show;
  const l = (x - w0 / 2) * (1 - grow) - 30 * grow, t = (y - h0 / 2) * (1 - grow) - 30 * grow, r = l + w0 + (1980 - w0) * grow, b = t + h0 + (1140 - h0) * grow;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ clipPath: `inset(${t}px ${1920 - r}px ${1080 - b}px ${l}px round 14px)` }}>{children}</AbsoluteFill>
      <div style={{ position: "absolute", left: l, top: t, width: r - l, height: b - t, border: `6px solid ${AMBER}`, borderRadius: 14, boxSizing: "border-box", boxShadow: "0 0 0 2px rgba(11,10,10,.85)" }} />
      {n !== undefined && <span style={{ position: "absolute", left: l - 74, top: t - 5, width: 62, height: 62, borderRadius: 13, display: "grid", placeItems: "center", background: AMBER, boxShadow: `0 0 0 2px ${INK}`, fontFamily: MONO, fontWeight: 500, fontSize: 38, color: INK, opacity: 1 - grow }}>{n}</span>}
    </AbsoluteFill>
  );
};

/* ---------- 0. the light table ---------- */

/** Frame 0 is the thumbnail: the coin and both lines are already there; the boxes come on the beats after. */
const Opening: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <Table>
      <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0, filter: "drop-shadow(0 44px 26px rgba(25,35,55,.30))" }}>
        <Env /><ambientLight intensity={0.5} /><directionalLight position={[-700, 900, 1300]} intensity={2.4} /><directionalLight position={[900, -400, 600]} intensity={0.9} color="#DCE6FF" />
        <group position={[520, -190, 0]} scale={225 / R} rotation={[0.18, -0.4 + f / 170, 0]}><Coin3D /></group>
      </ThreeCanvas>
      <div style={{ position: "absolute", left: 112, top: 78 }}><Type size={112} color={INK}>People see three things first.</Type><Type size={112} sun={`linear-gradient(100deg, #F08A00, ${C.ember} 30%, ${C.rose} 66%, ${C.violet})`}>Is your button one of them?</Type></div>
      <div style={{ position: "absolute", left: 180, top: 560, width: 330, height: 104, borderRadius: 999, background: "#EDF0F4", display: "grid", placeItems: "center" }}><Say size={40} color="#D8DDE4">Join now</Say></div>
      <Mark n={1} box={[1236, 478, 508, 494]} at={2 * B} />
      <Mark n={2} box={[104, 82, 1400, 124]} at={3 * B} />
      <Mark n={3} box={[104, 212, 1352, 124]} at={4 * B} />
      <Mark n={5} box={[168, 548, 354, 128]} at={5 * B} dashed />
    </Table>
  );
};

/* ---------- 1 to 5. the live page ---------- */

const FIX_RATE = 0.9;
const Send: React.FC = () => <AbsoluteFill><Page take="send" from={20} views={[[0, 380, 180, 820], [38, 740, 240, 700, 30]]} /><Chip n={1}>Send a frame from Design</Chip></AbsoluteFill>;
const Glance: React.FC = () => <AbsoluteFill><Page take="glance" from={25} views={[[0, 130, 170, 680], [92, 130, 520, 700, 24]]} /><Chip n={2}>Where the eye goes, in order</Chip></AbsoluteFill>;
const Fix: React.FC = () => <AbsoluteFill><Page take="fix" rate={FIX_RATE} views={[[0, 150, 300, 640], [0, 170, 318, 600, 60]]} /><Chip n={3}>One fix it can make for you</Chip></AbsoluteFill>;
const Applied: React.FC = () => <AbsoluteFill><Page take="applied" from={3} views={[[0, 360, 190, 800], [0, 410, 236, 700, 75]]} /><Chip n={4}>Made in Design, still on brand</Chip></AbsoluteFill>;
const After: React.FC = () => <AbsoluteFill><Page take="after" from={40} views={[[0, 130, 230, 1180], [64, 720, 220, 560, 30], [122, 120, 40, 1000, 22]]} /><Chip n={5}>Before and after, side by side</Chip></AbsoluteFill>;

/* ---------- 6. the card it saved, back on the table ---------- */

const End: React.FC = () => {
  const f = useCurrentFrame(), land = pop(f, 6, 15);
  return (
    <Table>
      <div style={{ position: "absolute", left: 340, top: 64, width: 1240, height: 698, borderRadius: 18, overflow: "hidden", transform: `translateY(${(1 - land) * 900}px) rotate(${(1 - land) * -5}deg)`, boxShadow: "0 50px 80px -34px rgba(20,30,50,.45), 0 0 0 2px rgba(11,10,10,.8)" }}>
        <Img src={staticFile("look/card.png")} style={{ width: 1240, height: 698, display: "block" }} />
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 806, display: "grid", placeItems: "center" }}><div style={{ padding: "22px 54px 24px", borderRadius: 999, background: INK, transform: `scale(${pop(f, 24, 13)})` }}><span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 56, color: "#F4F1EA" }}>lumeo.technology/look</span></div></div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 952, display: "flex", justifyContent: "center", alignItems: "center", gap: 18, opacity: io(f, 32, 42) }}>
        <span style={{ padding: "8px 20px", borderRadius: 10, background: AMBER, color: INK, fontFamily: MONO, fontWeight: 500, fontSize: 30, boxShadow: `0 0 0 2px ${INK}` }}>CA</span><span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 38, color: INK }}>{CA}</span>
      </div>
    </Table>
  );
};

/** Where each cut's box shows up before it opens. */
const SPOT: Partial<Record<Key, [number, number]>> = { send: [345, 612], glance: [1420, 420], fix: [700, 380], applied: [1300, 700], after: [960, 520], end: [960, 540] };
// the first cut opens out of the opening's own box 5, the button, so it carries no number of its own
const N: Partial<Record<Key, number>> = { glance: 2, fix: 3, applied: 4, after: 5 };
export const LookFilm: React.FC = () => {
  const scene: Record<Key, React.ReactNode> = { open: <Opening />, send: <Send />, glance: <Glance />, fix: <Fix />, applied: <Applied />, after: <After />, end: <End /> };
  return (
    <AbsoluteFill style={{ background: TABLE }}>
      {KEYS.map((k, i) => {
        const s = SPOT[k];
        return <Sequence key={k} from={START[k]} durationInFrames={T[k] + (i < KEYS.length - 1 ? CUT : 0)}>{s ? <Open n={N[k]} x={s[0]} y={s[1]}>{scene[k]}</Open> : scene[k]}</Sequence>;
      })}
      <Audio src={staticFile("audio/lumeo-look.wav")} />
    </AbsoluteFill>
  );
};
