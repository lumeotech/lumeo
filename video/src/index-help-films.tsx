// Short videos for the holder updates: Pixel share, Brand watch, Taste, Telegram commands, points, GPU backup and the copycat radar, from video/. What they show is drawn by the site's own code.
// npx remotion render src/index-help-films.tsx <Pixels|…|PixelReward|RadarSearch|HubMark|RadarFeed|CheckBot|LogoAlarm|TabCount|SiteBadge|WelcomeKit|WeeklyRadar|HelperRecord|HoldThree|HoldOpen|PixelHowTo> ../brand/x/help-updates/<name>.mp4 --codec h264 --crf 17 --gl=angle --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot } from "remotion";
import { FILMS } from "./HelpFilms";
import { TECH } from "./TechFilms";
import { HOLD } from "./HolderShare";
import { HOWTO } from "./PixelTutorial";

registerRoot(() => <>{Object.entries({ ...FILMS, ...TECH, ...HOLD, ...HOWTO }).map(([id, { film, frames }]) => <Composition key={id} id={id} component={film} durationInFrames={frames} fps={60} width={1920} height={1080} />)}</>);
