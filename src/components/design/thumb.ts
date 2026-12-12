import { checkFrame } from "@/lib/design/checks";
import { flattenFrame } from "@/lib/design/flatten";
import { describeDesign, framesOf, lookOf, type DesignMeta } from "@/lib/design/library";
import type { Doc } from "@/lib/design/model";
import type { Kit } from "@/lib/kit";
import { drawLayout, loadAssets, type Assets, type Background } from "../render";

const NO_BG: Background = { imageUrl: null, palette: [], seed: 1 };
const LONG_SIDE = 560;

/** The first frame as a small JPEG for the dashboard, drawn by the same code as the canvas and the export. */
export function drawThumb(doc: Doc, kit: Kit, assets: Assets): string | null {
  const f = framesOf(doc)[0];
  if (!f) return null;
  const k = Math.min(1, LONG_SIDE / Math.max(f.w, f.h));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(f.w * k)); c.height = Math.max(1, Math.round(f.h * k));
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#151514"; // a frame without a fill shows the canvas, as in the editor
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.scale(k, k);
  try { drawLayout(ctx, flattenFrame(doc, kit, f.id).layout, assets, NO_BG); return c.toDataURL("image/jpeg", 0.86); } catch { return null; }
}

/** The picture and the checks of a stored design, made again: it came from a file, or its kit changed since. */
export async function freshLook(doc: Doc, kit: Kit): Promise<Pick<DesignMeta, "look" | "thumb" | "passed" | "total">> {
  const f = framesOf(doc)[0];
  // The checks measure real type: load the fonts first.
  const assets = f ? await loadAssets(flattenFrame(doc, kit, f.id).layout, kit.logo.src, NO_BG).catch(() => null) : null;
  const { passed, total } = describeDesign(doc, (id) => checkFrame(doc, kit, id));
  return { look: lookOf(kit), thumb: assets && drawThumb(doc, kit, assets), passed, total };
}
