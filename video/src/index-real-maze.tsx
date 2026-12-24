import React from "react";
import { Composition, registerRoot } from "remotion";
import { MAZE_FRAMES, RealMazeFilm } from "./RealMazeFilm";

/** Logo maze (/maze) from real takes of the page: its own entry. */
const RootRealMaze: React.FC = () => <Composition id="RealMaze" component={RealMazeFilm} durationInFrames={MAZE_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootRealMaze);
