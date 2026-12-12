// Brand video series (update 49b): Lumeo's own updates in the locked "Data update" series, in the Lumeo kit.
// The plan's stills put two different updates side by side on the same frame of the same series.
// npx remotion still src/index-series.tsx SeriesPair out.png --frame=92 --public-dir=../public --config=remotion.site.config.js
// npx remotion render src/index-series.tsx Update48 out.mp4 --codec h264 --crf 18 --public-dir=../public --config=remotion.site.config.js
import React from "react";
import { AbsoluteFill, Composition, registerRoot, staticFile } from "remotion";
import { SeriesVideo } from "../../src/components/brand-video/SeriesVideo";
import { planSeries, timeline, type Series, type Slots } from "../../src/lib/brand-series.ts";
import { SAMPLE_KIT, type Kit } from "../../src/lib/kit.ts";
import { DISPLAY, MONO, TEXT } from "./Ad";

const LUMEO: Kit = {
  ...SAMPLE_KIT,
  logo: { src: staticFile("lumeo-logo-on-dark.svg"), aspect: 901 / 320 },
  colors: [...SAMPLE_KIT.colors, { role: "extra", value: "#E0348C" }],
};
export const LUMEO_UPDATES: Series = { id: "lumeo-updates", name: "Lumeo updates", template: "data-update", kitId: "lumeo", pace: "standard", transition: "pixel" };
const END = { url: "lumeo.technology", ca: "0x5be717bedbd31be918e7ba830da24b851055454d" };

// Figures from the shipped updates (notes update-48-shipped.md and update-46-report.md), exactly as checked live.
export const U48: Slots = {
  kicker: "Lumeo · Update 48", line1: "One post,", line2: "every feed.", source: "Lumeo API · /api/v1/formats",
  rows: [
    { label: "Post formats in the studio", value: "13", href: "https://lumeo.technology/api/v1/formats", from: "read" },
    { label: "New this update", value: "5", href: null, from: "typed" },
    { label: "Checks on every post", value: "7", href: null, from: "typed" },
  ],
  takeaway: "Pick All formats and download every size in one ZIP, each with its receipt.", ...END,
};
export const U46: Slots = {
  kicker: "Lumeo · Update 46", line1: "Lumeo inside", line2: "your AI assistant.", source: "Lumeo API · /api/mcp",
  rows: [
    { label: "Tools for assistants", value: "3", href: "https://lumeo.technology/docs#mcp", from: "typed" },
    { label: "Tool calls an hour, no key", value: "300", href: null, from: "typed" },
    { label: "MCP protocol version", value: "2025-11-25", href: null, from: "typed" },
  ],
  takeaway: "Ask your assistant for a post and it comes back checked against your kit.", ...END,
};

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
