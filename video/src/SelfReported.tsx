import React from "react";
import { AbsoluteFill, Audio, Img, interpolateColors, Sequence, staticFile, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { C, io } from "./Ad";
import { Words } from "./CastFilm";
import { CAMERA } from "./AlarmPicture";
import { Mat } from "./BrandAd";
import { ALL, INK, Type } from "./HolderFilm";
import { PixelWipe, SUNSET_STOPS } from "./HubFilm";
import { pop, up } from "./IdlexCollab";
import { Coin3D, Env, R } from "./Logo3D";
import { LIGHT } from "./StyleStudy";
import { Card } from "./TechPictures";

/**
 * Where a number comes from: a typed one carries the Self-reported badge, one read from the chain carries a QR, and the
 * badge stays in every language. The cards are the live Studio's own, from scripts/record-self-reported.mjs.
 */
type View = [x: number, y: number, w: number];
/** In thirtieths of a second. */
const ASK = 62, TYPED = 124, BADGE = TYPED + 20, CHAIN = TYPED + 76, QR = CHAIN + 22, LANGS = CHAIN + 84, END = LANGS + 84;
export const SELF_REPORTED_FRAMES = (END + 84) * 2;
const LANG = ["es", "ko", "ar", "ja", "hi", "de"];

/** The problem, told by Lumeo's coin: big numbers fly in, and at ASK nobody can say where they came from. */
const CLAIMS = ["10,000 holders", "$2M volume", "300 partners"], PILLS = ["#FF6B35", "#FFB627", "#E0338F"];
const Problem: React.FC<{ f: number }> = ({ f }) => {
  const turn = pop(f, ASK - 4, 14), ask = io(f, ASK, ASK + 10);
  return (
    <AbsoluteFill style={{ background: C.ink }}>
      <div style={{ position: "absolute", inset: 0, transform: "scaleX(-1)" }}><Mat i={0} t={4 + f / 30} calm={1190} /></div>
      <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0, filter: "drop-shadow(0 46px 44px rgba(0,0,0,.6))" }}>
        <Env /><ambientLight intensity={0.25} /><directionalLight position={[-5, 7, 9]} intensity={1.5} color="#FFFFFF" />
        <group position={[400 - 960, 0, 0]} scale={330 / R} rotation={[0.12, -0.62 + f / 200 + turn * Math.PI * 2, 0]}><Coin3D /></group>
      </ThreeCanvas>
      <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0, filter: "drop-shadow(0 26px 28px rgba(0,0,0,.55))" }}>
        <ambientLight intensity={2.9} /><directionalLight position={[-3, 16, 3]} intensity={1.5} color="#FFFFFF" />
        {CLAIMS.map((c, i) => {
          const x = 824 + 500 + (1 - pop(f, 8 + i * 8, 15)) * 1200, color = interpolateColors(ask, [0, 1], [PILLS[i], "#3B332F"]);
          return <mesh key={c} position={[x - 960, 540 - 579 - i * 148, 0]} rotation={[0, 0, Math.PI / 2]}><capsuleGeometry args={[59, 882, 24, 64]} /><meshPhysicalMaterial color={color} metalness={0.1} roughness={0.25} clearcoat={1} clearcoatRoughness={0.12} emissive={color} emissiveIntensity={0.12} /></mesh>;
        })}
      </ThreeCanvas>
      {[["Anyone can post", "a big number."], ["How do you know", "it's real?"]].map(([a, b], i) => (f >= ASK) === !!i && (
        <div key={a} style={{ position: "absolute", left: 812, top: 120 }}>
          <div style={up(f, i ? ASK : -40, 50)}><Type size={132} color={C.cream}>{a}</Type></div>
          <div style={up(f, i ? ASK + 6 : -34, 50)}><Type size={132} sun={ALL}>{b}</Type></div>
        </div>
      ))}
      {CLAIMS.map((c, i) => {
        const x = 824 + (1 - pop(f, 8 + i * 8, 15)) * 1200;
        return (
          <div key={c} style={{ position: "absolute", left: x, top: 520 + i * 148, width: 1000, height: 113, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 50px", boxSizing: "border-box", fontFamily: LIGHT, fontWeight: 600, fontSize: 60, letterSpacing: "-0.03em", whiteSpace: "nowrap", color: ask > 0.5 ? C.cream : INK }}>
            <span>{c}</span><span style={{ opacity: ask, fontSize: 72 }}>?</span>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

/** A card under a camera that moves from view to view; views are in a card 950 wide. */
const Shot: React.FC<{ f: number; src: string; views: [at: number, v: View][] }> = ({ f, src, views }) => {
  let v = views[0][1];
  for (const [at, to] of views.slice(1)) { const t = io(f, at, at + 26); v = v.map((a, i) => a + (to[i] - a) * t) as View; }
  const s = (1920 / v[2]) * (1 + f * 0.00025);
  return <Img src={staticFile(src)} style={{ position: "absolute", left: 0, top: 0, width: 950, transformOrigin: "0 0", transform: `scale(${s}) translate(${-v[0]}px, ${-v[1]}px)` }} />;
};

export const SelfReported: React.FC = () => {
  const f = useCurrentFrame() / 2, back = io(f, LANGS, LANGS + 34);
  return (
    <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
      {f < TYPED && <Problem f={f} />}
      {f >= TYPED && f < CHAIN && <Shot f={f - TYPED} src="self-reported/typed.jpg" views={[[0, [10, 5, 930]], [BADGE - TYPED, [62, 290, 420]]]} />}
      {f >= BADGE && f < CHAIN && <Words f={f} at={BADGE + 16} a="You typed it," b="the card says so." size={124} top />}
      {f >= CHAIN && f < LANGS && <>
        <Shot f={f - CHAIN} src="self-reported/chain.jpg" views={[[0, [10, 5, 930]], [QR - CHAIN, [470, 262, 420]]]} />
        <Words f={f} at={QR + 14} a="Read onchain?" b="Scan it yourself." size={124} />
      </>}
      {f >= LANGS && f < END && <>
        <div style={{ position: "absolute", left: 0, top: 0, width: 1920, height: 610, display: "flex", transformOrigin: "50% 12%", transform: `scale(${2.1 - 1.1 * back + (f - LANGS) * 0.0003})` }}>
          {LANG.map((l) => <Img key={l} src={staticFile(`self-reported/${l}.jpg`)} style={{ width: 320, height: 610, objectFit: "cover" }} />)}
        </div>
        <Words f={f} at={LANGS + 12} a="14 languages," b="the number stays." size={136} />
      </>}
      {f >= END && <Card f={f - END} world={0} />}
      <PixelWipe f={f} at={TYPED} stops={SUNSET_STOPS} from="c" />
      <PixelWipe f={f} at={CHAIN} stops={SUNSET_STOPS} from="l" />
      <PixelWipe f={f} at={LANGS} stops={SUNSET_STOPS} from="br" />
      <PixelWipe f={f} at={END} stops={SUNSET_STOPS} from="c" />
      <Audio src={staticFile("audio/lumeo-alarm-demo.wav")} trimBefore={38 * 60 - SELF_REPORTED_FRAMES} volume={(t) => 0.85 * Math.min(1, t / 20)} />
      {([["click", 12, 0.4], ["click", 20, 0.4], ["click", 28, 0.4], ["flip", ASK - 2, 0.35], ["deny", ASK + 4, 0.3], ["whoosh", TYPED - 14, 0.3], ["lock", BADGE + 20, 0.45], ["whoosh", CHAIN - 14, 0.3], ["scan", QR + 16, 0.35], ["whoosh", LANGS - 14, 0.3], ["whoosh", END - 14, 0.3]] as const).map(([s, at, volume]) => (
        <Sequence key={at} from={at * 2} layout="none"><Audio src={staticFile(`v2/sfx/${s}.wav`)} volume={volume} /></Sequence>
      ))}
    </AbsoluteFill>
  );
};
