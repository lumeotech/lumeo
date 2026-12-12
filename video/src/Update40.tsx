import React from "react";
import type { Clip } from "./AdFrame";
import { ListCard } from "./AdFrame";
import { AdVideo, adVideoFrames } from "./Updates2630";

/**
 * Update 40, your own rules as a seventh check, in the light ad look: the ad title frame, the recorded sections on warm
 * paper, and the ad end frame with the CA chip.
 * Recorded on lumeo.technology after the update went live (Worker 311af275): Studio with the sample kit and the sentence
 * "Weekend update: v2 sends exports to the moon"; the team types its rules (banned words, the line every post carries),
 * the post fails the seventh check and says why, the banned word is changed by hand, and Auto-fix in the editor adds the
 * line so all seven pass. Recordings: public/rec/r40/ (not committed), from scripts/record-update40.mjs; stills for the
 * title and end in public/ad/ (the title still cropped to the post and its checks).
 */

const CA = "0x5be717bedbd31be918e7ba830da24b851055454d";
const s = (sec: number) => Math.round(sec * 30);
const part = (file: string, frames: number, from: number, to: number, zoom?: number, origin?: string, rate?: number): Clip =>
  ({ file: `r40/${file}.mp4`, frames, trimStart: s(from), trimEnd: frames - s(to), zoom, origin, rate });
const TAGS = ["Brand kit", "Your rules", "Seven checks"];

export const UPDATE_40 = {
  open: {
    tags: TAGS, lines: ["Your rules.", "On every post."] as [string, string], hero: "ad/u40-open.jpg", heroLabel: "The seventh check",
    card: <ListCard title="YOUR TEAM'S RULES" items={["Banned words", "A line every post carries", "A handle to mention", "A minimum logo size"]} scale={1.35} />,
    heroLeft: 780,
    cta: "Checked next to the six.", url: "lumeo.technology",
  },
  sections: [
    { label: "Brand kit", title: "Write your rules.", accent: ["your rules."], chips: ["Saved with the kit"], clip: part("b40-rules", 938, 1.4, 12.8, 2.1, "0% 50%", 1.4) },
    { label: "Checks", title: "Six of seven, and why.", accent: ["and why."], chips: ["A banned word", "A missing line"], clip: part("b40-rules", 938, 14.8, 21.0, 1.9, "95% 25%") },
    { label: "Studio", title: "Words stay yours.", accent: ["yours."], chips: ["Flagged, never rewritten"], clip: part("b40-rules", 938, 21.8, 26.4, 1.7, "92% 40%") },
    { label: "Editor", title: "One rule left.", accent: ["left."], chips: ["The line is missing"], clip: part("b40-fix", 708, 6.2, 11.0, 1.6, "100% 35%") },
    { label: "Auto-fix", title: "Auto-fix adds the line.", accent: ["the line."], chips: ["Seven of seven"], clip: part("b40-fix", 708, 11.2, 19.5, 1.2, "100% 45%") },
  ],
  end: {
    tags: TAGS, lines: ["Your rules,", "every post."] as [string, string], hero: "ad/u40-end.jpg", heroLabel: "Editor", heroLeft: 780,
    cta: "Set them once, next to your kit.", url: "lumeo.technology/studio", ca: CA,
  },
};

export const UPDATE_40_FRAMES = adVideoFrames(UPDATE_40);
export const Update40: React.FC = () => <AdVideo {...UPDATE_40} />;
