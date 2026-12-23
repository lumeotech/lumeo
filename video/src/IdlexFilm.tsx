import React from "react";
import { loadFont } from "@remotion/google-fonts/Sora";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { MONO, io } from "./Ad";
import { CAMERA } from "./AlarmPicture";
import { CA } from "./Demo";
import { Coin3D, Env, R } from "./Logo3D";

/**
 * The Lumeo × Idlex film (/idlex), 25 s at 30 frames a second and 120 beats a minute, so a beat is 15 frames. Its one
 * idea is a render: the ground is a fine bucket grid, and every cut draws the next shot the way a GPU renders a frame,
 * square bucket by square bucket out from the middle, each bucket lit lime while it is being drawn. The second line of
 * every title is in Idlex lime. The page shots are the live page (scripts/record-idlex.mjs); the phone is drawn.
 */
const { fontFamily: SANS } = loadFont("normal", { weights: ["600", "700"], subsets: ["latin"] });
export const IDLEX_FRAMES = 750;
const GROUND = "#060A07", WHITE = "#F4F7F2", LIME = "#B6E64A", DEEP = "#5AAD2A", WIPE = 14, TILE = 120;
const LIME_TEXT = `linear-gradient(100deg, #D7F26A, ${LIME} 45%, #6CC636)`;

/** The buckets of a 1920 x 1080 frame, in render order: ring by ring out from the middle, clockwise within a ring. */
const BUCKETS = (() => {
  const out: { x: number; y: number; k: number }[] = [];
  const cx = 1920 / TILE / 2 - 0.5, cy = 1080 / TILE / 2 - 0.5;
  for (let y = 0; y < 1080 / TILE; y++) for (let x = 0; x < 1920 / TILE; x++) {
    const dx = x - cx, dy = (y - cy) * 1.6;
    out.push({ x: x * TILE, y: y * TILE, k: Math.max(Math.abs(dx), Math.abs(dy)) + (Math.atan2(dy, dx) + Math.PI) / (2 * Math.PI) * 0.9 });
  }
  out.sort((a, b) => a.k - b.k);
  return out.map((b, i) => ({ x: b.x, y: b.y, at: (i / out.length) * WIPE }));
})();

/** The cut: the next shot is drawn bucket by bucket; a bucket being drawn is lit lime. */
const Render: React.FC<{ children: React.ReactNode; first?: boolean }> = ({ children, first }) => {
  const f = useCurrentFrame();
  if (first || f >= WIPE + 1) return <AbsoluteFill>{children}</AbsoluteFill>;
  const done = BUCKETS.filter((b) => b.at + 1 <= f), busy = BUCKETS.filter((b) => b.at <= f && b.at + 1 > f);
  const mask = `url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='1920' height='1080'>${done.map((b) => `<rect x='${b.x}' y='${b.y}' width='${TILE}' height='${TILE}'/>`).join("")}</svg>`)}")`;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ maskImage: mask, WebkitMaskImage: mask, maskSize: "1920px 1080px", WebkitMaskSize: "1920px 1080px" }}>{children}</AbsoluteFill>
      {busy.map((b) => (
        <div key={`${b.x}-${b.y}`} style={{ position: "absolute", left: b.x, top: b.y, width: TILE, height: TILE, boxSizing: "border-box", border: `2px solid ${LIME}`, background: "rgba(182,230,74,.14)" }} />
      ))}
    </AbsoluteFill>
  );
};

/** The bucket grid on the ground: hairlines every TILE pixels. */
const Grid: React.FC<{ opacity?: number }> = ({ opacity = 1 }) => (
  <AbsoluteFill style={{ opacity, backgroundImage: `linear-gradient(rgba(182,230,74,.07) 1px, transparent 1px), linear-gradient(90deg, rgba(182,230,74,.07) 1px, transparent 1px)`, backgroundSize: `${TILE}px ${TILE}px` }} />
);

