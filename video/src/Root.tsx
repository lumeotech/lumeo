import { Composition, Still } from "remotion";
import { Ad, AD_FPS, AD_FRAMES } from "./Ad";
import { DEMO_FPS, DEMO_FRAMES, StudioCard, StudioDemo } from "./StudioDemo";

export const Root: React.FC = () => (
  <>
    <Composition id="Ad16x9" component={Ad} durationInFrames={AD_FRAMES} fps={AD_FPS} width={1920} height={1080} />
    <Composition id="Ad1x1" component={Ad} durationInFrames={AD_FRAMES} fps={AD_FPS} width={1080} height={1080} />
    <Composition id="StudioDemo" component={StudioDemo} durationInFrames={DEMO_FRAMES} fps={DEMO_FPS} width={1920} height={1080} />
    <Still id="StudioCard" component={StudioCard} width={1920} height={1080} />
  </>
);
