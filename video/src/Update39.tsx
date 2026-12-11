import React from "react";
import type { Clip } from "./AdFrame";
import { ListCard } from "./AdFrame";
import { AdVideo, adVideoFrames } from "./Updates2630";

/**
 * Update 39, a kit from your link, in the light ad look: the ad title frame, the recorded sections on warm paper, and
 * the ad end frame with the CA chip.
 * Recorded on lumeo.technology after the update went live (Worker c2de1439): a fresh visitor pastes lumeo.technology on
 * the home page, Studio reads it into a kit to review (logos, the four colors with where each came from, the fonts, a
 * post in the kit that passes the six checks), saves it and writes the first post; then the same from an X handle
 * (@lumeotechnology). Lumeo's own site and handle, so no other brand is shown. Recordings: public/rec/r39/ (not committed),
 * from scripts/record-update39.mjs; stills for the title and end in public/ad/.
 */

const CA = "0x5be717bedbd31be918e7ba830da24b851055454d";
const s = (sec: number) => Math.round(sec * 30);
const part = (file: string, total: number, from: number, to: number, zoom?: number, origin?: string): Clip => {
  const frames = Math.floor(total * 30);
  return { file: `r39/${file}.mp4`, frames, trimStart: s(from), trimEnd: frames - s(to), zoom, origin };
};

export const UPDATE_39 = {
  open: {
    tags: ["Brand kit", "From your link", "Six checks"], lines: ["Paste your link.", "Get your kit."] as [string, string], hero: "ad/u39-open.jpg", heroLabel: "Kit from your link",
    card: <ListCard title="READ FROM YOUR SITE" items={["Your logo, ranked", "Colors, exact or sampled", "Fonts Lumeo can load", "How the site talks"]} scale={1.35} />,
    heroLeft: 780,
    cta: "A brand kit in under a minute.", url: "lumeo.technology",
  },
  sections: [
    { label: "Home", title: "Paste your link.", accent: ["your link."], chips: ["A website or an X handle"], clip: part("b39-site", 36.8, 1.6, 7.0, 1.5, "78% 52%") },
    { label: "Studio", title: "Read in a second.", accent: ["a second."], chips: ["Nothing is stored"], clip: part("b39-site", 36.8, 7.0, 12.4, 1.1, "50% 30%") },
    { label: "Colors", title: "Each color, with its source.", accent: ["its source."], chips: ["Exact from CSS", "Sampled from the logo"], clip: part("b39-site", 36.8, 12.6, 19.0, 1.6, "48% 28%") },
    { label: "Type and checks", title: "Fonts, then the checks.", accent: ["the checks."], chips: ["Passes all six"], clip: part("b39-site", 36.8, 19.2, 24.8, 1.3, "62% 45%") },
    { label: "Studio", title: "Save it. Write the post.", accent: ["the post."], chips: ["In your new kit"], clip: part("b39-site", 36.8, 27.8, 34.6, 1.2, "55% 25%") },
    { label: "X handle", title: "Or start from X.", accent: ["from X."], chips: ["No login"], clip: part("b39-x", 16.1, 0.6, 5.4, 1.4, "18% 45%") },
    { label: "X handle", title: "Colors from your pictures.", accent: ["your pictures."], chips: ["Profile picture", "Header image"], clip: part("b39-x", 16.1, 6.0, 11.8, 1.25, "50% 30%") },
  ],
  end: {
    tags: ["Brand kit", "From your link", "Six checks"], lines: ["Your link in,", "your kit out."] as [string, string], hero: "ad/u39-end.jpg", heroLabel: "Studio", heroLeft: 780,
    cta: "Then write what happened.", url: "lumeo.technology/studio", ca: CA,
  },
};

export const UPDATE_39_FRAMES = adVideoFrames(UPDATE_39);
export const Update39: React.FC = () => <AdVideo {...UPDATE_39} />;
