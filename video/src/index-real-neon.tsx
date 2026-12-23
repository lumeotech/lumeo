import React from "react";
import { Composition, registerRoot } from "remotion";
import { NEON_FRAMES, RealNeonFilm } from "./RealNeonFilm";

/** Film 35: /neon recorded on the live site, with the page's own exports. Its own entry. */
const RootRealNeon: React.FC = () => <Composition id="RealNeon" component={RealNeonFilm} durationInFrames={NEON_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootRealNeon);
