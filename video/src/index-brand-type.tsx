import React from "react";
import { Composition, registerRoot } from "remotion";
import { BrandTypeFilm, BRAND_TYPE_FRAMES } from "./BrandTypeFilm";

/** Brand type (/type): its own entry. */
const RootBrandType: React.FC = () => <Composition id="BrandType" component={BrandTypeFilm} durationInFrames={BRAND_TYPE_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootBrandType);
