import React from "react";
import { Composition, registerRoot } from "remotion";
import { Update48Pixel, UPDATE_48P_FRAMES } from "./Update48Pixel";

/** Update 48 (one post, every channel) in the pixel look on warm paper (render with src/index-48p.tsx and the site config). */
const Root48p: React.FC = () => <Composition id="Update48Pixel" component={Update48Pixel} durationInFrames={UPDATE_48P_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(Root48p);
