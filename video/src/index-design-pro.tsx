import React from "react";
import { Composition, registerRoot } from "remotion";
import { DesignEditorPro, DESIGN_PRO_FRAMES } from "./DesignEditorPro";

/** Lumeo Design, rebuilt, in the light ad look, as its own entry (render with src/index-design-pro.tsx). */
const RootDesignPro: React.FC = () => <Composition id="DesignEditorPro" component={DesignEditorPro} durationInFrames={DESIGN_PRO_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootDesignPro);
