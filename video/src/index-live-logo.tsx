import React from "react";
import { Composition, registerRoot } from "remotion";
import { LiveLogo, LIVE_LOGO_FRAMES } from "./LiveLogo";

/** Play your logo a song (/live): its own entry. Render with --gl=angle --config=remotion.site.config.js. */
const RootLiveLogo: React.FC = () => <Composition id="LiveLogo" component={LiveLogo} durationInFrames={LIVE_LOGO_FRAMES} fps={60} width={1920} height={1080} />;

registerRoot(RootLiveLogo);
