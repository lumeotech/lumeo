import React from "react";
import { Composition, registerRoot } from "remotion";
import { TalkToEditFilm, TALK_TO_EDIT_FRAMES } from "./TalkToEditFilm";

/** Talk to edit (/design): its own entry. */
const RootTalkToEdit: React.FC = () => <Composition id="TalkToEdit" component={TalkToEditFilm} durationInFrames={TALK_TO_EDIT_FRAMES} fps={30} width={1920} height={1080} />;

registerRoot(RootTalkToEdit);
