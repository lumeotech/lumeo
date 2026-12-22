"use client";

import { clipType } from "@/lib/ar";
import { saveBlob } from "../export";

/** Everything here works on the canvas the person sees. Nothing is uploaded: a photo or clip goes to the share sheet or a download. */

export const photoOf = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("The browser could not make the picture."))), "image/jpeg", 0.92));

export const canClip = () => typeof MediaRecorder !== "undefined" && typeof HTMLCanvasElement !== "undefined" && "captureStream" in HTMLCanvasElement.prototype && !!clipType((t) => MediaRecorder.isTypeSupported(t));

export type Clip = { ext: "mp4" | "webm"; stop: () => Promise<Blob> };

/** Records what is drawn on `canvas` from now until stop. */
export function startClip(canvas: HTMLCanvasElement, fps = 30): Clip {
  const kind = clipType((t) => MediaRecorder.isTypeSupported(t));
  if (!kind) throw new Error("This browser cannot record a clip. Take a photo instead.");
  const stream = canvas.captureStream(fps), rec = new MediaRecorder(stream, { mimeType: kind.type, videoBitsPerSecond: 8_000_000 }), parts: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  const done = new Promise<Blob>((ok) => {
    rec.onstop = () => { for (const t of stream.getTracks()) t.stop(); ok(new Blob(parts, { type: kind.type.split(";")[0] })); };
  });
  rec.start(250);
  return { ext: kind.ext, stop: () => { if (rec.state !== "inactive") rec.stop(); return done; } };
}

/** Can this phone hand the file to its share sheet? */
export function canShareFile(blob: Blob, name: string) {
  return typeof navigator !== "undefined" && matchMedia("(pointer: coarse)").matches && !!navigator.canShare?.({ files: [new File([blob], name, { type: blob.type })] });
}

/** On a phone the share sheet can post it or put it in the photos; elsewhere it is a download. */
export async function deliver(blob: Blob, name: string): Promise<"shared" | "saved" | "kept"> {
  if (canShareFile(blob, name)) {
    try { await navigator.share({ files: [new File([blob], name, { type: blob.type })] }); return "shared"; }
    catch (e) { if ((e as Error).name === "AbortError") return "kept"; }
  }
  saveBlob(blob, name);
  return "saved";
}
