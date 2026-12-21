import React from "react";
import { Composition, registerRoot } from "remotion";
import { BrandSoundFilm, BRAND_SOUND_FRAMES } from "./BrandSoundFilm";

/** Brand sound (/sound): its own entry. `sound: false` is the picture alone. */
const RootBrandSound: React.FC = () => (
  <Composition id="BrandSound" component={BrandSoundFilm} durationInFrames={BRAND_SOUND_FRAMES} fps={30} width={1920} height={1080} defaultProps={{ sound: true }} />
);

registerRoot(RootBrandSound);
