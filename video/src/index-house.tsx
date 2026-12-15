// The house film, drawn from props the director writes (scripts/house-direct.ts). With no props it draws the example.
// npx remotion render src/index-house.tsx House ../brand/video/house/<name>.mp4 --props=../brand/video/house/<name>.json --codec h264 --crf 17 --gl=angle --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot } from "remotion";
import example from "../../brand/video/house/example.json";
import { HouseFilm, houseMetadata } from "./HouseFilm";

registerRoot(() => <Composition id="House" component={HouseFilm} defaultProps={example as React.ComponentProps<typeof HouseFilm>} calculateMetadata={houseMetadata} durationInFrames={1} fps={60} width={1920} height={1080} />);
