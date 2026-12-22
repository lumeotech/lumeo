import React from "react";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, MONO, io } from "./Ad";
import { CAMERA } from "./AlarmPicture";
import { CA } from "./Demo";
import { Type } from "./HolderFilm";
import { pop, slide } from "./IdlexCollab";
import { Coin3D, Env, R } from "./Logo3D";
import data from "./collab-takes.json";

/**
 * Collab (/collab): 25 s, 16:9. Its own look, the seam: every scene stands on two grounds, deep teal and magenta, that meet
 * on a polished chrome seam, and every cut is two halves sliding in from opposite edges and locking on that seam, the way
 * two brands lock into one lockup. The page is recorded on the live site by scripts/record-collab.mjs (public/rec/collab/,
 * not committed); the clip and the three posts shown are the files the page saved. 120 BPM, a beat is 15 frames.
 */
const B = 15, T = { open: 6 * B, partner: 8 * B, styles: 6 * B, play: 8 * B, posts: 7 * B, link: 8 * B, end: 7 * B };
type Key = keyof typeof T;
const KEYS = Object.keys(T) as Key[];
const START = Object.fromEntries(KEYS.map((k, i) => [k, KEYS.slice(0, i).reduce((s, n) => s + T[n], 0)])) as Record<Key, number>;
export const COLLAB_FILM_FRAMES = KEYS.reduce((s, k) => s + T[k], 0);
/** Frames the two halves take to slide in and lock. */
const CUT = 12;
const TEAL = "#0B4F4F", MAGENTA = "#E5157A", WHITE = "#FFFFFF";
/** The seam: where it meets the top edge and the bottom edge. */
const SEAM: [number, number] = [1010, 910];
const SUN = `linear-gradient(100deg, ${C.amber}, ${C.ember} 40%, ${C.rose} 80%, #FF8FC4)`;

type Box = { x: number; y: number; width: number; height: number };
const { takes } = data as unknown as { takes: Record<string, { width: number; height: number; canvas: Box } & Record<string, number>> };
const rec = (f: string) => staticFile(`rec/collab/${f}`);

/* ---------- the ground ---------- */

const Ground: React.FC<{ seam?: [number, number] }> = ({ seam = SEAM }) => {
  const [a, b] = seam;
  return (
    <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
      <defs>
        <linearGradient id="chrome" gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={0} y2={1080}>
          {[["#FDFDFD", 0], ["#9EA3AA", 0.18], ["#F6F7F9", 0.36], ["#686D75", 0.55], ["#E4E6E9", 0.74], ["#8A8F96", 0.9], ["#FFFFFF", 1]].map(([c, s]) => <stop key={s} offset={s} stopColor={c as string} />)}
        </linearGradient>
      </defs>
      <polygon points={`0,0 ${a},0 ${b},1080 0,1080`} fill={TEAL} />
      <polygon points={`${a},0 1920,0 1920,1080 ${b},1080`} fill={MAGENTA} />
      <line x1={a + (a - b) * 0.02} y1={-20} x2={b - (a - b) * 0.02} y2={1100} stroke="url(#chrome)" strokeWidth={18} />
    </svg>
  );
};

/** The cut: the next scene comes in as two halves, one from above and one from below, and locks on the seam. */
const Lock: React.FC<{ children: React.ReactNode; first?: boolean }> = ({ children, first }) => {
  const f = useCurrentFrame();
  if (first || f >= CUT + 6) return <AbsoluteFill>{children}</AbsoluteFill>;
  const p = slide(f, 0, CUT), [a, b] = SEAM, flash = f >= CUT ? 1 - (f - CUT) / 6 : 0;
  // Locked: a flash runs along the seam, over whatever stands on it.
  if (f >= CUT) return <AbsoluteFill>{children}<svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}><line x1={a} y1={0} x2={b} y2={1080} stroke="#FFFFFF" strokeWidth={10} opacity={flash} /></svg></AbsoluteFill>;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ clipPath: `polygon(0 0, ${a}px 0, ${b}px 1080px, 0 1080px)`, transform: `translateY(${(p - 1) * 1120}px)` }}>{children}</AbsoluteFill>
      <AbsoluteFill style={{ clipPath: `polygon(${a}px 0, 1920px 0, 1920px 1080px, ${b}px 1080px)`, transform: `translateY(${(1 - p) * 1120}px)` }}>{children}</AbsoluteFill>
    </AbsoluteFill>
  );
};

