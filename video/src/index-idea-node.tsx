import React from "react";
import { Composition, registerRoot } from "remotion";
import { IdeaNodeFilm, NODE_FRAMES } from "./IdeaNodeFilm";

/** One picture drawn by a GPU node, from words to receipt: its own entry. */
registerRoot(() => <Composition id="IdeaNode" component={IdeaNodeFilm} durationInFrames={NODE_FRAMES} fps={30} width={1920} height={1080} />);
