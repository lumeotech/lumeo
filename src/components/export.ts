"use client";

import { zipSync } from "fflate";

/** Saves a blob as a file download. */
export function saveBlob(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Packs files into one ZIP, so a set of exports is a single download (browsers block many downloads in a row). */
export async function zipBlobs(files: { name: string; blob: Blob }[]): Promise<Blob> {
  const entries: Record<string, Uint8Array> = {};
  for (const f of files) entries[f.name] = new Uint8Array(await f.blob.arrayBuffer());
  // Images are already compressed: store them as they are.
  const out = zipSync(entries, { level: 0 });
  return new Blob([out.buffer as ArrayBuffer], { type: "application/zip" });
}

/** Copies a PNG to the clipboard. Returns false where the browser does not support image clipboards. */
export async function copyPng(blob: Blob): Promise<boolean> {
  if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) return false;
  await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
  return true;
}

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "lumeo";