/** A short line at the top of a scene. */
const Cap: React.FC<{ children: React.ReactNode; at?: number }> = ({ children, at = CUT }) => {
  const f = useCurrentFrame();
  return <div style={{ position: "absolute", left: 112, top: 52, opacity: io(f, at, at + 10), transform: `translateY(${(1 - io(f, at, at + 14)) * 26}px)` }}><Type size={76} color={WHITE}>{children}</Type></div>;
};

/** The page in a window. A view is in the page's own pixels: frame, left, top, width. */
type View = [at: number, left: number, top: number, width: number, ease?: number];
const Win: React.FC<{ take?: string; still?: string; from?: number; rate?: number; views: View[]; x: number; y: number; w: number; h: number; label?: string }> = ({ take, still, from = 0, rate = 1, views, x, y, w, h, label }) => {
  const f = useCurrentFrame(), size = take ? takes[take] : { width: 1280, height: 800 };
  let v = views[0];
  for (let i = 1; i < views.length; i++) { const k = slide(f, views[i][0], views[i][0] + (views[i][4] ?? 26)); v = [0, ...[1, 2, 3].map((j) => (v[j] as number) + ((views[i][j] as number) - (v[j] as number)) * k)] as unknown as View; }
  const s = w / v[3], style: React.CSSProperties = { position: "absolute", left: -v[1] * s, top: -v[2] * s, width: size.width * s, height: size.height * s };
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: h }}>
      <div style={{ position: "absolute", inset: 0, borderRadius: 26, overflow: "hidden", background: C.ink, boxShadow: "0 40px 80px rgba(0,0,0,.42), 0 0 0 2px rgba(255,255,255,.22)" }}>
        {take ? <OffthreadVideo src={rec(`${take}.mp4`)} trimBefore={from} playbackRate={rate} muted style={style} /> : <Img src={rec(still!)} style={style} />}
      </div>
      {label && <span style={{ position: "absolute", left: 22, top: -62, padding: "10px 22px", borderRadius: 999, background: C.ink, color: WHITE, fontFamily: MONO, fontWeight: 500, fontSize: 28 }}>{label}</span>}
    </div>
  );
};
const WIN = { x: 210, y: 196, w: 1500, h: 844 };

/** The coin, standing on the seam. */
const Coin: React.FC<{ x: number; y: number; size: number; at?: number }> = ({ x, y, size, at = 4 }) => {
  const f = useCurrentFrame(), k = pop(f, at, 14);
  return (
    <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0, filter: "drop-shadow(0 40px 34px rgba(20,0,20,.45))" }}>
      <Env /><ambientLight intensity={0.55} /><directionalLight position={[-900, 1100, 1300]} intensity={2.6} color="#FFF4EC" /><directionalLight position={[1000, -400, 800]} intensity={1.4} color="#7FF2E4" />
      <group position={[x - 960, 540 - y, 0]} scale={(size / R) * (0.4 + 0.6 * k)} rotation={[0.12, -0.5 + f / 55, 0]}><Coin3D /></group>
    </ThreeCanvas>
  );
};

/* ---------- the scenes ---------- */

/** Frame 0 is the thumbnail: the coin on the seam and the problem in two lines. */
const Opening: React.FC = () => {
  const seam: [number, number] = [1490, 1350];
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Ground seam={seam} />
      <Coin x={1430} y={540} size={270} at={-6} />
      <div style={{ position: "absolute", left: 92, top: 336 }}>
        <Type size={110} color={WHITE}>One partnership.</Type>
        <Type size={110} sun={SUN}>Two posts that clash.</Type>
      </div>
    </AbsoluteFill>
  );
};

const Partner: React.FC = () => {
  const { start, done } = takes.partner, rate = 1.45, d = (done - start) / rate;
  return (
    <AbsoluteFill>
      <Ground />
      <Cap>Add your partner. Even just a logo file.</Cap>
      <Win {...WIN} take="partner" from={start} rate={rate} views={[[0, 790, 150, 500], [d - 16, 60, 0, 1180, 28]]} />
    </AbsoluteFill>
  );
};

const Styles: React.FC = () => (
  <AbsoluteFill>
    <Ground />
    <Cap>Three lockups. Both brands stay themselves.</Cap>
    <Win {...WIN} take="styles" from={Math.max(0, takes.styles.split - 8)} rate={1.25} views={[[0, 40, 0, 900]]} />
  </AbsoluteFill>
);

const Play: React.FC = () => {
  const c = takes.play.canvas;
  return (
    <AbsoluteFill>
      <Ground />
      <Cap>Every post comes with a 6 second clip.</Cap>
      <Win {...WIN} take="play" from={takes.play.play - 2} rate={1.5} views={[[0, c.x - 8, c.y - 4, c.width + 16]]} />
    </AbsoluteFill>
  );
};

