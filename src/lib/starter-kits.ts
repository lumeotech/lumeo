import type { FontKey } from "./kit.ts";

/**
 * Ready-made kits: complete starting points (an invented mark, four colors in role order, two typefaces) that a
 * person adds to their kit list in one click and then makes their own. Every kit passes the six brand checks in every
 * format (tests/starter-kits.test.ts). The marks are original shapes under /public/kits; none is a real brand.
 */
export type StarterKit = {
  id: string;
  name: string;
  /** One line on what the kit suits. */
  note: string;
  /** ground, accent, text, extra */
  colors: [string, string, string, string];
  display: FontKey;
  body: FontKey;
  logo: { src: string; aspect: number; name: string };
};

export const STARTER_KITS: StarterKit[] = [
  {
    id: "midnight", name: "Midnight", note: "Dark and calm, for releases and changelogs",
    colors: ["#0D1B2A", "#3DDC97", "#F2F5FA", "#5B8CFF"], display: "display", body: "text",
    logo: { src: "/kits/midnight.svg", aspect: 1, name: "midnight.svg" },
  },
  {
    id: "paper", name: "Paper", note: "Light and editorial, for recaps and long reads",
    colors: ["#F6F1E7", "#D9480F", "#1C1917", "#2B59C3"], display: "display", body: "text",
    logo: { src: "/kits/paper.svg", aspect: 1, name: "paper.svg" },
  },
  {
    id: "neon", name: "Neon", note: "Loud and late-night, for events and drops",
    colors: ["#120B2E", "#FF3D9A", "#F5F3FF", "#00E5FF"], display: "display", body: "mono",
    logo: { src: "/kits/neon.svg", aspect: 1, name: "neon.svg" },
  },
  {
    id: "forest", name: "Forest", note: "Warm and grounded, for community news",
    colors: ["#0F2E24", "#F2C14E", "#F4F1E8", "#7FB685"], display: "display", body: "text",
    logo: { src: "/kits/forest.svg", aspect: 1, name: "forest.svg" },
  },
  {
    id: "signal", name: "Signal", note: "Bright and direct, for product updates",
    colors: ["#FFFFFF", "#0057FF", "#0A0A0A", "#FFC700"], display: "display", body: "text",
    logo: { src: "/kits/signal.svg", aspect: 1, name: "signal.svg" },
  },
  {
    id: "sunset", name: "Sunset", note: "Warm and glowing, for launches and milestones",
    colors: ["#2B1328", "#FF7A3D", "#FFF3EA", "#FFC857"], display: "display", body: "text",
    logo: { src: "/kits/sunset.svg", aspect: 1, name: "sunset.svg" },
  },
  {
    id: "ocean", name: "Ocean", note: "Cool and clear, for docs and how-tos",
    colors: ["#062A3F", "#36C5F0", "#EEF8FC", "#2EC4B6"], display: "display", body: "text",
    logo: { src: "/kits/ocean.svg", aspect: 1, name: "ocean.svg" },
  },
  {
    id: "mono", name: "Mono", note: "Black, white and grey, for engineering notes",
    colors: ["#111111", "#D4D4D4", "#FAFAFA", "#737373"], display: "display", body: "mono",
    logo: { src: "/kits/mono.svg", aspect: 1, name: "mono.svg" },
  },
  {
    id: "candy", name: "Candy", note: "Light and playful, for community and fun posts",
    colors: ["#FFF1F6", "#D6336C", "#2A0B1C", "#7048E8"], display: "display", body: "text",
    logo: { src: "/kits/candy.svg", aspect: 1, name: "candy.svg" },
  },
  {
    id: "lime", name: "Lime", note: "Dark with a sharp green, for stats and shipping logs",
    colors: ["#0E1410", "#B8F03C", "#F2F7EC", "#3BA776"], display: "display", body: "mono",
    logo: { src: "/kits/lime.svg", aspect: 1, name: "lime.svg" },
  },
];
