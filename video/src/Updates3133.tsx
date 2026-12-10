import React from "react";
import { type Clip, ListCard } from "./AdFrame";
import { AdVideo, adVideoFrames } from "./Updates2630";

type AdVideoProps = React.ComponentProps<typeof AdVideo>;

/**
 * Updates 31 to 33 (card types in Studio), one 16:9 video in the light ad look: an ad title frame, the recorded sections
 * on warm paper, and an ad end frame with the CA chip.
 * - 31: the PnL card with typed numbers (the example), its three formats and the six checks; typed numbers say
 *   "Not checked onchain" on the card.
 * - 32: the Stats card read from the chain (WETH, last 15 minutes) and a Countdown card. The Leaderboard was left out:
 *   with the WETH example it read "No wallet received this token in that window" when recorded.
 * - 33: the Style section (panel, grain, ticker tape, badge, 3D logo, backgrounds) and the Partnership card.
 * All recorded on lumeo.technology/studio with scripts/record-cards.mjs (site header, with its CA chip, left out).
 * Recordings live in public/rec/r3133/ (not committed), the title and end stills in public/cards33/.
 */

const CA = "0x5be717bedbd31be918e7ba830da24b851055454d";
const s = (sec: number) => Math.round(sec * 30);

/** A part of a recording, given the clip's length and the seconds to keep. */
const part = (file: string, total: number, from: number, to: number, zoom?: number, origin?: string): Clip => {
  const frames = Math.floor(total * 30);
  return { file: `r3133/${file}.mp4`, frames, trimStart: s(from), trimEnd: frames - s(to), zoom, origin };
};
const PNL = 32.87;
const STATS = 17.63;
const STYLE = 34.43;
const PARTNER = 15.87;

export const UPDATE_3133: AdVideoProps = {
  open: {
    tags: ["Studio", "8 card types", "6 brand checks"],
    lines: ["Every card you post,", "on brand."],
    hero: "cards33/pnl-crop.png",
    heroLabel: "Studio",
    card: <ListCard title="CARD TYPES" items={["PnL", "Stats", "Countdown", "Partnership"]} scale={1.35} />,
    cta: "Your kit does the rest.",
    url: "lumeo.technology/studio",
  },
  sections: [
    { label: "PnL card", title: "Your PnL, in your brand.", accent: ["your brand."], chips: ["Type it", "Not checked onchain"], clip: part("c31-pnl", PNL, 2.0, 8.0, 1.35, "88% 0%") },
    { label: "Formats", title: "Post, square, story.", accent: ["story."], chips: ["16:9", "1:1", "9:16"], clip: part("c31-pnl", PNL, 12.0, 21.0, 1.2, "90% 30%") },
    { label: "Six checks", title: "Checked before download.", accent: ["download."], chips: ["Six of six pass"], clip: part("c31-pnl", PNL, 24.4, 29.4, 1.6, "30% 100%") },
    { label: "Stats card", title: "Read from the chain.", accent: ["the chain."], chips: ["WETH example", "Proof QR"], clip: part("c32-stats", STATS, 4.4, 12.0, 1.3, "88% 0%") },
    { label: "Countdown", title: "Count down to launch.", accent: ["launch."], chips: ["Days to the date"], clip: part("c33-style", STYLE, 1.9, 5.6, 1.35, "88% 0%") },
    { label: "Style", title: "Glass, grain, ticker.", accent: ["ticker."], chips: ["Badge"], clip: part("c33-style", STYLE, 6.4, 17.4, 1.25, "100% 100%") },
    { label: "Style", title: "A 3D logo, any ground.", accent: ["any ground."], chips: ["Aurora", "Grid", "Halftone"], clip: part("c33-style", STYLE, 18.3, 29.4, 1.25, "100% 100%") },
    { label: "Partnership", title: "Your logo, and theirs.", accent: ["and theirs."], chips: ["Partner cards"], clip: part("c33-partner", PARTNER, 1.6, 9.4, 1.35, "88% 0%") },
  ],
  end: {
    tags: ["PnL", "Stats", "Countdown", "Partnership"],
    lines: ["Your brand,", "on every card."],
    hero: "cards33/partnership-post-16x9-card-paper.png",
    heroLabel: "Studio · Partnership card",
    heroLeft: 780,
    cta: "Six checks before every download.",
    url: "lumeo.technology/studio",
    ca: CA,
  },
};

export const UPDATE_3133_FRAMES = adVideoFrames(UPDATE_3133);
export const Update3133: React.FC = () => <AdVideo {...UPDATE_3133} />;
