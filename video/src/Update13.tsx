import React from "react";
import { AbsoluteFill, Easing, Sequence, interpolate, useCurrentFrame } from "remotion";
import { C, io } from "./Ad";
import { BuildLog, type BuildLogProps } from "./BuildLog";
import { Block, FIELD, FlatHook, Kicker, Stage } from "./ProofTeaser";

/**
 * Update 13, shipped: proof links and an open playground. 16:9, about 27 s. A short flat-type hook over three.js blocks
 * (complete at frame 0 for the X thumbnail), then the series template from its first section on, with the production
 * recordings b13-try and b13-proof (contract address hidden by the recorder). Render with --gl=angle.
 */

export const OPEN = 66;
/** BuildLog's own opening is 96 frames with a 12-frame overlap: its first section starts at frame 84. */
export const SKIP = 84;
export const FADE = 12;

export const UPDATE13: BuildLogProps = {
  n: 13,
  title: "Proof links.",
  accent: ["Proof"],
  kicker: "",
  sections: [
    { label: "Open playground", title: "Paste any transaction.", accent: ["any"], chips: ["No account", "No wallet"], media: { kind: "clip", file: "b13-try.mp4", frames: 762, trimStart: 100, trimEnd: 762 - 350, rate: 1.6, zoom: 1.2, origin: "45% 28%" } },
    { label: "Any kit", title: "Same exact figure.", accent: ["exact"], chips: ["Read from the chain"], media: { kind: "clip", file: "b13-try.mp4", frames: 762, trimStart: 350, trimEnd: 762 - 600, rate: 1.7, zoom: 1.15, origin: "50% 35%" } },
    { label: "Receipt", title: "Every download gets a receipt.", accent: ["receipt"], chips: ["6/6 checks"], media: { kind: "clip", file: "b13-try.mp4", frames: 762, trimStart: 590, trimEnd: 762 - 745, rate: 1.4, zoom: 1.4, origin: "62% 80%" } },
    { label: "Proof link", title: "The link re-reads the chain.", accent: ["chain"], chips: ["Clean browser", "Byte-for-byte check"], media: { kind: "clip", file: "b13-proof.mp4", frames: 354, trimStart: 15, trimEnd: 24, rate: 1.6, zoom: 1.3, origin: "50% 45%", badge: "Opened in a clean browser · no wallet" } },
  ],
  endLine: "Proof you can open.",
  endAccent: ["open."],
  endChip: "lumeo.technology/try",
  next: null,
};

export const ShippedOpen: React.FC<{ lines?: [string, string]; grad?: string }> = ({ lines, grad }) => {
  const frame = useCurrentFrame();
  const out = io(frame, OPEN - FADE, OPEN);
  const camZ = interpolate(frame, [0, OPEN - FADE, OPEN], [12, 10.8, 6], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.in(Easing.quad) });
  const yaw = interpolate(frame, [0, OPEN], [-10, 8]);
  return (
    <AbsoluteFill style={{ opacity: 1 - out, background: C.ink }}>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 0%, rgba(224,51,138,.22), rgba(11,10,10,0) 60%)" }} />
      <AbsoluteFill>
        <Stage z={camZ}>
          <group rotation={[0, (yaw * Math.PI) / 180, 0]}>
            {FIELD.map(([x, y, z, s, tone], i) => (
              <Block key={i} size={s} tone={i === 4 ? "green" : tone} pos={[x, y + Math.sin((frame + i * 17) / 24) * 0.25, z]} rot={[frame * (0.012 + i * 0.001) + i, frame * (0.016 - i * 0.0008) + i * 2, 0]} />
            ))}
          </group>
        </Stage>
      </AbsoluteFill>
      <FlatHook kicker={<Kicker text="SHIPPED · LIVE ON LUMEO.TECHNOLOGY" tone="green" />} out={out} lines={lines} grad={grad} />
    </AbsoluteFill>
  );
};

const LEAD = 14, TAIL = 12, OVERLAP = 12, END = 120;
export const len = (p: BuildLogProps) =>
  p.sections.reduce((a, s) => {
    const m = s.media;
    const media = m && m.kind === "clip" ? Math.ceil((m.frames - (m.trimStart ?? 12) - (m.trimEnd ?? 18)) / (m.rate ?? 1)) : 180;
    return a + LEAD + media + TAIL - OVERLAP;
  }, SKIP) + END;

export const UPDATE13_FRAMES = OPEN - FADE + len(UPDATE13) - SKIP;

export const Update13: React.FC = () => (
  <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
    <Sequence from={OPEN - FADE}>
      <Sequence from={-SKIP}>
        <BuildLog {...UPDATE13} />
      </Sequence>
    </Sequence>
    <Sequence durationInFrames={OPEN}><ShippedOpen /></Sequence>
  </AbsoluteFill>
);
