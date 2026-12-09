import React from "react";
import { AbsoluteFill, Sequence } from "remotion";
import { AD_OVERLAP, AdFrame, type AdFrameProps, AdSection, type AdSectionProps, type Clip, ListCard, adSectionLen } from "./AdFrame";

/**
 * Updates 26 to 30, shipped 2026-12-09 (Worker d72ed7cd), one 16:9 video each in the light ad look: an ad title frame,
 * the recorded sections on warm paper, and an ad end frame with the CA chip.
 * - 26 (homepage and /use-cases) and 29 (/v) were recorded on lumeo.technology.
 * - 27, 27b, 28 and 30 need a Hub, and no project has published one yet, so they were recorded on the demo Hub of a local
 *   preview of the same code (next dev without a database: /b/demo, reading vercel/next.js for its Build Record). Their
 *   badge says so. The Telegram bot (29) is not switched on yet, so its video shows /v, the page a bot reply links to,
 *   never a bot chat.
 * Recordings live in public/rec/r2630/ (not committed: 136 MB), stills for the title and end in public/ad/.
 */

const CA = "0x5be717bedbd31be918e7ba830da24b851055454d";
const s = (sec: number) => Math.round(sec * 30);
const LOCAL = "Demo Hub · local preview of lumeo.technology";

/** A part of a recording, given the clip's length and the seconds to keep. */
const part = (file: string, total: number, from: number, to: number, zoom?: number, origin?: string, badge?: string): Clip => {
  const frames = Math.floor(total * 30);
  return { file: `r2630/${file}.mp4`, frames, trimStart: s(from), trimEnd: frames - s(to), zoom, origin, badge };
};

type AdVideoProps = { open: AdFrameProps; sections: AdSectionProps[]; end: AdFrameProps };

const AD_OPEN = 96;
const END = 165;
const timeline = (p: AdVideoProps) => {
  const starts = p.sections.reduce<number[]>((a, x, i) => [...a, i === 0 ? AD_OPEN - AD_OVERLAP : a[i - 1] + adSectionLen(p.sections[i - 1]) - AD_OVERLAP], []);
  const endAt = starts[starts.length - 1] + adSectionLen(p.sections[p.sections.length - 1]) - AD_OVERLAP;
  return { starts, endAt, total: endAt + END };
};
export const adVideoFrames = (p: AdVideoProps) => timeline(p).total;

/** Each scene slides up to reveal the next beneath it, so later scenes are drawn first. */
export const AdVideo: React.FC<AdVideoProps> = (p) => {
  const { starts, endAt } = timeline(p);
  return (
    <AbsoluteFill style={{ background: "#F5F2EC", overflow: "hidden" }}>
      <Sequence from={endAt}><AdFrame {...p.end} /></Sequence>
      {p.sections.map((x, i) => [x, i] as const).reverse().map(([x, i]) => <Sequence key={i} from={starts[i]} durationInFrames={adSectionLen(x)}><AdSection s={x} /></Sequence>)}
      <Sequence durationInFrames={AD_OPEN}><AdFrame {...p.open} fadeOutAt={AD_OPEN} fadeOut={AD_OVERLAP} /></Sequence>
    </AbsoluteFill>
  );
};

const card = (title: string, items: string[]) => <ListCard title={title} items={items} scale={1.35} />;

/* ---------- 26: what Lumeo is for, and eight use cases ---------- */
export const UPDATE_26: AdVideoProps = {
  open: { tags: ["Homepage", "Use cases", "Studio"], lines: ["Lock it. Say it.", "Post it, with proof."], hero: "ad/u26-open.jpg", heroLabel: "Home", card: card("THREE STEPS", ["Lock your brand", "Say what happened", "Post it, with proof"]), cta: "Eight use cases, one click each.", url: "lumeo.technology/use-cases" },
  sections: [
    { label: "Homepage", title: "Three steps, up front.", accent: ["up front."], chips: ["Lock", "Say", "Post"], clip: part("b26-home", 19.53, 2.0, 12.2, 1.25, "50% 30%") },
    { label: "Make, Check, Prove", title: "Make it. Check it. Prove it.", accent: ["Prove it."], clip: part("b26-home", 19.53, 12.4, 19.3, 1.2, "50% 35%") },
    { label: "Use cases", title: "Eight posts, ready.", accent: ["ready."], chips: ["Real layouts", "Six checks passed"], clip: part("b26-cases", 83.73, 1.6, 13.0, 1.2, "50% 30%") },
    { label: "Make this", title: "One click into Studio.", accent: ["Studio."], chips: ["Same words and format"], clip: part("b26-cases", 83.73, 13.0, 21.0, 1.2, "50% 30%") },
  ],
  end: { tags: ["Use cases", "Make this", "Studio"], lines: ["Eight posts,", "ready in your brand."], hero: "ad/u26-end.jpg", heroLabel: "Use cases", heroLeft: 780, cta: "Open one in Studio.", url: "lumeo.technology/use-cases", ca: CA },
};

