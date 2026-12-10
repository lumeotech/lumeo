import React from "react";
import type { Clip } from "./AdFrame";
import { ListCard } from "./AdFrame";
import { AdVideo, adVideoFrames } from "./Updates2630";

/**
 * Update 36, What is Lumeo, in the light ad look of updates 26 to 30: the ad title frame, the recorded sections on
 * warm paper, and the ad end frame with the CA chip.
 * Recorded on lumeo.technology after the update went live: the hero's one-line answer, the "What is Lumeo" section
 * (the same three posts in three kits and in one kit, and the five words), then Studio's first-run guide done step by
 * step by a fresh visitor (logo, sentence, a downloaded PNG). Recordings: public/rec/r36/ (not committed), from
 * scripts/record-update36.mjs; stills for the title and end in public/ad/.
 */

const CA = "0x5be717bedbd31be918e7ba830da24b851055454d";
const s = (sec: number) => Math.round(sec * 30);
const part = (file: string, total: number, from: number, to: number, zoom?: number, origin?: string): Clip => {
  const frames = Math.floor(total * 30);
  return { file: `r36/${file}.mp4`, frames, trimStart: s(from), trimEnd: frames - s(to), zoom, origin };
};

export const UPDATE_36 = {
  open: {
    tags: ["Brand studio", "Six checks", "Proof"], lines: ["One kit.", "Every post."] as [string, string], hero: "ad/u36-open.jpg", heroLabel: "Home",
    card: <ListCard title="LUMEO IN THREE STEPS" items={["Set your brand once", "Write what happened", "Download a checked post"]} scale={1.35} />,
    heroLeft: 780,
    cta: "For teams that post daily.", url: "lumeo.technology",
  },
  sections: [
    { label: "Home", title: "Lumeo, in one line.", accent: ["one line."], chips: ["Right under the headline"], clip: part("b36-home", 15.2, 0.6, 3.8, 1.45, "50% 52%") },
    { label: "What is Lumeo", title: "Same posts, one kit.", accent: ["one kit."], chips: ["Three kits vs one", "Real engine output"], clip: part("b36-home", 15.2, 5.0, 9.6, 1.15, "50% 72%") },
    { label: "Words", title: "Five words, explained.", accent: ["explained."], chips: ["Brand kit", "Six brand checks", "Proof", "Hub"], clip: part("b36-home", 15.2, 10.6, 15.0, 1.5, "50% 25%") },
    { label: "Studio", title: "Add your logo.", accent: ["your logo."], chips: ["Its colors are read"], clip: part("b36-studio", 26.2, 1.6, 7.0, 1.5, "15% 60%") },
    { label: "Studio", title: "Write what happened.", accent: ["happened."], chips: ["One sentence"], clip: part("b36-studio", 26.2, 13.2, 17.8, 1.35, "80% 50%") },
    { label: "Studio", title: "Download a checked post.", accent: ["checked post."], chips: ["Passed all six checks"], clip: part("b36-studio", 26.2, 18.0, 21.8, 1.5, "85% 60%") },
    { label: "Studio", title: "Three steps, done.", accent: ["done."], chips: ["First-run guide"], clip: part("b36-studio", 26.2, 22.3, 25.8, 1.22, "20% 10%") },
  ],
  end: {
    tags: ["Brand kit", "Six checks", "Proof"], lines: ["Start with", "your logo."] as [string, string], hero: "ad/u36-end.jpg", heroLabel: "What is Lumeo", heroLeft: 780,
    cta: "Three steps to your first post.", url: "lumeo.technology/studio", ca: CA,
  },
};

export const UPDATE_36_FRAMES = adVideoFrames(UPDATE_36);
export const Update36: React.FC = () => <AdVideo {...UPDATE_36} />;
