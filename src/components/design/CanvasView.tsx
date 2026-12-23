"use client";

import type Konva from "konva";
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { Group, Layer, Line, Rect, Shape, Stage, Text as KText } from "react-konva";
import type { FrameReport } from "@/lib/design/checks";
import { flattenFrame, inflate, type Flat } from "@/lib/design/flatten";
import { sameNodes, subtree } from "@/lib/design/layers";
import {
  absRect, containsPoint, isHiddenDeep, isLockedDeep, overlaps, rootFrameOf, safeOf, unionRect,
  type Doc, type FrameNode, type Node, type TextNode,
} from "@/lib/design/model";
import { addNode, frameAt, inAutoLayout, makeNode, moveNodes, reparent, resizeNode, toParent, topLevel, updateNode, type NewNode, type Patch } from "@/lib/design/ops";
import { snapRect, snapTargets, type Guide } from "@/lib/design/snap";
import { redlines, zoomAt, type View } from "@/lib/design/view";
import type { Kit } from "@/lib/kit";
import type { Rect as R } from "@/lib/layout";
import { drawLayout, type Assets, type Background } from "../render";

/**
 * The infinite canvas of /design, drawn with Konva. Every top-level frame is painted by the same drawLayout the PNG
 * export and the videos use (from the frame's flattened Layout), so the canvas shows exactly what will be downloaded.
 * Each frame is kept as a bitmap at the current zoom and only redrawn when it changes, and frames off screen are
 * skipped, so panning and zooming a large design stays smooth. Selection, handles, smart guides, red measuring lines
 * (Alt), the safe area and the brand-check highlights are an overlay layer on top. Pointer input is handled here:
 * select, marquee, move with snapping and drop into frames, resize, turn, draw, pan, zoom and pinch.
 */

export type Tool = "select" | "hand" | "frame" | "rect" | "ellipse" | "text";
export type { View };

type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
const HANDLES: Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
const ACCENT = "#FF8A4C";
const BAD = "#F43F5E";
const MEASURE = "#F472B6";
const ROTATE_CURSOR = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'%3E%3Cpath d='M20 12a8 8 0 1 1-2.3-5.6' fill='none' stroke='white' stroke-width='4' stroke-linecap='round'/%3E%3Cpath d='M20 12a8 8 0 1 1-2.3-5.6' fill='none' stroke='black' stroke-width='1.6' stroke-linecap='round'/%3E%3Cpath d='M19 3v4.5h-4.5' fill='none' stroke='white' stroke-width='4' stroke-linecap='round' stroke-linejoin='round'/%3E%3Cpath d='M19 3v4.5h-4.5' fill='none' stroke='black' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") 12 12, crosshair`;

type Drag =
  | { kind: "move"; start: { x: number; y: number }; base: Doc; ids: string[]; moved: boolean }
  | { kind: "resize"; start: { x: number; y: number }; base: Doc; id: string; handle: Handle; rect: R }
  | { kind: "rotate"; base: Doc; id: string; c: { x: number; y: number }; a0: number; deg0: number }
  | { kind: "marquee"; start: { x: number; y: number }; scope: string | null; additive: string[] }
  | { kind: "draw"; start: { x: number; y: number }; tool: Exclude<Tool, "select" | "hand"> }
  | { kind: "pan"; start: { x: number; y: number }; view: View };

export type CanvasProps = {
  doc: Doc;
  kit: Kit;
  assets: Assets | null;
  reports: Record<string, FrameReport>;
  selection: string[];
  editing: string | null;
  tool: Tool;
  view: View;
  showSafe: boolean;
  /** Space is free for panning only when the canvas has the keyboard (not a field). */
  onView: (v: View) => void;
  onSelect: (ids: string[]) => void;
  onChange: (d: Doc, group?: string) => void;
  onSeal: () => void;
  onTool: (t: Tool) => void;
  onEditText: (id: string | null) => void;
  /** Right-click: the editor opens its menu at the pointer (the layer under it is selected first). */
  onMenu: (at: { x: number; y: number; world: { x: number; y: number } }) => void;
  /** Called with the new node's id after a draw tool creates one. */
  onCreated?: (id: string) => void;
};

const BG: Background = { imageUrl: null, palette: [], seed: 1 };
/** The mono face for canvas labels (a canvas font cannot read a CSS variable, so it is resolved once). */
const MONO = typeof window === "undefined" ? "ui-monospace, monospace"
  : `${getComputedStyle(document.documentElement).getPropertyValue("--font-jetbrains").trim() || "ui-monospace"}, ui-monospace, monospace`;

/** The chain of nodes under a canvas point, from the top-level item down to the deepest visible layer. */
function pathAt(d: Doc, x: number, y: number): string[] {
  const visit = (ids: string[]): string[] => {
    for (let i = ids.length - 1; i >= 0; i--) {
      const n = d.nodes[ids[i]];
      if (!n || n.hidden) continue;
      const r = absRect(d, n.id);
      if (n.type === "frame") {
        const deeper = visit(n.children);
        if (deeper.length) return [n.id, ...deeper];
        if (containsPoint(r, x, y)) return [n.id];
      } else if (containsPoint(r, x, y)) return [n.id];
    }
    return [];
  };
  // Children outside their frame are still hit (frames do not clip their own frames' contents).
  return visit(d.roots);
}

