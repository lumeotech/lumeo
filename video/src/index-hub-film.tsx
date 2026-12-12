// Robinhood Chain Hub film (HubFilm.tsx). Render with the site config:
// npx remotion render src/index-hub-film.tsx RobinhoodChainHubFilm ../brand/video/lumeo-robinhood-chain-hub.mp4 --codec h264 --crf 18 --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot } from "remotion";
import { HUB_FPS, HUB_FRAMES, RobinhoodChainHubFilm } from "./HubFilm";

const Root: React.FC = () => <Composition id="RobinhoodChainHubFilm" component={RobinhoodChainHubFilm} durationInFrames={HUB_FRAMES} fps={HUB_FPS} width={1920} height={1080} />;

registerRoot(Root);
