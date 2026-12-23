import type { Kit } from "../kit.ts";
import type { MosaicFields } from "../holder-mosaic.ts";
import { blockSpot } from "./materials.ts";
import { newNodeId, type Doc, type MosaicNode } from "./model.ts";
import { addNode } from "./ops.ts";

export type MosaicSource = Pick<MosaicNode, "token" | "symbol" | "shape" | "word" | "mode" | "block" | "at">;

/** Puts a holder mosaic on a frame as a block at the shape's ratio (w / h), where it touches no words, logo or code. */
export function addMosaic(d: Doc, kit: Kit, frameId: string, src: MosaicSource, dots: MosaicFields, ratio: number): { doc: Doc; id: string } {
  const b = blockSpot(d, frameId, ratio);
  const node: MosaicNode = {
    id: newNodeId(), parent: frameId, name: `Holder mosaic · ${src.symbol || "token"}`.slice(0, 48), opacity: 1, ...b.rect,
    type: "mosaic", paint: "accent", ...src, ...dots,
  };
  return { doc: addNode(d, kit, node, b.index), id: node.id };
}
