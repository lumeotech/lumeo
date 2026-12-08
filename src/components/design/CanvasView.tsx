"use client";

import type Konva from "konva";
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { Layer, Line, Rect, Shape, Stage, Text as KText } from "react-konva";
import type { FrameReport } from "@/lib/design/checks";
import { flattenFrame, inflate, type Flat } from "@/lib/design/flatten";
import {
  absRect, containsPoint, isHiddenDeep, isLockedDeep, overlaps, rootFrameOf, safeOf, unionRect,
  type Doc, type FrameNode, type TextNode,
} from "@/lib/design/model";
import { addNode, frameAt, inAutoLayout, makeNode, moveNodes, reparent, resizeNode, toParent, topLevel, type NewNode } from "@/lib/design/ops";
import { snapRect, snapTargets, type Guide } from "@/lib/design/snap";
import type { Kit } from "@/lib/kit";
import type { Rect as R } from "@/lib/layout";
import { drawLayout, type Assets, type Background } from "../render";

/**
 * The infinite canvas of /design, drawn with Konva. Every top-level frame is painted by the same drawLayout the PNG
 * export and the videos use (from the frame's flattened Layout), so the canvas shows exactly what will be downloaded.
 * Selection, handles, smart guides, the safe area and the brand-check highlights are an overlay layer on top.
 * Pointer input is handled here: select, marquee, move with snapping and drop into frames, resize, draw, pan, zoom.
 */

export type Tool = "select" | "hand" | "frame" | "rect" | "ellipse" | "text";
export type View = { x: number; y: number; zoom: number };

type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
const HANDLES: Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
const ACCENT = "#FF8A4C";
const BAD = "#F43F5E";

type Drag =
  | { kind: "move"; start: { x: number; y: number }; base: Doc; ids: string[]; moved: boolean }
  | { kind: "resize"; start: { x: number; y: number }; base: Doc; id: string; handle: Handle; rect: R }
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
  onView: (v: View) => void;
  onSelect: (ids: string[]) => void;
  onChange: (d: Doc, group?: string) => void;
  onSeal: () => void;
  onTool: (t: Tool) => void;
  onEditText: (id: string | null) => void;
  /** Called with the new node's id after a draw tool creates one. */
  onCreated?: (id: string) => void;
};

