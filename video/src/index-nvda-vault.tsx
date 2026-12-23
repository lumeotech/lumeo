import React from "react";
import { Composition, registerRoot } from "remotion";
import { NvdaVaultFilm, NVDA_FRAMES } from "./NvdaVaultFilm";

/** The NVDA vault coming to Lumeo × Idlex: its own entry. */
const RootNvdaVault: React.FC = () => <Composition id="NvdaVault" component={NvdaVaultFilm} durationInFrames={NVDA_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootNvdaVault);
