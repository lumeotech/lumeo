import React from "react";
import { Composition, registerRoot, Still } from "remotion";
import { Update46, Update46Still, UPDATE_46_FRAMES } from "./Update46";
import { Update46Motion, UPDATE_46_MOTION_FRAMES } from "./Update46Motion";

/** Update 46 (Lumeo inside AI assistants): the 16:9 video and the post's still (render with src/index-46.tsx; the motion one needs --gl=angle --config=remotion.site.config.js). */
const Root46: React.FC = () => (
  <>
    <Composition id="Update46" component={Update46} durationInFrames={UPDATE_46_FRAMES} fps={30} width={1920} height={1080} />
    <Composition id="Update46Motion" component={Update46Motion} durationInFrames={UPDATE_46_MOTION_FRAMES} fps={30} width={1920} height={1080} />
    <Still id="Update46Still" component={Update46Still} width={1920} height={1080} />
  </>
);

registerRoot(Root46);
