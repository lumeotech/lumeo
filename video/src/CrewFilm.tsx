import React from "react";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, MONO, io } from "./Ad";
import { CAMERA } from "./AlarmPicture";
import { CA } from "./Demo";
import { ALL, Type } from "./HolderFilm";
import { pop, slide } from "./IdlexCollab";
import { Coin3D, Env, R } from "./Logo3D";
import data from "./crew-takes.json";

/**
 * Crew photos (/crew): 25 s, 16:9. Its own look, a camera: the film is set in the Ocean kit's navy and cyan, and every
 * cut is a camera iris closing on one scene and opening on the next. The five people are drawn (scripts/crew-faces.js),
 * nobody real. The page is recorded on the live site by scripts/record-crew.mjs (public/crew/, not committed); the
 * profile pictures, the wall and the header are the files the page saved. 120 BPM, a beat is 15 frames; cuts land on beats.
 */
const B = 15, T = { open: 8 * B, lead: 7 * B, join: 13 * B, grade: 8 * B, wall: 8 * B, end: 6 * B };
type Key = keyof typeof T;
const KEYS = Object.keys(T) as Key[];
const START = Object.fromEntries(KEYS.map((k, i) => [k, KEYS.slice(0, i).reduce((s, n) => s + T[n], 0)])) as Record<Key, number>;
export const CREW_FRAMES = KEYS.reduce((s, k) => s + T[k], 0);
/** Frames an iris cut takes: half closing on the old scene, half opening on the new one. */
export const CUT = 14;
const NAVY = "#062A3F", CYAN = "#36C5F0", ICE = "#EEF8FC", CREAM = C.cream;

type Box = { x: number; y: number; width: number; height: number };
const { takes, people } = data as unknown as { takes: Record<string, { width: number; height: number } & Record<string, number>>; people: { name: string; role: string }[] };
/** Where each take starts and how fast it plays; the music reads these too. */
export const CLIP = { lead: { from: 30, rate: 1.7 }, join: { from: 18, rate: 1.2 }, wall: { from: 30, rate: 1.6 } };
/** A take's mark, in frames of its scene. */
const at = (take: keyof typeof CLIP, mark: string) => Math.round((takes[take][mark] - CLIP[take].from) / CLIP[take].rate);

/* ---------- parts ---------- */

/** The page through a window: views are [frame, left, top, width] in the page's own pixels, eased from one to the next. */
type View = [at: number, left: number, top: number, width: number, ease?: number];
const Page: React.FC<{ take: keyof typeof CLIP; views: View[]; w?: number; h?: number }> = ({ take, views, w = 1920, h = 1080 }) => {
  const f = useCurrentFrame(), { width, height } = takes[take];
  let v = views[0];
  for (let i = 1; i < views.length; i++) { const k = slide(f, views[i][0], views[i][0] + (views[i][4] ?? 24)); v = [0, ...[1, 2, 3].map((j) => (v[j] as number) + ((views[i][j] as number) - (v[j] as number)) * k)] as unknown as View; }
  const s = w / v[3];
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: w, height: h, overflow: "hidden", background: "#0B0A0A" }}>
      <OffthreadVideo src={staticFile(`crew/${take}.mp4`)} trimBefore={CLIP[take].from} playbackRate={CLIP[take].rate} muted style={{ position: "absolute", left: -v[1] * s, top: -v[2] * s, width: width * s, height: height * s }} />
    </div>
  );
};