/** The coin, at film pixels x, y with radius `size`. */
const Coin: React.FC<{ x: number; y: number; size: number; turn: [number, number] }> = ({ x, y, size, turn }) => (
  <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0 }}>
    <Env /><ambientLight intensity={0.35} /><directionalLight position={[-1300, 1100, 1500]} intensity={1.8} /><directionalLight position={[1400, -500, 900]} intensity={0.7} color="#D2F59A" />
    <group position={[x - 960, 540 - y, 0]} scale={size / R} rotation={[turn[0], turn[1], 0]}><Coin3D /></group>
  </ThreeCanvas>
);

const Big: React.FC<{ lines: [string, string]; x: number; y: number; size: number; from?: number }> = ({ lines, x, y, size, from = 0 }) => {
  const f = useCurrentFrame(), show = (k: number) => io(f, from + k * 6, from + k * 6 + 14);
  return (
    <div style={{ position: "absolute", left: x, top: y, fontFamily: SANS, fontWeight: 700, fontSize: size, lineHeight: 1.08, letterSpacing: "-0.045em", color: WHITE }}>
      {lines.map((l, k) => (
        <div key={k} style={{ opacity: show(k), transform: `translateY(${(1 - show(k)) * 40}px)` }}>
          {k ? <span style={{ backgroundImage: LIME_TEXT, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>{l}</span> : l}
        </div>
      ))}
    </div>
  );
};

/** A note on a lime-edged chip, top left (or bottom left). */
const Say: React.FC<{ from: number; to: number; low?: boolean; children: React.ReactNode }> = ({ from, to, low, children }) => {
  const f = useCurrentFrame(), a = io(f, from, from + 9), b = io(f, to - 7, to);
  if (f < from || f >= to) return null;
  return (
    <div style={{ position: "absolute", left: 64, ...(low ? { bottom: 40 } : { top: 60 }), opacity: a * (1 - b), transform: `translateY(${(1 - a) * (low ? 30 : -30)}px)`, background: "#0E1510", color: WHITE, fontFamily: SANS, fontWeight: 600, fontSize: 36, lineHeight: 1.25, letterSpacing: "-0.02em", padding: "20px 30px 22px 38px", borderRadius: 14, whiteSpace: "pre", boxShadow: `inset 6px 0 0 ${LIME}, 0 0 0 1px rgba(182,230,74,.35), 0 18px 40px rgba(0,0,0,.55)` }}>
      {children}
    </div>
  );
};

/** 1. The coin and the problem. */
const Opening: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: GROUND }}>
      <Grid />
      <Coin x={1520} y={540} size={280} turn={[0.18 + Math.sin(f / 28) * 0.05, -0.6 + f * 0.013]} />
      <Big lines={["Every AI picture runs", "on someone's GPU."]} x={110} y={330} size={92} from={6} />
      <div style={{ position: "absolute", left: 114, top: 590, fontFamily: SANS, fontWeight: 600, fontSize: 40, letterSpacing: "-0.02em", color: "rgba(244,247,242,.72)", opacity: io(f, 34, 48) }}>Most tools never show you whose.</div>
    </AbsoluteFill>
  );
};

/** A take of the live page; `rate` below 1 stretches a short take over its shot. */
const Take: React.FC<{ name: string; rate?: number; zoom?: number; originY?: number }> = ({ name, rate = 1, zoom = 1, originY = 0 }) => (
  <AbsoluteFill style={{ background: "#0A0A0A" }}>
    <OffthreadVideo muted src={staticFile(`idlex/${name}.mp4`)} playbackRate={rate} style={{ width: 1920, height: 1080, transform: `scale(${zoom})`, transformOrigin: `50% ${originY}px` }} />
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 260, background: "linear-gradient(to bottom, rgba(10,10,10,0), #0A0A0A 62%)" }} />
  </AbsoluteFill>
);

/** 4. The same page on a drawn phone. */
const PHONE = { w: 400, x: 1240 }, PH = Math.round((PHONE.w * 844) / 390);
const Phone: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: GROUND }}>
      <Grid />
      <Big lines={["Open it on your phone.", "Every figure links out."]} x={110} y={400} size={76} from={4} />
      <div style={{ position: "absolute", left: PHONE.x, top: 540 - PH / 2 + (1 - io(f, 0, 18)) * 60, width: PHONE.w, height: PH, boxSizing: "content-box", margin: -14, border: "14px solid #141A15", borderRadius: 62, overflow: "hidden", background: "#0A0A0A", boxShadow: `0 0 0 2px ${DEEP}, 0 50px 90px rgba(0,0,0,.65)` }}>
        <OffthreadVideo muted src={staticFile("idlex/phone.mp4")} playbackRate={0.85} style={{ width: "100%", height: "100%" }} />
      </div>
    </AbsoluteFill>
  );
};

