// Entry for the collab announcement template only, so Root.tsx stays untouched. It draws with the site's own components,
// so render with the site config. The default props are the fictional demo partner; pass a real one with --props.
// npx remotion render src/index-collab.tsx Collab ../brand/video/lumeo-collab-template-demo.mp4 --codec h264 --crf 18 --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot } from "remotion";
import { COLLAB_FPS, Collab, collabFrames, type CollabProps } from "./Collab";

export const DEMO_PARTNER: CollabProps = {
  partnerName: "Partner",
  partnerLogo: "collab/partner-logo.svg",
  partnerColors: { ground: "#0F1B2D", accent: "#2EC4B6", text: "#F2F5FA", extra: "#FFD166" },
  partnerUrl: "partner.example",
  lines: [
    "Partner is coming to Lumeo",
    "Its brand kit, built from one link",
    "Every Partner post, drawn in its own colors",
  ],
};

const CollabRoot: React.FC = () => (
  <Composition id="Collab" component={Collab} defaultProps={DEMO_PARTNER} calculateMetadata={({ props }) => ({ durationInFrames: collabFrames(props) })} durationInFrames={collabFrames(DEMO_PARTNER)} fps={COLLAB_FPS} width={1920} height={1080} />
);

registerRoot(CollabRoot);
