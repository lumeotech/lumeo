import type { Kit } from "../kit.ts";
import type { Rect } from "../layout.ts";
import { autoFixFrame, checkFrame } from "./checks.ts";
import { deviceAspect, deviceFor, deviceName } from "./devices.ts";
import { absRect, containsPoint, descendants, insideRect, isLockedDeep, newNodeId, overlaps, safeOf, type DeviceKind, type DeviceNode, type Doc, type FrameNode, type ImageNode } from "./model.ts";
import { addNode, normalize } from "./ops.ts";
import { flowFrame } from "./sizes.ts";

/**
 * Where a device lands on a design. In a frame it takes the largest clear spot beside the words; when the words leave
 * none, the frame's layers flow around it (the reflow of Every size), so a screenshot dropped on a finished post gives
 * a finished post.
 */

type Spec = { device: DeviceKind; src: string | null } & Partial<Pick<DeviceNode, "angle" | "finish" | "paint" | "id" | "fit" | "scroll">>;

export function makeDevice(spec: Spec, box: { x: number; y: number; w: number }, parent: string | null): DeviceNode {
  const n: DeviceNode = {
    id: newNodeId(), type: "device", name: deviceName(spec.device), parent, opacity: 1, shadow: 0.5, angle: spec.device === "browser" ? "front" : "left", finish: "chrome", paint: "text", fit: "fill", scroll: 0, h: 1, ...spec, ...box,
  };
  return { ...n, h: n.w / deviceAspect(n) };
}

/** What a device must stay off in a frame, in the frame's coordinates: words, codes and each logo with its clear space. */
function keptIn(d: Doc, kit: Kit, frameId: string, skip?: string): Rect[] {
  const f = absRect(d, frameId);
  return descendants(d, frameId).filter((c) => c !== skip && ["text", "logo", "qr", "device"].includes(d.nodes[c].type) && !d.nodes[c].hidden).map((c) => {
    const r = absRect(d, c), m = d.nodes[c].type === "logo" ? kit.rules.logoClearSpace * r.h : Math.min(f.w, f.h) * 0.02;
    return { x: r.x - f.x - m, y: r.y - f.y - m, w: r.w + 2 * m, h: r.h + 2 * m };
  });
}

/** The index that puts a device under the frame's words and over its backgrounds. */
const underWords = (d: Doc, f: FrameNode) => {
  const i = f.children.findIndex((c) => ["text", "logo", "qr"].includes(d.nodes[c]?.type));
  return i < 0 ? f.children.length : i;
};

/** Puts a device on a frame: centred on `at` (frame coordinates) when that is clear, else in the best spot, else with the words flowing beside it. */
export function addDevice(d: Doc, kit: Kit, frameId: string, spec: Spec, at?: { x: number; y: number }): { doc: Doc; id: string } {
  const f = d.nodes[frameId] as FrameNode, s = safeOf(f), kept = keptIn(d, kit, frameId);
  const aspect = deviceAspect(makeDevice(spec, { x: 0, y: 0, w: 1 }, frameId));
  const put = (r: { x: number; y: number; w: number }, index = underWords(d, f)) => {
    const n = makeDevice(spec, r, frameId);
    return { doc: addNode(d, kit, n, index), id: n.id };
  };
  // Clear of the words it goes on top, over the pictures already there.
  const top = f.children.length;
  const box = (k: number) => { const w = Math.min(s.w * k, s.h * k * aspect); return { w, h: w / aspect }; };
  if (f.layout) return put({ x: 0, y: 0, w: box(0.6).w }, top);

  const clear = (r: Rect) => !kept.some((b) => overlaps(b, r));
  for (const k of at ? [0.8, 0.62] : []) {
    const b = box(k), r = { ...b, x: at!.x - b.w / 2, y: at!.y - b.h / 2 };
    if (clear(r) && insideRect(r, { x: 0, y: 0, w: f.w, h: f.h })) return put(r, top);
  }
  for (const k of [1, 0.9, 0.8, 0.7, 0.6]) {
    const b = box(k), xs = [s.x + s.w - b.w, s.x + (s.w - b.w) / 2, s.x], ys = [s.y + (s.h - b.h) / 2, s.y + s.h - b.h, s.y];
    // Centred first on a frame without words; beside them otherwise.
    for (const x of kept.length ? xs : [xs[1]]) for (const y of ys) if (clear({ ...b, x, y })) return put({ ...b, x, y }, top);
  }
  // No room: the device waits outside the frame (right of a wide one, under a tall one) and everything flows with it.
  const b = box(0.9), wide = f.w / f.h >= 1.25;
  const out = put(wide ? { ...b, x: f.w + 10, y: s.y } : { ...b, x: s.x, y: f.h + 10 });
  const flowed = flowFrame(out.doc, kit, frameId, f);
  if (checkFrame(flowed, kit, frameId).pass) return { doc: flowed, id: out.id };
  const fixed = autoFixFrame(flowed, kit, frameId);
  if (checkFrame(fixed, kit, frameId).pass) return { doc: fixed, id: out.id };
  // It still fails: the words stay where they were and the checks say what to move.
  const small = box(0.6);
  return put({ ...small, x: s.x + s.w - small.w, y: s.y + (s.h - small.h) / 2 });
}

/** Puts an image layer into a device, under the same id, so its motion in the video and its sized copies follow it. */
export function putInDevice(d: Doc, kit: Kit, id: string, picture: { w: number; h: number }, pick: Pick<DeviceNode, "device"> & Partial<Pick<DeviceNode, "angle">> = { device: deviceFor(picture.w, picture.h) }): { doc: Doc; id: string } {
  const img = d.nodes[id] as ImageNode, parent = img.parent, f = parent ? d.nodes[parent] : null;
  const aspect = deviceAspect(makeDevice({ ...pick, src: null }, { x: 0, y: 0, w: 1 }, null));
  const w = Math.sqrt(img.w * img.h * aspect), r = { x: img.x + (img.w - w) / 2, y: img.y + (img.h - w / aspect) / 2, w, h: w / aspect };
  const top = f?.type === "frame" && f.parent === null && !f.layout ? f : null;
  const clash = top && (!insideRect(r, { x: 0, y: 0, w: top.w, h: top.h }) || keptIn(d, kit, top.id, id).some((b) => overlaps(b, r)));
  const spec: Spec = { ...pick, src: img.src, id };
  if (top && clash) {
    // Out of its frame first, then placed like a new one.
    const nodes = { ...d.nodes };
    delete nodes[id];
    return addDevice({ ...d, nodes: { ...nodes, [top.id]: { ...top, children: top.children.filter((c) => c !== id) } } }, kit, top.id, spec);
  }
  const n = { ...makeDevice(spec, r, parent), ...(img.rotate ? { rotate: img.rotate } : {}), ...(img.locked ? { locked: true } : {}), opacity: img.opacity };
  return { doc: normalize({ ...d, nodes: { ...d.nodes, [id]: n } }, kit), id };
}

/** The topmost device under a canvas point, so a picture dropped on it goes onto its screen. */
export function deviceAt(d: Doc, x: number, y: number): string | null {
  const all = d.roots.flatMap((r) => [r, ...descendants(d, r)]);
  return all.reverse().find((id) => d.nodes[id].type === "device" && !d.nodes[id].hidden && !isLockedDeep(d, id) && containsPoint(absRect(d, id), x, y)) ?? null;
}
