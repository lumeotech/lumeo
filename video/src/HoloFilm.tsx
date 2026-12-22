import React from "react";
import { loadFont } from "@remotion/google-fonts/Unbounded";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { MONO, io } from "./Ad";
import { CAMERA } from "./AlarmPicture";
import { CA } from "./Demo";
import { Coin3D, Env, R } from "./Logo3D";
import takes from "./holo-takes.json";

/**
 * The holo card film (/holo), 25 s at 30 frames a second and 120 beats a minute, so a beat is 15 frames. Its one idea is
 * foil: the second line of every big title is printed in hard-edged spectral bands, every cut is a band of the same foil
 * sweeping across the picture, and the end card is the coin on a card of its own. The card shots are the live page
 * (scripts/record-holo.mjs); the phone around the phone take is drawn and leans by the readings the page was given.
 */
const { fontFamily: WIDE } = loadFont("normal", { weights: ["500", "600"], subsets: ["latin"] });
export const HOLO_FRAMES = 750;
const INK = "#08080A", WHITE = "#FFFFFF", SILVER = "#E7E8EC", WIPE = 12;
/** The foil's bands, as hard stops: the same six hues the page's shader uses, lifted towards silver. */
const BANDS = ["#FF8DBE", "#FFD27A", "#9CF3B4", "#7FE6FF", "#A99BFF", "#F59BEA"];
const foil = (angle: number, size: number, shift: number) =>
  `repeating-linear-gradient(${angle}deg, ${BANDS.map((c, i) => `${c} ${shift + i * size}px ${shift + (i + 1) * size}px`).join(", ")})`;

/** A line printed in foil; the bands slide as the frame goes on. */
const Foil: React.FC<{ children: React.ReactNode; size?: number }> = ({ children, size = 34 }) => {
  const f = useCurrentFrame();
  return <span style={{ backgroundImage: foil(104, size, (f * 3.2) % (size * 6)), WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>{children}</span>;
};

/** The cut: a band of foil sweeps left to right and leaves the next shot behind it. */
const Wipe: React.FC<{ children: React.ReactNode; first?: boolean }> = ({ children, first }) => {
  const f = useCurrentFrame(), k = Math.min(1, Math.max(0, f / WIPE)), t = first ? 1 : k * k * (3 - 2 * k), x = -420 + (1920 + 840) * t, lean = 240, band = 150;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ clipPath: t >= 1 ? undefined : `polygon(0 0, ${x + lean}px 0, ${x - lean}px 1080px, 0 1080px)` }}>{children}</AbsoluteFill>
      {t > 0 && t < 1 && <div style={{ position: "absolute", inset: 0, clipPath: `polygon(${x + lean}px 0, ${x + lean + band}px 0, ${x - lean + band}px 1080px, ${x - lean}px 1080px)`, backgroundImage: foil(104, 22, f * 9) }} />}
    </AbsoluteFill>
  );
};

/** A note at the top left, on a silver chip with a foil edge. */
const Say: React.FC<{ from: number; to: number; low?: boolean; children: React.ReactNode }> = ({ from, to, low, children }) => {
  const f = useCurrentFrame(), a = io(f, from, from + 9), b = io(f, to - 7, to);
  if (f < from || f >= to) return null;
  return (
    <div style={{ position: "absolute", left: 64, ...(low ? { bottom: 26 } : { top: 56 }), opacity: a * (1 - b), transform: `translateX(${(1 - a) * -40}px)`, background: SILVER, color: INK, fontFamily: WIDE, fontWeight: 500, fontSize: 34, lineHeight: 1.25, letterSpacing: "-0.02em", padding: "20px 30px 22px", borderRadius: 18, whiteSpace: "pre", boxShadow: "0 18px 40px rgba(0,0,0,.45)", overflow: "hidden" }}>
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 7, backgroundImage: foil(90, 18, f * 4) }} />
      {children}
    </div>
  );
};

