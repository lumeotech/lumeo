import React from "react";
import { Composition, registerRoot } from "remotion";
import { AR_FRAMES, RealArFilm } from "./RealArFilm";

/** Film 37: /ar recorded on the live site with a fake desk camera, with the page's own photo and clip. Its own entry. */
const RootRealAr: React.FC = () => <Composition id="RealAr" component={RealArFilm} durationInFrames={AR_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootRealAr);
