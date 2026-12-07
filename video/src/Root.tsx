import { Composition, Still } from "remotion";
import { Ad, AD_FPS, AD_FRAMES } from "./Ad";
import { DEMO_FPS, DEMO_FRAMES, StudioCard, StudioDemo } from "./StudioDemo";
import { TEASER_FPS, TEASER_FRAMES, Teaser } from "./Teaser";
import { RUNDOWN_FPS, RUNDOWN_FRAMES, Rundown } from "./Rundown";
import { CA_FPS, CA_FRAMES, LaunchCA } from "./LaunchCA";
import { LaunchSupply, SUPPLY_DEFAULTS, SUPPLY_FPS, supplyMetadata } from "./LaunchSupply";
import { LaunchVault, VAULT_DEFAULTS, VAULT_FPS, VAULT_FRAMES } from "./LaunchVault";
import { DexHeader, DexIcon, DexIconSunset } from "./Dex";
import { DEX_FPS, DEX_FRAMES, LaunchDex } from "./LaunchDex";
import { DEMO_REC_FPS, DEMO_REC_FRAMES, LaunchDemo } from "./LaunchDemo";
import { AI_FPS, AI_FRAMES, LaunchAI } from "./LaunchAI";
import { BUILDLOG_FPS, BUILDLOG_TEMPLATE, BuildLog, buildLogMetadata } from "./BuildLog";
import { BUILDLOG_1, BUILDLOG_7, BUILDLOG_8 } from "./BuildLogs";

export const Root: React.FC = () => (
  <>
    <Composition id="Ad16x9" component={Ad} durationInFrames={AD_FRAMES} fps={AD_FPS} width={1920} height={1080} />
    <Composition id="Ad1x1" component={Ad} durationInFrames={AD_FRAMES} fps={AD_FPS} width={1080} height={1080} />
    <Composition id="StudioDemo" component={StudioDemo} durationInFrames={DEMO_FRAMES} fps={DEMO_FPS} width={1920} height={1080} />
    <Composition id="Teaser" component={Teaser} durationInFrames={TEASER_FRAMES} fps={TEASER_FPS} width={1920} height={1080} />
    <Composition id="Rundown" component={Rundown} durationInFrames={RUNDOWN_FRAMES} fps={RUNDOWN_FPS} width={1920} height={1080} />
    <Still id="StudioCard" component={StudioCard} width={1920} height={1080} />
    {/* $LUMEO launch posts for X only (never the site). Placeholders live at the top of each file. */}
    <Composition id="LaunchCA16x9" component={LaunchCA} durationInFrames={CA_FRAMES} fps={CA_FPS} width={1920} height={1080} />
    <Composition id="LaunchCA1x1" component={LaunchCA} durationInFrames={CA_FRAMES} fps={CA_FPS} width={1080} height={1080} />
    <Composition id="LaunchSupply" component={LaunchSupply} defaultProps={SUPPLY_DEFAULTS} calculateMetadata={supplyMetadata} durationInFrames={700} fps={SUPPLY_FPS} width={1920} height={1080} />
    <Composition id="LaunchVault" component={LaunchVault} defaultProps={VAULT_DEFAULTS} durationInFrames={VAULT_FRAMES} fps={VAULT_FPS} width={1920} height={1080} />
    <Composition id="LaunchDex" component={LaunchDex} durationInFrames={DEX_FRAMES} fps={DEX_FPS} width={1920} height={1080} />
    <Composition id="LaunchAI" component={LaunchAI} durationInFrames={AI_FRAMES} fps={AI_FPS} width={1920} height={1080} />
    {/* Build log series (tech updates): the template; each update gets its own props. */}
    <Composition id="BuildLog" component={BuildLog} defaultProps={BUILDLOG_TEMPLATE} calculateMetadata={buildLogMetadata} durationInFrames={600} fps={BUILDLOG_FPS} width={1920} height={1080} />
    <Composition id="BuildLog1" component={BuildLog} defaultProps={BUILDLOG_1} calculateMetadata={buildLogMetadata} durationInFrames={600} fps={BUILDLOG_FPS} width={1920} height={1080} />
    <Composition id="BuildLog7" component={BuildLog} defaultProps={BUILDLOG_7} calculateMetadata={buildLogMetadata} durationInFrames={600} fps={BUILDLOG_FPS} width={1920} height={1080} />
    <Composition id="BuildLog8" component={BuildLog} defaultProps={BUILDLOG_8} calculateMetadata={buildLogMetadata} durationInFrames={600} fps={BUILDLOG_FPS} width={1920} height={1080} />
    <Composition id="LaunchDemo" component={LaunchDemo} durationInFrames={DEMO_REC_FRAMES} fps={DEMO_REC_FPS} width={1920} height={1080} />
    {/* DexScreener paid token profile: icon 1:1, header 3:1. */}
    <Still id="DexIcon" component={DexIcon} width={1024} height={1024} />
    <Still id="DexIconSunset" component={DexIconSunset} width={1024} height={1024} />
    <Still id="DexHeader" component={DexHeader} width={1500} height={500} />
  </>
);
