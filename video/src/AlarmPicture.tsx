import React from "react";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill } from "remotion";
import { C, DISPLAY, MONO } from "./Ad";
import { Mat } from "./BrandAd";
import { ALL, INK, Type } from "./HolderFilm";
import { Coin3D, Env, R } from "./Logo3D";

/**
 * The picture for Brand alarm: the coin, and behind it a line of coins of the same shape without its colors. The one
 * ray that left the mark is the alarm. No figure in it, so it does not age; the count is in brand/x/brand-alarm/post.md.
 */

export const CAMERA = { fov: (2 * Math.atan(540 / 2600) * 180) / Math.PI, position: [0, 0, 2600] as [number, number, number], near: 10, far: 14000 };
export type Spot = { x: number; y: number; z: number; r: number };
export const FIRST: Spot = { x: 424, y: 622, z: 0, r: 378 };
/** The copies stand in a line above the words, each smaller because it is further back; given as seen on the picture. */
export const COPIES: Spot[] = [[842, 268, 212], [1112, 232, 178], [1340, 204, 150], [1532, 182, 127], [1694, 165, 108]].map(([x, y, r]) => { const k = r / FIRST.r; return { x: 960 + (x - 960) / k, y: 540 + (y - 540) / k, z: -2600 * (1 / k - 1), r: FIRST.r }; });

const Coins: React.FC<{ spots: Spot[]; filter: string }> = ({ spots, filter }) => (
  <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0, filter }}>
    <Env />
    <ambientLight intensity={0.25} />
    <directionalLight position={[-5, 7, 9]} intensity={1.5} color="#FFFFFF" />
    {spots.map(({ x, y, z, r }) => <group key={z} position={[x - 960, 540 - y, z]} scale={r / R} rotation={[0.12, -0.42, 0]}><Coin3D /></group>)}
  </ThreeCanvas>
);

const RAY = { x: 846, y: 922, w: 1002, h: 132 };

export const AlarmPicture: React.FC = () => (
  <AbsoluteFill style={{ background: C.ink }}>
    <div style={{ position: "absolute", inset: 0, transform: "scaleX(-1)" }}><Mat i={0} t={1} calm={1190} /></div>
    <Coins spots={COPIES} filter="grayscale(1) brightness(1.2) drop-shadow(0 24px 24px rgba(0,0,0,.6))" />
    <Coins spots={[FIRST]} filter="drop-shadow(0 46px 44px rgba(0,0,0,.6))" />
    <div style={{ position: "absolute", left: RAY.x - 8, top: 484 }}><Type size={152} color={C.cream}>Someone else</Type><Type size={152} sun={ALL}>has your name.</Type></div>
    <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0, filter: "drop-shadow(0 30px 34px rgba(0,0,0,.5))" }}>
      <ambientLight intensity={2.9} />
      <directionalLight position={[-3, 16, 3]} intensity={1.5} color="#FFFFFF" />
      <mesh position={[RAY.x + RAY.w / 2 - 960, 540 - RAY.y, 0]} rotation={[0, 0, Math.PI / 2]}><capsuleGeometry args={[RAY.h / 2, RAY.w - RAY.h, 24, 64]} /><meshPhysicalMaterial color={C.ember} metalness={0.1} roughness={0.25} clearcoat={1} clearcoatRoughness={0.12} emissive={C.ember} emissiveIntensity={0.12} /></mesh>
    </ThreeCanvas>
    <div style={{ position: "absolute", left: RAY.x, width: RAY.w, top: RAY.y - RAY.h / 2, height: RAY.h, boxSizing: "border-box", padding: "0 52px 4px 50px", display: "flex", alignItems: "center", justifyContent: "space-between", color: INK, whiteSpace: "nowrap" }}>
      <span style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 54, letterSpacing: "-0.02em" }}>Brand alarm</span>
      <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 33, letterSpacing: "-0.02em" }}>tells you in minutes</span>
    </div>
    <span style={{ position: "absolute", right: 80, bottom: 22, fontFamily: MONO, fontSize: 26, color: "rgba(246,241,234,.72)" }}>lumeo.technology</span>
  </AbsoluteFill>
);
