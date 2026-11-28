"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { LuImage, LuLoaderCircle, LuLock, LuRedo2, LuRotateCcw, LuSparkles, LuType, LuUndo2, LuText } from "react-icons/lu";
import { Button } from "@/components/ui/button";
import { applyOps, editables, moveLayer, recheck, scaleLayer, snap, type Editable, type Op } from "@/lib/edit";
import type { Format } from "@/lib/formats";
import type { Kit } from "@/lib/kit";
import type { Layout } from "@/lib/layout";
import type { Parsed } from "@/lib/parse";
import { cn } from "@/lib/utils";
import LayoutSvg from "./LayoutSvg";
import type { Background } from "./render";

/**
 * Canvas editor for one planned layout, in the manner of a design tool: a layers list, selection with a resize
 * handle, snapping to the safe area and centre lines, arrow-key nudges, undo and redo. Only the logo and text move
 * or scale; colors, typefaces and the logo file stay locked to the kit. Every change is re-checked against the brand
 * rules and reported through onChange.
 */

type Drag = { mode: "move" | "scale"; index: number; start: { x: number; y: number }; base: Layout; rect: Editable["rect"] };

const KIND_LABEL = { logo: "Logo", headline: "Headline", support: "Supporting line" } as const;
const KIND_ICON = { logo: LuImage, headline: LuType, support: LuText } as const;

