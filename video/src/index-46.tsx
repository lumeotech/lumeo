import React from "react";
import { registerRoot, Still } from "remotion";
import { Update46 } from "./Update46";

/** Update 46 (Lumeo inside AI assistants), one 1920x1080 still (render with src/index-46.tsx). */
const Root46: React.FC = () => <Still id="Update46" component={Update46} width={1920} height={1080} />;

registerRoot(Root46);
