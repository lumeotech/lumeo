import React from "react";
import { Composition, registerRoot } from "remotion";
import { CaptionsFilm, CAPTIONS_FRAMES } from "./Captions";

/** Word-by-word captions on /design videos: its own entry. Render with --gl=angle (the coin is three.js). */
const RootCaptions: React.FC = () => <Composition id="Captions" component={CaptionsFilm} durationInFrames={CAPTIONS_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootCaptions);