const canTurn = (n: Node | undefined) => !!n && n.type !== "logo" && n.type !== "qr" && n.type !== "mosaic" && n.parent !== null && !n.locked;

/** A frame drawn once into a bitmap at `scale` canvas pixels per unit. */
type Tile = { flat: Flat; assets: Assets; scale: number; canvas: HTMLCanvasElement };
const MAX_SIDE = 4096, MAX_AREA = 12_000_000, TILE_BUDGET = 40_000_000;

export default function CanvasView(p: CanvasProps) {
  const { doc, kit, assets, view, selection } = p;
  const wrap = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [drag, setDrag] = useState<Drag | null>(null);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [marquee, setMarquee] = useState<R | null>(null);
  const [drawBox, setDrawBox] = useState<R | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [space, setSpace] = useState(false);
  const [alt, setAlt] = useState(false);
  const stageRef = useRef<Konva.Stage>(null);
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d0: number; c0: { x: number; y: number }; view: View } | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  // Space held: temporary hand tool. Alt held: measure from the selection.
  useEffect(() => {
    const field = (e: KeyboardEvent) => !!(e.target as HTMLElement)?.closest?.("input,textarea,select,[contenteditable],[role=dialog],[role=menu]");
    const down = (e: KeyboardEvent) => {
      if (e.code === "Space" && !field(e)) { setSpace(true); e.preventDefault(); }
      if (e.key === "Alt") { setAlt(true); if (!field(e)) e.preventDefault(); }
    };
    const up = (e: KeyboardEvent) => { if (e.code === "Space") setSpace(false); if (e.key === "Alt") setAlt(false); };
    const blur = () => { setSpace(false); setAlt(false); };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", blur); };
  }, []);

  // Wheel: scroll pans, Ctrl/Cmd (and trackpad pinch) zooms around the pointer.
  const viewRef = useRef(view);
  viewRef.current = view;
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const v = viewRef.current;
      if (e.ctrlKey || e.metaKey) {
        const rect = el.getBoundingClientRect();
        p.onView(zoomAt(v, Math.exp(-e.deltaY * 0.0022), e.clientX - rect.left, e.clientY - rect.top));
      } else p.onView({ ...v, x: v.x - (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX), y: v.y - (e.shiftKey && !e.deltaX ? 0 : e.deltaY) });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- frames: flattened once per change, kept as bitmaps per zoom ---------------------------------------------
  const skipKey = p.editing ?? "";
  const flatCache = useRef(new Map<string, { nodes: Node[]; kit: Kit; skip: string; flat: Flat }>());
  const flats = useMemo(() => {
    const out: { id: string; r: R; flat: Flat; clip: boolean }[] = [];
    const skip = new Set(skipKey ? [skipKey] : []);
    const seen = new Set<string>();
    for (const id of doc.roots) {
      const n = doc.nodes[id];
      if (!n || n.hidden) continue;
      seen.add(id);
      const nodes = subtree(doc, id);
      const hit = flatCache.current.get(id);
      const flat = hit && hit.kit === kit && hit.skip === skipKey && sameNodes(hit.nodes, nodes) ? hit.flat : flattenFrame(doc, kit, id, { skip });
      if (flat !== hit?.flat) flatCache.current.set(id, { nodes, kit, skip: skipKey, flat });
      out.push({ id, r: absRect(doc, id), flat, clip: n.type === "frame" });
    }
    for (const id of flatCache.current.keys()) if (!seen.has(id)) flatCache.current.delete(id);
    return out;
  }, [doc, kit, skipKey]);

  const tiles = useRef(new Map<string, Tile>());
  useEffect(() => { for (const id of tiles.current.keys()) if (!flats.some((f) => f.id === id)) tiles.current.delete(id); }, [flats]);
  /** Draws a frame into a fresh bitmap at `scale` canvas pixels per unit. */
  function paint(id: string, r: R, flat: Flat, a: Assets, scale: number): Tile {
    // The frame's own bitmap is reused: making new ones on every zoom step churns hundreds of MB.
    const c = tiles.current.get(id)?.canvas ?? document.createElement("canvas");
    c.width = Math.max(1, Math.ceil(r.w * scale));
    c.height = Math.max(1, Math.ceil(r.h * scale));
    const g = c.getContext("2d")!;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.beginPath(); g.rect(0, 0, r.w, r.h); g.clip();
    drawLayout(g, flat.layout, a, BG);
    const tile = { flat, assets: a, scale, canvas: c };
    tiles.current.set(id, tile);
    return tile;
  }
  // Bitmaps are (re)drawn a few at a time, one batch per screen frame, so a zoom over many frames never stalls.
  // Meanwhile a frame shows its old bitmap scaled, or is drawn directly when it has none or just changed.
  const later = useRef(new Map<string, () => Tile>());
  const pumping = useRef(0);
  // While a zoom is under way the old bitmaps are stretched; they are redrawn sharp once it rests.
  const zoomSeen = useRef({ z: view.zoom, at: 0 });
  if (zoomSeen.current.z !== view.zoom) zoomSeen.current = { z: view.zoom, at: performance.now() };
  function pump() {
    pumping.current = 0;
    if (performance.now() - zoomSeen.current.at < 140) { pumping.current = requestAnimationFrame(pump); return; }
    // Time alone undercounts: the GPU uploads the new bitmaps after this returns, so the pixels drawn are capped too.
    const t0 = performance.now();
    let px = 0;
    for (const [id, job] of later.current) {
      later.current.delete(id);
      const t = job();
      px += t.canvas.width * t.canvas.height;
      if (performance.now() - t0 > 6 || px > 1_500_000) break;
    }
    stageRef.current?.batchDraw();
    if (later.current.size) pumping.current = requestAnimationFrame(pump);
  }
  useEffect(() => () => cancelAnimationFrame(pumping.current), []);
  /** The bitmap for a frame at this zoom, or null to draw it live (very close zoom, or a loose layer with a shadow). */
  function tileFor(id: string, r: R, flat: Flat, clip: boolean, a: Assets): Tile | null {
    if (!clip) return null;
    const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
    // Scales come in steps of √2, so a zoom gesture redraws a frame only every so often.
    const want = Math.pow(2, Math.ceil(Math.log2(view.zoom * dpr) * 2) / 2);
    const cap = Math.min(MAX_SIDE / r.w, MAX_SIDE / r.h, Math.sqrt(MAX_AREA / (r.w * r.h)));
    if (want > cap * 1.01) { later.current.delete(id); tiles.current.delete(id); return null; }
    const t = tiles.current.get(id);
    const fresh = !!t && t.flat === flat && t.assets === a;
    if (fresh && t.scale === want) { later.current.delete(id); return t; }
    later.current.set(id, () => paint(id, r, flat, a, want));
    if (!pumping.current) pumping.current = requestAnimationFrame(pump);
    return fresh ? t : null;
  }
  /** Drops bitmaps of frames off screen once they hold more than the budget. */
  function trimTiles(onScreen: Set<string>) {
    let area = 0;
    for (const t of tiles.current.values()) area += t.canvas.width * t.canvas.height;
    if (area <= TILE_BUDGET) return;
    for (const id of [...tiles.current.keys()]) if (!onScreen.has(id)) { tiles.current.delete(id); later.current.delete(id); }
  }

  const toWorld = (e: { clientX: number; clientY: number }) => {
    const rect = wrap.current!.getBoundingClientRect();
    return { x: (e.clientX - rect.left - view.x) / view.zoom, y: (e.clientY - rect.top - view.y) / view.zoom };
  };
  const toScreen = (e: { clientX: number; clientY: number }) => {
    const rect = wrap.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const selRect = (ids: string[]) => unionRect(ids.filter((id) => doc.nodes[id]).map((id) => absRect(doc, id)));

  function handleAt(pt: { x: number; y: number }): Handle | "rotate" | null {
    if (selection.length !== 1) return null;
    const n = doc.nodes[selection[0]];
    if (!n || n.locked || inAutoLayout(doc, n.id)) return null;
    const r = absRect(doc, n.id), t = 7 / view.zoom;
    if (!n.rotate) for (const h of HANDLES) {
      const [hx, hy] = handlePos(r, h);
      if (Math.abs(pt.x - hx) <= t && Math.abs(pt.y - hy) <= t) return h;
    }
    // Just outside a corner: turn.
    if (canTurn(n)) {
      const c = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
      const local = rotatePoint(pt, c, -(n.rotate ?? 0));
      for (const h of ["nw", "ne", "se", "sw"] as const) {
        const [hx, hy] = handlePos(r, h);
        const dx = (local.x - hx) * (h.includes("w") ? -1 : 1), dy = (local.y - hy) * (h.includes("n") ? -1 : 1);
        const dist = Math.hypot(dx, dy) * view.zoom;
        if (dx >= -2 / view.zoom && dy >= -2 / view.zoom && dist > 6 && dist < 22) return "rotate";
      }
    }
    return null;
  }

  /** Which layer a click selects: one level below the current context (Ctrl-click and double-click go deeper). */
  function pick(pt: { x: number; y: number }, deep: boolean): string | null {
    const path = pathAt(doc, pt.x, pt.y).filter((id) => !isLockedDeep(doc, id));
    if (!path.length) return null;
    if (deep) return path[path.length - 1];
    const ctx = selection.length ? doc.nodes[selection[0]]?.parent ?? null : null;
    const i = ctx ? path.indexOf(ctx) : -1;
    if (i >= 0 && path[i + 1]) return path[i + 1];
    // A top-level frame's children are picked directly; the frame itself by its label or its empty background.
    return path[1] ?? path[0];
  }

  /** Top-level frame label hit (name above the frame). */
  function labelAt(pt: { x: number; y: number }): string | null {
    const h = 20 / view.zoom;
    for (let i = doc.roots.length - 1; i >= 0; i--) {
      const n = doc.nodes[doc.roots[i]];
      if (n?.type !== "frame" || n.hidden) continue;
      const r = absRect(doc, n.id);
      if (pt.x >= r.x && pt.x <= r.x + Math.max(r.w * 0.6, 120 / view.zoom) && pt.y >= r.y - h && pt.y <= r.y) return n.id;
    }
    return null;
  }

  function onPointerDown(e: RPointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).tagName === "TEXTAREA") return;
    wrap.current?.setPointerCapture(e.pointerId);
    if (e.pointerType === "touch") {
      touches.current.set(e.pointerId, toScreen(e));
      if (touches.current.size === 2) {
        // Two fingers: pinch and pan. Whatever one finger started is dropped.
        const [a, b] = [...touches.current.values()];
        pinch.current = { d0: Math.hypot(a.x - b.x, a.y - b.y), c0: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, view };
        if (drag && (drag.kind === "move" || drag.kind === "resize" || drag.kind === "rotate") ) p.onChange(drag.base);
        setDrag(null); setMarquee(null); setGuides([]);
        return;
      }
    }
    const pt = toWorld(e);
    if (e.button === 1 || p.tool === "hand" || space) { setDrag({ kind: "pan", start: { x: e.clientX, y: e.clientY }, view }); return; }
    if (e.button !== 0) return;
    if (p.editing) p.onEditText(null);
    if (p.tool !== "select") { setDrag({ kind: "draw", start: pt, tool: p.tool }); return; }

    const h = handleAt(pt);
    if (h === "rotate") {
      const r = absRect(doc, selection[0]), c = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
      setDrag({ kind: "rotate", base: doc, id: selection[0], c, a0: Math.atan2(pt.y - c.y, pt.x - c.x), deg0: doc.nodes[selection[0]].rotate ?? 0 });
      return;
    }
    if (h) { setDrag({ kind: "resize", start: pt, base: doc, id: selection[0], handle: h, rect: absRect(doc, selection[0]) }); return; }

    const label = labelAt(pt);
    const hit = label ?? pick(pt, e.ctrlKey || e.metaKey);
    // Pressing on a selected layer moves the whole selection.
    if (hit && selection.includes(hit) && !e.shiftKey) { setDrag({ kind: "move", start: pt, base: doc, ids: selection, moved: false }); return; }
    if (hit) {
      const isRootFrame = doc.nodes[hit]?.type === "frame" && doc.nodes[hit].parent === null && !label;
      // Empty background of a top-level frame: a marquee over its layers (a click without dragging selects the frame).
      if (isRootFrame && (doc.nodes[hit] as FrameNode).children.length && !selection.includes(hit) && e.pointerType !== "touch") {
        setDrag({ kind: "marquee", start: pt, scope: hit, additive: e.shiftKey ? selection : [] });
        return;
      }
      const ids = e.shiftKey ? (selection.includes(hit) ? selection.filter((s) => s !== hit) : [...selection, hit]) : [hit];
      p.onSelect(ids);
      setDrag({ kind: "move", start: pt, base: doc, ids, moved: false });
      return;
    }
    // One finger on the empty canvas pans, as on any touch map; a mouse draws a marquee.
    if (e.pointerType === "touch") { p.onSelect([]); setDrag({ kind: "pan", start: { x: e.clientX, y: e.clientY }, view }); return; }
    setDrag({ kind: "marquee", start: pt, scope: null, additive: e.shiftKey ? selection : [] });
  }

  function onPointerMove(e: RPointerEvent<HTMLDivElement>) {
    if (e.pointerType === "touch" && touches.current.has(e.pointerId)) {
      touches.current.set(e.pointerId, toScreen(e));
      if (pinch.current && touches.current.size >= 2) {
        const [a, b] = [...touches.current.values()];
        const pc = pinch.current, c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const moved = { ...pc.view, x: pc.view.x + c.x - pc.c0.x, y: pc.view.y + c.y - pc.c0.y };
        p.onView(zoomAt(moved, Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, pc.d0), c.x, c.y));
        return;
      }
    }
    const pt = toWorld(e);
    if (!drag) {
      if (p.tool === "select" && !space) {
        const id = labelAt(pt) ?? pick(pt, e.ctrlKey || e.metaKey);
        setHover(id);
        if (e.altKey !== alt) setAlt(e.altKey);
        const h = handleAt(pt);
        if (wrap.current) wrap.current.style.cursor = h === "rotate" ? ROTATE_CURSOR : h ? cursorFor(h) : "default";
      } else if (wrap.current) wrap.current.style.cursor = p.tool === "hand" || space ? "grab" : "crosshair";
      return;
    }
    if (drag.kind === "pan") {
      if (wrap.current) wrap.current.style.cursor = "grabbing";
      p.onView({ ...drag.view, x: drag.view.x + e.clientX - drag.start.x, y: drag.view.y + e.clientY - drag.start.y });
      return;
    }
    if (drag.kind === "rotate") {
      let deg = drag.deg0 + ((Math.atan2(pt.y - drag.c.y, pt.x - drag.c.x) - drag.a0) * 180) / Math.PI;
      deg = ((((deg + 180) % 360) + 360) % 360) - 180;
      if (e.shiftKey) deg = Math.round(deg / 15) * 15;
      deg = Math.round(deg * 10) / 10;
      p.onChange(updateNode(drag.base, kit, drag.id, { rotate: deg || undefined } as Patch), "rotate");
      return;
    }
    if (drag.kind === "move") {
      let dx = pt.x - drag.start.x, dy = pt.y - drag.start.y;
      if (!drag.moved && Math.hypot(dx, dy) * view.zoom < 3) return;
      const ids = topLevel(drag.base, drag.ids).filter((id) => !drag.base.nodes[id].locked && !inAutoLayout(drag.base, id));
      const box = unionRect(ids.map((id) => absRect(drag.base, id)));
      let g: Guide[] = [];
      if (box && !e.altKey) {
        const parent = drag.base.nodes[ids[0]]?.parent ?? null;
        const s = snapRect({ ...box, x: box.x + dx, y: box.y + dy }, snapTargets(drag.base, parent, ids), 6 / view.zoom);
        dx += s.dx; dy += s.dy; g = s.guides;
      }
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      setGuides(g);
      if (!drag.moved) setDrag({ ...drag, moved: true });
      p.onChange(moveNodes(drag.base, kit, ids, dx, dy), "move");
      return;
    }
    if (drag.kind === "resize") {
      const r = resized(drag.rect, drag.handle, pt.x - drag.start.x, pt.y - drag.start.y, e.shiftKey || ["logo", "qr", "device", "mosaic"].includes(doc.nodes[drag.id]?.type));
      // Snap the moving edges.
      const parent = drag.base.nodes[drag.id].parent;
      const ex = drag.handle.includes("w") ? [r.x] : drag.handle.includes("e") ? [r.x + r.w] : [];
      const ey = drag.handle.includes("n") ? [r.y] : drag.handle.includes("s") ? [r.y + r.h] : [];
      const s = e.altKey ? { dx: 0, dy: 0, guides: [] } : snapRect(r, snapTargets(drag.base, parent, [drag.id]), 6 / view.zoom, { x: ex, y: ey });
      if (drag.handle.includes("w")) { r.x += s.dx; r.w -= s.dx; } else if (drag.handle.includes("e")) r.w += s.dx;
      if (drag.handle.includes("n")) { r.y += s.dy; r.h -= s.dy; } else if (drag.handle.includes("s")) r.h += s.dy;
      setGuides(s.guides);
      const local = toParent(drag.base, drag.id, r.x, r.y);
      const corner = drag.handle.length === 2;
      p.onChange(resizeNode(drag.base, kit, drag.id, { x: local.x, y: local.y, w: r.w, h: r.h }, { scaleText: corner }), "resize");
      return;
    }
    if (drag.kind === "marquee" || drag.kind === "draw") {
      const r = norm(drag.start, pt);
      if (drag.kind === "marquee") {
        setMarquee(r);
        const pool = drag.scope ? (doc.nodes[drag.scope] as FrameNode).children : doc.roots;
        const hits = pool.filter((id) => !isHiddenDeep(doc, id) && !doc.nodes[id].locked && overlaps(absRect(doc, id), r));
        p.onSelect([...new Set([...drag.additive, ...hits])]);
      } else setDrawBox(e.shiftKey ? { ...r, w: Math.max(r.w, r.h), h: Math.max(r.w, r.h) } : r);
    }
  }

  function onPointerUp(e: RPointerEvent<HTMLDivElement>) {
    wrap.current?.releasePointerCapture?.(e.pointerId);
    if (e.pointerType === "touch") {
      touches.current.delete(e.pointerId);
      if (pinch.current) { if (touches.current.size < 2) pinch.current = null; return; }
    }
    const pt = toWorld(e);
    const d = drag;
    setDrag(null);
    setGuides([]);
    setMarquee(null);
    setDrawBox(null);
    if (!d) return;
    if (d.kind === "pan") { if (wrap.current) wrap.current.style.cursor = space || p.tool === "hand" ? "grab" : "default"; return; }
    if (d.kind === "marquee" && Math.hypot(pt.x - d.start.x, pt.y - d.start.y) * view.zoom < 3) {
      // A click on a frame's empty background selects the frame; on the canvas, clears the selection.
      p.onSelect(d.scope ? [d.scope] : d.additive);
      return;
    }
    if (d.kind === "rotate") { p.onSeal(); return; }
    if (d.kind === "move") {
      if (!d.moved) {
        // Click without drag inside a selection: pick the layer under the pointer.
        const hit = pick(pt, e.ctrlKey || e.metaKey);
        if (hit && !e.shiftKey && d.ids.length > 1) p.onSelect([hit]);
        return;
      }
      // Dropped over another frame: the layers move into it (keeping where they are on screen).
      let out = doc;
      for (const id of topLevel(doc, d.ids)) {
        const n = out.nodes[id];
        if (!n || (n.type === "frame" && n.parent === null)) continue;
        const target = frameAt(out, pt.x, pt.y, [id]);
        if (target !== n.parent) out = reparent(out, kit, id, target);
        else if (n.parent && inAutoLayout(out, id)) out = reorderInAuto(out, kit, id, pt);
      }
      if (out !== doc) p.onChange(out, "move");
      p.onSeal();
      return;
    }
    if (d.kind === "resize") { p.onSeal(); return; }
    if (d.kind === "draw") {
      const r = norm(d.start, pt);
      const small = r.w * view.zoom < 4 && r.h * view.zoom < 4;
      const parent = frameAt(doc, d.start.x, d.start.y);
      const origin = parent ? absRect(doc, parent) : { x: 0, y: 0 };
      const spec: NewNode = d.tool === "text" ? { type: "text", text: "Text", size: 64 } : d.tool === "frame" ? { type: "frame", w: small ? 800 : r.w, h: small ? 600 : r.h, fill: parent ? null : "ground" } : { type: d.tool, ...(small ? {} : { w: r.w, h: r.h }) };
      let node = makeNode(kit, spec, r.x - origin.x, r.y - origin.y, parent);
      if (node.type === "text") node = { ...node, autoWidth: small, ...(small ? {} : { w: r.w }) } as TextNode;
      const next = addNode(doc, kit, node);
      p.onChange(next);
      p.onSeal();
      p.onSelect([node.id]);
      p.onTool("select");
      p.onCreated?.(node.id);
      if (node.type === "text") p.onEditText(node.id);
    }
  }

  function onDoubleClick(e: React.MouseEvent<HTMLDivElement>) {
    const pt = toWorld(e);
    const sel = selection[0] ? doc.nodes[selection[0]] : null;
    if (sel?.type === "text" && containsPoint(absRect(doc, sel.id), pt.x, pt.y)) { p.onEditText(sel.id); return; }
    // Into a group or frame: select the layer under the pointer one level deeper.
    const path = pathAt(doc, pt.x, pt.y);
    const i = sel ? path.indexOf(sel.id) : -1;
    const next = i >= 0 ? path[i + 1] : path[path.length - 1];
    if (next) {
      p.onSelect([next]);
      if (doc.nodes[next]?.type === "text") p.onEditText(next);
    }
  }

  function onContextMenu(e: React.MouseEvent<HTMLDivElement>) {
    e.preventDefault();
    const pt = toWorld(e);
    const hit = labelAt(pt) ?? pick(pt, e.ctrlKey || e.metaKey);
    if (hit && !selection.includes(hit)) p.onSelect([hit]);
    if (!hit && selection.length) p.onSelect([]);
    p.onMenu({ x: e.clientX, y: e.clientY, world: pt });
  }

  // ---- overlay -------------------------------------------------------------------------------------------------
  const z = view.zoom;
  const focusFrame = selection.length ? rootFrameOf(doc, selection[0]) : null;
  const selBox = selRect(selection);
  const single = selection.length === 1 ? doc.nodes[selection[0]] : null;
  const showHandles = !!single && !single.locked && !inAutoLayout(doc, single.id) && !drag && !single.rotate;
  // Frames on screen (with a margin), the only ones painted.
  const vis = { x: -view.x / z - 40 / z, y: -view.y / z - 40 / z, w: size.w / z + 80 / z, h: size.h / z + 80 / z };
  const visible = flats.filter((f) => overlaps(f.r, vis));

  // Red measuring lines: Alt with a selection, to the hovered layer or else the selection's frame.
  const measure = (() => {
    if (!alt || !selBox || drag) return [];
    const target = hover && !selection.includes(hover) && doc.nodes[hover] ? hover : single?.parent ?? null;
    if (!target) return [];
    return redlines(selBox, absRect(doc, target)).map((l) => ({ ...l, target }));
  })();

  /** A layer's outline, turned with it. */
  const outline = (id: string, props: Record<string, unknown>) => {
    const r = absRect(doc, id), deg = doc.nodes[id]?.rotate ?? 0;
    return <Rect key={`${String(props.k ?? "")}${id}`} x={r.x + r.w / 2} y={r.y + r.h / 2} offsetX={r.w / 2} offsetY={r.h / 2} rotation={deg} width={r.w} height={r.h} {...props} />;
  };

  return (
    <div ref={wrap} className="relative h-full w-full touch-none overflow-hidden bg-[#121211] select-none" data-canvas=""
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onDoubleClick={onDoubleClick} onContextMenu={onContextMenu}
      onPointerLeave={() => setHover(null)}
      style={{ backgroundImage: "radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)", backgroundSize: `${Math.max(8, 24 * z)}px ${Math.max(8, 24 * z)}px`, backgroundPosition: `${view.x}px ${view.y}px` }}>
      <Stage ref={stageRef} width={size.w} height={size.h} x={view.x} y={view.y} scaleX={z} scaleY={z} listening={false}>
        <Layer listening={false}>
          {assets && (
            <Shape listening={false} perfectDrawEnabled={false}
              sceneFunc={(ctx) => {
                const c = (ctx as unknown as { _context: CanvasRenderingContext2D })._context;
                for (const { id, r, flat, clip } of visible) {
                  const tile = tileFor(id, r, flat, clip, assets);
                  if (tile) { c.drawImage(tile.canvas, r.x, r.y, r.w, r.h); continue; }
                  c.save();
                  c.translate(r.x, r.y);
                  if (clip) { c.beginPath(); c.rect(0, 0, r.w, r.h); c.clip(); }
                  drawLayout(c, flat.layout, assets, BG);
                  c.restore();
                }
                trimTiles(new Set(visible.map((f) => f.id)));
              }} />
          )}
        </Layer>
        <Layer listening={false}>
          {/* Frame names, drawn straight onto the canvas: one text measure each, so a zoom over many frames stays smooth. */}
          <Shape listening={false} perfectDrawEnabled={false}
            sceneFunc={(ctx) => {
              const c = (ctx as unknown as { _context: CanvasRenderingContext2D })._context;
              c.font = `500 ${11 / z}px ${MONO}`;
              c.textBaseline = "alphabetic";
              for (const { id, r } of visible) {
                const n = doc.nodes[id];
                if (n?.type !== "frame") continue;
                const rep = p.reports[id], max = Math.max(r.w, 60 / z);
                let text = `${n.name}${n.format ? "" : `  ${Math.round(n.w)} × ${Math.round(n.h)}`}${rep ? `   ${rep.passed}/${rep.checks.length}` : ""}`;
                if (c.measureText(text).width > max) {
                  text = text.slice(0, Math.max(1, Math.floor((text.length * max) / c.measureText(text).width) - 1)) + "…";
                }
                c.fillStyle = selection.includes(id) ? ACCENT : rep && !rep.pass ? "#FDA4AF" : "#9A958E";
                c.fillText(text, r.x, r.y - 7 / z);
              }
            }} />
          {/* Brand-check failures: the layers that break a rule, in red. */}
          {Object.values(p.reports).flatMap((rep) => rep.checks.filter((c) => !c.pass).flatMap((c) => c.nodes)).filter((id, i, a) => a.indexOf(id) === i && doc.nodes[id]).map((id) =>
            outline(id, { k: "b", stroke: BAD, strokeWidth: 2 / z, dash: [6 / z, 4 / z] }))}
          {focusFrame && p.showSafe && (() => {
            const f = doc.nodes[focusFrame] as FrameNode, r = absRect(doc, focusFrame), s = safeOf(f);
            const logos = Object.values(doc.nodes).filter((n) => n.type === "logo" && rootFrameOf(doc, n.id) === focusFrame && !isHiddenDeep(doc, n.id));
            return (
              <>
                <Rect x={r.x + s.x} y={r.y + s.y} width={s.w} height={s.h} stroke="#22C55E" strokeWidth={1 / z} dash={[8 / z, 6 / z]} opacity={0.75} />
                {logos.map((l) => { const lr = absRect(doc, l.id), c = inflate(lr, kit.rules.logoClearSpace * lr.h); return <Rect key={`c${l.id}`} x={c.x} y={c.y} width={c.w} height={c.h} stroke="#FB7185" strokeWidth={1 / z} dash={[4 / z, 4 / z]} opacity={0.75} />; })}
              </>
            );
          })()}
          {hover && !selection.includes(hover) && doc.nodes[hover] && !drag && outline(hover, { k: "h", stroke: alt && selection.length ? MEASURE : ACCENT, strokeWidth: 1.5 / z, opacity: 0.8 })}
          {selection.filter((id) => doc.nodes[id]).map((id) => outline(id, { k: "s", stroke: ACCENT, strokeWidth: 1.5 / z }))}
          {selBox && selection.length > 1 && <Rect x={selBox.x} y={selBox.y} width={selBox.w} height={selBox.h} stroke={ACCENT} strokeWidth={1 / z} dash={[4 / z, 3 / z]} />}
          {showHandles && single && HANDLES.map((h) => {
            const [hx, hy] = handlePos(absRect(doc, single.id), h), s = 8 / z;
            return <Rect key={h} x={hx - s / 2} y={hy - s / 2} width={s} height={s} cornerRadius={1.5 / z} fill="#fff" stroke={ACCENT} strokeWidth={1.25 / z} />;
          })}
          {single && single.rotate && !drag && !single.locked && (() => {
            const r = absRect(doc, single.id), c = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
            return (["nw", "ne", "se", "sw"] as const).map((h) => { const [hx, hy] = handlePos(r, h), q = rotatePoint({ x: hx, y: hy }, c, single.rotate ?? 0), s = 7 / z; return <Rect key={`r${h}`} x={q.x - s / 2} y={q.y - s / 2} width={s} height={s} cornerRadius={s} fill="#fff" stroke={ACCENT} strokeWidth={1.25 / z} />; });
          })()}
          {selBox && !measure.length && (() => {
            const label = drag?.kind === "rotate" && single ? `${Math.round((single.rotate ?? 0) * 10) / 10}°` : `${Math.round(selBox.w)} × ${Math.round(selBox.h)}`;
            const fs = 11 / z, w = (label.length * 6.7 + 10) / z, h = 17 / z;
            return (
              <Group x={selBox.x + selBox.w / 2 - w / 2} y={selBox.y + selBox.h + 6 / z}>
                <Rect width={w} height={h} cornerRadius={3 / z} fill={ACCENT} />
                <KText width={w} height={h} align="center" verticalAlign="middle" text={label} fontSize={fs} fill="#140C06" fontFamily={MONO} />
              </Group>
            );
          })()}
          {guides.map((g, i) => (
            <Line key={`g${i}`} points={g.axis === "x" ? [g.at, g.from, g.at, g.to] : [g.from, g.at, g.to, g.at]} stroke={MEASURE} strokeWidth={1 / z} />
          ))}
          {measure.map((l, i) => {
            const pts = l.axis === "x" ? [l.a, l.at, l.b, l.at] : [l.at, l.a, l.at, l.b];
            const label = String(Math.round(l.value * 10) / 10), fs = 11 / z, w = (label.length * 6.7 + 8) / z, h = 16 / z;
            const mx = l.axis === "x" ? (l.a + l.b) / 2 : l.at, my = l.axis === "x" ? l.at : (l.a + l.b) / 2;
            return (
              <Group key={`m${i}`}>
                <Line points={pts} stroke={MEASURE} strokeWidth={1 / z} />
                <Group x={mx - w / 2} y={my - h / 2}>
                  <Rect width={w} height={h} cornerRadius={3 / z} fill={MEASURE} />
                  <KText width={w} height={h} align="center" verticalAlign="middle" text={label} fontSize={fs} fill="#1A0710" fontFamily={MONO} />
                </Group>
              </Group>
            );
          })}
          {marquee && <Rect x={marquee.x} y={marquee.y} width={marquee.w} height={marquee.h} fill="rgba(255,138,76,0.08)" stroke={ACCENT} strokeWidth={1 / z} />}
          {drawBox && <Rect x={drawBox.x} y={drawBox.y} width={drawBox.w} height={drawBox.h} stroke={ACCENT} strokeWidth={1 / z} dash={[4 / z, 3 / z]} />}
        </Layer>
      </Stage>
      {!assets && <div className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">Loading the kit…</div>}
    </div>
  );
}

