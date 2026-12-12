// Robinhood Chain Hub film, the upgrade (HubFilm2.tsx). Render with the site config:
// npx remotion render src/index-hub-film-2.tsx RobinhoodChainHubFilm2 ../brand/video/lumeo-robinhood-chain-hub-v2.mp4 --codec h264 --crf 18 --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot } from "remotion";
import { HUB2_FRAMES, HUB_FPS, RobinhoodChainHubFilm2 } from "./HubFilm2";

const Root: React.FC = () => <Composition id="RobinhoodChainHubFilm2" component={RobinhoodChainHubFilm2} durationInFrames={HUB2_FRAMES} fps={HUB_FPS} width={1920} height={1080} />;

registerRoot(Root);
