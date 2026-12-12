// Lumeo's own updates in the locked "Data update" series (update 49b), shared by the stills entry (index-series.tsx) and
// the intro video (SeriesIntro.tsx). Figures come from the shipped notes and the code, exactly as checked.
import { staticFile } from "remotion";
import type { Series, Slots } from "../../src/lib/brand-series.ts";
import { SAMPLE_KIT, type Kit } from "../../src/lib/kit.ts";

export const LUMEO: Kit = {
  ...SAMPLE_KIT,
  logo: { src: staticFile("series/lumeo-logo-on-dark.svg"), aspect: 901 / 320 },
  colors: [...SAMPLE_KIT.colors, { role: "extra", value: "#E0348C" }],
};
export const LUMEO_UPDATES: Series = { id: "lumeo-updates", name: "Lumeo updates", template: "data-update", kitId: "lumeo", pace: "standard", transition: "pixel" };
const END = { url: "lumeo.technology", ca: "0x5be717bedbd31be918e7ba830da24b851055454d" };

export const U48: Slots = {
  kicker: "Lumeo · Update 48", line1: "One post,", line2: "every feed.", source: "Lumeo API · /api/v1/formats",
  rows: [
    { label: "Post formats in the studio", value: "13", href: "https://lumeo.technology/api/v1/formats", from: "read" },
    { label: "New this update", value: "5", href: null, from: "typed" },
    { label: "Checks on every post", value: "7", href: null, from: "typed" },
  ],
  takeaway: "Pick All formats and download every size in one ZIP, each with its receipt.", ...END,
};
export const U46: Slots = {
  kicker: "Lumeo · Update 46", line1: "Lumeo inside", line2: "your AI assistant.", source: "Lumeo API · /api/mcp",
  rows: [
    { label: "Tools for assistants", value: "3", href: "https://lumeo.technology/docs#mcp", from: "typed" },
    { label: "Tool calls an hour, no key", value: "300", href: null, from: "typed" },
    { label: "MCP protocol version", value: "2025-11-25", href: null, from: "typed" },
  ],
  takeaway: "Ask your assistant for a post and it comes back checked against your kit.", ...END,
};
// This update: 4 quick templates (BV_TEMPLATES), 3 formats (BV_FORMATS), 7 checks per key frame for the Lumeo kit, 4 key frames.
export const U49: Slots = {
  kicker: "Lumeo · Update 49", line1: "Brand video,", line2: "in series.", source: "Lumeo Studio · Brand video",
  rows: [
    { label: "Quick video templates", value: "4", href: null, from: "typed" },
    { label: "Video formats", value: "3", href: null, from: "typed" },
    { label: "Checks on every key frame", value: "7", href: null, from: "typed" },
    { label: "Key frames per video", value: "4", href: null, from: "typed" },
  ],
  takeaway: "Set the format up once, then each update is only words and numbers.", ...END,
};
