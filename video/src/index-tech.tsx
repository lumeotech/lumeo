// The tech updates, from video/, for each of Colors, Names, Shapes, Link and Speed:
// npx remotion still src/index-tech.tsx Colors ../brand/x/tech-updates/1-colors.png --gl=angle --config=remotion.site.config.js
// npx remotion render src/index-tech.tsx ColorsVideo ../brand/x/tech-updates/1-colors.mp4 --codec h264 --crf 17 --gl=angle --config=remotion.site.config.js
// The music is AlarmDemo's: node scripts/hub-music.mjs alarm-demo
import React from "react";
import { Composition, registerRoot, Still } from "remotion";
import { SCENES, Still1, TECH_FRAMES, TechVideo, type Scene } from "./TechPictures";

const Root: React.FC = () => (
  <>
    {(Object.keys(SCENES) as Scene[]).map((scene) => (
      <React.Fragment key={scene}>
        <Still id={scene} component={Still1} width={1920} height={1080} defaultProps={{ scene }} />
        <Composition id={`${scene}Video`} component={TechVideo} durationInFrames={TECH_FRAMES} fps={60} width={1920} height={1080} defaultProps={{ scene }} />
      </React.Fragment>
    ))}
  </>
);

registerRoot(Root);
