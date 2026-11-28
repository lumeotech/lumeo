import type { Kit } from "./kit.ts";

/**
 * The site's preview canvas shows Lumeo's own brand kit: the Lumeo icon and its palette (ink, paper and two Sunset
 * colors). Each sample post leads with a different kit color, the way real posts would; the colors themselves never
 * change. The lines only say what is true today (docs live, studio in development, CA not published).
 */
export const LUMEO_COLORS = { ink: "#0B0A0A", paper: "#F4F1EA", orange: "#FF6B35", violet: "#7B3FE4" } as const;

const base: Omit<Kit, "colors"> = {
  version: 1,
  name: "Lumeo",
  ticker: "LUMEO",
  logo: { src: "/lumeo-icon.svg", aspect: 1 },
  type: { display: "display", text: "text" },
  rules: { logoClearSpace: 0.5, minTextContrast: 4.5 },
};

export type SamplePost = Kit & { id: string; label: string; line: string };

const { ink, paper, orange, violet } = LUMEO_COLORS;

export const SAMPLE_POSTS: SamplePost[] = [
  {
    ...base, id: "launch", label: "Launch", line: "Lumeo is still building: follow along",
    colors: [{ role: "ground", value: ink }, { role: "accent", value: orange }, { role: "text", value: paper }, { role: "extra", value: violet }],
  },
  {
    ...base, id: "docs", label: "Docs", line: "The docs are live: how Lumeo keeps one brand",
    colors: [{ role: "ground", value: violet }, { role: "accent", value: orange }, { role: "text", value: paper }, { role: "extra", value: ink }],
  },
  {
    ...base, id: "studio", label: "Studio", line: "Studio in development: brand kit and images first",
    colors: [{ role: "ground", value: paper }, { role: "accent", value: violet }, { role: "text", value: ink }, { role: "extra", value: orange }],
  },
];
