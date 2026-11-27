"use client";

import { ADJUST_FPS, ADJUST_FRAMES, AdjustScene, type AdjustProps } from "./AdjustScene";
import ScenePlayer from "./ScenePlayer";

/** The "adjusting" animation for one layout. Loaded lazily so Remotion is only fetched by browsers that show it. */
export default function AdjustPlayer({ label, onFrame, onEnded, loop = true, className, ...props }: AdjustProps & {
  label: string;
  onFrame?: (frame: number) => void;
  onEnded?: () => void;
  loop?: boolean;
  className?: string;
}) {
  return (
    <ScenePlayer
      component={AdjustScene}
      inputProps={props}
      width={props.layout.width}
      height={props.layout.height}
      frames={ADJUST_FRAMES}
      fps={ADJUST_FPS}
      loop={loop}
      onFrame={onFrame}
      onEnded={onEnded}
      label={label}
      className={className}
    />
  );
}
