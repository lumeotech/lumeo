import React from "react";
import { Composition, registerRoot } from "remotion";
import { Update26, Update27, Update27b, Update28, Update29, Update30, UPDATE_26_FRAMES, UPDATE_27_FRAMES, UPDATE_27B_FRAMES, UPDATE_28_FRAMES, UPDATE_29_FRAMES, UPDATE_30_FRAMES } from "./Updates2630";

/** Updates 26 to 30 in the light ad look, as their own entry (render with src/index-2630.tsx). */
const Root2630: React.FC = () => (
  <>
    <Composition id="Update26" component={Update26} durationInFrames={UPDATE_26_FRAMES} fps={30} width={1920} height={1080} />
    <Composition id="Update27" component={Update27} durationInFrames={UPDATE_27_FRAMES} fps={30} width={1920} height={1080} />
    <Composition id="Update27b" component={Update27b} durationInFrames={UPDATE_27B_FRAMES} fps={30} width={1920} height={1080} />
    <Composition id="Update28" component={Update28} durationInFrames={UPDATE_28_FRAMES} fps={30} width={1920} height={1080} />
    <Composition id="Update29" component={Update29} durationInFrames={UPDATE_29_FRAMES} fps={30} width={1920} height={1080} />
    <Composition id="Update30" component={Update30} durationInFrames={UPDATE_30_FRAMES} fps={30} width={1920} height={1080} />
  </>
);

registerRoot(Root2630);