/** The three posts and the clip, as the page saved them. */
const Posts: React.FC = () => {
  const f = useCurrentFrame();
  const card = (at: number, style: React.CSSProperties, child: React.ReactNode, label: string) => {
    const k = pop(f, at, 15);
    return (
      <div style={{ position: "absolute", ...style, transform: `translateY(${(1 - k) * 700}px) rotate(${(1 - k) * 6}deg)` }}>
        <div style={{ width: "100%", height: "100%", borderRadius: 20, overflow: "hidden", boxShadow: "0 36px 70px rgba(0,0,0,.4), 0 0 0 2px rgba(255,255,255,.3)" }}>{child}</div>
        <span style={{ position: "absolute", left: 16, bottom: -58, padding: "8px 18px", borderRadius: 999, background: C.ink, color: WHITE, fontFamily: MONO, fontWeight: 500, fontSize: 26 }}>{label}</span>
      </div>
    );
  };
  return (
    <AbsoluteFill>
      <Ground />
      <Cap>Three sizes and the clip, saved in your browser.</Cap>
      {card(CUT + 2, { left: 96, top: 420, width: 430, height: 430 }, <Img src={rec("post-1x1.png")} style={{ width: "100%", display: "block" }} />, "Square")}
      {card(CUT + 6, { left: 1460, top: 236, width: 360, height: 640 }, <Img src={rec("post-9x16.png")} style={{ width: "100%", display: "block" }} />, "Story")}
      {card(CUT - 2, { left: 470, top: 300, width: 960, height: 540 }, <OffthreadVideo src={rec("clip-16x9.mp4")} muted style={{ width: "100%", display: "block" }} />, "16:9 clip, MP4")}
    </AbsoluteFill>
  );
};

/** One link: the same collab open on both teams' screens. */
const Link: React.FC = () => {
  const f = useCurrentFrame(), z = io(f, 0, T.link + CUT);
  return (
    <AbsoluteFill>
      <Ground />
      <Cap>Send one link. Their team gets the same post.</Cap>
      <Win still="partner-end.png" x={70} y={330} w={870} h={490} label="Your team" views={[[0, 60 + z * 20, 0 + z * 12, 1180 - z * 60]]} />
      <Win still="link-top.png" x={980} y={330} w={870} h={490} label="Their team, from the link" views={[[0, 60 + z * 20, 260 + z * 10, 1180 - z * 60]]} />
    </AbsoluteFill>
  );
};

const End: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Ground />
      <Coin x={978} y={258} size={170} at={CUT - 4} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 430, display: "grid", placeItems: "center", opacity: io(f, CUT + 4, CUT + 14), transform: `translateY(${(1 - io(f, CUT + 4, CUT + 18)) * 30}px)` }}><Type size={120} color={WHITE}>Announce it together.</Type></div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 640, display: "grid", placeItems: "center" }}><div style={{ padding: "24px 56px 26px", borderRadius: 999, background: C.ink, transform: `scale(${pop(f, CUT + 14, 13)})`, boxShadow: "0 24px 50px rgba(0,0,0,.35)" }}><Type size={60} color={WHITE}>lumeo.technology/collab</Type></div></div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 870, display: "flex", justifyContent: "center", alignItems: "center", gap: 18, opacity: io(f, CUT + 24, CUT + 34) }}>
        <span style={{ padding: "8px 20px", borderRadius: 999, background: WHITE, color: C.ink, fontFamily: MONO, fontWeight: 500, fontSize: 30 }}>CA</span>
        <span style={{ padding: "8px 22px", borderRadius: 14, background: "rgba(11,10,10,.55)", fontFamily: MONO, fontWeight: 500, fontSize: 36, color: WHITE }}>{CA}</span>
      </div>
    </AbsoluteFill>
  );
};

export const CollabFilm: React.FC = () => {
  const scene: Record<Key, React.ReactNode> = { open: <Opening />, partner: <Partner />, styles: <Styles />, play: <Play />, posts: <Posts />, link: <Link />, end: <End /> };
  return (
    <AbsoluteFill style={{ background: C.ink }}>
      {KEYS.map((k, i) => <Sequence key={k} from={START[k]} durationInFrames={T[k] + (i < KEYS.length - 1 ? CUT + 6 : 0)}><Lock first={i === 0}>{scene[k]}</Lock></Sequence>)}
      <Audio src={staticFile("audio/lumeo-collab-film.wav")} />
    </AbsoluteFill>
  );
};
