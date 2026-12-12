// npx remotion still src/index-hub-card.tsx HubCard ../public/og/robinhood-chain-hub.png --config=remotion.site.config.js
import React from "react";
import { registerRoot, Still } from "remotion";
import { HubCard } from "./HubCard";

const Root: React.FC = () => <Still id="HubCard" component={HubCard} width={1200} height={630} />;

registerRoot(Root);
