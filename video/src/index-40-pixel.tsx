import React from "react";
import { Composition, registerRoot } from "remotion";
import { Update40Pixel, UPDATE_40_PIXEL_FRAMES } from "./Update40Pixel";

/** Update 40 (your own rules) as an animated explainer in the dark pixel look (render with src/index-40-pixel.tsx). */
const Root: React.FC = () => <Composition id="Update40Pixel" component={Update40Pixel} durationInFrames={UPDATE_40_PIXEL_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(Root);
