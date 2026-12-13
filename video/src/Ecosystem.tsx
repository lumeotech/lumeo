import React from "react";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill } from "remotion";
import { C, DISPLAY, MONO } from "./Ad";
import { Mat } from "./BrandAd";
import { ALL, INK, Type } from "./HolderFilm";
import { Coin3D, Env, R, sunsetAt } from "./Logo3D";

/** The ecosystem update as one picture: the rays of the mark leave the coin and become the list. Figures: brand/x/ecosystem/post.md. */
const DATE = "December 13, 2026";
const ROWS: [part: string, now: string][] = [
  ["Robinhood Chain Hub", "161 project pages"],
  ["GPU backgrounds", "first jobs verified"],
  ["AI assistants, by MCP", "4 tools live"],
  ["Brand check", "new"],
  ["Holder access", "7 days early"],
];
const COIN = { x: 392, y: 540, r: 372 }, H = 124, RIGHT = 1848, TOP = 372, STEP = 139;
/** Each ray starts just outside the rim, so the left ends follow the coin. */
const left = (y: number) => COIN.x + Math.sqrt((COIN.r + 92) ** 2 - (y - COIN.y) ** 2) - 18;

/** The coin reflects a room. The rays do not, and are lit from high up, so the shine runs above the words. */
const Scene: React.FC<{ room?: boolean; light: [number, number, number]; ambient: number; power: number; children: React.ReactNode }> = ({ room, light, ambient, power, children }) => (
  <ThreeCanvas width={1920} height={1080} camera={{ fov: (2 * Math.atan(540 / 2600) * 180) / Math.PI, position: [0, 0, 2600], near: 10, far: 6000 }} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0, filter: "drop-shadow(0 30px 34px rgba(0,0,0,.5))" }}>
    {room && <Env />}
    <ambientLight intensity={ambient} />
    <directionalLight position={light} intensity={power} color="#FFFFFF" />
    {children}
  </ThreeCanvas>
);

export const Ecosystem: React.FC = () => (
  <AbsoluteFill style={{ background: C.ink }}>
    <div style={{ position: "absolute", inset: 0, transform: "scaleX(-1)" }}><Mat i={0} t={1} /></div>
    <Scene room light={[-5, 7, 9]} ambient={0.25} power={1.5}><group position={[COIN.x - 960, 540 - COIN.y, 0]} scale={COIN.r / R} rotation={[0.12, 0.3, 0]}><Coin3D /></group></Scene>
    <Scene light={[-3, 16, 3]} ambient={2.9} power={1.5}>
      {ROWS.map(([part], i) => {
        const y = TOP + i * STEP, x = left(y), w = RIGHT - x, c = sunsetAt(i / (ROWS.length - 1));
        return <mesh key={part} position={[x + w / 2 - 960, 540 - y, 0]} rotation={[0, 0, Math.PI / 2]}><capsuleGeometry args={[H / 2, w - H, 24, 64]} /><meshPhysicalMaterial color={c} metalness={0.1} roughness={0.25} clearcoat={1} clearcoatRoughness={0.12} emissive={c} emissiveIntensity={0.12} /></mesh>;
      })}
    </Scene>
    <div style={{ position: "absolute", left: 800, top: 92, display: "flex", gap: 6 }}><Type size={128} color={C.cream}>Ecosystem</Type><Type size={128} sun={ALL}>update</Type></div>
    {ROWS.map(([part, now], i) => {
      const y = TOP + i * STEP, x = left(y), color = i === ROWS.length - 1 ? C.cream : INK;
      return (
        <div key={part} style={{ position: "absolute", left: x, width: RIGHT - x, top: y - H / 2, height: H, boxSizing: "border-box", padding: "0 52px 4px 50px", display: "flex", alignItems: "center", justifyContent: "space-between", color, whiteSpace: "nowrap" }}>
          <span style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 54, letterSpacing: "-0.02em" }}>{part}</span>
          <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 33, letterSpacing: "-0.02em" }}>{now}</span>
        </div>
      );
    })}
    <div style={{ position: "absolute", right: 1920 - RIGHT + 8, top: 1014, fontFamily: MONO, fontSize: 26, color: "rgba(246,241,234,.72)" }}>{DATE}</div>
  </AbsoluteFill>
);