const BG: Background = { imageUrl: null, palette: [], seed: 1 };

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
  const stageRef = useRef<Konva.Stage>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  // Space held: temporary hand tool.
  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.code === "Space" && !(e.target as HTMLElement)?.closest?.("input,textarea,[contenteditable]")) { setSpace(true); e.preventDefault(); } };
    const up = (e: KeyboardEvent) => { if (e.code === "Space") setSpace(false); };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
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
        const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
        const zoom = Math.max(0.02, Math.min(8, v.zoom * Math.exp(-e.deltaY * 0.0022)));
        const wx = (sx - v.x) / v.zoom, wy = (sy - v.y) / v.zoom;
        p.onView({ zoom, x: sx - wx * zoom, y: sy - wy * zoom });
      } else p.onView({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const skip = useMemo(() => new Set(p.editing ? [p.editing] : []), [p.editing]);
  const flats = useMemo(() => {
    const out: { id: string; r: R; flat: Flat; clip: boolean }[] = [];
    for (const id of doc.roots) {
      const n = doc.nodes[id];
      if (!n || n.hidden) continue;
      out.push({ id, r: absRect(doc, id), flat: flattenFrame(doc, kit, id, { skip }), clip: n.type === "frame" });
    }
    return out;
  }, [doc, kit, skip]);

  const toWorld = (e: { clientX: number; clientY: number }) => {
    const rect = wrap.current!.getBoundingClientRect();
    return { x: (e.clientX - rect.left - view.x) / view.zoom, y: (e.clientY - rect.top - view.y) / view.zoom };
  };

  const selRect = (ids: string[]) => unionRect(ids.filter((id) => doc.nodes[id]).map((id) => absRect(doc, id)));

  function handleAt(pt: { x: number; y: number }): Handle | null {
    if (selection.length !== 1) return null;
    const n = doc.nodes[selection[0]];
    if (!n || n.locked || inAutoLayout(doc, n.id)) return null;
    const r = absRect(doc, n.id), t = 7 / view.zoom;
    for (const h of HANDLES) {
      const [hx, hy] = handlePos(r, h);
      if (Math.abs(pt.x - hx) <= t && Math.abs(pt.y - hy) <= t) return h;
    }
    return null;
  }

  /** Which layer a click selects: Figma-like, one level below the current context (double-click goes deeper). */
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
    const pt = toWorld(e);
    if (e.button === 1 || p.tool === "hand" || space) { setDrag({ kind: "pan", start: { x: e.clientX, y: e.clientY }, view }); return; }
    if (e.button !== 0) return;
    if (p.editing) p.onEditText(null);
    if (p.tool !== "select") { setDrag({ kind: "draw", start: pt, tool: p.tool }); return; }

    const h = handleAt(pt);
    if (h) { setDrag({ kind: "resize", start: pt, base: doc, id: selection[0], handle: h, rect: absRect(doc, selection[0]) }); return; }

    const label = labelAt(pt);
    const hit = label ?? pick(pt, e.ctrlKey || e.metaKey);
    // Pressing on a selected layer moves the whole selection.
    if (hit && selection.includes(hit) && !e.shiftKey) { setDrag({ kind: "move", start: pt, base: doc, ids: selection, moved: false }); return; }
    if (hit) {
      const isRootFrame = doc.nodes[hit]?.type === "frame" && doc.nodes[hit].parent === null && !label;
      // Empty background of a top-level frame: a marquee over its layers (a click without dragging selects the frame).
      if (isRootFrame && (doc.nodes[hit] as FrameNode).children.length && !selection.includes(hit)) {
        setDrag({ kind: "marquee", start: pt, scope: hit, additive: e.shiftKey ? selection : [] });
        return;
      }
      const ids = e.shiftKey ? (selection.includes(hit) ? selection.filter((s) => s !== hit) : [...selection, hit]) : [hit];
      p.onSelect(ids);
      setDrag({ kind: "move", start: pt, base: doc, ids, moved: false });
      return;
    }
    setDrag({ kind: "marquee", start: pt, scope: null, additive: e.shiftKey ? selection : [] });
  }

  function onPointerMove(e: RPointerEvent<HTMLDivElement>) {
    const pt = toWorld(e);
    if (!drag) {
      if (p.tool === "select" && !space) {
        const id = labelAt(pt) ?? pick(pt, e.ctrlKey || e.metaKey);
        setHover(id);
        const h = handleAt(pt);
        if (wrap.current) wrap.current.style.cursor = h ? cursorFor(h) : "default";
      } else if (wrap.current) wrap.current.style.cursor = p.tool === "hand" || space ? "grab" : "crosshair";
      return;
    }
    if (drag.kind === "pan") {
      p.onView({ ...drag.view, x: drag.view.x + e.clientX - drag.start.x, y: drag.view.y + e.clientY - drag.start.y });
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
      setDrag({ ...drag, moved: true });
      p.onChange(moveNodes(drag.base, kit, ids, dx, dy), "move");
      return;
    }
    if (drag.kind === "resize") {
      const r = resized(drag.rect, drag.handle, pt.x - drag.start.x, pt.y - drag.start.y, e.shiftKey || doc.nodes[drag.id]?.type === "logo" || doc.nodes[drag.id]?.type === "qr");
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
    const pt = toWorld(e);
    const d = drag;
    setDrag(null);
    setGuides([]);
    setMarquee(null);
    setDrawBox(null);
    if (!d) return;
    if (d.kind === "marquee" && Math.hypot(pt.x - d.start.x, pt.y - d.start.y) * view.zoom < 3) {
      // A click on a frame's empty background selects the frame; on the canvas, clears the selection.
      p.onSelect(d.scope ? [d.scope] : d.additive);
      return;
    }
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
      if (node.type === "text" && !small) node = { ...node, w: r.w };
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

  // ---- overlay -------------------------------------------------------------------------------------------------
  const z = view.zoom;
  const focusFrame = selection.length ? rootFrameOf(doc, selection[0]) : null;
  const selBox = selRect(selection);
  const single = selection.length === 1 ? doc.nodes[selection[0]] : null;
  const showHandles = !!single && !single.locked && !inAutoLayout(doc, single.id) && !drag;

  return (
    <div ref={wrap} className="relative h-full w-full touch-none overflow-hidden bg-[#141313] select-none"
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onDoubleClick={onDoubleClick}
      onPointerLeave={() => setHover(null)}
      style={{ backgroundImage: "radial-gradient(rgba(255,255,255,0.07) 1px, transparent 1px)", backgroundSize: `${Math.max(8, 24 * z)}px ${Math.max(8, 24 * z)}px`, backgroundPosition: `${view.x}px ${view.y}px` }}>
      <Stage ref={stageRef} width={size.w} height={size.h} x={view.x} y={view.y} scaleX={z} scaleY={z} listening={false}>
        <Layer listening={false}>
          {assets && flats.map(({ id, r, flat, clip }) => (
            <Shape key={id} x={r.x} y={r.y} width={r.w} height={r.h} listening={false} perfectDrawEnabled={false}
              sceneFunc={(ctx) => {
                const c = (ctx as unknown as { _context: CanvasRenderingContext2D })._context;
                c.save();
                if (clip) { c.beginPath(); c.rect(0, 0, r.w, r.h); c.clip(); }
                drawLayout(c, flat.layout, assets, BG);
                c.restore();
              }} />
          ))}
        </Layer>
        <Layer listening={false}>
          {doc.roots.map((id) => {
            const n = doc.nodes[id];
            if (n?.type !== "frame" || n.hidden) return null;
            const r = absRect(doc, id), rep = p.reports[id];
            const fs = 12 / z;
            return (
              <KText key={`l${id}`} x={r.x} y={r.y - fs * 1.6} text={`${n.name}${n.format ? "" : ` · ${Math.round(n.w)}×${Math.round(n.h)}`}${rep ? `   ${rep.passed}/6 ${rep.pass ? "checks" : "checks · fix"}` : ""}`}
                width={Math.max(r.w, 40 / z)} wrap="none" ellipsis fontSize={fs} fontFamily="ui-sans-serif, system-ui" fill={selection.includes(id) ? ACCENT : rep && !rep.pass ? "#FDA4AF" : "#A8A29E"} />
            );
          })}
          {/* Brand-check failures: the layers that break a rule, in red. */}
          {Object.values(p.reports).flatMap((rep) => rep.checks.filter((c) => !c.pass).flatMap((c) => c.nodes)).filter((id, i, a) => a.indexOf(id) === i && doc.nodes[id]).map((id) => {
            const r = absRect(doc, id);
            return <Rect key={`b${id}`} x={r.x} y={r.y} width={r.w} height={r.h} stroke={BAD} strokeWidth={2 / z} dash={[6 / z, 4 / z]} />;
          })}
          {focusFrame && p.showSafe && (() => {
            const f = doc.nodes[focusFrame] as FrameNode, r = absRect(doc, focusFrame), s = safeOf(f);
            const logos = Object.values(doc.nodes).filter((n) => n.type === "logo" && rootFrameOf(doc, n.id) === focusFrame && !isHiddenDeep(doc, n.id));
            return (
              <>
                <Rect x={r.x + s.x} y={r.y + s.y} width={s.w} height={s.h} stroke="#22C55E" strokeWidth={1 / z} dash={[8 / z, 6 / z]} />
                {logos.map((l) => { const lr = absRect(doc, l.id), c = inflate(lr, kit.rules.logoClearSpace * lr.h); return <Rect key={`c${l.id}`} x={c.x} y={c.y} width={c.w} height={c.h} stroke="#FB7185" strokeWidth={1 / z} dash={[4 / z, 4 / z]} />; })}
              </>
            );
          })()}
          {hover && !selection.includes(hover) && doc.nodes[hover] && !drag && (() => { const r = absRect(doc, hover); return <Rect x={r.x} y={r.y} width={r.w} height={r.h} stroke={ACCENT} strokeWidth={1.5 / z} opacity={0.7} />; })()}
          {selection.filter((id) => doc.nodes[id]).map((id) => { const r = absRect(doc, id); return <Rect key={`s${id}`} x={r.x} y={r.y} width={r.w} height={r.h} stroke={ACCENT} strokeWidth={1.5 / z} />; })}
          {selBox && selection.length > 1 && <Rect x={selBox.x} y={selBox.y} width={selBox.w} height={selBox.h} stroke={ACCENT} strokeWidth={1 / z} dash={[4 / z, 3 / z]} />}
          {showHandles && single && HANDLES.map((h) => {
            const [hx, hy] = handlePos(absRect(doc, single.id), h), s = 8 / z;
            return <Rect key={h} x={hx - s / 2} y={hy - s / 2} width={s} height={s} fill="#fff" stroke={ACCENT} strokeWidth={1.2 / z} />;
          })}
          {selBox && (
            <KText x={selBox.x} y={selBox.y + selBox.h + 6 / z} text={`${Math.round(selBox.w)} × ${Math.round(selBox.h)}`} fontSize={11 / z} fill={ACCENT} fontFamily="ui-monospace, monospace" />
          )}
          {guides.map((g, i) => (
            <Line key={`g${i}`} points={g.axis === "x" ? [g.at, g.from, g.at, g.to] : [g.from, g.at, g.to, g.at]} stroke="#F472B6" strokeWidth={1 / z} />
          ))}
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

