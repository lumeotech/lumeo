import React from "react";
import { Composition, registerRoot } from "remotion";
import { IdentitySheet, PatternPresets, PosterCard } from "./Identity";

/** Identity-system stills (render with src/index-identity.tsx --config=remotion.site.config.js). */
const RootIdentity: React.FC = () => (
  <>
    <Composition id="PatternPresets" component={PatternPresets} durationInFrames={1} fps={30} width={1920} height={1080} />
    <Composition id="IdentitySheet" component={IdentitySheet} durationInFrames={1} fps={30} width={2400} height={1700} />
    <Composition id="PosterCard" component={PosterCard} durationInFrames={1} fps={30} width={1080} height={1080} />
  </>
);

registerRoot(RootIdentity);
