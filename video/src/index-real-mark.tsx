import React from "react";
import { Composition, registerRoot } from "remotion";
import { MARK_FRAMES, RealMarkFilm } from "./RealMarkFilm";

/** Invisible mark (/mark) from real takes of the page: its own entry. */
const RootRealMark: React.FC = () => <Composition id="RealMark" component={RealMarkFilm} durationInFrames={MARK_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootRealMark);
