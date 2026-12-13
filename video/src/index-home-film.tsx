// The new home page, in 35 seconds (HomeFilm.tsx). Render with the site config:
// npx remotion render src/index-home-film.tsx HomeFilm ../brand/video/lumeo-home-film.mp4 --codec h264 --crf 16 --gl=angle --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot } from "remotion";
import { HOME_FILM_FRAMES, HOME_FPS, HomeFilm } from "./HomeFilm";

const Root: React.FC = () => <Composition id="HomeFilm" component={HomeFilm} durationInFrames={HOME_FILM_FRAMES} fps={HOME_FPS} width={1920} height={1080} />;

registerRoot(Root);
