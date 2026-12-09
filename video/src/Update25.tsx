import React from "react";
import { AbsoluteFill, Sequence } from "remotion";
import type { BuildLogProps, Media } from "./BuildLog";
import { AD_OVERLAP, AdFrame, AdSection, type AdSectionProps, ListCard, adSectionLen } from "./AdFrame";

/**
 * Update 25, shipped 2026-12-09: Lumeo installs from the browser as an app (a web app, not a native installer). 16:9.
 * Recorded as a screen capture on Windows in a clean Chrome profile on lumeo.technology/studio (Chrome's own install
 * dialog and the taskbar menu are not part of the page, so a page recording cannot show them):
 * - `b25-install.mp4`: Install in the header, Chrome's dialog with the app's screenshots, Next, Install (the desktop
 *   shortcut left off), "Successfully installed", "Open tab in app": Studio in its own window.
 * - `b25-taskbar.mp4` (rendered from U25Mask: every other taskbar item blurred): right-click on Lumeo's taskbar icon,
 *   the Studio, Design and Check an image shortcuts, Design opens in the app window.
 * The test app was uninstalled after recording. The header's contract address is hidden in the recording; the end card
 * carries it as a chip.
 */

const INSTALL = 2280;
const TASKBAR = 1020;
const s = (sec: number) => Math.round(sec * 30);

export const UPDATE_25: BuildLogProps = {
  n: 25,
  title: "Lumeo, as an app.",
  accent: ["an app."],
  kicker: "",
  sections: [
    { label: "Install", title: "Install it from the header.", accent: ["the header."], chips: ["Chrome and Edge", "Safari: Add to Dock"], media: { kind: "clip", file: "b25-install.mp4", frames: INSTALL, trimStart: s(2.5), trimEnd: INSTALL - s(9.5), zoom: 1.5, origin: "62% 5%" } },
    { label: "Chrome", title: "See it before you install.", accent: ["you install."], chips: ["The app's own screenshots"], media: { kind: "clip", file: "b25-install.mp4", frames: INSTALL, trimStart: s(21.0), trimEnd: INSTALL - s(26.5), zoom: 1.8, origin: "50% 10%" } },
    { label: "Installed", title: "Two clicks, installed.", accent: ["installed."], chips: ["A web app, no installer"], media: { kind: "clip", file: "b25-install.mp4", frames: INSTALL, trimStart: s(47.0), trimEnd: INSTALL - s(56.5), rate: 1.2, zoom: 1.8, origin: "50% 10%" } },
    { label: "Window", title: "Its own window.", accent: ["own window."], chips: ["Opens at Studio"], media: { kind: "clip", file: "b25-install.mp4", frames: INSTALL, trimStart: s(67.0), trimEnd: INSTALL - s(74.5) } },
    { label: "Taskbar", title: "Studio, Design, Check.", accent: ["Check."], chips: ["Right-click the icon"], media: { kind: "clip", file: "b25-taskbar.mp4", frames: TASKBAR, trimStart: s(3.0), trimEnd: TASKBAR - s(12.0), zoom: 2.0, origin: "85% 98%" } },
    { label: "Design", title: "Straight into Design.", accent: ["Design."], chips: ["Or on a phone's home screen"], media: { kind: "clip", file: "b25-taskbar.mp4", frames: TASKBAR, trimStart: s(22.0), trimEnd: TASKBAR - s(31.0) } },
  ],
  endLine: "Lumeo, one click from your taskbar.",
  endAccent: ["your taskbar."],
  endChip: "lumeo.technology/studio",
  next: null,
  ca: "0x5be717bedbd31be918e7ba830da24b851055454d",
};

/**
 * The whole video in the light ad look (the owner's standard from 2026-12-09): an ad title frame, each recorded section
 * on warm paper with its title at ad size and the recording in a light window card, and an ad end frame with the CA chip.
 */
const AD_OPEN = 96;
const END = 165;

const SECTIONS: AdSectionProps[] = UPDATE_25.sections.map((x) => {
  const m = x.media as Extract<Media, { kind: "clip" }>;
  return { label: x.label, title: x.title, accent: x.accent, chips: x.chips, clip: m };
});

const STARTS = SECTIONS.reduce<number[]>((a, x, i) => [...a, i === 0 ? AD_OPEN - AD_OVERLAP : a[i - 1] + adSectionLen(SECTIONS[i - 1]) - AD_OVERLAP], []);
const END_AT = STARTS[STARTS.length - 1] + adSectionLen(SECTIONS[SECTIONS.length - 1]) - AD_OVERLAP;

export const UPDATE_25_FRAMES = END_AT + END;

const TASKS = <ListCard title="TASKS" items={["Studio", "Design", "Check an image"]} scale={1.35} />;

export const Update25: React.FC = () => (
  <AbsoluteFill style={{ background: "#F5F2EC", overflow: "hidden" }}>
    {/* each scene slides up to reveal the next beneath it, so later scenes are drawn first */}
    <Sequence from={END_AT}>
      <AdFrame tags={["Desktop app", "Studio", "Design", "Check"]} lines={["One click from", "your taskbar."]} hero="ad/u25-design.jpg" heroLabel="Design" heroLeft={780} cta="Install it from the header." url="lumeo.technology/studio" ca={UPDATE_25.ca} />
    </Sequence>
    {SECTIONS.map((x, i) => [x, i] as const).reverse().map(([x, i]) => <Sequence key={i} from={STARTS[i]} durationInFrames={adSectionLen(x)}><AdSection s={x} /></Sequence>)}
    <Sequence durationInFrames={AD_OPEN}>
      <AdFrame tags={["Desktop app", "Chrome", "Edge", "Safari"]} lines={["Your brand studio,", "now on your desktop."]} hero="ad/u25-studio.jpg" heroLabel="Studio" card={TASKS} cta="Two clicks. Its own window." url="lumeo.technology/studio" fadeOutAt={AD_OPEN} fadeOut={AD_OVERLAP} />
    </Sequence>
  </AbsoluteFill>
);
