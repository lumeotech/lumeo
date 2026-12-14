import React from "react";
import { Composition, registerRoot } from "remotion";
import { ProofMotion, PROOF_FRAMES } from "./ProofMotion";

/** The proof post ("Graphics can lie. The chain can't."), render with src/index-proof.tsx --gl=angle --config=remotion.site.config.js. */
const RootProof: React.FC = () => <Composition id="ProofMotion" component={ProofMotion} durationInFrames={PROOF_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootProof);
