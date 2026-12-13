// Pictures for the tech updates, from video/, for each of Colors, Names, Shapes, Figures and Speed:
// npx remotion still src/index-tech.tsx Colors ../brand/x/tech-updates/1-colors.png --gl=angle --config=remotion.site.config.js
import React from "react";
import { registerRoot, Still } from "remotion";
import * as P from "./TechPictures";

const Root: React.FC = () => <>{Object.entries(P).map(([id, component]) => <Still key={id} id={id} component={component} width={1920} height={1080} />)}</>;

registerRoot(Root);
