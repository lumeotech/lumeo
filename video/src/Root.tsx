import { Composition, Still } from "remotion";
import { Ad, AD_FPS, AD_FRAMES } from "./Ad";
import { DEMO_FPS, DEMO_FRAMES, StudioCard, StudioDemo } from "./StudioDemo";
import { TEASER_FPS, TEASER_FRAMES, Teaser } from "./Teaser";
import { RUNDOWN_FPS, RUNDOWN_FRAMES, Rundown } from "./Rundown";
import { CA_FPS, CA_FRAMES, LaunchCA } from "./LaunchCA";
import { LaunchSupply, SUPPLY_DEFAULTS, SUPPLY_FPS, supplyMetadata } from "./LaunchSupply";
import { LaunchVault, VAULT_DEFAULTS, VAULT_FPS, VAULT_FRAMES } from "./LaunchVault";
import { VAULT_MIN_FPS, VAULT_MIN_FRAMES, VaultMin } from "./VaultMin";
import { DEX_PAID_FPS, DEX_PAID_FRAMES, DexPaid } from "./DexPaid";
import { TX_SQUARE_FPS, TX_SQUARE_FRAMES, TxSquare } from "./TxSquare";
import { PROOF_TEASER_FPS, PROOF_TEASER_FRAMES, ProofTeaser } from "./ProofTeaser";
import { UPDATE13_FRAMES, Update13 } from "./Update13";
import { HERO3D_FRAMES, Hero3D } from "./Hero3D";
import { DESIGN_FRAMES, DesignEditor } from "./DesignEditor";
import { UPDATE16_FRAMES, Update16 } from "./Update16";
import { UPDATE_KITS_FRAMES, UpdateKits } from "./UpdateKits";
import { UPDATE_PREVIEW_BADGE_FRAMES, UpdatePreviewBadge } from "./UpdatePreviewBadge";
import { THREAD_CHART_FRAMES, THREAD_END_FRAMES, THREAD_HOOK_FRAMES, THREAD_LANG_FRAMES, THREAD_WEEK_FRAMES, ThreadChart, ThreadEnd, ThreadHook, ThreadLang, ThreadWeek, SoloChart, SoloLang, SoloWeek } from "./Thread2124";
import { UPDATE_25_FRAMES, Update25 } from "./Update25";
import { U25_MASK_FRAMES, U25Mask } from "./U25Mask";
import { GithubPublic } from "./GithubPublic";
import { DexHeader, DexIcon, DexIconSunset } from "./Dex";
import { DEX_FPS, DEX_FRAMES, LaunchDex } from "./LaunchDex";
import { DEMO_REC_FPS, DEMO_REC_FRAMES, LaunchDemo } from "./LaunchDemo";
import { AI_FPS, AI_FRAMES, LaunchAI } from "./LaunchAI";
import { BUILDLOG_FPS, BUILDLOG_TEMPLATE, BuildLog, buildLogMetadata } from "./BuildLog";
import { BUILDLOG_1, BUILDLOG_2, BUILDLOG_3, BUILDLOG_4, BUILDLOG_5, BUILDLOG_6, BUILDLOG_7, BUILDLOG_8, BUILDLOG_9, BUILDLOG_10, BUILDLOG_11, BUILDLOG_12 } from "./BuildLogs";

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
    <Composition id="VaultMin" component={VaultMin} durationInFrames={VAULT_MIN_FRAMES} fps={VAULT_MIN_FPS} width={1920} height={1080} />
    <Composition id="DexPaid" component={DexPaid} durationInFrames={DEX_PAID_FRAMES} fps={DEX_PAID_FPS} width={1920} height={1080} />
    <Composition id="TxSquare" component={TxSquare} durationInFrames={TX_SQUARE_FRAMES} fps={TX_SQUARE_FPS} width={1080} height={1080} />
    <Composition id="ProofTeaser" component={ProofTeaser} durationInFrames={PROOF_TEASER_FRAMES} fps={PROOF_TEASER_FPS} width={1920} height={1080} />
    <Composition id="Update13" component={Update13} durationInFrames={UPDATE13_FRAMES} fps={30} width={1920} height={1080} />
    <Composition id="Hero3D" component={Hero3D} durationInFrames={HERO3D_FRAMES} fps={30} width={1920} height={1080} />
    <Composition id="DesignEditor" component={DesignEditor} durationInFrames={DESIGN_FRAMES} fps={30} width={1920} height={1080} />
    <Composition id="Update16" component={Update16} durationInFrames={UPDATE16_FRAMES} fps={30} width={1920} height={1080} />
    <Composition id="UpdateKits" component={UpdateKits} durationInFrames={UPDATE_KITS_FRAMES} fps={30} width={1920} height={1080} />
    <Composition id="UpdatePreviewBadge" component={UpdatePreviewBadge} durationInFrames={UPDATE_PREVIEW_BADGE_FRAMES} fps={30} width={1920} height={1080} />
    <Composition id="ThreadHook" component={ThreadHook} durationInFrames={THREAD_HOOK_FRAMES} fps={30} width={1920} height={1080} />
    <Composition id="ThreadWeek" component={ThreadWeek} durationInFrames={THREAD_WEEK_FRAMES} fps={30} width={1920} height={1080} />
    <Composition id="ThreadLang" component={ThreadLang} durationInFrames={THREAD_LANG_FRAMES} fps={30} width={1920} height={1080} />
    <Composition id="ThreadChart" component={ThreadChart} durationInFrames={THREAD_CHART_FRAMES} fps={30} width={1920} height={1080} />
    <Composition id="ThreadEnd" component={ThreadEnd} durationInFrames={THREAD_END_FRAMES} fps={30} width={1920} height={1080} />
    <Composition id="SoloWeek" component={SoloWeek} durationInFrames={THREAD_WEEK_FRAMES} fps={30} width={1920} height={1080} />
    <Composition id="SoloLang" component={SoloLang} durationInFrames={THREAD_LANG_FRAMES} fps={30} width={1920} height={1080} />
    <Composition id="SoloChart" component={SoloChart} durationInFrames={THREAD_CHART_FRAMES} fps={30} width={1920} height={1080} />
    <Composition id="Update25" component={Update25} durationInFrames={UPDATE_25_FRAMES} fps={30} width={1920} height={1080} />
    <Composition id="U25Mask" component={U25Mask} durationInFrames={U25_MASK_FRAMES} fps={30} width={1920} height={1080} />
    <Composition id="LaunchDex" component={LaunchDex} durationInFrames={DEX_FRAMES} fps={DEX_FPS} width={1920} height={1080} />
    <Composition id="LaunchAI" component={LaunchAI} durationInFrames={AI_FRAMES} fps={AI_FPS} width={1920} height={1080} />
    {/* Build log series (tech updates): the template; each update gets its own props. */}
    <Composition id="BuildLog" component={BuildLog} defaultProps={BUILDLOG_TEMPLATE} calculateMetadata={buildLogMetadata} durationInFrames={600} fps={BUILDLOG_FPS} width={1920} height={1080} />
    <Composition id="BuildLog1" component={BuildLog} defaultProps={BUILDLOG_1} calculateMetadata={buildLogMetadata} durationInFrames={600} fps={BUILDLOG_FPS} width={1920} height={1080} />
    <Composition id="BuildLog2" component={BuildLog} defaultProps={BUILDLOG_2} calculateMetadata={buildLogMetadata} durationInFrames={600} fps={BUILDLOG_FPS} width={1920} height={1080} />
    <Composition id="BuildLog3" component={BuildLog} defaultProps={BUILDLOG_3} calculateMetadata={buildLogMetadata} durationInFrames={600} fps={BUILDLOG_FPS} width={1920} height={1080} />
    <Composition id="BuildLog4" component={BuildLog} defaultProps={BUILDLOG_4} calculateMetadata={buildLogMetadata} durationInFrames={600} fps={BUILDLOG_FPS} width={1920} height={1080} />
    <Composition id="BuildLog5" component={BuildLog} defaultProps={BUILDLOG_5} calculateMetadata={buildLogMetadata} durationInFrames={600} fps={BUILDLOG_FPS} width={1920} height={1080} />
    <Composition id="BuildLog6" component={BuildLog} defaultProps={BUILDLOG_6} calculateMetadata={buildLogMetadata} durationInFrames={600} fps={BUILDLOG_FPS} width={1920} height={1080} />
    <Composition id="BuildLog7" component={BuildLog} defaultProps={BUILDLOG_7} calculateMetadata={buildLogMetadata} durationInFrames={600} fps={BUILDLOG_FPS} width={1920} height={1080} />
    <Composition id="BuildLog8" component={BuildLog} defaultProps={BUILDLOG_8} calculateMetadata={buildLogMetadata} durationInFrames={600} fps={BUILDLOG_FPS} width={1920} height={1080} />
    <Composition id="BuildLog9" component={BuildLog} defaultProps={BUILDLOG_9} calculateMetadata={buildLogMetadata} durationInFrames={600} fps={BUILDLOG_FPS} width={1920} height={1080} />
    <Composition id="BuildLog10" component={BuildLog} defaultProps={BUILDLOG_10} calculateMetadata={buildLogMetadata} durationInFrames={600} fps={BUILDLOG_FPS} width={1920} height={1080} />
    <Composition id="BuildLog11" component={BuildLog} defaultProps={BUILDLOG_11} calculateMetadata={buildLogMetadata} durationInFrames={600} fps={BUILDLOG_FPS} width={1920} height={1080} />
    <Composition id="BuildLog12" component={BuildLog} defaultProps={BUILDLOG_12} calculateMetadata={buildLogMetadata} durationInFrames={600} fps={BUILDLOG_FPS} width={1920} height={1080} />
    <Composition id="LaunchDemo" component={LaunchDemo} durationInFrames={DEMO_REC_FRAMES} fps={DEMO_REC_FPS} width={1920} height={1080} />
    {/* DexScreener paid token profile: icon 1:1, header 3:1. */}
    <Still id="GithubPublic" component={GithubPublic} width={1920} height={1080} />
    <Still id="DexIcon" component={DexIcon} width={1024} height={1024} />
    <Still id="DexIconSunset" component={DexIconSunset} width={1024} height={1024} />
    <Still id="DexHeader" component={DexHeader} width={1500} height={500} />
  </>
);
