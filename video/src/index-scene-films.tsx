// Five short videos of the scene updates, from video/. The posts in them are drawn by the site's own code.
// npx remotion render src/index-scene-films.tsx <Push|Moving|Signature|Shot|Website> ../brand/x/scene-updates/<name>.mp4 --codec h264 --crf 17 --gl=angle --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot } from "remotion";
import { FILMS } from "./SceneFilms";

registerRoot(() => <>{Object.entries(FILMS).map(([id, { film, frames }]) => <Composition key={id} id={id} component={film} durationInFrames={frames} fps={60} width={1920} height={1080} />)}</>);