/** 6. The end card: the coin and the Idlex mark, the name, the link and the contract. */
const End: React.FC = () => {
  const f = useCurrentFrame(), show = (k: number) => io(f, 8 + k * 6, 22 + k * 6);
  return (
    <AbsoluteFill style={{ background: GROUND }}>
      <Grid opacity={io(f, 0, 20)} />
      <Coin x={1290} y={500} size={200} turn={[0.12 + Math.sin(f / 24) * 0.05, -0.45 + f * 0.007]} />
      <div style={{ position: "absolute", left: 1555, top: 500 - 22, fontFamily: SANS, fontWeight: 700, fontSize: 60, color: "rgba(244,247,242,.6)", opacity: show(0) }}>×</div>
      <Img src={staticFile("idlex-mark.svg")} style={{ position: "absolute", left: 1640, top: 500 - 110, width: 220, height: 220, opacity: show(0), transform: `rotate(${(1 - show(0)) * -40 + f * 0.25}deg)` }} />
      <div style={{ position: "absolute", left: 120, top: 330, fontFamily: SANS, fontWeight: 700, fontSize: 118, letterSpacing: "-0.05em", lineHeight: 1, color: WHITE, opacity: show(0), transform: `translateY(${(1 - show(0)) * 30}px)` }}>
        Lumeo <span style={{ backgroundImage: LIME_TEXT, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>× Idlex</span>
      </div>
      <div style={{ position: "absolute", left: 120, top: 500, opacity: show(1), transform: `translateY(${(1 - show(1)) * 24}px)`, background: LIME, color: GROUND, fontFamily: SANS, fontWeight: 700, fontSize: 46, letterSpacing: "-0.02em", padding: "18px 38px 22px", borderRadius: 14 }}>lumeo.technology/idlex</div>
      <div style={{ position: "absolute", left: 120, top: 640, opacity: show(2), transform: `translateY(${(1 - show(2)) * 24}px)`, background: "#0E1510", color: WHITE, fontFamily: MONO, fontWeight: 500, fontSize: 25, padding: "14px 26px", borderRadius: 12, boxShadow: `0 0 0 1px rgba(182,230,74,.45)` }}>CA {CA}</div>
    </AbsoluteFill>
  );
};

/** Shots in order: [start frame, what]. Each cut lands on a beat and is drawn in over WIPE frames. */
export const CUTS = [0, 105, 435, 570, 660];
const SHOTS: React.ReactNode[] = [
  <Opening key="o" />,
  <Take key="h" name="hero" />,
  <Take key="p" name="proof" rate={0.95} zoom={1.45} originY={0} />,
  <Phone key="ph" />,
  <End key="e" />,
];

export const IdlexFilm: React.FC = () => (
  <AbsoluteFill style={{ background: GROUND, overflow: "hidden" }}>
    {SHOTS.map((shot, i) => (
      <Sequence key={i} from={CUTS[i]} durationInFrames={(CUTS[i + 1] ?? IDLEX_FRAMES) - CUTS[i] + (i < SHOTS.length - 1 ? WIPE + 1 : 0)}><Render first={i === 0}>{shot}</Render></Sequence>
    ))}
    <Sequence from={122} durationInFrames={120}><Say from={0} to={120} low>{"A collab: Lumeo's pictures are drawn\non Idlex's GPU nodes."}</Say></Sequence>
    <Sequence from={262} durationInFrames={165}><Say from={0} to={165} low>{"Job, GPU node, receipt,\nthen sealed onchain."}</Say></Sequence>
    <Sequence from={452} durationInFrames={112}><Say from={0} to={112} low>{"Every figure opens its source:\nLumeo, the Idlex API, the chain."}</Say></Sequence>
    <Audio src={staticFile("audio/lumeo-idlex.wav")} />
  </AbsoluteFill>
);
