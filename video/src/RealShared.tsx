import React from "react";
import { ThreeCanvas } from "@remotion/three";
import { C, DISPLAY, io } from "./Ad";
import { Coin3D, Env, R } from "./Logo3D";

/** Bits the three "real product" films (Snap, Print, Link) share: the glossy coin, the sunset line and the big headline. */
// the coin camera of AlarmPicture.tsx, as PostTemplatesFilm keeps it
const CAMERA = { fov: (2 * Math.atan(540 / 2600) * 180) / Math.PI, position: [0, 0, 2600] as [number, number, number], near: 10, far: 14000 };
export const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
export const lin = (f: number, a: number, b: number) => Math.min(1, Math.max(0, (f - a) / (b - a)));

export const Coin: React.FC<{ x: number; y: number; size: number; turn: [number, number]; warm?: string }> = ({ x, y, size, turn, warm = "#FFF2E0" }) => (
  <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0 }}>
    <Env /><ambientLight intensity={0.55} /><directionalLight position={[-900, 1400, 1500]} intensity={1.9} color={warm} /><directionalLight position={[1400, -500, 900]} intensity={0.6} color="#FFD7B0" />
    <group position={[x - 960, 540 - y, 0]} scale={size / R} rotation={[turn[0], turn[1], 0]}><Coin3D /></group>
  </ThreeCanvas>
);

export const Sun: React.FC<{ children: React.ReactNode; shadow?: string }> = ({ children, shadow = "drop-shadow(0 6px 18px rgba(0,0,0,.45))" }) => (
  <span style={{ backgroundImage: SUNSET, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", filter: shadow }}>{children}</span>
);

/** A two-line headline whose lines rise out of a mask; the second line in the sunset. */
/** On a light ground pass sun="none": the sunset line's dark drop shadow reads as a grey band there. */
export const Lines: React.FC<{ f: number; lines: [string, string]; size: number; from?: number; color: string; shadow?: string; sun?: string; out?: number }> = ({ f, lines, size, from = 0, color, shadow = "0 10px 34px rgba(0,0,0,.5)", sun, out }) => {
  const gone = out === undefined ? 0 : io(f, out, out + 9);
  return (
    <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.02, letterSpacing: "-0.045em", color, textShadow: shadow, opacity: 1 - gone }}>
      {lines.map((l, k) => (
        <div key={k} style={{ overflow: "hidden", paddingBottom: size * 0.08 }}>
          <div style={{ transform: `translateY(${(1 - io(f, from + k * 6, from + k * 6 + 18) - gone) * 110}%)` }}>{k ? <Sun shadow={sun}>{l}</Sun> : l}</div>
        </div>
      ))}
    </div>
  );
};
