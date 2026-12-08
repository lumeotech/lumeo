import React from "react";
import { AbsoluteFill, Sequence } from "remotion";
import { C } from "./Ad";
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
  next: null,
};

export const HERO3D_FRAMES = OPEN - FADE + len(HERO3D) - SKIP;

export const Hero3D: React.FC = () => (
  <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
    <Sequence from={OPEN - FADE}>
      <Sequence from={-SKIP}>
        <BuildLog {...HERO3D} />
      </Sequence>
    </Sequence>
    <Sequence durationInFrames={OPEN}><ShippedOpen lines={["Our home page", "just went"]} grad="3D." /></Sequence>
  </AbsoluteFill>
);
