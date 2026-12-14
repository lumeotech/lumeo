import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { C, io } from "./Ad";
import { CAMERA } from "./AlarmPicture";
import { ALL, INK, Type } from "./HolderFilm";
import { pop } from "./IdlexCollab";
import { Shade, Shader } from "./LinkKitFilm";
import { Coin3D, Env, R } from "./Logo3D";
import { LIGHT } from "./StyleStudy";

/**
 * One opening per video, each with its own ground and layout: the coin and a two-line headline that say the problem. The
 * first frame is the thumbnail on X, so it is complete at once; what goes wrong then happens from frame 22 on.
 */
const INKS = ["#0B0A0A", "#FF6B35", "#F4F1EA", "#D83791"], TURN_AT = 22;
export type Opening = React.FC<{ f: number }>;

/** The coin with its middle at x, y and `size` pixels from middle to edge. It turns over once and can lose its color. */
export const Coin: React.FC<{ f: number; x: number; y: number; size: number; lean?: number; loses?: boolean; turns?: boolean; glow?: string }> = ({ f, x, y, size, lean = -0.5, loses = true, turns = true, glow = "rgba(0,0,0,.55)" }) => (
  <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0, filter: `drop-shadow(0 50px 44px ${glow})` }}>
    <Env /><ambientLight intensity={0.35} /><directionalLight position={[-5, 7, 9]} intensity={1.6} color="#FFFFFF" />
    <group position={[x - 960, 540 - y, 0]} scale={size / R} rotation={[0.12, lean + f / 170 + (turns ? pop(f, TURN_AT, 15) * Math.PI * 2 : 0), 0]}><Coin3D gray={loses ? io(f, TURN_AT + 2, TURN_AT + 16) : 0} /></group>
  </ThreeCanvas>
);
export const At: React.FC<{ x: number; y: number; children: React.ReactNode }> = ({ x, y, children }) => <div style={{ position: "absolute", left: x, top: y }}>{children}</div>;
const rnd = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

/** 1. A wall of daily work on black, every square in color, until it goes dark from left to right. */
const COLS = 30, ROWS = 7, CELL = 52, GAP = 13;
export const OpenPush: Opening = ({ f }) => (
  <AbsoluteFill style={{ background: "#0B0A0A", overflow: "hidden" }}>
    <div style={{ position: "absolute", left: -20 - f * 0.5, top: 596 }}>
      {Array.from({ length: COLS * ROWS }, (_, i) => {
        const c = Math.floor(i / ROWS), r = i % ROWS, level = rnd(i + 5), off = io(f, TURN_AT + c * 0.5, TURN_AT + 8 + c * 0.5);
        const color = [C.amber, "#FF8A45", C.ember, "#EE4B62", C.rose, "#AE3CBE", C.violet][Math.min(6, Math.floor((c / COLS) * 7))];
        return (
          <div key={i} style={{ position: "absolute", left: c * (CELL + GAP), top: r * (CELL + GAP), width: CELL, height: CELL, borderRadius: 11, background: "#1D1A19" }}>
            <div style={{ position: "absolute", inset: 0, borderRadius: 11, background: color, opacity: (level < 0.16 ? 0 : 0.35 + 0.65 * level) * (1 - off * 0.94) }} />
          </div>
        );
      })}
    </div>
    <Coin f={f} x={1540} y={400} size={315} lean={-0.35} />
    <At x={96} y={130}><Type size={160} color={C.cream}>You ship daily.</Type><Type size={160} sun={ALL}>Nobody sees it.</Type></At>
  </AbsoluteFill>
);

/** 2. The scene fills the picture and flows, then it stops and loses its color: a still like any other. */
export const OpenMoving: Opening = ({ f }) => {
  const still = io(f, TURN_AT, TURN_AT + 14);
  return (
    <AbsoluteFill style={{ background: "#0B0A0A", overflow: "hidden" }}>
      <div style={{ position: "absolute", inset: 0, filter: `grayscale(${still}) brightness(${1 - still * 0.3})` }}><Shader src="shader:silk:22" colors={INKS} at={Math.min(f, TURN_AT + 4) / 60} style={{ inset: 0, width: 1920, height: 1080 }} /></div>
      <Shade />
      <Coin f={f} x={1330} y={400} size={350} lean={-0.5} />
      <At x={96} y={640}><Type size={172} color={C.cream}>They scroll</Type><Type size={172} sun={ALL}>past stills.</Type></At>
    </AbsoluteFill>
  );
};

