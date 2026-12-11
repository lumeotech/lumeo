import React from "react";
import type { Clip } from "./AdFrame";
import { ListCard } from "./AdFrame";
import { AdVideo, adVideoFrames } from "./Updates2630";

/**
 * Community designs, in the light ad look of updates 26 to 30: the ad title frame, the recorded sections on warm
 * paper, and the ad end frame with the CA chip.
 * Recorded on lumeo.technology after the update went live, as a made-up team (Orbit) with its own kit: the gallery
 * with its filters and the "Shown in" kit switch, "Use this design" and the design in Studio, then the share page with
 * what is taken out and the sign-in it asks for (nothing was shared or reported). Recordings: public/rec/rcom/ (not
 * committed), from scripts/record-community.mjs; stills for the title and end in public/ad/.
 */

const CA = "0x5be717bedbd31be918e7ba830da24b851055454d";
const s = (sec: number) => Math.round(sec * 30);
const part = (file: string, total: number, from: number, to: number, zoom?: number, origin?: string): Clip => {
  const frames = Math.floor(total * 30);
  return { file: `rcom/${file}.mp4`, frames, trimStart: s(from), trimEnd: frames - s(to), zoom, origin };
};
const GALLERY = 24.4, TAKE = 17.3, SHARE = 20.0;

export const COMMUNITY = {
  open: {
    tags: ["Community", "Your kit", "Six checks"], lines: ["Their layout.", "Your brand."] as [string, string], hero: "ad/com-open.jpg", heroLabel: "Community",
    card: <ListCard title="COMMUNITY DESIGNS" items={["Teams share a layout", "You take it in one click", "It is drawn in your kit"]} scale={1.35} />,
    heroLeft: 780,
    cta: "For teams that post daily.", url: "lumeo.technology/community",
  },
  sections: [
    { label: "Community", title: "Other teams' layouts.", accent: ["layouts."], chips: ["Shared by teams", "Never their brand"], clip: part("bcom-gallery", GALLERY, 0.5, 3.6, 1.35, "25% 30%") },
    { label: "Gallery", title: "Find the right one.", accent: ["right one."], chips: ["Card type", "Format", "Tag"], clip: part("bcom-gallery", GALLERY, 6.0, 9.6, 1.2, "35% 100%") },
    { label: "Gallery", title: "Shown in your kit.", accent: ["your kit."], chips: ["Your logo, colors, type"], clip: part("bcom-gallery", GALLERY, 16.2, 22.4, 1.1, "50% 55%") },
    { label: "Take", title: "Use this design.", accent: ["this design."], chips: ["Into My templates"], clip: part("bcom-take", TAKE, 1.0, 5.6, 1.45, "50% 45%") },
    { label: "Studio", title: "Ready for your news.", accent: ["your news."], chips: ["Six checks still apply"], clip: part("bcom-take", TAKE, 9.5, 16.5, 1.2, "50% 45%") },
    { label: "Share", title: "Share the layout.", accent: ["layout."], chips: ["What others get, first"], clip: part("bcom-share", SHARE, 0.4, 4.2, 1.35, "62% 30%") },
    { label: "Share", title: "Your brand stays yours.", accent: ["stays yours."], chips: ["Words taken out", "Logo becomes a slot"], clip: part("bcom-share", SHARE, 12.4, 15.8, 1.5, "72% 32%") },
    { label: "Share", title: "Signed in, checked.", accent: ["checked."], chips: ["Five a day", "Report button"], clip: part("bcom-share", SHARE, 16.0, 19.6, 1.35, "22% 62%") },
  ],
  end: {
    tags: ["Community", "Your kit", "Six checks"], lines: ["Take a layout,", "keep your brand."] as [string, string], hero: "ad/com-end.jpg", heroLabel: "Community", heroLeft: 780,
    cta: "Free to take. Drawn in your kit.", url: "lumeo.technology/community", ca: CA,
  },
};

export const COMMUNITY_FRAMES = adVideoFrames(COMMUNITY);
export const Community: React.FC = () => <AdVideo {...COMMUNITY} />;
