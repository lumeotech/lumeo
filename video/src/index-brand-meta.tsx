// Brand meta explainer. From video/: node scripts/record-brand-meta.mjs <playwright dir>, node scripts/week-recap-music.mjs meta
// npx remotion render src/index-brand-meta.tsx BrandMeta ../brand/video/lumeo-brand-meta.mp4 --codec h264 --crf 17 --gl=angle --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot } from "remotion";
import { BrandMeta, META_FRAMES } from "./BrandMeta";

registerRoot(() => <Composition id="BrandMeta" component={BrandMeta} durationInFrames={META_FRAMES} fps={60} width={1920} height={1080} />);