/** 3. The logo is covered: the headline is the label stuck over the coin. */
export const OpenSignature: Opening = ({ f }) => (
  <AbsoluteFill style={{ background: "#0B0A0A", overflow: "hidden" }}>
    <Shader src="shader:glass:49" colors={INKS} at={f / 240} style={{ inset: 0, width: 1920, height: 1080 }} />
    <Coin f={f} x={960} y={540} size={505} lean={-0.14} loses={false} turns={false} glow="rgba(0,0,0,.7)" />
    <div style={{ position: "absolute", left: 960, top: 540, width: 1380, marginLeft: -690, marginTop: -205, transform: `rotate(${-6 + f / 60}deg) scale(${1 + 0.05 * Math.sin(Math.PI * io(f, TURN_AT, TURN_AT + 12))})`, background: C.cream, borderRadius: 26, padding: "32px 0 40px", display: "flex", flexDirection: "column", alignItems: "center", boxShadow: "0 50px 80px -20px rgba(0,0,0,.75)" }}>
      <Type size={150}>Cover the logo.</Type><Type size={150} color="#C2300F">Whose post is it?</Type>
    </div>
  </AbsoluteFill>
);

/** 4. A screenshot lying flat on a loud orange ground. */
export const OpenShot: Opening = ({ f }) => (
  <AbsoluteFill style={{ background: C.ember, overflow: "hidden" }}>
    <div style={{ position: "absolute", left: 1010, top: 130 - f * 0.5, width: 1180, height: 1100, overflow: "hidden", borderRadius: 10, boxShadow: "0 0 0 3px rgba(20,18,17,.9)", filter: `grayscale(${io(f, TURN_AT, TURN_AT + 14)})` }}>
      <Img src={staticFile("scene-films/app-home.png")} style={{ height: "100%", width: "auto", display: "block" }} />
    </div>
    <Coin f={f} x={330} y={862} size={188} lean={-0.45} glow="rgba(90,20,0,.6)" />
    <At x={90} y={80}><Type size={164} color={INK}>Great app.</Type><Type size={164} color="#FFFFFF">Flat</Type><Type size={164} color="#FFFFFF">screenshot.</Type></At>
  </AbsoluteFill>
);

/** 5. A bold brand on violet, and its website: a browser window with bare, unstyled text. */
export const OpenWebsite: Opening = ({ f }) => {
  const serif: React.CSSProperties = { fontFamily: "'Times New Roman', Times, serif", color: "#000000" };
  return (
    <AbsoluteFill style={{ background: C.violet, overflow: "hidden" }}>
      <At x={96} y={64}><Type size={190} color={C.cream}>Bold posts.</Type></At>
      <div style={{ position: "absolute", left: 96, top: 350, width: 1420, height: 900, background: "#FFFFFF", borderRadius: 26, overflow: "hidden", boxShadow: "0 60px 90px -30px rgba(20,0,60,.7)", transform: `translateY(${-f * 0.5}px)` }}>
        <div style={{ height: 70, background: "#E4E0E8", display: "flex", alignItems: "center", gap: 14, paddingLeft: 30 }}>
          {[0, 1, 2].map((k) => <span key={k} style={{ width: 22, height: 22, borderRadius: 99, background: "rgba(20,18,17,.22)" }} />)}
          <span style={{ marginLeft: 18, fontFamily: LIGHT, fontWeight: 500, fontSize: 28, color: "#5B5560", background: "#FFFFFF", borderRadius: 99, padding: "6px 30px" }}>yoursite.com</span>
        </div>
        <div style={{ ...serif, fontWeight: 700, fontSize: 196, lineHeight: 1.05, letterSpacing: "-0.02em", padding: "64px 0 0 54px", whiteSpace: "nowrap" }}>Plain website.</div>
        <div style={{ ...serif, fontSize: 50, padding: "34px 0 0 60px" }}>Welcome to our website. <span style={{ color: "#0000EE", textDecoration: "underline" }}>Click here</span></div>
      </div>
      <Coin f={f} x={1570} y={330} size={290} lean={-0.4} glow="rgba(20,0,60,.65)" />
    </AbsoluteFill>
  );
};
