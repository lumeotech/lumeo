// How to turn on Brand alarm, from video/: node scripts/hub-music.mjs alarm-demo
// npx remotion render src/index-alarm-demo.tsx Demo ../brand/video/lumeo-brand-alarm-demo.mp4 --codec h264 --crf 16 --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot } from "remotion";
import { ALARM_DEMO_FRAMES, AlarmDemo } from "./AlarmDemo";

const Root: React.FC = () => <Composition id="Demo" component={AlarmDemo} durationInFrames={ALARM_DEMO_FRAMES} fps={60} width={1920} height={1080} />;

registerRoot(Root);
