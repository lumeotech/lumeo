// The first post from a link, before and now, from video/. First: node scripts/record-link-kit.mjs (see the file)
// npx remotion render src/index-link-kit.tsx LinkKit ../brand/x/link-kit/link-kit.mp4 --codec h264 --crf 17 --gl=angle --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot } from "remotion";
import { LINK_KIT_FRAMES, LinkKitFilm } from "./LinkKitFilm";

registerRoot(() => <Composition id="LinkKit" component={LinkKitFilm} durationInFrames={LINK_KIT_FRAMES} fps={60} width={1920} height={1080} />);
