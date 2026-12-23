import React from "react";
import { Composition, registerRoot } from "remotion";
import { GuessFilm, GUESS_FRAMES } from "./GuessFilm";

const RootGuess: React.FC = () => <Composition id="Guess" component={GuessFilm} durationInFrames={GUESS_FRAMES} fps={30} width={1920} height={1080} />;
registerRoot(RootGuess);
