import React from "react";
import { registerRoot, Still } from "remotion";
import { AdFrame, ListCard } from "./AdFrame";

/**
 * X still: Pixel share needs 3,000,000 $LUMEO in the signed-in wallet (from 2026-12-16). The hero is the live /pixels
 * page while a tab draws; the card lists the three steps. No amounts, rates or pool figures.
 */
export const Hold3MAd: React.FC = () => (
  <AdFrame
    tags={["Pixel share", "3M $LUMEO to draw", "Open today"]}
    lines={["Hold 3M $LUMEO.", "Draw for brands."]}
    hero="help-films/pixels-on-top.png"
    heroLabel="Pixel share"
    heroLeft={680}
    card={<ListCard title="TO DRAW" items={["Hold 3,000,000 $LUMEO", "Sign in at /pixels", "Keep the tab open"]} scale={1.35} />}
    cta="Leave a tab open."
    url="lumeo.technology/pixels"
  />
);

registerRoot(() => <Still id="Hold3MAd" component={Hold3MAd} width={1920} height={1080} />);
