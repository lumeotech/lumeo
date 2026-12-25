import React from "react";
import { Composition, registerRoot } from "remotion";
import { IdeaReplyFilm, REPLY_FRAMES } from "./IdeaReplyFilm";

/** "Reply with your project's logo": three logos in marbles, its own entry. */
const RootIdeaReply: React.FC = () => <Composition id="IdeaReply" component={IdeaReplyFilm} durationInFrames={REPLY_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootIdeaReply);
