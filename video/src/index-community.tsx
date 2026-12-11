import React from "react";
import { Composition, registerRoot } from "remotion";
import { Community, COMMUNITY_FRAMES } from "./Community";

/** Community designs in the light ad look, as its own entry (render with src/index-community.tsx). */
const RootCommunity: React.FC = () => <Composition id="Community" component={Community} durationInFrames={COMMUNITY_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootCommunity);
