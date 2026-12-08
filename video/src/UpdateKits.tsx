import React from "react";
import { AbsoluteFill, Sequence } from "remotion";
import { C } from "./Ad";
import { BuildLog, type BuildLogProps } from "./BuildLog";
import { FADE, OPEN, SKIP, ShippedOpen, len } from "./Update13";

/**
 * Updates 17, 18 and 19, shipped 2026-12-09, in one video: the kit library (one kit per client, switched in one click in
 * /studio and /design, each card with how many of the five X formats pass the six checks) and the brand audit (/audit:
 * published posts scored against a kit with the six checks measured on pixels, a reason for every failed check, and
 * "Fix it in /design") and post text (three captions for X and an alt text for a visual that passes). 16:9. Flat hook over three.js blocks (complete at frame 0), then three recordings made on
 * lumeo.technology in a clean browser: `b18-kits.mp4` (three ready-made kits added, the library opened, Neon picked)
 * and `b17-audit.mp4` (Midnight picked, "Audit two examples", the reasons, "Fix it in /design") and `b19-captions.mp4` (/studio: "Write 3 captions"). The end card shows
 * the contract address as a chip (owner, 2026-12-09); the recordings hide it. Render with --gl=angle.
 * Not said anywhere: that the audit is never wrong (the page itself calls it an estimate from the pixels).
 */

const KITS = 815;
const AUDIT = 1032;
const CAPS = 416;
const s = (sec: number) => Math.round(sec * 30);

export const UPDATE_KITS: BuildLogProps = {
  n: 17,
  title: "Every post on brand.",
  accent: ["on brand."],
  kicker: "",
  sections: [
    { label: "Kit library", title: "One click, one kit.", accent: ["one kit."], chips: ["Ready-made kits", "Saved in your browser"], media: { kind: "clip", file: "b18-kits.mp4", frames: KITS, trimStart: s(1.6), trimEnd: KITS - s(10.2), rate: 1.3, zoom: 1.25, origin: "15% 60%" } },
    { label: "Switch", title: "Every client, one switch.", accent: ["one switch."], chips: ["Import and export the library"], media: { kind: "clip", file: "b18-kits.mp4", frames: KITS, trimStart: s(11.8), trimEnd: KITS - s(21.0), rate: 1.2, zoom: 1.9, origin: "0% 50%" } },
    { label: "Brand audit", title: "Audit what you posted.", accent: ["posted."], chips: ["Six checks on the pixels", "Images never leave the device"], media: { kind: "clip", file: "b17-audit.mp4", frames: AUDIT, trimStart: s(2.5), trimEnd: AUDIT - s(15.2), rate: 1.6, zoom: 1.15, origin: "35% 45%" } },
    { label: "Reasons", title: "A reason for every miss.", accent: ["every miss."], chips: ["Score per post"], media: { kind: "clip", file: "b17-audit.mp4", frames: AUDIT, trimStart: s(15.2), trimEnd: AUDIT - s(20.0), zoom: 1.35, origin: "65% 60%" } },
    { label: "Fix it", title: "Fix it in one click.", accent: ["one click."], chips: ["Remade with the kit in /design"], media: { kind: "clip", file: "b17-audit.mp4", frames: AUDIT, trimStart: s(25.0), trimEnd: AUDIT - s(33.5), rate: 1.2 } },
    { label: "Post text", title: "The post writes itself.", accent: ["writes itself."], chips: ["Three captions for X", "Alt text, ready to copy"], media: { kind: "clip", file: "b19-captions.mp4", frames: CAPS, trimStart: s(1.8), trimEnd: CAPS - s(12.8), rate: 1.1, zoom: 2.4, origin: "100% 64%" } },
  ],
  endLine: "Your whole feed, on brand.",
  endAccent: ["on brand."],
  endChip: "lumeo.technology/audit",
  next: null,
  ca: "0x5be717bedbd31be918e7ba830da24b851055454d",
};

export const UPDATE_KITS_FRAMES = OPEN - FADE + len(UPDATE_KITS) - SKIP;

export const UpdateKits: React.FC = () => (
  <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
    <Sequence from={OPEN - FADE}>
      <Sequence from={-SKIP}>
        <BuildLog {...UPDATE_KITS} />
      </Sequence>
    </Sequence>
    <Sequence durationInFrames={OPEN}><ShippedOpen lines={["Every client's kit.", "Every post"]} grad="on brand." /></Sequence>
  </AbsoluteFill>
);
