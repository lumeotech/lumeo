import React from "react";
import type { Clip } from "./AdFrame";
import { ListCard } from "./AdFrame";
import { AdVideo, adVideoFrames } from "./Updates2630";

/**
 * Update 42, check a PnL screenshot, in the light ad look: the ad title frame, the recorded sections on warm paper, and
 * the ad end frame with the CA chip.
 * Recorded on lumeo.technology/check after the update went live (Worker 04b64923) with scripts/record-update42.mjs, the
 * header's CA chip hidden: a real Lumeo PnL card (PUNCH/ETH, +3.33%) matches the chain; the same card with its figures
 * edited and the real QR kept is caught figure by figure. Recordings: public/rec/r42/ (not committed); stills for the
 * title and end in public/ad/.
 */

const CA = "0x5be717bedbd31be918e7ba830da24b851055454d";
const s = (sec: number) => Math.round(sec * 30);
const part = (file: string, total: number, from: number, to: number, zoom?: number, origin?: string): Clip => {
  const frames = Math.floor(total * 30);
  return { file: `r42/${file}.mp4`, frames, trimStart: s(from), trimEnd: frames - s(to), zoom, origin };
};

export const UPDATE_42 = {
  open: {
    tags: ["Check", "PnL", "Robinhood Chain"], lines: ["Is that PnL", "real?"] as [string, string], hero: "ad/u42-open.jpg", heroLabel: "Check",
    card: <ListCard title="THREE ANSWERS" items={["Matches the chain", "Doesn't match, by how much", "Can't verify, and why"]} scale={1.35} />,
    heroLeft: 780,
    cta: "Lumeo reads the chain.", url: "lumeo.technology/check",
  },
  sections: [
    { label: "Check", title: "Drop a PnL screenshot.", accent: ["PnL screenshot."], chips: ["Read in your browser"], clip: part("b42-real", 15.4, 1.6, 7.6, 1.15, "50% 55%") },
    { label: "Real card", title: "The real one matches.", accent: ["matches."], chips: ["Return", "PnL"], clip: part("b42-real", 15.4, 7.2, 13.8, 1.3, "62% 55%") },
    { label: "Edited card", title: "Edit a figure, keep the QR.", accent: ["keep the QR."], chips: ["+3.33% made +83.33%"], clip: part("b42-edited", 14.2, 1.0, 5.6, 1.45, "30% 50%") },
    { label: "Edited card", title: "Caught, figure by figure.", accent: ["figure by figure."], chips: ["80 points more", "25.2 times the chain's"], clip: part("b42-edited", 14.2, 5.2, 12.6, 1.3, "62% 48%") },
  ],
  end: {
    tags: ["Check", "PnL", "Robinhood Chain"], lines: ["Only when the chain", "clearly says so."] as [string, string], hero: "ad/u42-end.jpg", heroLabel: "Check", heroLeft: 780,
    cta: "Otherwise: can't verify, and why.", url: "lumeo.technology/check", ca: CA,
  },
};

export const UPDATE_42_FRAMES = adVideoFrames(UPDATE_42);
export const Update42: React.FC = () => <AdVideo {...UPDATE_42} />;
