// Four short videos: community pictures, wallpapers, cards of numbers and the logo intro, from video/. What they show is drawn by the site's own code.
// npx remotion render src/index-wear-films.tsx <Wear|Walls|Numbers|Intro> ../brand/x/wear-updates/<name>.mp4 --codec h264 --crf 17 --gl=angle --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot } from "remotion";
import { FILMS } from "./WearFilms";

registerRoot(() => <>{Object.entries(FILMS).map(([id, { film, frames }]) => <Composition key={id} id={id} component={film} durationInFrames={frames} fps={60} width={1920} height={1080} />)}</>);
