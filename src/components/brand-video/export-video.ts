"use client";

import type React from "react";
import { saveBlob } from "../export";

/**
 * The public license key for Remotion's web renderer, set by the owner. Unset, MP4 export still runs in development
 * (Remotion only logs a warning) but stays off in production, so no render ships before the license question is settled.
 */
export const LICENSE = process.env.NEXT_PUBLIC_REMOTION_LICENSE_KEY || null;
export const EXPORT_ON = !!LICENSE || process.env.NODE_ENV !== "production";

type Size = { frames: number; fps: number; width: number; height: number };

/** Renders a composition to MP4 in this browser (Remotion's web renderer, WebCodecs) and saves it. Nothing is uploaded. */
export async function exportVideo<P extends Record<string, unknown>>(id: string, component: React.FC<P>, props: P, size: Size, file: string, onProgress: (p: number) => void) {
  const { renderMediaOnWeb } = await import("@remotion/web-renderer");
  const { getBlob } = await renderMediaOnWeb({
    composition: { id, component, durationInFrames: size.frames, fps: size.fps, width: size.width, height: size.height, defaultProps: props },
    inputProps: props,
    container: "mp4",
    videoCodec: "h264",
    licenseKey: LICENSE,
    onProgress: (p) => onProgress(p.progress),
  });
  saveBlob(await getBlob(), file);
}
