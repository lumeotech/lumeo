import React from "react";
import type { Clip } from "./AdFrame";
import { ListCard } from "./AdFrame";
import { AdVideo, adVideoFrames } from "./Updates2630";

/**
 * The new lumeo.technology home (a calmer navbar, one hero, seven sections) in the light ad look: the ad title frame,
 * the recorded sections on warm paper, and the ad end frame with the CA chip.
 * Recorded on lumeo.technology after it went live (Worker 723ead6d) as a fresh visitor: the hero's entrance, More in
 * the navbar, then a scroll through the kit, the proof, use cases and the closing call. The header's CA chip is hidden
 * in the recording. Recording: public/rec/rh/ (not committed), from scripts/record-home.mjs; stills in public/ad/.
 */

const CA = "0x5be717bedbd31be918e7ba830da24b851055454d";
const s = (sec: number) => Math.round(sec * 30);
const TOTAL = 39.8;
const part = (from: number, to: number, zoom?: number, origin?: string): Clip => {
  const frames = Math.floor(TOTAL * 30);
  return { file: "rh/rh-home.mp4", frames, trimStart: s(from), trimEnd: frames - s(to), zoom, origin };
};

export const HOME_NEW = {
  open: {
    tags: ["lumeo.technology", "New home", "Brand studio"], lines: ["A new home,", "one clear story."] as [string, string], hero: "ad/uhome-open.jpg", heroLabel: "Home",
    card: <ListCard title="THE NEW HOME" items={["Three links and More", "One headline, one picture", "Seven sections, in order", "Both buttons on a phone's first screen"]} scale={1.35} />,
    heroLeft: 780,
    cta: "The same promise, easier to read.", url: "lumeo.technology",
  },
  sections: [
    { label: "Hero", title: "One line, one picture.", accent: ["one picture."], chips: ["Brand studio first", "Studio as it runs today"], clip: part(0.9, 6.6) },
    { label: "Navbar", title: "Three links and More.", accent: ["and More."], chips: ["One button: Open Studio"], clip: part(6.7, 11.3, 1.4, "62% 0%") },
    { label: "The core", title: "One kit, every format.", accent: ["every format."], chips: ["Real layouts", "Six checks"], clip: part(13.1, 17.0) },
    { label: "The proof", title: "Then the proof.", accent: ["the proof."], chips: ["Make, Check, Prove", "Onchain figures with a QR"], clip: part(18.6, 24.2) },
    { label: "The post", title: "Then the post.", accent: ["the post."], chips: ["Use cases", "Make this opens Studio"], clip: part(25.7, 28.3) },
    { label: "First step", title: "Start with your logo.", accent: ["your logo."], chips: ["Or paste your link"], clip: part(35.8, 39.4, 1.2, "50% 55%") },
  ],
  end: {
    tags: ["lumeo.technology", "New home", "Brand studio"], lines: ["Brand studio first.", "Proof right after."] as [string, string], hero: "ad/uhome-end.jpg", heroLabel: "Start with your logo", heroLeft: 780,
    cta: "See the new home.", url: "lumeo.technology", ca: CA,
  },
};

export const HOME_NEW_FRAMES = adVideoFrames(HOME_NEW);
export const HomeNew: React.FC = () => <AdVideo {...HOME_NEW} />;
