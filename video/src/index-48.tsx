import React from "react";
import { registerRoot, Still } from "remotion";
import { Update48 } from "./Update48";

/** Update 48 (formats beyond X): one still, render with src/index-48.tsx. */
const Root48: React.FC = () => <Still id="Update48" component={Update48} width={1920} height={1080} />;

registerRoot(Root48);