/** The coin, at film pixels x, y with radius `size`. */
const Coin: React.FC<{ x: number; y: number; size: number; turn: [number, number]; w?: number; h?: number }> = ({ x, y, size, turn, w = 1920, h = 1080 }) => (
  <ThreeCanvas width={w} height={h} camera={{ ...CAMERA, fov: (2 * Math.atan(h / 2 / 2600) * 180) / Math.PI }} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0 }}>
    <Env /><ambientLight intensity={0.35} /><directionalLight position={[-1300, 1100, 1500]} intensity={1.8} /><directionalLight position={[1400, -500, 900]} intensity={0.6} color="#B9C4FF" />
    <group position={[x - w / 2, h / 2 - y, 0]} scale={size / R} rotation={[turn[0], turn[1], 0]}><Coin3D /></group>
  </ThreeCanvas>
);

const Big: React.FC<{ lines: [string, string]; x: number; y: number; size: number; from?: number }> = ({ lines, x, y, size, from = 0 }) => {
  const f = useCurrentFrame(), show = (k: number) => io(f, from + k * 6, from + k * 6 + 14);
  return (
    <div style={{ position: "absolute", left: x, top: y, fontFamily: WIDE, fontWeight: 600, fontSize: size, lineHeight: 1.08, letterSpacing: "-0.04em", color: WHITE }}>
      {lines.map((l, k) => <div key={k} style={{ opacity: show(k), transform: `translateY(${(1 - show(k)) * 40}px)` }}>{k ? <Foil>{l}</Foil> : l}</div>)}
    </div>
  );
};

/** 1. The coin and the problem. */
const Opening: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: INK }}>
      <Coin x={1540} y={540} size={270} turn={[0.16 + Math.sin(f / 30) * 0.05, -0.55 + f * 0.012]} />
      <Big lines={["A flat poster gets", "half a second."]} x={110} y={390} size={96} from={6} />
    </AbsoluteFill>
  );
};

/** A take of the live page, `skip` frames in. */
const Take: React.FC<{ name: string; skip?: number; style?: React.CSSProperties }> = ({ name, skip = 0, style }) => <OffthreadVideo muted src={staticFile(`holo/${name}.mp4`)} trimBefore={skip} style={{ width: 1920, height: 1080, ...style }} />;

/** 4. The card on a drawn phone that leans by the readings the page was given. */
const PHONE = { w: 420, x: 1180 }, PH = Math.round((PHONE.w * 844) / 390), PHONE_SKIP = 10;
const Phone: React.FC = () => {
  const f = useCurrentFrame(), [beta, gamma] = takes.phone.tilt[Math.min(takes.phone.tilt.length - 1, f + PHONE_SKIP)];
  return (
    <AbsoluteFill style={{ background: INK, perspective: 1800 }}>
      <Big lines={["On a phone, you", "tilt the phone."]} x={110} y={390} size={84} from={4} />
      <div style={{ position: "absolute", left: PHONE.x, top: 540 - PH / 2, width: PHONE.w, height: PH, boxSizing: "content-box", margin: -14, border: "14px solid #17171B", borderRadius: 64, overflow: "hidden", background: INK, boxShadow: "0 0 0 2px #3A3A44, 0 50px 90px rgba(0,0,0,.6)", transform: `rotateY(${gamma * 0.9}deg) rotateX(${-(beta - 55) * 0.9}deg)` }}>
        <OffthreadVideo muted src={staticFile("holo/phone.mp4")} trimBefore={PHONE_SKIP} style={{ width: "100%", height: "100%" }} />
      </div>
    </AbsoluteFill>
  );
};