/* ---------- 27: the Hub, one official brand page ---------- */
export const UPDATE_27: AdVideoProps = {
  open: { tags: ["Hub", "Brand kit", "Verified"], lines: ["One official page", "for your brand."], hero: "ad/u27-open.jpg", heroLabel: "Hub", card: card("THE HUB", ["Logo files", "Colors and type", "Verified by Lumeo"]), cta: "Logo files, colors, checked posts.", url: "lumeo.technology/hub" },
  sections: [
    { label: "Hub", title: "The kit, in one place.", accent: ["one place."], chips: ["Logo files", "Colors", "Type"], clip: part("b27-hub", 22.5, 2.6, 14.3, 1.3, "50% 20%", LOCAL) },
    { label: "Verified", title: "Verified by Lumeo.", accent: ["by Lumeo."], chips: ["A badge for your site"], clip: part("b27-hub", 22.5, 15.0, 22.2, 1.3, "40% 30%", LOCAL) },
    { label: "Domain", title: "Proven by your domain.", accent: ["your domain."], chips: ["DNS TXT or a meta tag"], clip: part("b27-domain", 19.83, 6.0, 19.6, 1.3, "60% 25%", LOCAL) },
  ],
  end: { tags: ["Hub", "Domain", "Verified"], lines: ["Only your domain", "can publish it."], hero: "ad/u27-end.jpg", heroLabel: "Hub", heroLeft: 780, cta: "Make your project's Hub.", url: "lumeo.technology/hub", ca: CA },
};

/* ---------- 27b: the Build Record on the Hub ---------- */
export const UPDATE_27B: AdVideoProps = {
  open: { tags: ["Build Record", "GitHub", "Robinhood Chain"], lines: ["You ship.", "Lumeo keeps the record."], hero: "ad/u27b-open.jpg", heroLabel: "Build Record", card: card("BUILD RECORD", ["Releases", "Commits", "Contracts"]), cta: "Every entry linked to its source.", url: "lumeo.technology/hub" },
  sections: [
    { label: "Build Record", title: "Every ship, on record.", accent: ["on record."], chips: ["Releases", "Commits", "Contracts"], clip: part("b27b-record", 21.47, 4.6, 12.6, 1.3, "45% 30%", LOCAL) },
    { label: "Ship page", title: "A post for each one.", accent: ["each one."], chips: ["QR to its page", "PNG and receipt"], clip: part("b27b-record", 21.47, 12.8, 21.3, 1.3, "45% 20%", LOCAL) },
  ],
  end: { tags: ["Build Record", "Ship page", "Proof"], lines: ["Every ship,", "a post with proof."], hero: "ad/u27b-end.jpg", heroLabel: "Ship", heroLeft: 780, cta: "Caption, PNG and receipt.", url: "lumeo.technology/hub", ca: CA },
};

/* ---------- 28: community remix ---------- */
export const UPDATE_28: AdVideoProps = {
  open: { tags: ["Remix", "Hub", "Six checks"], lines: ["Your community,", "in your kit."], hero: "ad/u28-open.jpg", heroLabel: "Remix", card: card("REMIX", ["Locked kit", "Six checks", "Team approves"]), cta: "The team approves what shows.", url: "lumeo.technology/hub" },
  sections: [
    { label: "Make one", title: "Anyone makes one.", accent: ["makes one."], chips: ["Locked kit", "Six checks"], clip: part("b28-remix", 45.93, 9.0, 22.5, 1.35, "45% 20%", LOCAL) },
    { label: "Approve", title: "The team approves.", accent: ["approves."], chips: ["Nothing shows before"], clip: part("b28-remix", 45.93, 31.3, 38.5, 1.35, "40% 30%", LOCAL) },
    { label: "Community", title: "Shown, with credit.", accent: ["with credit."], clip: part("b28-wall", 11.17, 3.6, 11.0, 1.35, "30% 30%", LOCAL) },
  ],
  end: { tags: ["Remix", "Approve", "Credit"], lines: ["Remixed, checked,", "approved."], hero: "ad/u28-end.jpg", heroLabel: "Community", heroLeft: 780, cta: "With credit to who made it.", url: "lumeo.technology/hub", ca: CA },
};

