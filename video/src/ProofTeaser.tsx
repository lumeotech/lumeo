import React, { useMemo } from "react";
import { AbsoluteFill, Easing, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { Backdrop, Burst, C, DISPLAY, MONO, TEXT, io } from "./Ad";
import { Floor } from "./Teaser";
import { EndCard } from "./LaunchKit";

/**
 * "In the works: proof links and an open playground", for X, 13 s at 30 fps, 16:9. A build-in-public teaser for the
 * tech update being built now (brief: update-13-plan.md). 3D in three.js (@remotion/three): lit rounded blocks, a
 * glowing ring, a prism, a chain of blocks that lights up. Type and cards stay HTML so they are sharp. Nothing is shown
 * as live: no app screen is drawn, the visuals are abstract, and the video says "in the works, not live yet".
 * No figures, no token, no contract address.
 *
 * WebGL needs the angle backend when rendering:
 *   npx remotion render src/index.ts ProofTeaser ../brand/video/lumeo-proof-teaser.mp4 --codec h264 --crf 18 --gl=angle
 */

export const PROOF_TEASER_FPS = 30;
export const PROOF_TEASER_FRAMES = 400;
const S = { open: [0, 72], play: [60, 150], proof: [196, 140], end: [322, 78] } as const;
const GRAD = "linear-gradient(90deg,#FFB02E,#FF6B35 40%,#E0338A 75%,#8B3FE0)";
const P3: React.CSSProperties = { transformStyle: "preserve-3d" };
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const W = 1920, H = 1080;

/* ---------- three.js building blocks ---------- */

export type Tone = "ember" | "magenta" | "glass" | "green" | "violet";
const TONE: Record<Tone, { color: string; emissive: string; e: number; metal: number; rough: number }> = {
  ember: { color: "#FF6B35", emissive: "#FF4A1C", e: 0.35, metal: 0.25, rough: 0.28 },
  magenta: { color: "#E0338A", emissive: "#B0145F", e: 0.3, metal: 0.25, rough: 0.3 },
  violet: { color: "#8B3FE0", emissive: "#5A1FB0", e: 0.3, metal: 0.25, rough: 0.3 },
  glass: { color: "#2A2220", emissive: "#140E0C", e: 0.2, metal: 0.55, rough: 0.22 },
  green: { color: "#3DDC97", emissive: "#1FB57A", e: 0.55, metal: 0.2, rough: 0.3 },
};

const useRounded = (size: number) => useMemo(() => new RoundedBoxGeometry(size, size, size, 4, size * 0.14), [size]);

export const Block: React.FC<{ size: number; pos: [number, number, number]; rot?: [number, number, number]; tone?: Tone; scale?: number; glow?: number }> = ({ size, pos, rot = [0, 0, 0], tone = "glass", scale = 1, glow = 0 }) => {
  const geo = useRounded(size);
  const t = TONE[tone];
  return (
    <mesh geometry={geo} position={pos} rotation={rot} scale={scale}>
      <meshPhysicalMaterial color={t.color} emissive={t.emissive} emissiveIntensity={t.e + glow} metalness={t.metal} roughness={t.rough} clearcoat={1} clearcoatRoughness={0.15} />
    </mesh>
  );
};

/** Warm key, magenta and violet rims: the brand sunset as light. */
const Lights: React.FC = () => (
  <>
    <ambientLight intensity={0.55} />
    <directionalLight position={[4, 6, 8]} intensity={1.6} color="#FFE2CC" />
    <pointLight position={[-7, 3, 5]} intensity={120} distance={40} color="#FF6B35" />
    <pointLight position={[7, -3, 4]} intensity={110} distance={40} color="#E0338A" />
    <pointLight position={[0, 5, -6]} intensity={90} distance={40} color="#8B3FE0" />
  </>
);

export const Stage: React.FC<{ children: React.ReactNode; z?: number; fov?: number }> = ({ children, z = 12, fov = 40 }) => (
  <ThreeCanvas width={W} height={H} camera={{ fov, position: [0, 0, z], near: 0.1, far: 100 }} gl={{ antialias: true, alpha: true }}>
    <Lights />
    {children}
  </ThreeCanvas>
);

/* ---------- HTML pieces ---------- */

/** Type with depth: stacked copies behind the face, darker as they go back. */
export const Extruded: React.FC<{ children: React.ReactNode; size: number; depth?: number; gradient?: boolean }> = ({ children, size, depth = 16, gradient }) => {
  const base: React.CSSProperties = { fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1, letterSpacing: "-0.045em", whiteSpace: "nowrap" };
  return (
    <div style={{ ...P3, position: "relative" }}>
      {Array.from({ length: depth }, (_, i) => depth - i).map((i) => (
        <div key={i} style={{ ...base, position: "absolute", inset: 0, transform: `translateZ(${-i * 2.2}px)`, color: `rgb(${70 + (depth - i) * 4},${22 + (depth - i) * 1.5},${20 + (depth - i) * 1.2})` }}>{children}</div>
      ))}
      <div style={{ ...base, position: "relative", ...(gradient ? { backgroundImage: GRAD, WebkitBackgroundClip: "text", color: "transparent" } : { color: C.cream }) }}>{children}</div>
    </div>
  );
};

/** An abstract on-brand visual (no words, no figures): a stand-in for "the visual", not a screen of the app. */
const VisualCard: React.FC<{ w: number; glow?: number }> = ({ w, glow = 0 }) => {
  const h = (w * 9) / 16;
  return (
    <div style={{ width: w, height: h, borderRadius: w * 0.04, overflow: "hidden", position: "relative", background: "radial-gradient(circle at 78% 30%, rgba(255,107,53,.75), rgba(224,51,138,.35) 35%, rgba(20,16,15,0) 62%), linear-gradient(135deg,#1C1513,#0E0B0A)", boxShadow: `0 0 0 1.5px rgba(255,190,150,.35), 0 30px 80px rgba(0,0,0,.6), 0 0 ${60 * glow}px rgba(255,107,53,${0.6 * glow})` }}>
      <div style={{ position: "absolute", left: w * 0.07, top: w * 0.07 }}><Burst size={w * 0.09} /></div>
      <div style={{ position: "absolute", left: w * 0.07, top: h * 0.5, width: w * 0.12, height: w * 0.012, borderRadius: 4, background: "#FF6B35" }} />
      <div style={{ position: "absolute", left: w * 0.07, top: h * 0.58, width: w * 0.56, height: w * 0.06, borderRadius: 8, background: "rgba(244,241,234,.92)" }} />
      <div style={{ position: "absolute", left: w * 0.07, top: h * 0.58 + w * 0.08, width: w * 0.4, height: w * 0.06, borderRadius: 8, background: "rgba(244,241,234,.92)" }} />
      <div style={{ position: "absolute", left: w * 0.07, top: h * 0.58 + w * 0.17, width: w * 0.46, height: w * 0.025, borderRadius: 6, background: "rgba(244,241,234,.45)" }} />
    </div>
  );
};

export const Kicker: React.FC<{ text?: string; tone?: "amber" | "green" }> = ({ text = "IN THE WORKS · NOT LIVE YET", tone = "amber" }) => (
  <div style={{ display: "inline-flex", alignItems: "center", gap: 12, padding: "11px 22px", borderRadius: 999, border: `1px solid ${tone === "green" ? "rgba(61,220,151,.55)" : "rgba(255,138,92,.5)"}`, background: "rgba(20,14,12,.7)", fontFamily: MONO, fontSize: 24, letterSpacing: "0.12em", color: tone === "green" ? "#3DDC97" : "#FF8A5C" }}>
    <span style={{ width: 10, height: 10, borderRadius: 5, background: tone === "green" ? "#3DDC97" : "#FFB02E", boxShadow: `0 0 12px ${tone === "green" ? "#3DDC97" : "#FFB02E"}` }} />{text}
  </div>
);

const Side: React.FC<{ step: string; title: string; body: string; frame: number }> = ({ step, title, body, frame }) => (
  <div style={{ position: "absolute", left: 130, top: 0, bottom: 0, width: 640, display: "flex", flexDirection: "column", justifyContent: "center", gap: 22 }}>
    <div style={{ fontFamily: MONO, fontSize: 24, letterSpacing: "0.14em", color: "#FF8A5C", opacity: io(frame, 4, 16) }}>{step}</div>
    <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 88, lineHeight: 0.98, letterSpacing: "-0.045em", color: C.cream, opacity: io(frame, 8, 22), transform: `translateX(${(1 - io(frame, 8, 26)) * -40}px)` }}>{title}</div>
    <div style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 34, lineHeight: 1.42, color: "#CFCAC2", opacity: io(frame, 20, 36) }}>{body}</div>
  </div>
);

