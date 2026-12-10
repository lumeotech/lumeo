import React from "react";
import { registerRoot, Still } from "remotion";
import { CardsAdAll, CardsAdData, CardsAdPnl, CardsAdStyle } from "./CardsAd";

const CardsRoot: React.FC = () => (
  <>
    <Still id="CardsAdPnl" component={CardsAdPnl} width={1920} height={1080} />
    <Still id="CardsAdData" component={CardsAdData} width={1920} height={1080} />
    <Still id="CardsAdStyle" component={CardsAdStyle} width={1920} height={1080} />
    <Still id="CardsAdAll" component={CardsAdAll} width={1920} height={1080} />
  </>
);

registerRoot(CardsRoot);
