import React from "react";
import { AbsoluteFill, OffthreadVideo, staticFile } from "remotion";

/**
 * Update 25 recording, taskbar part: the screen recording with every taskbar item except Lumeo's icon blurred out
 * (the other apps, the tray and the clock are the recording machine's, not part of the update). Rendered once to
 * public/rec/b25-taskbar.mp4, which Update25 uses.
 */
export const U25_MASK_FRAMES = 1020;
const TOP = 1026;
const blurred = (clip: string) => (
  <AbsoluteFill style={{ clipPath: clip }}>
    <OffthreadVideo src={staticFile("rec/b25-taskbar-raw.mp4")} muted style={{ width: "100%", height: "100%", filter: "blur(14px)" }} />
  </AbsoluteFill>
);
export const U25Mask: React.FC = () => (
  <AbsoluteFill style={{ background: "#000" }}>
    <OffthreadVideo src={staticFile("rec/b25-taskbar-raw.mp4")} muted style={{ width: "100%", height: "100%" }} />
    {blurred(`polygon(0px ${TOP}px, 1279px ${TOP}px, 1279px 1080px, 0px 1080px)`)}
    {blurred(`polygon(1335px ${TOP}px, 1920px ${TOP}px, 1920px 1080px, 1335px 1080px)`)}
  </AbsoluteFill>
);
