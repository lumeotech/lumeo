// The MCP fun fact film, second version (McpFilm2.tsx). The render command is in that file.
import React from "react";
import { Composition, registerRoot } from "remotion";
import { MCP2_FPS, MCP2_FRAMES, McpFilm2 } from "./McpFilm2";

const Root: React.FC = () => <Composition id="McpFilm2" component={McpFilm2} durationInFrames={MCP2_FRAMES} fps={MCP2_FPS} width={1920} height={1080} />;

registerRoot(Root);
