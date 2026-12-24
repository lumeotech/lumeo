import React from "react";
import { Composition, registerRoot } from "remotion";
import { TWINS_FRAMES, RealTwinsFilm } from "./RealTwinsFilm";

/** Look-alike domains (/twins) from a real take of the page: its own entry. */
const RootRealTwins: React.FC = () => <Composition id="RealTwins" component={RealTwinsFilm} durationInFrames={TWINS_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootRealTwins);
