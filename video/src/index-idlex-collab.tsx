import React from "react";
import { Composition, registerRoot } from "remotion";
import { IdlexFilm, IDLEX_FRAMES } from "./IdlexFilm";

/** Lumeo × Idlex (/idlex): its own entry. */
const RootIdlexCollab: React.FC = () => <Composition id="IdlexCollab" component={IdlexFilm} durationInFrames={IDLEX_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootIdlexCollab);
