import React from "react";
import { Composition, registerRoot } from "remotion";
import { BrandGameFilm, BRAND_GAME_FRAMES } from "./BrandGameFilm";

/** Brand game (/play): its own entry. */
const RootBrandGame: React.FC = () => <Composition id="BrandGame" component={BrandGameFilm} durationInFrames={BRAND_GAME_FRAMES} fps={60} width={1920} height={1080} />;

registerRoot(RootBrandGame);
