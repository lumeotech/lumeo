import React from "react";
import { Img, staticFile } from "remotion";
import { AdFrame, ListCard } from "./AdFrame";

/**
 * X stills for updates 31 to 33 (card types) in the light ad look. The hero is a card exported by Lumeo itself
 * (the made-up Orbit project of the examples), shown in the Lumeo window card; a second export of another format floats
 * at the right. The overview still uses a capture of the live Studio's editor (without the site header).
 */

const SHADOW = "0 50px 120px -40px rgba(40,25,15,.32), 0 0 0 1px rgba(20,18,17,.08)";

/** One exported card, floating: a story (9:16) or a square, framed like a phone screen or a print. */
const Shot: React.FC<{ src: string; width: number; radius?: number }> = ({ src, width, radius = 26 }) => (
  <div style={{ width, borderRadius: radius, overflow: "hidden", boxShadow: SHADOW, background: "#fff", padding: 10 }}>
    <Img src={staticFile(`cards33/${src}`)} style={{ display: "block", width: width - 20, height: "auto", borderRadius: radius - 8 }} />
  </div>
);

export const CardsAdPnl: React.FC = () => (
  <AdFrame
    tags={["PnL card", "Read from the chain", "Proof QR"]}
    lines={["PnL cards that", "prove themselves."]}
    hero="cards33/pnl-post-16x9-card-paper.png"
    heroLabel="Studio · PnL card"
    heroLeft={680}
    card={<Shot src="pnl-story-story-midnight.png" width={330} />}
    cta="Paste a buy and a sell."
    url="lumeo.technology/studio"
  />
);

export const CardsAdData: React.FC = () => (
  <AdFrame
    tags={["Data cards", "Stats", "Leaderboard", "Countdown"]}
    lines={["Your numbers,", "in your brand."]}
    hero="cards33/stats-post-16x9-card-midnight.png"
    heroLabel="Studio · Stats card"
    heroLeft={680}
    card={<Shot src="leaderboard-square-card-paper.png" width={440} />}
    cta="Live from the chain."
    url="lumeo.technology/studio"
  />
);

export const CardsAdStyle: React.FC = () => (
  <AdFrame
    tags={["Card style", "Glass", "Grain", "3D logo", "Partners"]}
    lines={["Cards with", "more character."]}
    hero="cards33/partnership-post-16x9-card-paper.png"
    heroLabel="Studio · Partnership card"
    heroLeft={680}
    card={<Shot src="countdown-story-story-paper.png" width={330} />}
    cta="Glass, grain, 3D logo."
    url="lumeo.technology/studio"
  />
);

export const CardsAdAll: React.FC = () => (
  <AdFrame
    tags={["Studio", "8 card types", "6 brand checks"]}
    lines={["Every card you post,", "on brand."]}
    hero="cards33/pnl-crop.png"
    heroLabel="Studio"
    heroLeft={640}
    card={<ListCard title="CARD TYPES" items={["PnL", "Stats", "Leaderboard", "Countdown", "Partnership"]} scale={1.35} />}
    cta="Your kit does the rest."
    url="lumeo.technology/studio"
  />
);
