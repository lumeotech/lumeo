import React from "react";
import { Composition, registerRoot } from "remotion";
import { PostTemplatesFilm, TEMPLATE_FRAMES } from "./PostTemplatesFilm";

/** Post templates on the /design canvas (ten tiles, one pick, a sentence, the post in the kit): its own entry. */
const RootPostTemplates: React.FC = () => <Composition id="PostTemplates" component={PostTemplatesFilm} durationInFrames={TEMPLATE_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootPostTemplates);
