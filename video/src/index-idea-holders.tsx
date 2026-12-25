import React from "react";
import { Composition, registerRoot } from "remotion";
import { HOLDERS_FRAMES, IdeaHoldersFilm } from "./IdeaHoldersFilm";

/** The Lumeo mark drawn by the Robinhood Chain projects with a page on Lumeo: its own entry. */
const RootIdeaHolders: React.FC = () => <Composition id="IdeaHolders" component={IdeaHoldersFilm} durationInFrames={HOLDERS_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootIdeaHolders);
