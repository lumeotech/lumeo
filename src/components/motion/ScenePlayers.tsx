"use client";

import { FLOW_FRAMES, FLOW_H, FLOW_W, JobFlowScene } from "./JobFlowScene";
import { LOOP_FRAMES, LOOP_SIZE, LoopScene } from "./LoopScene";
import ScenePlayer from "./ScenePlayer";

/** Players for the pipeline and flywheel scenes. One module, loaded lazily by Scenes.tsx. */
export function JobFlowPlayer({ className }: { className?: string }) {
  return <ScenePlayer component={JobFlowScene} inputProps={{}} width={FLOW_W} height={FLOW_H} frames={FLOW_FRAMES} stillFrame={246} label="Animation: one post going through parse, plan, render on an idle GPU, verify and compose" className={className} />;
}

export function LoopPlayer({ className }: { className?: string }) {
  return <ScenePlayer component={LoopScene} inputProps={{}} width={LOOP_SIZE} height={LOOP_SIZE} frames={LOOP_FRAMES} stillFrame={45} label="Animation: the planned flywheel, posts become jobs, GPUs earn, the network posts again" className={className} />;
}
