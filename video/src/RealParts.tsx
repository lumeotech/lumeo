import React from "react";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, DISPLAY, MONO, TEXT, io } from "./Ad";
import { CoinShadow, Layer, lift, pop, Push, Sheen } from "./Finish";
import { Coin3D, Env, R } from "./Logo3D";

/**
 * The parts the "real feature" films share (films 28 to 31: /stage, /emotes, /qr, /check). Each film is a real
 * recording of the live site as the hero, about 70% of the frame, in a premium frame of its own, over a lit ground of its
 * own, with its own cut. What is shared is the shape: 25 s at 30 fps; the glossy coin with a two-line problem headline
 * first; the shots, each with a chip saying what is happening; and an end card with the route's pill. The coin is the
 * only 3D object. No CA, wallet address, prices or charts.
 */
export const REAL_FRAMES = 750;
export const SCREEN = { w: 1344, h: 756 };
export const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
export const lin = (f: number, a: number, b: number) => Math.min(1, Math.max(0, (f - a) / (b - a)));
const CAMERA = { fov: (2 * Math.atan(540 / 2600) * 180) / Math.PI, position: [0, 0, 2600] as [number, number, number], near: 10, far: 14000 };

export type Take = { width: number; height: number; end: number } & Record<string, unknown>;
/** A view of a take in its own CSS pixels: from frame `at`, left, top, width (16:9), gliding in `ease` frames. */
export type View = [at: number, left: number, top: number, width: number, ease?: number];
export type Shot = { len: number; take: string; from: number; rate: number; views: View[]; chip: string; kicker?: string; tally?: boolean };

export type Look = {
  /** Line 2's gradient, for a light ground where the site's sunset is too pale to read. */
  sun?: string;
  /** The ground under everything, with the light at `at`. */
  Ground: React.FC<{ at?: string; children?: React.ReactNode }>;
  /** The frame around the 1344 x 756 screen. `on` says the shot is live (a tally, a lamp). */
  Frame: React.FC<{ children: React.ReactNode; on?: boolean; sheen: number }>;
  /** The cut, centred on frame `at` of the film. */
  Cut: React.FC<{ at: number }>;
  /** Text colour on the ground, its muted form, and the kicker colour. */
  ink: string; muted: string; kicker: string;
  /** The chip plate under each shot. */
  plate: React.CSSProperties;
  /** Shadow tint for lift(). */
  tint: string;
  /** A light ground: headlines take a soft light shadow instead of a dark one. */
  light?: boolean;
};

const slide = (f: number, a: number, b: number) => { const t = lin(f, a, b); return t * t * (3 - 2 * t); };

/** A take on the screen, cropped and pushed by its views. */
export const Screen: React.FC<{ dir: string; takes: Record<string, Take>; shot: Shot }> = ({ dir, takes, shot }) => {
  const f = useCurrentFrame(), { width, height } = takes[shot.take];
  let v = shot.views[0] as number[];
  for (let i = 1; i < shot.views.length; i++) { const n = shot.views[i], k = slide(f, n[0], n[0] + (n[4] ?? 30)); v = [0, ...[1, 2, 3].map((j) => v[j] + ((n[j] as number) - v[j]) * k)]; }
  const s = SCREEN.w / v[3];
  return (
    <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
      <OffthreadVideo src={staticFile(`rec/${dir}/${shot.take}.mp4`)} trimBefore={shot.from} playbackRate={shot.rate} muted
        style={{ position: "absolute", left: -v[1] * s, top: -v[2] * s, width: width * s, height: height * s, maxWidth: "none" }} />
    </AbsoluteFill>
  );
};

export const Coin: React.FC<{ x: number; y: number; size: number; turn: [number, number]; warm?: string }> = ({ x, y, size, turn, warm = "#FFF2E0" }) => (
  <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0 }}>
    <Env /><ambientLight intensity={0.55} /><directionalLight position={[-900, 1400, 1500]} intensity={1.9} color={warm} /><directionalLight position={[1400, -500, 900]} intensity={0.6} color="#DCE6FF" />
    <group position={[x - 960, 540 - y, 0]} scale={size / R} rotation={[turn[0], turn[1], 0]}><Coin3D /></group>
  </ThreeCanvas>
);

