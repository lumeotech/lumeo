// Multichain launch. From video/: node scripts/record-multichain.mjs <playwright dir>, node scripts/week-recap-music.mjs launch
// npx remotion render src/index-multichain-launch.tsx MultichainLaunch ../brand/video/lumeo-multichain-launch.mp4 --codec h264 --crf 17 --gl=angle --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot } from "remotion";
import { MultichainLaunch, LAUNCH_FRAMES } from "./MultichainLaunch";

registerRoot(() => <Composition id="MultichainLaunch" component={MultichainLaunch} durationInFrames={LAUNCH_FRAMES} fps={60} width={1920} height={1080} />);
