import React from "react";
import { Composition, registerRoot } from "remotion";
import { RealStageFilm, STAGE_FRAMES } from "./RealStageFilm";

const RootRealStage: React.FC = () => <Composition id="RealStage" component={RealStageFilm} durationInFrames={STAGE_FRAMES} fps={30} width={1920} height={1080} />;
registerRoot(RootRealStage);
