import React from "react";
import type { Clip } from "./AdFrame";
import { ListCard } from "./AdFrame";
import { AdVideo, adVideoFrames } from "./Updates2630";

/**
 * Update 35, On brand, with proof, in the light ad look of updates 26 to 30: the ad title frame, the recorded
 * sections on warm paper, and the ad end frame with the CA chip.
 * No project has published a Hub yet, so it was recorded on the demo Hub of a local preview of the same code (next dev
 * without a database: /b/demo), after real posts were added to it through its own API: WETH mints on Robinhood Chain
 * whose figures Lumeo read from the chain (never a burn), and two community posts, one with a mint and one without.
 * Every section's badge says so. Recordings: public/rec/r35/ (not committed), from scripts/record-update35.mjs; stills
 * for the title and end in public/ad/.
 */

const CA = "0x5be717bedbd31be918e7ba830da24b851055454d";
const s = (sec: number) => Math.round(sec * 30);
const LOCAL = "Demo Hub · local preview of lumeo.technology";
const part = (file: string, total: number, from: number, to: number, zoom?: number, origin?: string): Clip => {
  const frames = Math.floor(total * 30);
  return { file: `r35/${file}.mp4`, frames, trimStart: s(from), trimEnd: frames - s(to), zoom, origin, badge: LOCAL };
};

export const UPDATE_35 = {
  open: {
    tags: ["Hub", "Six checks", "Proof"], lines: ["Posts on brand.", "Posts with proof."] as [string, string], hero: "ad/u35-open.jpg", heroLabel: "Hub",
    card: <ListCard title="ON EVERY HUB" items={["Posts on brand", "The check that fails most", "Posts with proof"]} scale={1.35} />,
    cta: "Two counts, not a score.", url: "lumeo.technology/hub",
  },
  sections: [
    { label: "On brand", title: "Posts on brand.", accent: ["on brand."], chips: ["Design's six checks", "Last 30 days"], clip: part("b35-trust", 17.8, 2.4, 7.4, 1.35, "28% 38%") },
    { label: "Proof", title: "Posts with proof.", accent: ["with proof."], chips: ["Each links to its /p page"], clip: part("b35-trust", 17.8, 7.2, 11.2, 1.35, "72% 40%") },
    { label: "Plain words", title: "What it measures, said plainly.", accent: ["said plainly."], chips: ["A record, not a rating"], clip: part("b35-trust", 17.8, 11.8, 17.4, 1.3, "35% 40%") },
    { label: "Share", title: "Share it, or embed it.", accent: ["embed it."], chips: ["PNG 16:9", "SVG", "Embed HTML"], clip: part("b35-card", 12.9, 2.6, 11.6, 1.3, "30% 35%") },
  ],
  end: {
    tags: ["Hub", "On brand", "With proof"], lines: ["A record,", "not a rating."] as [string, string], hero: "ad/u35-end.jpg", heroLabel: "Card", heroLeft: 780,
    cta: "Check it post by post.", url: "lumeo.technology/hub", ca: CA,
  },
};

export const UPDATE_35_FRAMES = adVideoFrames(UPDATE_35);
export const Update35: React.FC = () => <AdVideo {...UPDATE_35} />;
