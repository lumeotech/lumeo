import React from "react";
import { Composition, registerRoot } from "remotion";
import { BrandMaterials, BRAND_MATERIALS_FRAMES } from "./BrandMaterials";

/** Brand materials as layers (the /design Materials rail): its own entry. */
const RootBrandMaterials: React.FC = () => (
  <Composition id="BrandMaterials" component={BrandMaterials} durationInFrames={BRAND_MATERIALS_FRAMES} fps={30} width={1920} height={1080} defaultProps={{ music: true }} />
);

registerRoot(RootBrandMaterials);
