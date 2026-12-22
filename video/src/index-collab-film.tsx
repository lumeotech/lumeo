import React from "react";
import { Composition, registerRoot } from "remotion";
import { CollabFilm, COLLAB_FILM_FRAMES } from "./CollabFilm";

/** Collab (/collab): its own entry. */
const RootCollabFilm: React.FC = () => <Composition id="CollabFilm" component={CollabFilm} durationInFrames={COLLAB_FILM_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootCollabFilm);
