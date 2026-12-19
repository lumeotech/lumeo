// One design, every size, from video/. First: node scripts/record-size-week.mjs <playwright dir> sizes, then unzip
// public/size-week/sizes.zip into public/size-week/sizes/.
// npx remotion render src/index-every-size.tsx EverySize ../brand/video/lumeo-every-size.mp4 --codec h264 --crf 18 --gl=angle --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot } from "remotion";
import { EVERY_SIZE_FRAMES, EverySize, FPS } from "./EverySize";

registerRoot(() => <Composition id="EverySize" component={EverySize} durationInFrames={EVERY_SIZE_FRAMES} fps={FPS} width={1920} height={1080} defaultProps={{ music: true }} />);
