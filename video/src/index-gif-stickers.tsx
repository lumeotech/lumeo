import React from "react";
import { Composition, registerRoot } from "remotion";
import { GifStickers, GIF_STICKERS_FRAMES } from "./GifStickers";

/** GIFs and logo stickers (the /design Export tab): its own entry. */
const RootGifStickers: React.FC = () => (
  <Composition id="GifStickers" component={GifStickers} durationInFrames={GIF_STICKERS_FRAMES} fps={30} width={1920} height={1080} defaultProps={{ music: true }} />
);

registerRoot(RootGifStickers);
