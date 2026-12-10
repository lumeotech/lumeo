import React from "react";
import { Composition, registerRoot } from "remotion";
import { Update3133, UPDATE_3133_FRAMES } from "./Updates3133";

/** Updates 31 to 33 (card types) in the light ad look, as their own entry (render with src/index-3133.tsx). */
const Root3133: React.FC = () => (
  <Composition id="Update3133" component={Update3133} durationInFrames={UPDATE_3133_FRAMES} fps={30} width={1920} height={1080} />
);

registerRoot(Root3133);
