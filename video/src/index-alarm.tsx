// Brand alarm, from video/: node scripts/alarm-music.mjs
// npx remotion render src/index-alarm.tsx Film ../brand/video/lumeo-brand-alarm.mp4 --codec h264 --crf 16 --gl=angle --config=remotion.site.config.js
// npx remotion still src/index-alarm.tsx Picture ../brand/x/brand-alarm/brand-alarm.png --gl=angle --config=remotion.site.config.js
// npx remotion still src/index-alarm.tsx Bot ../brand/x/brand-alarm/telegram-bot.png --gl=angle --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot, Still } from "remotion";
import { ALARM_FRAMES, AlarmFilm } from "./AlarmFilm";
import { AlarmPicture } from "./AlarmPicture";
import { BotPicture } from "./BotPicture";

const Root: React.FC = () => (
  <>
    <Composition id="Film" component={AlarmFilm} durationInFrames={ALARM_FRAMES} fps={60} width={1920} height={1080} />
    <Still id="Picture" component={AlarmPicture} width={1920} height={1080} />
    <Still id="Bot" component={BotPicture} width={1024} height={1024} />
  </>
);

registerRoot(Root);
