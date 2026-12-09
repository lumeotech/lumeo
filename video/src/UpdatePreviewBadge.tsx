import React from "react";
import { AbsoluteFill, Sequence } from "remotion";
import { C } from "./Ad";
import { BuildLog, type BuildLogProps } from "./BuildLog";
import { FADE, OPEN, SKIP, ShippedOpen, len } from "./Update13";

/**
 * Updates 20 and 23, shipped 2026-12-09, in one video: Preview on X (the visual inside an X post, link card or profile
 * header at X's own size, dark or light, with what the feed crops and what X draws over it named) and the Verified by
 * Lumeo badge (every proof page offers a badge for a project's own site, linking to that proof page; the HTML snippet
 * loads nothing from Lumeo). 16:9. Flat hook over three.js blocks (complete at frame 0), then recordings made on
 * lumeo.technology in a clean browser: `b20-studio.mp4` (/studio: a sentence, the preview, Light, Story with Whole
 * image, Link preview, X banner), `b20-warn.mp4` (/design: the opening frame's supporting line sits under the ALT
 * label, the line is moved, the preview clears), `b23-badge.mp4` (/p/<example tx> framed from "Put the proof on your
 * site" down, so the token row stays out: Light/Dark, HTML/Image/Markdown, Copy) and `b23-site.mp4` (the copied HTML
 * snippet on a plain "Your project" page). The end card shows the contract address as a chip; the recordings hide it.
 * Not said anywhere: that the preview is exactly what X shows (the panel calls it an estimate), or that the badge itself
 * verifies anything (it opens the proof read from the chain). Render with --gl=angle.
 */

const STUDIO = 1040;
const WARN = 673;
const BADGE = 558;
const SITE = 282;
const s = (sec: number) => Math.round(sec * 30);

export const UPDATE_PREVIEW_BADGE: BuildLogProps = {
  n: 20,
  title: "Before you post, and after.",
  accent: ["and after."],
  kicker: "",
  sections: [
    { label: "Preview on X", title: "See it the way X will.", accent: ["X will."], chips: ["At X's own size", "Dark and light"], media: { kind: "clip", file: "b20-studio.mp4", frames: STUDIO, trimStart: s(5.8), trimEnd: STUDIO - s(15.0), rate: 1.4, zoom: 1.3, origin: "45% 75%" } },
    { label: "Every format", title: "Every X format, before you post.", accent: ["before you post."], chips: ["Story crop", "Link card", "Profile header"], media: { kind: "clip", file: "b20-studio.mp4", frames: STUDIO, trimStart: s(17.0), trimEnd: STUDIO - s(34.0), rate: 1.7, zoom: 1.15, origin: "40% 100%" } },
    { label: "Covered", title: "Know what X will cover.", accent: ["cover."], chips: ["An estimate: X publishes no crop rules"], media: { kind: "clip", file: "b20-warn.mp4", frames: WARN, trimStart: s(4.6), trimEnd: WARN - s(10.8), zoom: 2.0, origin: "50% 50%" } },
    { label: "Fixed", title: "Move it, and it clears.", accent: ["it clears."], chips: ["Lumeo Design, Export tab"], media: { kind: "clip", file: "b20-warn.mp4", frames: WARN, trimStart: s(12.0), trimEnd: WARN - s(20.5), rate: 1.15, zoom: 1.55, origin: "50% 50%" } },
    { label: "Badge", title: "Verified by Lumeo.", accent: ["Lumeo."], chips: ["On every proof page", "HTML, Image or Markdown"], media: { kind: "clip", file: "b23-badge.mp4", frames: BADGE, trimStart: s(1.0), trimEnd: BADGE - s(16.0), rate: 1.8, zoom: 1.7, origin: "50% 22%" } },
    { label: "Your site", title: "Put the proof on your site.", accent: ["your site."], chips: ["Opens the proof on the chain", "Nothing loads from Lumeo"], media: { kind: "clip", file: "b23-site.mp4", frames: SITE, trimStart: s(1.0), trimEnd: SITE - s(8.7), rate: 1.2, zoom: 3.0, origin: "0% 100%" } },
  ],
  endLine: "Check it before you post. Prove it after.",
  endAccent: ["Prove it after."],
  endChip: "lumeo.technology/studio",
  next: null,
  ca: "0x5be717bedbd31be918e7ba830da24b851055454d",
};

export const UPDATE_PREVIEW_BADGE_FRAMES = OPEN - FADE + len(UPDATE_PREVIEW_BADGE) - SKIP;

export const UpdatePreviewBadge: React.FC = () => (
  <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
    <Sequence from={OPEN - FADE}>
      <Sequence from={-SKIP}>
        <BuildLog {...UPDATE_PREVIEW_BADGE} />
      </Sequence>
    </Sequence>
    <Sequence durationInFrames={OPEN}><ShippedOpen lines={["See it the way X will.", "Prove it on"]} grad="your site." /></Sequence>
  </AbsoluteFill>
);