/** 6. The end card: the coin on a holo card of its own, the name, the link and the contract. */
const End: React.FC = () => {
  const f = useCurrentFrame(), lean = io(f, 0, 30), show = (k: number) => io(f, 8 + k * 6, 22 + k * 6), rx = Math.sin(f / 22) * 7 * lean, ry = -14 + Math.sin(f / 17) * 12 * lean;
  return (
    <AbsoluteFill style={{ background: INK, perspective: 2000 }}>
      <div style={{ position: "absolute", left: 1180, top: 150, width: 560, height: 780, borderRadius: 40, padding: 16, backgroundImage: foil(104 + ry * 2, 26, f * 5 + ry * 14), transform: `rotateY(${ry}deg) rotateX(${rx}deg)`, boxShadow: "0 60px 110px rgba(0,0,0,.7)" }}>
        <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: 26, background: "linear-gradient(160deg, #1A1A20, #0C0C10)", overflow: "hidden" }}>
          <Coin x={264} y={330} size={190} turn={[rx * 0.02, ry * 0.035 + f * 0.01]} w={528} h={748} />
          <div style={{ position: "absolute", left: 40, bottom: 44, fontFamily: WIDE, fontWeight: 600, fontSize: 44, letterSpacing: "-0.03em", color: WHITE }}><Foil size={22}>Lumeo</Foil></div>
        </div>
      </div>
      <div style={{ position: "absolute", left: 120, top: 330, fontFamily: WIDE, fontWeight: 600, fontSize: 120, letterSpacing: "-0.045em", lineHeight: 1, color: WHITE, opacity: show(0), transform: `translateY(${(1 - show(0)) * 30}px)` }}>Holo card</div>
      <div style={{ position: "absolute", left: 120, top: 510, opacity: show(1), transform: `translateY(${(1 - show(1)) * 24}px)`, background: SILVER, color: INK, fontFamily: WIDE, fontWeight: 600, fontSize: 46, letterSpacing: "-0.02em", padding: "20px 38px 24px", borderRadius: 60 }}>lumeo.technology/holo</div>
      <div style={{ position: "absolute", left: 120, top: 650, opacity: show(2), transform: `translateY(${(1 - show(2)) * 24}px)`, padding: 3, borderRadius: 40, backgroundImage: foil(90, 30, f * 3) }}>
        <div style={{ background: "#16161B", color: SILVER, fontFamily: MONO, fontWeight: 500, fontSize: 25, padding: "13px 26px", borderRadius: 37 }}>CA {CA}</div>
      </div>
    </AbsoluteFill>
  );
};

/** Shots in order: [start frame, what]. Each cut lands on a beat and sweeps in over WIPE frames. */
const SHOTS: [number, React.ReactNode][] = [
  [0, <Opening key="o" />],
  [105, <Take key="w" name="wide" skip={4} />],
  [285, <Take key="m" name="maker" />],
  [450, <Phone key="p" />],
  [570, <Take key="s" name="signal" skip={6} />],
  [600, <Take key="n" name="midnight" skip={6} />],
  [630, <Take key="f" name="forest" skip={6} />],
  [660, <End key="e" />],
];

export const HoloFilm: React.FC = () => (
  <AbsoluteFill style={{ background: INK, overflow: "hidden" }}>
    {SHOTS.map(([at, shot], i) => (
      <Sequence key={i} from={at} durationInFrames={(SHOTS[i + 1]?.[0] ?? HOLO_FRAMES) - at + (i < SHOTS.length - 1 ? WIPE : 0)}><Wipe first={i === 0}>{shot}</Wipe></Sequence>
    ))}
    <Sequence from={120} durationInFrames={165}><Say from={0} to={165}>{"The foil changes color\nwith the angle you see it from."}</Say></Sequence>
    <Sequence from={300} durationInFrames={150}><Say from={0} to={150} low>Your logo, your font, your headline.</Say></Sequence>
    <Sequence from={580} durationInFrames={80}><Say from={0} to={80} low>Every kit casts its own card.</Say></Sequence>
    <Audio src={staticFile("audio/lumeo-holo.wav")} />
  </AbsoluteFill>
);
