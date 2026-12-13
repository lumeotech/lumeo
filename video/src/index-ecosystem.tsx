// The ecosystem update (Ecosystem.tsx), from video/: node scripts/ecosystem-music.mjs
// npx remotion render src/index-ecosystem.tsx Film ../brand/video/lumeo-ecosystem-update.mp4 --codec h264 --crf 16 --gl=angle --config=remotion.site.config.js
// npx remotion still src/index-ecosystem.tsx Picture ../brand/x/ecosystem/ecosystem-update.png --gl=angle --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot } from "remotion";
import { ECO_FRAMES, Ecosystem, EcosystemFilm } from "./Ecosystem";

const Root: React.FC = () => (
  <>
    <Composition id="Film" component={EcosystemFilm} durationInFrames={ECO_FRAMES} fps={60} width={1920} height={1080} />
    <Composition id="Picture" component={Ecosystem} durationInFrames={1} fps={60} width={1920} height={1080} />
  </>
);

registerRoot(Root);
