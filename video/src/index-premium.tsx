import React from "react";
import { registerRoot, Still } from "remotion";
import { PremiumAd, PremiumApp } from "./Premium";

const PremiumRoot: React.FC = () => (
  <>
    <Still id="PremiumAppLight" component={PremiumApp} width={1920} height={1080} defaultProps={{ theme: "light" as const }} />
    <Still id="PremiumAppDark" component={PremiumApp} width={1920} height={1080} defaultProps={{ theme: "dark" as const }} />
    <Still id="PremiumAppAd" component={PremiumAd} width={1920} height={1080} />
  </>
);

registerRoot(PremiumRoot);
