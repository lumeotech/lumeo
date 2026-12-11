import React from "react";
import type { Clip } from "./AdFrame";
import { ListCard } from "./AdFrame";
import { AdVideo, adVideoFrames } from "./Updates2630";

/**
 * Lumeo Design, rebuilt (the editor works like a professional design tool), in the light ad look: the ad title frame,
 * the recorded sections on warm paper, and the ad end frame with the CA chip.
 * Recorded on lumeo.technology after it went live (Worker a3d84d2f) as a fresh visitor in the Lumeo sample kit: the
 * headline selected on the canvas, Alt for red measuring lines, a turn with Shift that the checks catch at once, undo by
 * name, Ctrl K making every X format from one frame, zooming over them, a number field dragged, the right-click menu
 * and the shortcut sheet. Keys pressed show as a pill, since a keyboard cannot be seen. Recording: public/rec/rde/ (not
 * committed), from scripts/record-design-editor.mjs; stills for the title and end in public/ad/.
 */

const CA = "0x5be717bedbd31be918e7ba830da24b851055454d";
const s = (sec: number) => Math.round(sec * 30);
const TOTAL = 40.4;
const part = (from: number, to: number, zoom?: number, origin?: string): Clip => {
  const frames = Math.floor(TOTAL * 30);
  return { file: "rde/rd-editor.mp4", frames, trimStart: s(from), trimEnd: frames - s(to), zoom, origin };
};

export const DESIGN_PRO = {
  open: {
    tags: ["Lumeo Design", "Rebuilt", "Six checks"], lines: ["Design like a pro.", "Stay on brand."] as [string, string], hero: "ad/ude-open.jpg", heroLabel: "Design",
    card: <ListCard title="NEW IN THE EDITOR" items={["Rulers and red lines", "Turn with Shift", "Ctrl K for everything", "Undo that names the step"]} scale={1.35} />,
    heroLeft: 780,
    cta: "The editor, rebuilt for daily posting.", url: "lumeo.technology/design",
  },
  sections: [
    { label: "Measure", title: "Hold Alt to measure.", accent: ["to measure."], chips: ["Gaps to the next layer", "Rulers from the frame"], clip: part(1.4, 7.5, 1.3, "38% 40%") },
    { label: "Turn", title: "Turn it. The checks see it.", accent: ["The checks see it."], chips: ["Shift snaps to 15°", "6/6 to 4/6, live"], clip: part(7.6, 11.9, 1.3, "52% 38%") },
    { label: "Undo", title: "Undo says what it undid.", accent: ["what it undid."], chips: ["Undid Turn Headline"], clip: part(11.9, 14.5, 2.0, "49% 120%") },
    { label: "Command menu", title: "Every action, one key.", accent: ["one key."], chips: ["Ctrl K", "Every X format from one frame"], clip: part(14.6, 20.0, 1.1, "45% 45%") },
    { label: "Canvas", title: "Smooth at any zoom.", accent: ["any zoom."], chips: ["Five frames, no lag"], clip: part(20.0, 24.9, 1.1, "45% 50%") },
    { label: "Fields", title: "Drag any number.", accent: ["any number."], chips: ["Type sums like 100+20", "The checks follow"], clip: part(25.6, 31.2, 1.5, "85% 60%") },
    { label: "Menus", title: "Right-click for the rest.", accent: ["the rest."], chips: ["Shortcut sheet on ?"], clip: part(31.4, 38.6, 1.1, "50% 45%") },
  ],
  end: {
    tags: ["Lumeo Design", "Rebuilt", "Six checks"], lines: ["A pro editor,", "locked to your kit."] as [string, string], hero: "ad/ude-end.jpg", heroLabel: "Every X format", heroLeft: 780,
    cta: "Open it in your browser.", url: "lumeo.technology/design", ca: CA,
  },
};

export const DESIGN_PRO_FRAMES = adVideoFrames(DESIGN_PRO);
export const DesignEditorPro: React.FC = () => <AdVideo {...DESIGN_PRO} />;
