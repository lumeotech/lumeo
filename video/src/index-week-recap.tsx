// The build recap of 8 to 14 December 2026, from video/. First: node scripts/record-week-recap.mjs <playwright dir>, and node scripts/week-recap-music.mjs
// npx remotion render src/index-week-recap.tsx WeekRecap ../brand/video/lumeo-week-recap.mp4 --codec h264 --crf 17 --gl=angle --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot } from "remotion";
import { WEEK_FRAMES, WeekRecap } from "./WeekRecap";

registerRoot(() => <Composition id="WeekRecap" component={WeekRecap} durationInFrames={WEEK_FRAMES} fps={60} width={1920} height={1080} />);
