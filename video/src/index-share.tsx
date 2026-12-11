import React from "react";
import { Composition, registerRoot } from "remotion";
import { ShareCards, SHARE_CARDS_FRAMES } from "./ShareCards";

/** The share cards video in the light ad look (render with src/index-share.tsx --config=remotion.site.config.js). */
const RootShare: React.FC = () => <Composition id="ShareCards" component={ShareCards} durationInFrames={SHARE_CARDS_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootShare);
