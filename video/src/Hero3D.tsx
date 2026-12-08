import React from "react";
import { AbsoluteFill, Sequence, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { C, DISPLAY, TEXT, io } from "./Ad";
import { Block, Kicker, Stage, type Tone } from "./ProofTeaser";
import { BuildLog, type BuildLogProps } from "./BuildLog";
import { FADE, OPEN, SKIP, ShippedOpen, len } from "./Update13";

/**
 * The new 3D home-page hero on lumeo.technology (deploy 915b699f): a three.js ring of six of Lumeo's own sample visuals
 * around "One brand. Every visual.", two 3D sunbursts from the logo's rays. 16:9, about 20 s. Flat hook over three.js
 * blocks (complete at frame 0), then the recording `hero.mp4`.
 *
 * hero.mp4 was recorded with the page clock at a third of real time (WebGL paints about 10 frames a second in the
 * recorder), so it plays at rate 3: page time runs at real speed in the video. 90 raw frames = 1 s of page time.
 * Contract-address chips hidden by the recorder. Render with --gl=angle.
 */

const RAW = 1608;
const at = (pageSeconds: number) => Math.round(pageSeconds * 90);

export const HERO3D: BuildLogProps = {
  n: null,
  title: "3D hero.",
  accent: ["3D"],
  kicker: "",
  sections: [
    { label: "New home page", title: "Six visuals, one ring.", accent: ["ring."], chips: ["Lumeo's own sample visuals"], media: { kind: "clip", file: "hero.mp4", frames: RAW, trimStart: at(0.8), trimEnd: RAW - at(6.6), rate: 3, badge: "Recorded on lumeo.technology · desktop" } },
    { label: "Move and scroll", title: "Hover lifts. Scroll turns.", accent: ["lifts.", "turns."], chips: ["Click a card: the studio"], media: { kind: "clip", file: "hero.mp4", frames: RAW, trimStart: at(9.6), trimEnd: RAW - at(17.3), rate: 3, badge: "Recorded on lumeo.technology · desktop" } },
  ],
  endLine: "One brand. Every visual.",
  endAccent: ["Every", "visual."],
  endChip: "lumeo.technology",
  next: "more 3D",
};

/**
 * The closing teaser (owner, 2026-12-08: "more 3D features are coming"). No feature is named or shown: the plan for it
 * is not written yet, so the card only says 3D features are next and in the works, not live.
 */
const TEASE = 120;
const GRAD = "linear-gradient(90deg,#FFB02E,#FF6B35 40%,#E0338A 75%,#8B3FE0)";
const LATTICE = (() => {
  const tones: Tone[] = ["ember", "glass", "magenta", "glass", "violet", "glass", "green", "glass", "ember"];
  const out: { p: [number, number, number]; d: [number, number, number]; tone: Tone; i: number }[] = [];
  let i = 0;
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
    const a = i * 2.39996, b = Math.acos(1 - (2 * (i + 0.5)) / 27);
    out.push({ p: [x * 1.12, y * 1.12, z * 1.12], d: [Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)], tone: tones[(i * 4) % tones.length], i });
    i++;
  }
  return out;
})();

const ComingNext: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const fade = io(frame, 0, 12);
  return (
    <AbsoluteFill style={{ background: C.ink, opacity: fade }}>
      <AbsoluteFill style={{ background: "radial-gradient(circle at 70% 50%, rgba(255,107,53,.18), rgba(224,51,138,.10) 30%, rgba(11,10,10,0) 60%)" }} />
      <AbsoluteFill>
        <Stage>
          <group position={[3.6, 0, 0]} rotation={[0.5 + frame * 0.004, -0.6 + frame * 0.012, 0]} scale={1.15}>
            {LATTICE.map(({ p, d, tone, i }) => {
              const k = spring({ frame: frame - 4 - i * 1.4, fps, config: { damping: 15, stiffness: 70 } });
              const far = (1 - k) * 9;
              return <Block key={i} size={0.95} tone={tone} glow={0.15} pos={[p[0] + d[0] * far, p[1] + d[1] * far, p[2] + d[2] * far]} rot={[(1 - k) * 3 + i, (1 - k) * 2, 0]} scale={0.4 + 0.6 * k} />;
            })}
          </group>
        </Stage>
      </AbsoluteFill>
      <div style={{ position: "absolute", left: 150, top: 0, bottom: 0, width: 900, display: "flex", flexDirection: "column", justifyContent: "center", gap: 30 }}>
        <div style={{ opacity: io(frame, 6, 18) }}><Kicker text="IN THE WORKS · NOT LIVE YET" /></div>
        <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 132, lineHeight: 1, letterSpacing: "-0.05em", color: C.cream, opacity: io(frame, 10, 24), transform: `translateY(${(1 - io(frame, 10, 28)) * 30}px)` }}>
          Next: more<br /><span style={{ backgroundImage: GRAD, WebkitBackgroundClip: "text", color: "transparent" }}>3D</span> in Lumeo.
        </div>
        <div style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 36, lineHeight: 1.4, color: "#CFCAC2", opacity: io(frame, 26, 40) }}>Follow @lumeotechnology for the day it ships.</div>
      </div>
    </AbsoluteFill>
  );
};

const MAIN = OPEN - FADE + len(HERO3D) - SKIP;
export const HERO3D_FRAMES = MAIN + TEASE - 30;

export const Hero3D: React.FC = () => (
  <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
    <Sequence from={OPEN - FADE}>
      <Sequence from={-SKIP}>
        <BuildLog {...HERO3D} />
      </Sequence>
    </Sequence>
    <Sequence from={MAIN - 30}><ComingNext /></Sequence>
    <Sequence durationInFrames={OPEN}><ShippedOpen lines={["Our home page", "just went"]} grad="3D." /></Sequence>
  </AbsoluteFill>
);