export const Sun: React.FC<{ children: React.ReactNode; light?: boolean; grad?: string }> = ({ children, light, grad = SUNSET }) => <span style={{ backgroundImage: grad, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", textShadow: "none", filter: light ? "none" : "drop-shadow(0 6px 18px rgba(0,0,0,.35))" }}>{children}</span>;
export const Mono: React.FC<{ children: React.ReactNode; size?: number; color: string }> = ({ children, size = 22, color }) => (
  <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: size, letterSpacing: "0.08em", textTransform: "uppercase", color }}>{children}</span>
);
/** Two lines rising out of a mask in turn, the second in the sunset. */
export const Lines: React.FC<{ f: number; lines: [string, string]; size: number; from?: number; ink: string; light?: boolean; sun?: string }> = ({ f, lines, size, from = 0, ink, light, sun }) => (
  <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.03, letterSpacing: "-0.045em", color: ink, textShadow: light ? "0 2px 0 rgba(255,255,255,.35)" : "0 10px 34px rgba(0,0,0,.45)" }}>
    {lines.map((l, k) => <div key={k} style={{ overflow: "hidden", paddingBottom: 8 }}><div style={{ transform: `translateY(${(1 - io(f, from + k * 6, from + k * 6 + 18)) * 110}%)` }}>{k ? <Sun light={light} grad={sun}>{l}</Sun> : l}</div></div>)}
  </div>
);

/** The opening: the glossy coin on the film's ground, a kicker and the problem in two lines. Frame 0 is a full thumbnail. */
export const Opening: React.FC<{ look: Look; kicker: string; lines: [string, string]; len: number; size?: number }> = ({ look, kicker, lines, len, size = 100 }) => {
  const f = useCurrentFrame(), p = lin(f, 0, len + 10);
  return (
    <look.Ground at="76% 36%">
      <Push p={p} to={1.06} at="76% 32%">
        <Layer p={p} depth={0.5}>
          <CoinShadow x={1480} y={300} size={260} color="rgba(0,0,0,.55)" />
          <Coin x={1480} y={300} size={260} turn={[0.22 + Math.sin(f / 26) * 0.05, -0.7 + f * 0.012]} />
        </Layer>
      </Push>
      <div style={{ position: "absolute", left: 104, top: 560, opacity: Math.max(0.001, io(f, 0, 10)) }}><Mono size={24} color={look.kicker}>{kicker}</Mono></div>
      <div style={{ position: "absolute", left: 96, top: 604, width: 1700 }}><Lines f={f + 18} lines={lines} size={size} ink={look.ink} light={look.light} sun={look.sun} /></div>
    </look.Ground>
  );
};

/** One shot: the take in the film's frame, pushed slowly, and its chip. */
export const ShotView: React.FC<{ look: Look; dir: string; takes: Record<string, Take>; shot: Shot; drift: number }> = ({ look, dir, takes, shot, drift }) => {
  const f = useCurrentFrame(), p = lin(f, 0, shot.len), land = pop(f, 0, 30, 140, 14), chip = pop(f, 10, 30, 170, 13);
  const x = (1920 - SCREEN.w) / 2, y = 100;
  return (
    <look.Ground at={`${50 + drift * 8}% 40%`}>
      <Push p={p} from={1} to={1.045} at={`${50 + drift * 10}% 48%`}>
        <Layer p={p} depth={1} dx={-36 * drift} dy={-10}>
          <div style={{ position: "absolute", left: x, top: y, width: SCREEN.w, height: SCREEN.h, transform: `translateY(${(1 - land) * 40}px) scale(${0.97 + 0.03 * land})`, transformOrigin: "50% 60%" }}>
            <look.Frame on={shot.tally} sheen={lin(f, 4, 50)}>
              <Screen dir={dir} takes={takes} shot={shot} />
            </look.Frame>
          </div>
        </Layer>
        <Layer p={p} depth={1.4} dx={-36 * drift} dy={-10}>
          <div style={{ position: "absolute", left: 120, bottom: 40, display: "flex", alignItems: "center", gap: 18, padding: "18px 32px 20px", borderRadius: 22, ...look.plate, opacity: Math.min(1, chip * 1.4), transform: `translateY(${(1 - chip) * 70}px)` }}>
            {shot.kicker && <Mono size={20} color={look.kicker}>{shot.kicker}</Mono>}
            <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 44, letterSpacing: "-0.03em", color: look.ink }}>{shot.chip}</span>
          </div>
        </Layer>
      </Push>
    </look.Ground>
  );
};