/* ---------- 29: the Telegram bot's visual page /v (the bot itself is not switched on yet) ---------- */
export const UPDATE_29: AdVideoProps = {
  open: { tags: ["Telegram", "Six checks", "/v"], lines: ["Send a sentence.", "Get the visual."], hero: "ad/u29-open.jpg", heroLabel: "Visual", card: card("THE REPLY", ["A checked visual", "Its caption", "A proof QR from a tx"]), cta: "Checked, with its caption.", url: "lumeo.technology" },
  sections: [
    { label: "/v", title: "A checked visual, at a link.", accent: ["at a link."], chips: ["Passes the six checks"], clip: part("b29-v", 82.87, 1.5, 9.6, 1.4, "50% 15%") },
    { label: "Layouts", title: "Another layout.", accent: ["layout."], chips: ["Download PNG"], clip: part("b29-v", 82.87, 9.6, 16.9, 1.4, "50% 15%") },
    { label: "Studio", title: "Edit it in Studio.", accent: ["Studio."], clip: part("b29-v", 82.87, 16.9, 23.0, 1.2, "50% 30%") },
  ],
  end: { tags: ["Telegram", "/v", "Studio"], lines: ["Lumeo,", "on Telegram."], hero: "ad/u29-end.jpg", heroLabel: "Studio", heroLeft: 780, cta: "/kit uses your Hub's kit.", url: "lumeo.technology", ca: CA },
};

/* ---------- 30: Autopilot v1, drafts only ---------- */
export const UPDATE_30: AdVideoProps = {
  open: { tags: ["Autopilot", "Drafts", "Design"], lines: ["You ship.", "Lumeo drafts it."], hero: "ad/u30-open.jpg", heroLabel: "Drafts", card: card("DRAFTS", ["Visual in your kit", "Caption from the source", "You post it"]), cta: "You review, edit and post.", url: "lumeo.technology/hub" },
  sections: [
    { label: "Ship page", title: "Any ship, a draft.", accent: ["a draft."], chips: ["Add to Drafts"], clip: part("b30-drafts", 40.1, 7.0, 14.6, 1.3, "50% 20%", LOCAL) },
    { label: "Drafts", title: "Review the caption.", accent: ["caption."], chips: ["Copy caption", "Mark it posted"], clip: part("b30-drafts", 40.1, 20.0, 30.0, 1.25, "30% 40%", LOCAL) },
    { label: "Design", title: "Open it in Design.", accent: ["Design."], chips: ["In the Hub's kit"], clip: part("b30-drafts", 40.1, 33.8, 39.9, undefined, undefined, LOCAL) },
  ],
  end: { tags: ["Autopilot", "Drafts only", "You post"], lines: ["Nothing goes out", "without you."], hero: "ad/u30-end.jpg", heroLabel: "Design", heroLeft: 780, cta: "Lumeo never posts by itself.", url: "lumeo.technology/hub", ca: CA },
};

export const UPDATE_26_FRAMES = adVideoFrames(UPDATE_26);
export const UPDATE_27_FRAMES = adVideoFrames(UPDATE_27);
export const UPDATE_27B_FRAMES = adVideoFrames(UPDATE_27B);
export const UPDATE_28_FRAMES = adVideoFrames(UPDATE_28);
export const UPDATE_29_FRAMES = adVideoFrames(UPDATE_29);
export const UPDATE_30_FRAMES = adVideoFrames(UPDATE_30);

export const Update26: React.FC = () => <AdVideo {...UPDATE_26} />;
export const Update27: React.FC = () => <AdVideo {...UPDATE_27} />;
export const Update27b: React.FC = () => <AdVideo {...UPDATE_27B} />;
export const Update28: React.FC = () => <AdVideo {...UPDATE_28} />;
export const Update29: React.FC = () => <AdVideo {...UPDATE_29} />;
export const Update30: React.FC = () => <AdVideo {...UPDATE_30} />;
