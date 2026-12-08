import React from "react";
import { AbsoluteFill, Sequence } from "remotion";
import { C } from "./Ad";
import { BuildLog, type BuildLogProps } from "./BuildLog";
import { FADE, OPEN, SKIP, ShippedOpen, len } from "./Update13";

/**
 * Lumeo Design (/design), shipped 2026-12-09: a canvas design editor where every frame is checked against the kit.
 * 16:9, about 31 s. Flat hook over three.js blocks (complete at frame 0), then the recording `design.mp4` made on
 * lumeo.technology (fresh browser, "Lumeo sample" kit): the headline dragged out of the safe area (4/6), Auto-fix
 * (6/6), the kit switched to Neon and Paper, "Make this frame in every X format", Export > 3D video; then the 3D video
 * that export produced (`design-3d.mp4`, as downloaded). No token figures, no contract address. Render with --gl=angle.
 */

const REC = 1281;
const s = (sec: number) => Math.round(sec * 30);

export const DESIGN: BuildLogProps = {
  n: null,
  title: "Lumeo Design.",
  accent: ["Design."],
  kicker: "",
  sections: [
    { label: "Brand checks", title: "Break the brand. Auto-fix it.", accent: ["Auto-fix"], chips: ["Six checks, live", "Export at 6/6"], media: { kind: "clip", file: "design.mp4", frames: REC, trimStart: s(1.6), trimEnd: REC - s(13.2), rate: 1.5, zoom: 1.1, origin: "100% 15%" } },
    { label: "Brand kits", title: "Switch the kit. It all follows.", accent: ["follows."], chips: ["Colors and type from the kit"], media: { kind: "clip", file: "design.mp4", frames: REC, trimStart: s(13.0), trimEnd: REC - s(19.6), rate: 1.2, zoom: 1.15, origin: "60% 40%" } },
    { label: "Every format", title: "One frame. Every X format.", accent: ["Every"], chips: ["Each re-checked to 6/6"], media: { kind: "clip", file: "design.mp4", frames: REC, trimStart: s(22.6), trimEnd: REC - s(30), rate: 1.4, zoom: 1.3, origin: "48% 50%" } },
    { label: "Export", title: "Export it as a 3D video.", accent: ["3D"], chips: ["Made in the browser"], media: { kind: "clip", file: "design-3d.mp4", frames: 150, trimStart: 0, trimEnd: 0, badge: "Exported from lumeo.technology/design" } },
  ],
  endLine: "Design freely. Stay on brand.",
  endAccent: ["brand."],
  endChip: "lumeo.technology/design",
  next: null,
};

export const DESIGN_FRAMES = OPEN - FADE + len(DESIGN) - SKIP;

export const DesignEditor: React.FC = () => (
  <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
    <Sequence from={OPEN - FADE}>
      <Sequence from={-SKIP}>
        <BuildLog {...DESIGN} />
      </Sequence>
    </Sequence>
    <Sequence durationInFrames={OPEN}><ShippedOpen lines={["Design freely.", "Stay on"]} grad="brand." /></Sequence>
  </AbsoluteFill>
);