/** The hook as flat type (no depth, no tilt), complete from frame 0 so the thumbnail reads on its own. */
export const FlatHook: React.FC<{ kicker: React.ReactNode; out: number; lines?: [string, string]; grad?: string }> = ({ kicker, out, lines = ["Graphics can lie.", "The chain"], grad = "can't." }) => {
  const type: React.CSSProperties = { fontFamily: DISPLAY, fontWeight: 800, fontSize: 168, lineHeight: 1, letterSpacing: "-0.05em", color: C.cream, textShadow: "0 18px 60px rgba(0,0,0,.55)" };
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 30, transform: `scale(${1 + 0.25 * out})` }}>
        {kicker}
        <div style={{ ...type, marginTop: 8 }}>{lines[0]}</div>
        <div style={type}>{lines[1]} <span style={{ backgroundImage: GRAD, WebkitBackgroundClip: "text", color: "transparent", textShadow: "none" }}>{grad}</span></div>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- scenes ---------- */

export const FIELD: [number, number, number, number, Tone][] = [
  [-6.6, 2.6, -1, 1.2, "ember"], [6.4, 2.9, -2.5, 1.4, "glass"], [-6.9, -2.7, -0.5, 1.0, "glass"],
  [6.8, -2.5, 0.5, 1.1, "magenta"], [-3.6, 3.9, -6, 0.9, "green"], [3.9, -4.1, -5, 0.8, "violet"],
  [0.6, 4.6, -9, 0.9, "ember"], [-1.8, -4.4, -7, 0.7, "glass"], [9.5, 0.4, -8, 1.3, "ember"],
  [-9.8, 0.2, -9, 1.2, "magenta"], [4.3, 4.2, -11, 1.0, "glass"], [-4.8, -0.6, -12, 0.9, "violet"],
];

