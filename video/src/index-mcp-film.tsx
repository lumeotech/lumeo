// The MCP fun fact film (McpFilm.tsx). The render command is in that file.
import React from "react";
import { Composition, registerRoot } from "remotion";
import { MCP_FPS, MCP_FRAMES, McpFilm } from "./McpFilm";

const Root: React.FC = () => <Composition id="McpFilm" component={McpFilm} durationInFrames={MCP_FRAMES} fps={MCP_FPS} width={1920} height={1080} />;

registerRoot(Root);
