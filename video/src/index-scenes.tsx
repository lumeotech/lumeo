// GPU scenes, from video/. First: node scripts/record-scenes.mjs <playwright dir> <dir with the nodes' pictures>
// npx remotion render src/index-scenes.tsx Scenes ../brand/x/scenes/scenes.mp4 --codec h264 --crf 17 --gl=angle --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot } from "remotion";
import { SCENE_FRAMES, SceneFilm } from "./SceneFilm";

registerRoot(() => <Composition id="Scenes" component={SceneFilm} durationInFrames={SCENE_FRAMES} fps={60} width={1920} height={1080} />);