/** The end card: the coin, the promise in two lines, the route as a pill, and a small line under it. */
export const EndCard: React.FC<{ look: Look; lines: [string, string]; path: string; note: string; pill?: React.CSSProperties }> = ({ look, lines, path, note, pill }) => {
  const f = useCurrentFrame(), p = lin(f, 0, 120), w = (k: number) => pop(f, 8 + k * 8, 30, 160, 14);
  return (
    <look.Ground at="50% 30%">
      <Push p={p} to={1.04} at="50% 40%">
        <CoinShadow x={960} y={210} size={150} color="rgba(0,0,0,.5)" />
        <Coin x={960} y={210} size={150} turn={[0.2, -0.4 + f * 0.016]} />
        <div style={{ position: "absolute", left: 0, right: 0, top: 440, display: "grid", justifyItems: "center", textAlign: "center" }}><Lines f={f} lines={lines} size={92} from={4} ink={look.ink} light={look.light} sun={look.sun} /></div>
        <div style={{ position: "absolute", left: 0, right: 0, top: 712, display: "grid", justifyItems: "center" }}>
          <div style={{ position: "relative", overflow: "hidden", padding: "22px 52px 26px", borderRadius: 999, background: "linear-gradient(180deg,#2A2726,#0B0A0A)", boxShadow: `inset 0 1.5px 0 rgba(255,255,255,.22), inset 0 0 0 1px rgba(255,255,255,.08), ${lift(look.tint, 0.7)}`, color: C.cream, fontFamily: DISPLAY, fontWeight: 800, fontSize: 56, letterSpacing: "-0.02em", opacity: Math.min(1, w(2) * 1.3), transform: `translateY(${(1 - w(2)) * 30}px) scale(${0.94 + 0.06 * w(2)})`, ...pill }}>
            lumeo.technology/{path}
            <Sheen p={lin(f, 40, 80)} strength={0.14} />
          </div>
          <div style={{ marginTop: 26, fontFamily: TEXT, fontWeight: 600, fontSize: 30, color: look.muted, opacity: io(f, 30, 44) }}>{note}</div>
        </div>
      </Push>
    </look.Ground>
  );
};

/** A whole film: the opening, the shots, the end card, the cut between each, and the music. */
export const RealFilm: React.FC<{ look: Look; dir: string; takes: Record<string, Take>; open: { len: number; kicker: string; lines: [string, string]; size?: number }; shots: Shot[]; end: { lines: [string, string]; path: string; note: string; pill?: React.CSSProperties }; audio: string }> = ({ look, dir, takes, open, shots, end, audio }) => {
  const starts = shots.reduce<number[]>((a, s) => [...a, a[a.length - 1] + s.len], [open.len]);
  const endAt = starts[starts.length - 1];
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <Sequence durationInFrames={open.len}><Opening look={look} {...open} /></Sequence>
      {shots.map((s, i) => <Sequence key={i} from={starts[i]} durationInFrames={s.len}><ShotView look={look} dir={dir} takes={takes} shot={s} drift={i % 2 ? -1 : 1} /></Sequence>)}
      <Sequence from={endAt} durationInFrames={REAL_FRAMES - endAt}><EndCard look={look} {...end} /></Sequence>
      {starts.map((at) => <look.Cut key={at} at={at} />)}
      <Audio src={staticFile(`audio/${audio}`)} />
    </AbsoluteFill>
  );
};
/** Where each shot starts, for the music. */
export const cutsOf = (openLen: number, shots: Shot[]) => shots.reduce<number[]>((a, s) => [...a, a[a.length - 1] + s.len], [openLen]);
