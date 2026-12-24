import React from "react";
import { Composition, registerRoot } from "remotion";
import { THREAD_FRAMES, RealThreadFilm } from "./RealThreadFilm";

/** String art (/thread) from real takes of the page: its own entry. */
const RootRealThread: React.FC = () => <Composition id="RealThread" component={RealThreadFilm} durationInFrames={THREAD_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootRealThread);
