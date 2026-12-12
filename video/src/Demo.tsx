import React, { useMemo } from "react";
import { AbsoluteFill, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { loadFont as loadSerif } from "@remotion/google-fonts/InstrumentSerif";
import { C, EASE, MONO } from "./Ad";

/**
 * "What Lumeo is for", the cinematic demo (owner, 2026-12-10): near-black ground, a chrome 3D burst with a slow sunset
 * light sweep on the open and the close, serif titles with italic sublines, mono chips, real recordings from
 * lumeo.technology in a dark floating window, and one calm serif italic subtitle narrating each shot. Color comes as
 * light: glows, the sweep on the chrome, one accent word. 16:9, about 88 s. Frame 0 is complete (the X thumbnail).
 * Core first (the kit, one sentence, the AI art director's three directions, every format, six checks, Auto-fix, the kit
 * library), then the proof layer (a WETH mint on Robinhood Chain, never a burn: the figure from the chain, the proof
 * QR, /p, /check catching a copy with one digit changed), then where it runs, one "coming next" line, and the end card
 * with the CA chip. Render with --gl=angle. Recordings in public/rec/ (not committed).
 */

export const { fontFamily: SERIF } = loadSerif();
export const CA = "0x5be717bedbd31be918e7ba830da24b851055454d";
export const GROUND = "#070606";
export const CREAM = "#F4F1EA";
export const SOFT = "#B9B2A9";
export const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
const F = 15; // crossfade frames
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/* ---------- the chrome burst ---------- */

const RAYS = Array.from({ length: 12 }, (_, i) => (i * Math.PI * 2) / 12);

export const Burst3D: React.FC<{ frame: number }> = ({ frame }) => {
  const { gl, scene } = useThree();
  useMemo(() => {
    const pm = new THREE.PMREMGenerator(gl);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.05;
  }, [gl, scene]);
  const geo = useMemo(() => new THREE.CapsuleGeometry(0.365, 1.978, 12, 32), []);
  const t = frame / 30;
  // the sunset light sweeps across the chrome, slowly, left to right and back
  const sweep = Math.sin(t * 0.55 - 1.2) * 7;
  return (
    <>
      <ambientLight intensity={0.15} />
      <pointLight position={[sweep - 2.2, 2.5, 4.5]} color={C.amber} intensity={150} distance={30} />
      <pointLight position={[sweep, 0, 5]} color={C.ember} intensity={180} distance={30} />
      <pointLight position={[sweep + 2.2, -2.5, 4.5]} color={C.rose} intensity={150} distance={30} />
      <pointLight position={[-sweep * 0.6, -3, 3]} color={C.violet} intensity={120} distance={30} />
      <group rotation={[Math.sin(t * 0.4) * 0.12 - 0.08, Math.sin(t * 0.3 + 0.6) * 0.32, -t * 0.06]}>
        {RAYS.map((a) => (
          <mesh key={a} geometry={geo} position={[Math.cos(a) * 2.709, Math.sin(a) * 2.709, 0]} rotation={[0, 0, a - Math.PI / 2]}>
            <meshPhysicalMaterial color="#E8E3DD" metalness={1} roughness={0.16} clearcoat={1} clearcoatRoughness={0.08} envMapIntensity={1.15} />
          </mesh>
        ))}
      </group>
    </>
  );
};

/** The burst, `size` px tall, centered at (`x`, `y`) of the frame, with a faint sunset halo behind it. */
export const ChromeBurst: React.FC<{ size: number; y: number }> = ({ size, y }) => {
  const frame = useCurrentFrame();
  return (
    <>
      <div style={{ position: "absolute", left: 960 - size * 0.9, top: y - size * 0.9, width: size * 1.8, height: size * 1.8, borderRadius: "50%", background: `radial-gradient(circle, rgba(255,107,53,.16), rgba(224,52,140,.07) 42%, transparent 68%)` }} />
      <div style={{ position: "absolute", left: 960 - size / 2, top: y - size / 2, width: size, height: size }}>
        <ThreeCanvas width={size} height={size} camera={{ fov: 30, position: [0, 0, 16], near: 0.1, far: 100 }} gl={{ antialias: true, alpha: true }}>
          <Burst3D frame={frame} />
        </ThreeCanvas>
      </div>
    </>
  );
};

/* ---------- type ---------- */

export const Serif: React.FC<{ text: string; accent?: string; size: number }> = ({ text, accent, size }) => {
  const i = accent ? text.lastIndexOf(accent) : -1;
  const plain = i < 0 ? text : text.slice(0, i);
  return (
    <div style={{ fontFamily: SERIF, fontSize: size, lineHeight: 1.04, color: CREAM, letterSpacing: "-0.01em", textAlign: "center" }}>
      {plain}
      {i >= 0 ? <span style={{ fontStyle: "italic", background: SUNSET, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", paddingRight: "0.06em" }}>{accent}</span> : null}
    </div>
  );
};
export const Italic: React.FC<{ text: string; size?: number; color?: string }> = ({ text, size = 46, color = SOFT }) => (
  <div style={{ fontFamily: SERIF, fontStyle: "italic", fontSize: size, lineHeight: 1.2, color, textAlign: "center" }}>{text}</div>
);
export const Chip: React.FC<{ text: string; dot?: boolean }> = ({ text, dot }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 12, fontFamily: MONO, fontSize: 24, color: "#D9D3CB", padding: "12px 22px", borderRadius: 999, border: "1px solid rgba(244,241,234,.14)", background: "rgba(244,241,234,.04)" }}>
    {dot ? <span style={{ width: 9, height: 9, borderRadius: 9, background: SUNSET }} /> : null}{text}
  </div>
);

export const Ground: React.FC = () => (
  <AbsoluteFill style={{ background: `radial-gradient(ellipse 70% 55% at 50% 112%, rgba(255,107,53,.10), transparent 70%), radial-gradient(ellipse 120% 90% at 50% 40%, #0E0C0B, ${GROUND} 70%)` }} />
);

/* ---------- scenes ---------- */

type Shot = { file: string; frames: number; from: number; to: number; rate?: number; zoom?: number; origin?: string; url: string; sub: string };
type Card = { line: string; accent?: string; sub?: string; len: number };
type Scene = { shot: Shot } | { card: Card } | { open: true } | { end: true };

const OPEN = 135;
const END = 210;
const coreLen = (s: Shot) => Math.round(((s.to - s.from) * 30) / (s.rate ?? 1));
const sceneLen = (x: Scene) => ("shot" in x ? coreLen(x.shot) + 2 * F : "card" in x ? x.card.len : "open" in x ? OPEN : END);

const fade = (frame: number, len: number, first: boolean, last: boolean) =>
  Math.min(first ? 1 : interpolate(frame, [0, F], [0, 1], { ...clamp, easing: EASE }), last ? 1 : interpolate(frame, [len - F, len], [1, 0], clamp));

const ShotView: React.FC<{ s: Shot; len: number }> = ({ s, len }) => {
  const frame = useCurrentFrame();
  const o = fade(frame, len, false, false);
  const rate = s.rate ?? 1;
  const start = Math.max(0, Math.round(s.from * 30 - F * rate));
  const stop = Math.min(s.frames, Math.round(s.to * 30 + F * rate));
  const drift = interpolate(frame, [0, len], [1, 1.025]);
  const subIn = interpolate(frame, [8, 26], [0, 1], clamp) * interpolate(frame, [len - F - 6, len - 4], [1, 0], clamp);
  return (
    <AbsoluteFill style={{ opacity: o }}>
      <div style={{ position: "absolute", left: 240, top: 58, width: 1440, transform: `translateY(${(1 - o) * 14}px)` }}>
        <div style={{ position: "absolute", left: 120, right: 120, top: 120, bottom: -60, borderRadius: 60, background: "rgba(255,107,53,.10)", filter: "blur(90px)" }} />
        <div style={{ position: "relative", borderRadius: 22, overflow: "hidden", background: "#0D0C0B", border: "1px solid rgba(244,241,234,.09)", boxShadow: "0 80px 160px -50px rgba(0,0,0,.9), 0 30px 60px -30px rgba(0,0,0,.8)" }}>
          <div style={{ height: 46, display: "flex", alignItems: "center", justifyContent: "center", position: "relative", borderBottom: "1px solid rgba(244,241,234,.06)", background: "#111010" }}>
            <div style={{ position: "absolute", left: 20, display: "flex", gap: 9 }}>{[0, 1, 2].map((i) => <span key={i} style={{ width: 11, height: 11, borderRadius: 11, background: "rgba(244,241,234,.13)" }} />)}</div>
            <span style={{ fontFamily: MONO, fontSize: 17, color: "#8F8A83" }}>{s.url}</span>
          </div>
          <div style={{ width: 1440, height: 810, overflow: "hidden", position: "relative" }}>
            <OffthreadVideo src={staticFile(`rec/${s.file}`)} trimBefore={start} trimAfter={stop} playbackRate={rate} muted
              style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${(s.zoom ?? 1) * drift})`, transformOrigin: s.origin ?? "50% 50%" }} />
          </div>
        </div>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 962, opacity: subIn, transform: `translateY(${(1 - subIn) * 8}px)` }}>
        <Italic text={s.sub} size={44} color="#E9E3DA" />
      </div>
    </AbsoluteFill>
  );
};

const CardView: React.FC<{ c: Card }> = ({ c }) => {
  const frame = useCurrentFrame();
  const o = fade(frame, c.len, false, false);
  return (
    <AbsoluteFill style={{ opacity: o, justifyContent: "center", alignItems: "center", gap: 26 }}>
      <Serif text={c.line} accent={c.accent} size={104} />
      {c.sub ? <Italic text={c.sub} size={48} /> : null}
    </AbsoluteFill>
  );
};

const OpenView: React.FC = () => {
  const frame = useCurrentFrame();
  const o = interpolate(frame, [OPEN - F, OPEN], [1, 0], clamp);
  return (
    <AbsoluteFill style={{ opacity: o }}>
      <ChromeBurst size={330} y={300} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 500, display: "flex", flexDirection: "column", alignItems: "center", gap: 22 }}>
        <Serif text="Every post, on brand." accent="on brand." size={132} />
        <Italic text="A brand studio for teams that post every day." size={50} />
        <div style={{ display: "flex", gap: 14, marginTop: 22 }}><Chip text="lumeo.technology/studio" dot /><Chip text="Studio · Design · Proof" /></div>
      </div>
    </AbsoluteFill>
  );
};

const EndView: React.FC = () => {
  const frame = useCurrentFrame();
  const o = interpolate(frame, [0, 24], [0, 1], { ...clamp, easing: EASE });
  return (
    <AbsoluteFill style={{ opacity: o }}>
      <ChromeBurst size={330} y={290} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 492, display: "flex", flexDirection: "column", alignItems: "center", gap: 22 }}>
        <Serif text="One brand. Every post. Proven." accent="Proven." size={120} />
        <Italic text="A brand studio for teams that post every day." size={50} />
        <div style={{ display: "flex", gap: 14, marginTop: 22 }}><Chip text="lumeo.technology/studio" dot /><Chip text={`CA ${CA}`} /></div>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- the script ---------- */

const R = { kit: 505, kits: 815, ai: 1280, auto: 527, tx: 494, proof: 330, check: 545, bar: 1020, d3: 150 };
const SCENES: Scene[] = [
  { open: true },
  { shot: { file: "explain/e-kit.mp4", frames: R.kit, from: 3.2, to: 8.2, zoom: 1.35, origin: "18% 60%", url: "lumeo.technology/studio", sub: "Lock your logo, colors and type once." } },
  { shot: { file: "b18-kits.mp4", frames: R.kits, from: 12.2, to: 17.6, rate: 1.3, zoom: 1.9, origin: "0% 50%", url: "lumeo.technology/studio", sub: "Every brand you run sits in one kit library." } },
  { shot: { file: "demo/d-ai.mp4", frames: R.ai, from: 8.8, to: 13.6, zoom: 1.9, origin: "96% 52%", url: "lumeo.technology/studio", sub: "Write one sentence about your news." } },
  { shot: { file: "demo/d-ai.mp4", frames: R.ai, from: 19.6, to: 26.8, rate: 1.3, zoom: 1.9, origin: "96% 62%", url: "lumeo.technology/studio", sub: "Lumeo's AI art director answers with three directions." } },
  { shot: { file: "demo/d-ai.mp4", frames: R.ai, from: 30.4, to: 35.4, zoom: 1.3, origin: "50% 62%", url: "lumeo.technology/studio", sub: "The same sentence, laid out for every X format." } },
  { shot: { file: "demo/d-ai.mp4", frames: R.ai, from: 37.6, to: 41.6, zoom: 1.9, origin: "96% 70%", url: "lumeo.technology/studio", sub: "Every layout passes six brand checks before export." } },
  { shot: { file: "b9-autofix.mp4", frames: R.auto, from: 10.0, to: 16.6, rate: 1.4, zoom: 1.2, origin: "70% 0%", url: "lumeo.technology/design", sub: "In Design, Auto-fix puts a broken frame back on brand." } },
  { card: { line: "When the news is onchain,", sub: "the proof travels with the post.", len: 75 } },
  { shot: { file: "explain/e-tx.mp4", frames: R.tx, from: 7.0, to: 10.8, zoom: 1.55, origin: "18% 42%", url: "lumeo.technology/try", sub: "Paste a Robinhood Chain transaction." } },
  { shot: { file: "explain/e-tx.mp4", frames: R.tx, from: 10.8, to: 15.2, zoom: 1.45, origin: "78% 48%", url: "lumeo.technology/try", sub: "The exact figure comes from the chain, with a proof QR." } },
  { shot: { file: "explain/e-proof.mp4", frames: R.proof, from: 4.0, to: 9.0, zoom: 1.35, origin: "35% 30%", url: "lumeo.technology/p", sub: "Anyone who scans it sees the transaction read again." } },
  { shot: { file: "demo/d-check.mp4", frames: R.check, from: 5.0, to: 10.0, zoom: 1.3, origin: "38% 58%", url: "lumeo.technology/check", sub: "Drop the image on /check, and it matches the chain." } },
  { shot: { file: "demo/d-check.mp4", frames: R.check, from: 12.8, to: 17.6, zoom: 1.3, origin: "38% 58%", url: "lumeo.technology/check", sub: "Change one digit, and Lumeo catches it." } },
  { card: { line: "Wherever you work.", sub: "Studio, Design, the desktop app and 3D video.", len: 75 } },
  { shot: { file: "b25-taskbar.mp4", frames: R.bar, from: 4.5, to: 10.0, zoom: 2.0, origin: "85% 98%", url: "Lumeo · desktop app", sub: "Install it as an app, with Studio and Design on the taskbar." } },
  { shot: { file: "design-3d.mp4", frames: R.d3, from: 0.3, to: 5.0, url: "lumeo.technology/design", sub: "Export any frame as a 3D video." } },
  { card: { line: "Coming next:", sub: "what you ship becomes a post on its own.", len: 75 } },
  { end: true },
];

const STARTS = SCENES.reduce<number[]>((a, x, i) => [...a, i === 0 ? 0 : a[i - 1] + sceneLen(SCENES[i - 1]) - F], []);
export const DEMO_FRAMES = STARTS[STARTS.length - 1] + sceneLen(SCENES[SCENES.length - 1]);

export const Demo: React.FC = () => (
  <AbsoluteFill style={{ background: GROUND, overflow: "hidden" }}>
    <Ground />
    {SCENES.map((x, i) => (
      <Sequence key={i} from={STARTS[i]} durationInFrames={sceneLen(x)}>
        {"shot" in x ? <ShotView s={x.shot} len={sceneLen(x)} /> : "card" in x ? <CardView c={x.card} /> : "open" in x ? <OpenView /> : <EndView />}
      </Sequence>
    ))}
  </AbsoluteFill>
);
