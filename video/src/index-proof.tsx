// Proof, from video/. First: node scripts/record-proof.mjs <playwright dir>
// npx remotion render src/index-proof.tsx Proof ../brand/x/proof/proof.mp4 --codec h264 --crf 17 --gl=angle --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot } from "remotion";
import { PROOF_FRAMES, ProofFilm } from "./ProofFilm";

registerRoot(() => <Composition id="Proof" component={ProofFilm} durationInFrames={PROOF_FRAMES} fps={60} width={1920} height={1080} />);
