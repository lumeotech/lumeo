import React from "react";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill } from "remotion";
import { C } from "./Ad";
import { Mat } from "./BrandAd";
import { Coin3D, Env, R } from "./Logo3D";

/** The Telegram bot's profile picture. Telegram cuts it to a circle and mostly shows it at 40 px, so the coin nearly fills that circle. */
export const BotPicture: React.FC = () => (
  <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
    <div style={{ position: "absolute", width: 1920, height: 1080, left: -448, top: -28 }}><Mat i={0} t={1} words={false} /></div>
    <ThreeCanvas width={1024} height={1024} camera={{ fov: (2 * Math.atan(512 / 2600) * 180) / Math.PI, position: [0, 0, 2600], near: 10, far: 14000 }} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0, filter: "drop-shadow(0 26px 26px rgba(0,0,0,.6))" }}>
      <Env />
      <ambientLight intensity={0.25} />
      <directionalLight position={[-5, 7, 9]} intensity={1.5} color="#FFFFFF" />
      <group scale={418 / R} rotation={[0.1, -0.24, 0]}><Coin3D /></group>
    </ThreeCanvas>
  </AbsoluteFill>
);