export default function Editor({ planned, kit, format, parsed, bg, onChange, ai = false }: {
  ai?: boolean;
  planned: Layout;
  kit: Kit;
  format: Format;
  parsed: Parsed | null;
  bg: Background;
  onChange: (l: Layout) => void;
}) {
  const [history, setHistory] = useState<Layout[]>([planned]);
  const [at, setAt] = useState(0);
  const [live, setLive] = useState<Layout | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [guides, setGuides] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });
  const drag = useRef<Drag | null>(null);
  const [ask, setAsk] = useState("");
  const [asking, setAsking] = useState(false);
  const [reply, setReply] = useState<string | null>(null);
  const svg = useRef<SVGSVGElement>(null);

  const current = live ?? history[at];
  const checked = useMemo(() => recheck(kit, format, parsed, planned, current), [kit, format, parsed, planned, current]);
  const items = editables(current);
  const sel = items.find((e) => e.index === selected) ?? null;

  useEffect(() => onChange(checked), [checked, onChange]);

  const commit = useCallback((l: Layout) => {
    setHistory((h) => [...h.slice(0, at + 1), l]);
    setAt((i) => i + 1);
    setLive(null);
  }, [at]);
  const undo = () => { setLive(null); setAt((i) => Math.max(0, i - 1)); };
  const redo = () => { setLive(null); setAt((i) => Math.min(history.length - 1, i + 1)); };
  const reset = () => commit(planned);

  const toFormat = (e: { clientX: number; clientY: number }) => {
    const el = svg.current;
    if (!el) return { x: 0, y: 0 };
    const pt = el.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const m = el.getScreenCTM();
    return m ? pt.matrixTransform(m.inverse()) : { x: 0, y: 0 };
  };

  const begin = (e: RPointerEvent, mode: Drag["mode"], it: Editable) => {
    e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
    setSelected(it.index);
    drag.current = { mode, index: it.index, start: toFormat(e), base: current, rect: it.rect };
  };

  const move = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = toFormat(e);
    const dx = p.x - d.start.x, dy = p.y - d.start.y;
    if (d.mode === "move") {
      const r = { ...d.rect, x: d.rect.x + dx, y: d.rect.y + dy };
      const s = e.altKey ? { dx: 0, dy: 0, guideX: null, guideY: null } : snap(d.base, r, d.base.width * 0.012);
      setGuides({ x: s.guideX, y: s.guideY });
      setLive(moveLayer(d.base, d.index, dx + s.dx, dy + s.dy));
    } else {
      const k = Math.min(3, Math.max(0.3, (d.rect.w + dx) / d.rect.w));
      setLive(scaleLayer(d.base, d.index, k));
    }
  };

  const end = () => {
    if (drag.current && live) commit(live);
    drag.current = null;
    setGuides({ x: null, y: null });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === "INPUT" || t.tagName === "TEXTAREA") return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (e.key === "Escape") setSelected(null);
      if (selected === null) return;
      const step = (e.shiftKey ? 20 : 2) * (current.width / 1000);
      const dirs: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      const d = dirs[e.key];
      if (d) { e.preventDefault(); commit(moveLayer(current, selected, d[0], d[1])); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  /** Sends the instruction and the layout's geometry (no logo, no text) and applies the returned operations. */
  async function askAi() {
    const instruction = ask.trim();
    if (instruction.length < 3) return;
    setAsking(true);
    setReply(null);
    try {
      const layout = { format: format.id, width: current.width, height: current.height, safe: current.safe, items: items.map((it) => ({ kind: it.kind, rect: it.rect })) };
      const res = await fetch("/api/ai/edit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ instruction, layout }) });
      const j = (await res.json()) as { ops?: Op[]; reply?: string; error?: string };
      if (!res.ok) throw new Error(j.error ?? "The AI could not edit this layout.");
      if (j.ops?.length) commit(applyOps(current, j.ops));
      setReply(j.reply ?? (j.ops?.length ? "Done." : "Nothing to change."));
      setAsk("");
    } catch (err) {
      setReply((err as Error).message);
    } finally {
      setAsking(false);
    }
  }

  const handle = current.width * 0.014;
  const stroke = current.width * 0.0022;
  return (
    <div className="grid w-full gap-4 xl:grid-cols-[200px_minmax(0,1fr)]">
      {/* layers */}
      <div className="space-y-3">
        <div className="rounded-2xl bg-black/30 p-2 ring-1 ring-white/10">
          <p className="px-2 pt-1 pb-2 font-mono text-[10px] tracking-wider text-muted-foreground uppercase">Layers</p>
          {[...items].reverse().map((it) => {
            const Icon = KIND_ICON[it.kind];
            return (
              <button key={it.index} type="button" onClick={() => setSelected(it.index)}
                className={cn("flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition", selected === it.index ? "bg-orange-400/15 text-foreground" : "text-muted-foreground hover:bg-white/5 hover:text-foreground")}>
                <Icon className="size-3.5 shrink-0" />{KIND_LABEL[it.kind]}
              </button>
            );
          })}
          <div className="flex items-center gap-2 px-2 py-1.5 text-xs text-muted-foreground/70"><LuLock className="size-3.5" />Background</div>
        </div>
        <div className="rounded-2xl bg-black/30 p-3 text-[11px] leading-relaxed text-muted-foreground ring-1 ring-white/10">
          <p className="mb-1 flex items-center gap-1.5 font-medium text-foreground"><LuLock className="size-3" />Locked to your kit</p>
          Colors, typefaces and the logo file. Drag to move, pull the corner to resize, arrows to nudge, hold Alt to skip snapping.
        </div>
      </div>

      {/* canvas */}
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-1">
          <Button variant="ghost" size="sm" className="h-8 rounded-full text-xs" onClick={undo} disabled={at === 0}><LuUndo2 className="size-3.5" />Undo</Button>
          <Button variant="ghost" size="sm" className="h-8 rounded-full text-xs" onClick={redo} disabled={at >= history.length - 1}><LuRedo2 className="size-3.5" />Redo</Button>
          <Button variant="ghost" size="sm" className="h-8 rounded-full text-xs" onClick={reset} disabled={current === planned}><LuRotateCcw className="size-3.5" />Reset</Button>
          {sel && <span className="ml-auto font-mono text-[10px] text-muted-foreground">{KIND_LABEL[sel.kind]} · x {Math.round(sel.rect.x)} · y {Math.round(sel.rect.y)} · w {Math.round(sel.rect.w)}</span>}
        </div>
        {ai && (
          <form onSubmit={(ev) => { ev.preventDefault(); void askAi(); }} className="flex items-center gap-2 rounded-full bg-black/30 p-1 pl-4 ring-1 ring-white/10 focus-within:ring-orange-400/50">
            <LuSparkles className="size-4 shrink-0 text-orange-300" />
            <input value={ask} onChange={(ev) => setAsk(ev.target.value)} maxLength={200} placeholder="Ask AI: make the headline bigger, move the logo to the right…" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
            <Button type="submit" size="sm" className="h-8 rounded-full px-4 text-xs" disabled={asking || ask.trim().length < 3}>
              {asking ? <LuLoaderCircle className="size-3.5 animate-spin" /> : <LuSparkles className="size-3.5" />}Apply
            </Button>
          </form>
        )}
        {reply && <p className="text-xs text-muted-foreground" role="status"><span className="text-orange-300">AI:</span> {reply}</p>}
        <div className="relative overflow-hidden rounded-lg ring-1 ring-white/15" onPointerDown={() => setSelected(null)}>
          <LayoutSvg layout={current} logoSrc={kit.logo.src} bg={bg} showGuides={!!drag.current} label={`${format.name}, editing`} />
          <svg ref={svg} viewBox={`0 0 ${current.width} ${current.height}`} className="absolute inset-0 h-full w-full touch-none" onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
            {guides.x !== null && <line x1={guides.x} y1={0} x2={guides.x} y2={current.height} stroke="#ff6b35" strokeWidth={stroke} strokeDasharray={`${stroke * 4} ${stroke * 3}`} />}
            {guides.y !== null && <line x1={0} y1={guides.y} x2={current.width} y2={guides.y} stroke="#ff6b35" strokeWidth={stroke} strokeDasharray={`${stroke * 4} ${stroke * 3}`} />}
            {items.map((it) => {
              const on = selected === it.index;
              const r = it.rect;
              return (
                <g key={it.index}>
                  <rect x={r.x} y={r.y} width={r.w} height={r.h} fill="transparent" stroke={on ? "#ff6b35" : "transparent"} strokeWidth={stroke}
                    className="cursor-move hover:stroke-[#ffb627]" onPointerDown={(e) => begin(e, "move", it)} />
                  {on && <rect x={r.x + r.w - handle / 2} y={r.y + r.h - handle / 2} width={handle} height={handle} rx={handle * 0.2} fill="#fff" stroke="#ff6b35" strokeWidth={stroke}
                    className="cursor-nwse-resize" onPointerDown={(e) => begin(e, "scale", it)} />}
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
}
