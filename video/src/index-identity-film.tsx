import React from "react";
import { Composition, registerRoot } from "remotion";
import { FILM_FPS, FILM_FRAMES, IdentityFilm } from "./IdentityFilm";

/** The identity-tools film (render with src/index-identity-film.tsx --config=remotion.site.config.js). */
const RootIdentityFilm: React.FC = () => <Composition id="IdentityFilm" component={IdentityFilm} durationInFrames={FILM_FRAMES} fps={FILM_FPS} width={1920} height={1080} />;

registerRoot(RootIdentityFilm);
