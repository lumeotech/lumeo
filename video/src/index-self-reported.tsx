// Self-reported, from video/. First: node scripts/record-self-reported.mjs <playwright dir>
// npx remotion render src/index-self-reported.tsx SelfReported ../brand/x/self-reported/self-reported.mp4 --codec h264 --crf 17 --gl=angle --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot } from "remotion";
import { SELF_REPORTED_FRAMES, SelfReported } from "./SelfReported";

registerRoot(() => <Composition id="SelfReported" component={SelfReported} durationInFrames={SELF_REPORTED_FRAMES} fps={60} width={1920} height={1080} />);
