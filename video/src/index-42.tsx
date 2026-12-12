import React from "react";
import { Composition, registerRoot } from "remotion";
import { Update42, UPDATE_42_FRAMES } from "./Update42";

/** Update 42 (check a PnL screenshot) in the light ad look, as its own entry (render with src/index-42.tsx). */
const Root42: React.FC = () => <Composition id="Update42" component={Update42} durationInFrames={UPDATE_42_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(Root42);
