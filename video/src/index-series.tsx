// Brand video series (update 49b): Lumeo's own updates in the locked "Data update" series, in the Lumeo kit.
// The plan's stills put two different updates side by side on the same frame of the same series.
// npx remotion still src/index-series.tsx SeriesPair out.png --frame=92 --config=remotion.site.config.js
// npx remotion render src/index-series.tsx Update48 out.mp4 --codec h264 --crf 18 --config=remotion.site.config.js
import React from "react";
import { AbsoluteFill, Composition, registerRoot } from "remotion";
import { SeriesVideo } from "../../src/components/brand-video/SeriesVideo";
import { planSeries, timeline, type Slots } from "../../src/lib/brand-series.ts";
import { LUMEO, LUMEO_UPDATES, U46, U48 } from "./series-data";
import { DISPLAY, MONO, TEXT } from "./Ad";

const FONT_VARS = { "--font-display": DISPLAY, "--font-text": TEXT, "--font-jetbrains": MONO } as React.CSSProperties;
const One: React.FC<{ slots: Slots }> = ({ slots }) => (
  <div style={{ ...FONT_VARS, position: "absolute", inset: 0 }}>
    <SeriesVideo plan={planSeries(LUMEO, LUMEO_UPDATES, slots)} />
  </div>
);

/** Two updates of one series on the same frame, side by side, for the plan's stills. */
const Pair: React.FC = () => (
  <AbsoluteFill style={{ ...FONT_VARS, background: "#F4F1EA", flexDirection: "row", gap: 32, padding: 32, alignItems: "center" }}>
    {[U48, U46].map((s, i) => (
      <div key={i} style={{ width: 960, height: 540, position: "relative", overflow: "hidden", borderRadius: 12 }}>
        <div style={{ width: 1920, height: 1080, transform: "scale(0.5)", transformOrigin: "0 0", position: "absolute" }}><One slots={s} /></div>
      </div>
    ))}
  </AbsoluteFill>
);

const T = timeline("standard");
const Root: React.FC = () => (
  <>
    <Composition id="SeriesPair" component={Pair} durationInFrames={T.frames} fps={30} width={1984} height={604} />
    <Composition id="Update48" component={One} defaultProps={{ slots: U48 }} durationInFrames={T.frames} fps={30} width={1920} height={1080} />
    <Composition id="Update46" component={One} defaultProps={{ slots: U46 }} durationInFrames={T.frames} fps={30} width={1920} height={1080} />
  </>
);
registerRoot(Root);
