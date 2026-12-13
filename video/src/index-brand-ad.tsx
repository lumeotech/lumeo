// The 15-second brand ad (BrandAd.tsx). Pictures for its wall first, then the music, then the film, from video/:
// node scripts/brand-ad-assets.mjs && node scripts/brand-ad-music.mjs
// npx remotion render src/index-brand-ad.tsx BrandAd ../brand/video/lumeo-brand-ad.mp4 --codec h264 --crf 16 --gl=angle --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot, useCurrentFrame } from "remotion";
import { AD_FPS, AD_FRAMES, BrandAd, CoinStill, Mat, WORLDS } from "./BrandAd";
import { Ecosystem } from "./Ecosystem";

/** One frame for each world without words, then the coin: what brand-ad-assets.mjs saves. */
const Assets: React.FC = () => { const f = useCurrentFrame(); return f < WORLDS.length ? <Mat key={f} i={f} t={1} words={false} /> : <CoinStill />; };
const Root: React.FC = () => (
  <>
    <Composition id="BrandAd" component={BrandAd} durationInFrames={AD_FRAMES} fps={AD_FPS} width={1920} height={1080} />
    <Composition id="Assets" component={Assets} durationInFrames={WORLDS.length + 1} fps={60} width={1920} height={1080} />
    <Composition id="Ecosystem" component={Ecosystem} durationInFrames={1} fps={60} width={1920} height={1080} />
  </>
);

registerRoot(Root);