/** A page take as a window on the navy, with its step on a chip above it. */
const Window: React.FC<{ take: keyof typeof CLIP; views: View[]; step: string }> = ({ take, views, step }) => (
  <AbsoluteFill style={{ background: NAVY }}>
    <div style={{ position: "absolute", left: 160, top: 156, width: 1600, height: 900, borderRadius: 28, overflow: "hidden", boxShadow: "0 0 0 3px #1B5674, 0 60px 90px rgba(0,8,16,.55)" }}><Page take={take} views={views} w={1600} h={900} /></div>
    <Chip>{step}</Chip>
  </AbsoluteFill>
);
/** A step's words on a navy chip, top left. */
const Chip: React.FC<{ children: string; at?: number }> = ({ children, at: a = 4 }) => {
  const f = useCurrentFrame(), k = pop(f, a, 15);
  return <div style={{ position: "absolute", left: 120, top: 34, padding: "16px 34px 20px", borderRadius: 999, background: NAVY, boxShadow: `0 0 0 3px ${CYAN}`, transform: `translateY(${(1 - k) * -150}px)` }}><Type size={58} color={CREAM}>{children}</Type></div>;
};

/** A raw selfie as a print: the middle square of the picture, as the camera framed it. */
const Print: React.FC<{ i: number; size: number; style?: React.CSSProperties }> = ({ i, size, style }) => (
  <div style={{ width: size, height: size, borderRadius: size * 0.06, overflow: "hidden", boxShadow: "0 30px 50px rgba(0,10,20,.45), 0 0 0 1px rgba(255,255,255,.12)", ...style }}>
    <Img src={staticFile(`crew/raw-${i}.png`)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
  </div>
);

/**
 * The cut: six blades close round a hexagon until it shuts, then open on the next scene, turning a sixth of a turn as
 * they go. The blades are flat navy steel with a lit edge, the edges run on past the corners as a real iris's do.
 */
const Iris: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame();
  if (f >= CUT) return <AbsoluteFill>{children}</AbsoluteFill>;
  const half = CUT / 2, open = f < half ? 1 - slide(f, 0, half) : slide(f, half, CUT), r = 1150 * open, turn = (1 - open) * (Math.PI / 3) + 0.2;
  const pts = Array.from({ length: 6 }, (_, i) => [960 + Math.cos(turn + (i * Math.PI) / 3) * r, 540 + Math.sin(turn + (i * Math.PI) / 3) * r]);
  const hole = `M${pts.map((p) => p.map((v) => v.toFixed(1)).join(" ")).join("L")}Z`;
  const edges = pts.map((p, i) => { const q = pts[(i + 1) % 6], dx = q[0] - p[0], dy = q[1] - p[1], n = Math.hypot(dx, dy) || 1; return [p, [q[0] + (dx / n) * 2600, q[1] + (dy / n) * 2600]]; });
  return (
    <AbsoluteFill>
      {f >= half && children}
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        <defs><linearGradient id="blade" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#0E3A52" /><stop offset="0.5" stopColor="#041A28" /><stop offset="1" stopColor="#0A2E44" /></linearGradient></defs>
        <path d={`M-10 -10H1930V1090H-10Z${hole}`} fillRule="evenodd" fill="url(#blade)" />
        {edges.map(([p, q], i) => <line key={i} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke={CYAN} strokeOpacity={0.75} strokeWidth={3} />)}
        {edges.map(([p, q], i) => <line key={`s${i}`} x1={p[0] + 4} y1={p[1] + 4} x2={q[0] + 4} y2={q[1] + 4} stroke="#000" strokeOpacity={0.45} strokeWidth={5} />)}
      </svg>
    </AbsoluteFill>
  );
};

/* ---------- 0. the coin, and five selfies that do not match ---------- */

