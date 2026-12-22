"use client";

import { EMOTE_SECONDS, LIMITS, kb, overLimit, packPlan, packReadme, type EmoteId, type PackFile } from "@/lib/emotes";
import { encodeGif } from "../design/gif-render";
import { canTelegram, webm } from "../design/sticker-render";
import { zipBlobs } from "../export";
import { drawEmote, type EmoteArt } from "./draw";

export type Made = PackFile & { bytes: number };
export type Pack = { made: Made[]; over: (Made & { why: string })[]; skipped: string[]; zip: Blob; files: number };

const still = (art: EmoteArt, id: EmoteId, px: number, type: string, quality?: number) => {
  const c = document.createElement("canvas");
  c.width = c.height = px;
  drawEmote(c.getContext("2d")!, art, id, 0, px);
  return new Promise<Blob | null>((ok) => c.toBlob(ok, type, quality));
};

/** Makes every file, checks each against its platform's limit, and zips the ones that pass with a README. */
export async function makePack(art: EmoteArt, ids: EmoteId[], onProgress: (p: number, what: string) => void): Promise<Pack> {
  const plan = packPlan(art.name, ids, await canTelegram().catch(() => false)), made: Made[] = [], blobs = new Map<string, Blob>(), skipped: string[] = [];
  if (!plan.some((f) => f.kind === "webm") && ids.length) skipped.push("Telegram video stickers (.webm): this browser cannot make see-through VP9. Chrome and Edge can.");
  for (const [i, f] of plan.entries()) {
    onProgress(i / plan.length, f.path);
    let blob: Blob | null = null;
    try {
      if (f.kind === "png") blob = await still(art, f.id, f.px, "image/png");
      else if (f.kind === "webp") {
        blob = await still(art, f.id, f.px, "image/webp", 0.9);
        if (blob?.type !== "image/webp") { skipped.push(`${f.path}: this browser cannot make WebP pictures.`); continue; }
      } else if (f.kind === "gif") {
        // 15 frames a second first; when that is over Discord's 256 KB, again at 10.
        for (const fps of [15, 10]) {
          blob = await encodeGif({ width: f.px, height: f.px, frames: EMOTE_SECONDS * fps, fps, transparent: true, paint: (ctx, n) => drawEmote(ctx, art, f.id, n / fps, f.px) });
          if (blob.size <= LIMITS.discord.gif) break;
        }
      } else blob = await webm({ seconds: EMOTE_SECONDS, draw: (ctx, t) => drawEmote(ctx, art, f.id, t, f.px) });
    } catch (e) {
      // The WebM encoder gives up when it cannot get under 256 KB; that is an over-limit file, not a broken pack.
      skipped.push(`${f.path}: ${(e as Error).message || "could not be made"}`);
      continue;
    }
    if (!blob) { skipped.push(`${f.path}: could not be made in this browser.`); continue; }
    made.push({ ...f, bytes: blob.size });
    blobs.set(f.path, blob);
  }
  const over = overLimit(made), left = new Set(over.map((o) => o.path));
  const files = made.filter((f) => !left.has(f.path)).map((f) => ({ name: f.path, blob: blobs.get(f.path)! }));
  files.push({ name: "README.txt", blob: new Blob([packReadme(art.name, made.filter((f) => !left.has(f.path)), [...over.map((o) => o.why), ...skipped])], { type: "text/plain" }) });
  onProgress(1, "");
  return { made, over, skipped, zip: await zipBlobs(files), files: files.length - 1 };
}

/** "12 files, the largest 84 KB of 256 KB." */
export function platformLine(made: Made[]) {
  if (!made.length) return "Nothing made";
  const big = made.reduce((a, b) => (b.bytes / b.limit > a.bytes / a.limit ? b : a));
  return `${made.length} files, the largest ${kb(big.bytes)} of ${kb(big.limit)}`;
}
