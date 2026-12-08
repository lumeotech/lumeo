import React from "react";
import { AbsoluteFill, Sequence } from "remotion";
import { C } from "./Ad";
import { BuildLog, type BuildLogProps } from "./BuildLog";
import { FADE, OPEN, SKIP, ShippedOpen, len } from "./Update13";

/**
 * Update 16, shipped 2026-12-09: /check reads the figure printed on an image (OCR in the browser) and compares it with
 * the transaction its proof code points to. 16:9, about 26 s. Flat hook over three.js blocks (complete at frame 0), then
 * the recording `b16-check.mp4` made on lumeo.technology/check in a clean browser, no wallet: "Check a doctored one"
 * (one digit changed, the real code kept) gets the red verdict; "Check a real one" gets the green one. Token name and
 * amount come from the chain (owner OK'd, as for 5, 11, 12, 13). The end card shows the contract address as a chip
 * (owner, 2026-12-09); the recording itself still hides it. Render with --gl=angle.
 * Not said anywhere: that the image is verified or signed on-chain, or that the check can never be wrong.
 */

const REC = 771;
const s = (sec: number) => Math.round(sec * 30);

export const UPDATE16: BuildLogProps = {
  n: 16,
  title: "Catch the fake.",
  accent: ["fake."],
  kicker: "",
  sections: [
    { label: "Catch the fake", title: "One digit changed.", accent: ["One"], chips: ["Real proof code kept"], media: { kind: "clip", file: "b16-check.mp4", frames: REC, trimStart: s(2.0), trimEnd: REC - s(11.0), rate: 1.8, zoom: 1.15, origin: "50% 40%" } },
    { label: "Verdict", title: "The chain says otherwise.", accent: ["otherwise."], chips: ["Read in your browser"], media: { kind: "clip", file: "b16-check.mp4", frames: REC, trimStart: s(11.0), trimEnd: REC - s(18.4), zoom: 1.6, origin: "52% 55%" } },
    { label: "Real one", title: "The real one matches.", accent: ["matches."], chips: ["No account, no wallet"], media: { kind: "clip", file: "b16-check.mp4", frames: REC, trimStart: s(18.4), trimEnd: REC - s(25.0), zoom: 1.6, origin: "52% 55%" } },
  ],
  endLine: "Check any image.",
  endAccent: ["any"],
  endChip: "lumeo.technology/check",
  next: null,
  ca: "0x5be717bedbd31be918e7ba830da24b851055454d",
};

export const UPDATE16_FRAMES = OPEN - FADE + len(UPDATE16) - SKIP;

export const Update16: React.FC = () => (
  <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
    <Sequence from={OPEN - FADE}>
      <Sequence from={-SKIP}>
        <BuildLog {...UPDATE16} />
      </Sequence>
    </Sequence>
    <Sequence durationInFrames={OPEN}><ShippedOpen lines={["Fake the figure.", "Lumeo"]} grad="catches it." /></Sequence>
  </AbsoluteFill>
);
