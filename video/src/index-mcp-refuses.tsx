// X still: the MCP server refusing an image (McpRefuses.tsx). The render command is in that file.
import React from "react";
import { Still, registerRoot } from "remotion";
import { McpRefuses } from "./McpRefuses";

const Root: React.FC = () => <Still id="McpRefuses" component={McpRefuses} width={1920} height={1080} />;

registerRoot(Root);
