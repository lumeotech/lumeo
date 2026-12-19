// A week of posts from one brief, from video/. First: node scripts/record-size-week.mjs <playwright dir> week, then unzip
// public/size-week/week.zip into public/size-week/week/.
// npx remotion render src/index-week-of-posts.tsx WeekOfPosts ../brand/video/lumeo-week-of-posts.mp4 --codec h264 --crf 18 --gl=angle --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot } from "remotion";
import { FPS } from "./EverySize";
import { WEEK_FRAMES, WeekOfPosts } from "./WeekOfPosts";

registerRoot(() => <Composition id="WeekOfPosts" component={WeekOfPosts} durationInFrames={WEEK_FRAMES} fps={FPS} width={1920} height={1080} defaultProps={{ music: true }} />);
