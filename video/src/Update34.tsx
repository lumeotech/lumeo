import React from "react";
import type { Clip } from "./AdFrame";
import { ListCard } from "./AdFrame";
import { AdVideo, adVideoFrames } from "./Updates2630";

/**
 * Update 34, Languages, wider, in the light ad look of updates 26 to 30: the ad title frame, the recorded sections on
 * warm paper, and the ad end frame with the CA chip.
 * Recorded on a local preview of the same code (next dev, AI off, so the words are typed in by hand as the page asks):
 * Studio's Languages card making Spanish, Japanese, Arabic, Thai and Hindi versions and downloading them as one ZIP,
 * then Design making four language frames and downloading them as one ZIP. Every section's badge says so.
 * Recordings: public/rec/r34/ (not committed), from scripts/record-update34.mjs; stills for the title and end in public/ad/.
 */

const CA = "0x5be717bedbd31be918e7ba830da24b851055454d";
const s = (sec: number) => Math.round(sec * 30);
const LOCAL = "Local preview of lumeo.technology";
const part = (file: string, total: number, from: number, to: number, zoom?: number, origin?: string): Clip => {
  const frames = Math.floor(total * 30);
  return { file: `r34/${file}.mp4`, frames, trimStart: s(from), trimEnd: frames - s(to), zoom, origin, badge: LOCAL };
};

export const UPDATE_34 = {
  open: {
    tags: ["Studio", "Design", "14 languages"], lines: ["One post.", "Every language."] as [string, string], hero: "ad/u34-open.jpg", heroLabel: "Studio",
    card: <ListCard title="NEW SCRIPTS" items={["Japanese, Korean, Chinese", "Hindi and Thai", "Arabic, right to left"]} scale={1.35} />,
    cta: "Figures stay exactly as written.", url: "lumeo.technology/studio",
  },
  sections: [
    { label: "Studio", title: "Every language in one step.", accent: ["one step."], chips: ["Same checks per language"], clip: part("b34-studio", 62.0, 11, 22, 2.6, "96% 50%") },
    { label: "Scripts", title: "Each script, its own typeface.", accent: ["its own typeface."], chips: ["Arabic reads right to left", "Loaded only when used"], clip: part("b34-studio", 62.0, 50, 61.4, 2.6, "96% 58%") },
    { label: "Design", title: "A checked frame per language.", accent: ["per language."], chips: ["Six checks each"], clip: part("b34-design", 49.5, 38.5, 44.2, 1.6, "50% 45%") },
    { label: "Download", title: "Every language, one ZIP.", accent: ["one ZIP."], chips: ["From Studio and Design"], clip: part("b34-design", 49.5, 44, 49.3, 1.7, "100% 70%") },
  ],
  end: {
    tags: ["14 languages", "Right to left", "One ZIP"], lines: ["Same brand,", "every language."] as [string, string], hero: "ad/u34-end.jpg", heroLabel: "Design", heroLeft: 780,
    cta: "Post it everywhere you post.", url: "lumeo.technology/studio", ca: CA,
  },
};

export const UPDATE_34_FRAMES = adVideoFrames(UPDATE_34);
export const Update34: React.FC = () => <AdVideo {...UPDATE_34} />;