function handlePos(r: R, h: Handle): [number, number] {
  const x = h.includes("w") ? r.x : h.includes("e") ? r.x + r.w : r.x + r.w / 2;
  const y = h.includes("n") ? r.y : h.includes("s") ? r.y + r.h : r.y + r.h / 2;
  return [x, y];
}

function rotatePoint(pt: { x: number; y: number }, c: { x: number; y: number }, deg: number) {
  const a = (deg * Math.PI) / 180, dx = pt.x - c.x, dy = pt.y - c.y;
  return { x: c.x + dx * Math.cos(a) - dy * Math.sin(a), y: c.y + dx * Math.sin(a) + dy * Math.cos(a) };
}

const cursorFor = (h: Handle) => (h === "n" || h === "s" ? "ns-resize" : h === "e" || h === "w" ? "ew-resize" : h === "nw" || h === "se" ? "nwse-resize" : "nesw-resize");

function norm(a: { x: number; y: number }, b: { x: number; y: number }): R {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
}

/** A box resized by dragging one handle by (dx, dy); `keep` keeps the ratio (Shift, the logo and the QR). */
function resized(r: R, h: Handle, dx: number, dy: number, keep: boolean): R {
  let { x, y, w, h: hh } = r;
  if (h.includes("e")) w = r.w + dx;
  if (h.includes("w")) { w = r.w - dx; x = r.x + dx; }
  if (h.includes("s")) hh = r.h + dy;
  if (h.includes("n")) { hh = r.h - dy; y = r.y + dy; }
  if (keep) {
    const ratio = r.w / r.h;
    if (h === "n" || h === "s") w = hh * ratio;
    else if (h === "e" || h === "w") hh = w / ratio;
    else if (Math.abs(w / r.w) > Math.abs(hh / r.h)) hh = w / ratio; else w = hh * ratio;
    if (h.includes("w")) x = r.x + r.w - w;
    if (h.includes("n")) y = r.y + r.h - hh;
  }
  if (w < 1) { x += w - 1; w = 1; }
  if (hh < 1) { y += hh - 1; hh = 1; }
  return { x, y, w, h: hh };
}

/** Reorders a child of an auto-layout frame to where it was dropped along the layout axis. */
function reorderInAuto(d: Doc, kit: Kit, id: string, pt: { x: number; y: number }): Doc {
  const parent = d.nodes[id].parent!;
  const f = d.nodes[parent] as FrameNode;
  const key = f.layout!.dir === "row" ? "x" : "y";
  const others = f.children.filter((c) => c !== id);
  const at = others.filter((c) => { const r = absRect(d, c); return (key === "x" ? r.x + r.w / 2 : r.y + r.h / 2) < (key === "x" ? pt.x : pt.y); }).length;
  return reparent(d, kit, id, parent, at);
}