/** Frame 0 is already the full hook over lit 3D blocks and a glowing ring, so the X thumbnail reads on its own. */
const Open: React.FC = () => {
  const frame = useCurrentFrame();
  const len = S.open[1];
  const out = io(frame, len - 16, len);
  const camZ = interpolate(frame, [0, len - 16, len], [12, 10.6, 5], { ...clamp, easing: Easing.in(Easing.quad) });
  const yaw = interpolate(frame, [0, len], [-12, 8]);
  return (
    <AbsoluteFill style={{ opacity: 1 - out }}>
      <AbsoluteFill>
        <Stage z={camZ}>
          <group rotation={[0, (yaw * Math.PI) / 180, 0]}>
            {FIELD.map(([x, y, z, s, tone], i) => (
              <Block key={i} size={s} tone={tone} pos={[x, y + Math.sin((frame + i * 17) / 24) * 0.25, z]} rot={[frame * (0.012 + i * 0.001) + i, frame * (0.016 - i * 0.0008) + i * 2, 0]} />
            ))}
          </group>
        </Stage>
      </AbsoluteFill>
      <FlatHook kicker={<Kicker />} out={out} />
    </AbsoluteFill>
  );
};

/** A transaction block glides into a glowing prism; an on-brand visual comes out the other side. */
const Play: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const len = S.play[1];
  const fade = io(frame, 0, 14) * (1 - io(frame, len - 14, len));
  const travel = interpolate(frame, [14, 60], [-0.6, 2.7], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const swallow = io(frame, 54, 64);
  const pulse = io(frame, 60, 68) * (1 - io(frame, 70, 96));
  const out = spring({ frame: frame - 66, fps, config: { damping: 15, stiffness: 90 } });
  return (
    <AbsoluteFill style={{ opacity: fade }}>
      <AbsoluteFill>
        <Stage>
          <group rotation={[0.18, -0.25 + frame * 0.0012, 0]}>
            <mesh position={[3.1, -1.55, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[9, 0.05]} />
              <meshBasicMaterial color="#FF6B35" transparent opacity={0.8} />
            </mesh>
            <Block size={1.0} tone="glass" pos={[travel, 0, 0]} rot={[0.3, frame * 0.04, 0.1]} scale={1 - swallow} />
            <mesh position={[3.4, 0, 0]} rotation={[frame * 0.012, frame * 0.02, 0]} scale={1.25 + 0.25 * pulse}>
              <icosahedronGeometry args={[1, 0]} />
              <meshPhysicalMaterial color="#FF6B35" emissive="#FF3D1A" emissiveIntensity={0.5 + 1.6 * pulse} metalness={0.2} roughness={0.25} clearcoat={1} flatShading />
            </mesh>
            <mesh position={[3.4, 0, 0]} rotation={[1.2, frame * 0.02, 0]} scale={1 + 0.5 * pulse}>
              <torusGeometry args={[1.9, 0.03, 16, 120]} />
              <meshBasicMaterial color="#FFB02E" transparent opacity={0.35 + 0.65 * pulse} />
            </mesh>
            {[[-0.4, 2.6, -4, 0.6, "magenta"], [6.6, -2.6, -3, 0.7, "violet"], [7.4, 2.4, -6, 0.9, "glass"], [0.8, -3.2, -6, 0.6, "green"]].map(([x, y, z, s, tone], i) => (
              <Block key={i} size={s as number} tone={tone as Tone} pos={[x as number, (y as number) + Math.sin((frame + i * 23) / 20) * 0.2, z as number]} rot={[frame * 0.015 + i, frame * 0.02 + i, 0]} />
            ))}
          </group>
        </Stage>
      </AbsoluteFill>
      <Side frame={frame} step="01 · AN OPEN PLAYGROUND" title="Paste any transaction." body="Get the on-brand visual. No account, no wallet, no access code." />
      <AbsoluteFill style={{ perspective: 1600 }}>
        <div style={{ position: "absolute", left: 1450, top: 470, transform: `translate(-50%,-50%) translate3d(${110 * out}px, ${-70 * out}px, ${40 * out}px) rotateY(${(1 - out) * 70 - 16}deg) rotateX(6deg) scale(${0.3 + 0.7 * out})`, opacity: out }}>
          <VisualCard w={420} glow={out} />
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** A chain of blocks runs back into depth and lights up green link by link; the visual carries its proof link. */
const CHAIN = Array.from({ length: 8 }, (_, i) => [1.2 + i * 0.95, -2.9 + i * 0.5, 1.2 - i * 1.9] as [number, number, number]);
const Link: React.FC<{ a: [number, number, number]; b: [number, number, number]; lit: number }> = ({ a, b, lit }) => {
  const { pos, quat, len } = useMemo(() => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
    const dir = vb.clone().sub(va);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    return { pos: va.add(vb).multiplyScalar(0.5), quat: q, len: dir.length() };
  }, [a, b]);
  return (
    <mesh position={pos} quaternion={quat}>
      <cylinderGeometry args={[0.05, 0.05, len, 12]} />
      <meshBasicMaterial color={lit > 0.5 ? "#3DDC97" : "#6B4A3E"} />
    </mesh>
  );
};

const Proof: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const len = S.proof[1];
  const fade = io(frame, 0, 14) * (1 - io(frame, len - 14, len));
  const card = spring({ frame: frame - 10, fps, config: { damping: 16, stiffness: 80 } });
  const link = spring({ frame: frame - 40, fps, config: { damping: 14, stiffness: 110 } });
  const check = io(frame, 62, 92);
  const lit = (i: number) => io(frame, 46 + (CHAIN.length - 1 - i) * 5, 52 + (CHAIN.length - 1 - i) * 5);
  return (
    <AbsoluteFill style={{ opacity: fade }}>
      <AbsoluteFill>
        <Stage>
          <group rotation={[0.08, -0.32 + frame * 0.0014, 0]}>
            {CHAIN.map((p, i) => (
              <React.Fragment key={i}>
                <Block size={0.9} tone={lit(i) > 0.5 ? "green" : "glass"} glow={lit(i) * 0.6} pos={p} rot={[frame * 0.01 + i * 0.4, frame * 0.014 + i * 0.7, 0]} />
                {i < CHAIN.length - 1 ? <Link a={p} b={CHAIN[i + 1]} lit={lit(i)} /> : null}
              </React.Fragment>
            ))}
          </group>
        </Stage>
      </AbsoluteFill>
      <Side frame={frame} step="02 · PROOF LINKS" title="Every visual gets a link." body="Open it, and the figure is checked against Robinhood Chain, live." />
      <AbsoluteFill style={{ perspective: 1500 }}>
        <div style={{ position: "absolute", left: 1330, top: 430, transform: `translate(-50%,-50%) translate3d(0px, ${(1 - card) * 120}px, ${60 * card}px) rotateY(-10deg) rotateX(${4 + (1 - card) * -40}deg)`, opacity: card }}>
          <div style={{ position: "relative" }}>
            <VisualCard w={600} glow={0.4 + 0.6 * check} />
            <svg width="130" height="130" viewBox="0 0 100 100" style={{ position: "absolute", right: -46, top: -46, transform: `scale(${0.5 + 0.5 * io(frame, 60, 72)})`, opacity: io(frame, 60, 66) }}>
              <circle cx="50" cy="50" r="44" fill="#0E2B21" stroke="#3DDC97" strokeWidth="6" strokeDasharray="277" strokeDashoffset={277 * (1 - check)} transform="rotate(-90 50 50)" />
              <path d="M30 52 L44 66 L71 37" fill="none" stroke="#3DDC97" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="60" strokeDashoffset={60 * (1 - io(frame, 78, 94))} />
            </svg>
          </div>
          <div style={{ display: "flex", justifyContent: "center", marginTop: 34, transform: `scale(${0.7 + 0.3 * link})`, opacity: link }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "16px 28px", borderRadius: 999, background: "rgba(14,11,10,.88)", border: "1.5px solid rgba(61,220,151,.6)", fontFamily: MONO, fontSize: 30, color: C.cream, boxShadow: "0 0 40px rgba(61,220,151,.25)" }}>
              <span style={{ color: "#3DDC97" }}>●</span>lumeo.technology/p/…
            </div>
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** Behind the end card: a slow tilted ring of lit blocks. */
const Ring: React.FC = () => {
  const frame = useCurrentFrame();
  const tones: Tone[] = ["ember", "glass", "magenta", "glass", "violet", "glass"];
  return (
    <AbsoluteFill style={{ opacity: io(frame, 0, 20) }}>
      <Stage>
        <group rotation={[1.1, 0, frame * 0.008]}>
          {Array.from({ length: 14 }, (_, i) => {
            const a = (i / 14) * Math.PI * 2;
            return <Block key={i} size={0.75} tone={tones[i % tones.length]} pos={[Math.cos(a) * 6.6, Math.sin(a) * 6.6, 0]} rot={[frame * 0.02 + i, frame * 0.016 + i * 2, 0]} />;
          })}
        </group>
      </Stage>
    </AbsoluteFill>
  );
};

export const ProofTeaser: React.FC = () => (
  <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
    <Backdrop />
    <Floor />
    <Sequence from={S.play[0]} durationInFrames={S.play[1]}><Play /></Sequence>
    <Sequence from={S.proof[0]} durationInFrames={S.proof[1]}><Proof /></Sequence>
    <Sequence from={S.end[0]}><Ring /></Sequence>
    <Sequence from={S.end[0]}><EndCard line={"Proof you can open."} accent={["open."]} chip="In the works · not live yet" note="Follow @lumeotechnology for the day it ships" /></Sequence>
    <Sequence from={S.open[0]} durationInFrames={S.open[1]}><Open /></Sequence>
  </AbsoluteFill>
);