/** Frame 0 is the thumbnail: the headline, the coin and the five prints are all there. */
const Opening: React.FC = () => {
  const f = useCurrentFrame(), spin = -0.5 + f / 110;
  const TILT = [-5, 3, -2, 4, -3];
  return (
    <AbsoluteFill style={{ background: NAVY, overflow: "hidden" }}>
      <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0 }}>
        <Env /><ambientLight intensity={0.5} /><directionalLight position={[-900, 1200, 1400]} intensity={1.5} /><directionalLight position={[1000, -300, 800]} intensity={1.1} color={CYAN} />
        <group position={[600, 250, 0]} scale={225 / R} rotation={[0.08, spin, 0]}><Coin3D /></group>
      </ThreeCanvas>
      <div style={{ position: "absolute", left: 100, top: 84 }}><Type size={112} color={CREAM}>Your team&apos;s photos</Type><Type size={112} sun={ALL}>don&apos;t look like one team.</Type></div>
      {[0, 1, 2, 3, 4].map((i) => {
        const k = f < 2 ? 1 : pop(f, 6 + i * 6, 14), drift = Math.sin((f + i * 20) / 40) * 6;
        return <Print key={i} i={i} size={300} style={{ position: "absolute", left: 140 + i * 336, top: 620 + drift + (1 - k) * 500, transform: `rotate(${TILT[i]}deg)` }} />;
      })}
    </AbsoluteFill>
  );
};

/* ---------- 1. the lead sends one link ---------- */

const Lead: React.FC = () => <Window take="lead" step="One link for the crew" views={[[0, 60, 120, 1160], [at("lead", "type") - 10, 70, 150, 1110, 26]]} />;

/* ---------- 2. Kenji, in a dark room, on his phone ---------- */

