import React from "react";
import { Composition, registerRoot } from "remotion";
import { EMOTES_FRAMES, RealEmotesFilm } from "./RealEmotesFilm";

const RootRealEmotes: React.FC = () => <Composition id="RealEmotes" component={RealEmotesFilm} durationInFrames={EMOTES_FRAMES} fps={30} width={1920} height={1080} />;
registerRoot(RootRealEmotes);
