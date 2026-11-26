import type { Kit } from "./kit.ts";

/**
 * Made-up sample kits for the site's preview canvas (the static site's KIT 01-03). Their logos are plain geometric
 * marks drawn here, so no real project's logo is shown.
 */
const mark = (svg: string) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${svg}</svg>`)}`;

export type SampleKit = Kit & { id: string; label: string; colorsLabel: string };

export const SAMPLE_KITS: SampleKit[] = [
  {
    id: "kit-01", label: "Sample 01", colorsLabel: "plum / pink / cream",
    version: 3, name: "Sample Project", ticker: "SMPL",
    logo: { src: mark(`<rect width="100" height="100" rx="26" fill="#FFE9C7"/><circle cx="50" cy="50" r="24" fill="#3A1D5C"/><circle cx="62" cy="38" r="10" fill="#F2C4E0"/>`), aspect: 1 },
    colors: [{ role: "ground", value: "#3A1D5C" }, { role: "accent", value: "#F2C4E0" }, { role: "text", value: "#FFE9C7" }],
    type: { display: "display", text: "text" },
    rules: { logoClearSpace: 0.5, minTextContrast: 4.5 },
  },
  {
    id: "kit-02", label: "Sample 02", colorsLabel: "orange / black / sand",
    version: 1, name: "Sample Two", ticker: "SMP2",
    logo: { src: mark(`<rect width="100" height="100" rx="26" fill="#FF5A1F"/><path d="M38 80 62 20" stroke="#111111" stroke-width="14" stroke-linecap="round"/><path d="M58 80 74 40" stroke="#FFE2B8" stroke-width="8" stroke-linecap="round"/>`), aspect: 1 },
    colors: [{ role: "ground", value: "#111111" }, { role: "accent", value: "#FF5A1F" }, { role: "text", value: "#FFE2B8" }],
    type: { display: "display", text: "text" },
    rules: { logoClearSpace: 0.5, minTextContrast: 4.5 },
  },
  {
    id: "kit-03", label: "Sample 03", colorsLabel: "navy / ice / white",
    version: 2, name: "Sample Three", ticker: "SMP3",
    logo: { src: mark(`<rect width="100" height="100" rx="26" fill="#F2F6FF"/><circle cx="50" cy="50" r="26" fill="none" stroke="#143A8C" stroke-width="12"/><circle cx="50" cy="50" r="8" fill="#143A8C"/>`), aspect: 1 },
    colors: [{ role: "ground", value: "#143A8C" }, { role: "accent", value: "#CFE0FF" }, { role: "text", value: "#F2F6FF" }],
    type: { display: "display", text: "text" },
    rules: { logoClearSpace: 0.5, minTextContrast: 4.5 },
  },
];

export const SAMPLE_LINES: Record<string, string> = {
  "kit-01": "Dev burn 03: 1,000,000 $SMPL",
  "kit-02": "Listed. Trading is open.",
  "kit-03": "v0.4 is out: what changed",
};