const PHONE = { w: 390, h: 844, k: 1.12 };
const Join: React.FC = () => {
  const f = useCurrentFrame(), taken = at("join", "taken"), w = PHONE.w * PHONE.k, h = PHONE.h * PHONE.k;
  return (
    <AbsoluteFill style={{ background: NAVY, overflow: "hidden" }}>
      <div style={{ position: "absolute", left: 1180, top: (1080 - h) / 2 - 4, width: w + 24, height: h + 24, borderRadius: 64, background: "linear-gradient(140deg, #5B7486, #10222E 40%, #8FB3C6 62%, #0B1A24)", padding: 12, boxSizing: "border-box", boxShadow: "0 60px 90px rgba(0,8,16,.55)" }}>
        <div style={{ position: "relative", width: w, height: h, borderRadius: 52, overflow: "hidden" }}><Page take="join" views={[[0, 0, 0, PHONE.w]]} w={w} h={h} /></div>
      </div>
      <div style={{ position: "absolute", left: 110, top: 330 }}>
        <div style={{ opacity: io(f, 2, 12), transform: `translateY(${(1 - io(f, 2, 14)) * 30}px)` }}><Type size={96} color={CREAM}>Kenji&apos;s room is dark.</Type></div>
        <div style={{ opacity: io(f, taken - 2, taken + 8), transform: `translateY(${(1 - io(f, taken - 2, taken + 12)) * 30}px)` }}><Type size={96} sun={ALL}>His photo still matches.</Type></div>
        <div style={{ marginTop: 40, opacity: io(f, 20, 30), fontFamily: MONO, fontSize: 30, color: CYAN }}>Made on his phone. Not uploaded.</div>
      </div>
      <div style={{ position: "absolute", left: 120, top: 120, opacity: io(f, 6, 16), display: "flex", alignItems: "center", gap: 28 }}>
        <Print i={1} size={170} style={{ transform: "rotate(-4deg)" }} />
        <span style={{ fontFamily: MONO, fontSize: 28, color: "#7FA6BA" }}>His camera, as it is</span>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 3. five selfies turn into five profile pictures ---------- */

const Grade: React.FC = () => {
  const f = useCurrentFrame(), size = 300;
  return (
    <AbsoluteFill style={{ background: ICE, overflow: "hidden" }}>
      <div style={{ position: "absolute", left: 100, top: 84 }}><Type size={104} color={NAVY}>Five rooms, five lights.</Type><Type size={104} sun={ALL}>One look.</Type></div>
      {[0, 1, 2, 3, 4].map((i) => {
        const turn = slide(f, B + i * 10, B + i * 10 + 14), name = people[i];
        return (
          <div key={i} style={{ position: "absolute", left: 140 + i * 336, top: 470, width: size, perspective: 1600 }}>
            <div style={{ position: "relative", width: size, height: size, transformStyle: "preserve-3d", transform: `rotateY(${turn * 180}deg)` }}>
              <Print i={i} size={size} style={{ position: "absolute", backfaceVisibility: "hidden" }} />
              <Img src={staticFile(`crew/files/pfp-${i}.png`)} style={{ position: "absolute", width: size, height: size, borderRadius: "50%", backfaceVisibility: "hidden", transform: "rotateY(180deg)", boxShadow: "0 30px 50px rgba(6,42,63,.35)" }} />
            </div>
            <div style={{ marginTop: 30, textAlign: "center", opacity: io(f, B + i * 10 + 10, B + i * 10 + 18) }}>
              <div style={{ fontFamily: MONO, fontWeight: 500, fontSize: 30, color: NAVY }}>{name.name}</div>
              <div style={{ fontFamily: MONO, fontSize: 24, color: "#3C6A84", marginTop: 6 }}>{name.role}</div>
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

/* ---------- 4. the lead drops the files on the team wall ---------- */

const Wall: React.FC = () => <Window take="wall" step="Everyone's file, one wall" views={[[0, 60, 150, 1180]]} />;

/* ---------- 5. the header the whole crew wears, and where to make one ---------- */

const End: React.FC = () => {
  const f = useCurrentFrame(), up = pop(f, 2, 16);
  return (
    <AbsoluteFill style={{ background: NAVY, overflow: "hidden" }}>
      <div style={{ position: "absolute", left: 0, right: 0, top: 70, textAlign: "center", opacity: io(f, 0, 10) }}><Type size={88} color={CREAM}>Match your crew&apos;s photos.</Type></div>
      <div style={{ position: "absolute", left: 210, top: 230 + (1 - up) * 400, width: 1500, height: 500, borderRadius: 28, overflow: "hidden", boxShadow: `0 0 0 3px ${CYAN}, 0 50px 80px rgba(0,8,16,.5)` }}><Img src={staticFile("crew/files/header-team.png")} style={{ width: 1500, height: 500, display: "block" }} /></div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 790, display: "grid", placeItems: "center" }}><div style={{ padding: "22px 54px 24px", borderRadius: 999, background: CREAM, transform: `scale(${pop(f, 16, 13)})` }}><Type size={62} color={NAVY}>lumeo.technology/crew</Type></div></div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 950, display: "flex", justifyContent: "center", opacity: io(f, 26, 36) }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, padding: "10px 30px 10px 10px", borderRadius: 999, background: "#041A28", border: "3px solid transparent", backgroundImage: `linear-gradient(#041A28, #041A28), conic-gradient(from 200deg, #EEF8FC, ${CYAN}, #0A3550, #EEF8FC 50%, ${CYAN}, #0A3550, #EEF8FC)`, backgroundOrigin: "border-box", backgroundClip: "padding-box, border-box" }}>
          <span style={{ padding: "6px 18px", borderRadius: 999, background: CYAN, color: NAVY, fontFamily: MONO, fontWeight: 500, fontSize: 28 }}>CA</span>
          <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 34, color: ICE }}>{CA}</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const CrewFilm: React.FC = () => {
  const scene: Record<Key, React.ReactNode> = { open: <Opening />, lead: <Lead />, join: <Join />, grade: <Grade />, wall: <Wall />, end: <End /> };
  return (
    <AbsoluteFill style={{ background: NAVY }}>
      {KEYS.map((k, i) => <Sequence key={k} from={START[k]} durationInFrames={T[k] + (i < KEYS.length - 1 ? CUT : 0)}>{i ? <Iris>{scene[k]}</Iris> : scene[k]}</Sequence>)}
      <Audio src={staticFile("audio/lumeo-crew.wav")} />
    </AbsoluteFill>
  );
};
export const CREW_START = START;
