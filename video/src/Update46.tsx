import React from "react";
import { AdFrame, ListCard, type Clip } from "./AdFrame";
import { AdVideo, adVideoFrames } from "./Updates2630";

/**
 * Update 46, Lumeo inside AI assistants, in the light ad look: one still, and one 16:9 video (the ad title frame, the
 * recorded sections on warm paper, the ad end frame with the CA chip).
 * Recorded on lumeo.technology after the update went live (Worker 04b64923), by scripts/record-update46.mjs:
 * - b46-docs: the live docs, the "AI assistants (MCP)" section, its connector URL copied, the config and the tools.
 * - b46-calls: scripts/mcp-calls.html making real JSON-RPC calls to https://lumeo.technology/api/mcp (initialize,
 *   tools/list, make_post, the image from its link, check_post). No chat is shown: each request and its live answer.
 * Recordings: public/rec/r46/ (not committed); stills for the title and end in public/ad/.
 */

const CA = "0x5be717bedbd31be918e7ba830da24b851055454d";
const s = (sec: number) => Math.round(sec * 30);
const part = (file: string, total: number, from: number, to: number, zoom?: number, origin?: string, badge?: string): Clip => {
  const frames = Math.floor(total * 30);
  return { file: `r46/${file}.mp4`, frames, trimStart: s(from), trimEnd: frames - s(to), zoom, origin, badge };
};
const CALLS = "Live calls to lumeo.technology/api/mcp";
const checks = <ListCard title="MAKE_POST: SIX CHECKS" items={["Logo integrity", "Clear space", "Color accuracy", "Text contrast", "Safe area", "Text limits"]} scale={1.3} />;

export const UPDATE_46 = {
  open: {
    tags: ["Update 46", "MCP", "Claude, ChatGPT"], lines: ["Ask your assistant.", "Get an on-brand post."] as [string, string],
    hero: "ad/u46-docs.jpg", heroLabel: "Docs: AI assistants", heroLeft: 700, card: checks,
    cta: "One URL in your assistant.", url: "lumeo.technology/docs",
  },
  sections: [
    { label: "Docs", title: "Add Lumeo with one URL.", accent: ["one URL."], chips: ["Claude", "ChatGPT", "Any MCP client"], clip: part("b46-docs", 23.8, 1.2, 12.0, 1.15, "45% 30%") },
    { label: "mcp.json", title: "Or paste one config.", accent: ["one config."], chips: ["Cursor", "Claude Code"], clip: part("b46-docs", 23.8, 13.0, 17.0, 1.3, "45% 30%") },
    { label: "Tools", title: "Three tools, kept small.", accent: ["kept small."], chips: ["list_kits", "make_post", "check_post"], clip: part("b46-docs", 23.8, 17.5, 23.4, 1.25, "45% 45%") },
    { label: "make_post", title: "Ask for a post.", accent: ["a post."], chips: ["One sentence", "Your kit"], clip: part("b46-calls", 19.3, 0.6, 8.8, 1.15, "25% 75%", CALLS) },
    { label: "The image", title: "Back comes the image.", accent: ["the image."], chips: ["Six checks passed"], clip: part("b46-calls", 19.3, 8.6, 13.8, 1.0, "50% 50%", CALLS) },
    { label: "check_post", title: "Or check the words first.", accent: ["the words first."], chips: ["Says what fails"], clip: part("b46-calls", 19.3, 13.8, 19.0, 1.15, "25% 95%", CALLS) },
  ],
  end: {
    tags: ["Update 46", "MCP", "Claude, ChatGPT"], lines: ["Your kit,", "inside your assistant."] as [string, string],
    hero: "ad/u46-end.jpg", heroLabel: "Live calls", heroLeft: 700,
    cta: "Add it in a minute.", url: "lumeo.technology/docs", ca: CA,
  },
};

export const UPDATE_46_FRAMES = adVideoFrames(UPDATE_46);
export const Update46: React.FC = () => <AdVideo {...UPDATE_46} />;

/** The post's still: the title frame alone (brand/x/updates-40-48/update-46.png). */
export const Update46Still: React.FC = () => <AdFrame {...UPDATE_46.open} />;
