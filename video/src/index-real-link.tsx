import React from "react";
import { Composition, registerRoot } from "remotion";
import { LINK_FRAMES, RealLinkFilm } from "./RealLinkFilm";

/** Link in bio (/link) from real takes of the live site: its own entry. */
const RootRealLink: React.FC = () => <Composition id="RealLink" component={RealLinkFilm} durationInFrames={LINK_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootRealLink);
