import React from "react";
import { Composition, registerRoot } from "remotion";
import { LookFilm, LOOK_FRAMES } from "./LookFilm";

const RootLook: React.FC = () => <Composition id="Look" component={LookFilm} durationInFrames={LOOK_FRAMES} fps={30} width={1920} height={1080} />;
registerRoot(RootLook);
