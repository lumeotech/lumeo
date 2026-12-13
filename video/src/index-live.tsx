// Five features in use on the live site, from video/. First record them: node scripts/record-live.mjs <playwright dir>
// npx remotion render src/index-live.tsx kit ../brand/x/live-demos/1-kit.mp4 --codec h264 --crf 17 --gl=angle --config=remotion.site.config.js
// The music is AlarmDemo's: node scripts/hub-music.mjs alarm-demo
import React from "react";
import { Composition, registerRoot } from "remotion";
import { LiveDemo, TAKES, takeFrames, type TakeId } from "./LiveDemo";

const Root: React.FC = () => <>{(Object.keys(TAKES) as TakeId[]).map((id) => <Composition key={id} id={id} component={LiveDemo} durationInFrames={takeFrames(id)} fps={60} width={1920} height={1080} defaultProps={{ id }} />)}</>;

registerRoot(Root);
