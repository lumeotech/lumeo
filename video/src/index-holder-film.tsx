// What $LUMEO holders get (HolderFilm.tsx). Render with the site config:
// npx remotion render src/index-holder-film.tsx HolderFilm ../brand/video/lumeo-holder-access.mp4 --codec h264 --crf 16 --gl=angle --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot } from "remotion";
import { HolderFilm, HOLDER_FPS, HOLDER_FRAMES } from "./HolderFilm";

const Root: React.FC = () => <Composition id="HolderFilm" component={HolderFilm} durationInFrames={HOLDER_FRAMES} fps={HOLDER_FPS} width={1920} height={1080} />;

registerRoot(Root);
