// "One post, every channel" in the house style (EveryChannelFilm.tsx). Music first: node scripts/every-channel-music.mjs
// npx remotion render src/index-every-channel.tsx EveryChannelFilm ../brand/video/lumeo-every-channel-v2.mp4 --codec h264 --crf 18 --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot } from "remotion";
import { EC_FPS, EC_FRAMES, EveryChannelFilm } from "./EveryChannelFilm";

const Root: React.FC = () => <Composition id="EveryChannelFilm" component={EveryChannelFilm} durationInFrames={EC_FRAMES} fps={EC_FPS} width={1920} height={1080} />;

registerRoot(Root);
