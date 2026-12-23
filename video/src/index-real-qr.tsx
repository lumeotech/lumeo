import React from "react";
import { Composition, registerRoot } from "remotion";
import { QR_FRAMES, RealQrFilm } from "./RealQrFilm";

const RootRealQr: React.FC = () => <Composition id="RealQr" component={RealQrFilm} durationInFrames={QR_FRAMES} fps={30} width={1920} height={1080} />;
registerRoot(RootRealQr);
