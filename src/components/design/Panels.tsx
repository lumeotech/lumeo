"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type DragEvent, type MouseEvent as RMouseEvent, type ReactNode } from "react";
import {
  LuAlignCenterHorizontal, LuAlignCenterVertical, LuAlignEndHorizontal, LuAlignEndVertical, LuAlignHorizontalSpaceAround, LuAlignStartHorizontal,
  LuAlignStartVertical, LuAlignVerticalSpaceAround, LuChevronDown, LuChevronRight, LuCircle, LuCircleCheck, LuCircleX, LuEye, LuEyeOff, LuFrame,
  LuGem, LuGrip, LuImage, LuLink, LuLock, LuLockOpen, LuQrCode, LuRotateCw, LuSearch, LuShapes, LuSmartphone, LuSquare, LuType, LuWandSparkles, LuX,
} from "react-icons/lu";
import type { FrameReport } from "@/lib/design/checks";
import { deviceAspect } from "@/lib/design/devices";
import { layerRows, openTo, rowRange } from "@/lib/design/layers";
import { DEFAULT_AUTO, inAutoLayout, reparent, setAutoLayout, setFrameFormat, updateNode, updateNodes, type Patch } from "@/lib/design/ops";
import { alignNodes, distributeNodes, type Align } from "@/lib/design/snap";
import { WEIGHTS, fontOf, type Doc, type Fade, type FrameNode, type Node, type Paint, type ShapeNode, type TextNode } from "@/lib/design/model";
import { clamp, fmtNum, resolveInput, scrub, shared } from "@/lib/design/numeric";
import { FORMATS, type FormatId } from "@/lib/formats";
import type { ColorRole, FontKey, Kit } from "@/lib/kit";
import { BG_LABEL, BG_STYLES, type BgStyle } from "@/lib/layout";
import { cn } from "@/lib/utils";
import { DeviceProps } from "./DevicesPanel";
import { MaterialProps } from "./MaterialsPanel";
import { MosaicProps } from "./MosaicPanel";

export const FONT_NAME: Record<FontKey, string> = { display: "Bricolage Grotesque", text: "Instrument Sans", mono: "JetBrains Mono" };
const ROLE_NAME: Record<ColorRole, string> = { ground: "Ground", accent: "Accent", text: "Text", extra: "Extra" };

/** Lets a scrub or any run of live changes become one undo step: the editor groups changes between begin and end. */
export const HistoryGroup = createContext<{ begin: (name?: string) => void; end: () => void }>({ begin: () => {}, end: () => {} });

/** Small caps label of the panels: mono, 11 px, spaced. */
export const Label = ({ children, className }: { children: ReactNode; className?: string }) => (
  <span className={cn("font-mono text-[11px] leading-none tracking-[0.06em] text-muted-foreground uppercase", className)}>{children}</span>
);

export function Section({ title, children, aside, head }: { title: string; children: ReactNode; aside?: ReactNode; head?: ReactNode }) {
  return (
    <section className="space-y-2.5 border-b border-white/[0.07] px-3 py-3">
      <div className="flex min-h-4 items-center justify-between gap-2">{head ?? <Label>{title}</Label>}{aside}</div>
      {children}
    </section>
  );
}

/**
 * A number field as in design tools: type a value or a sum ("1600/2"), "+10" or "*2" change the current value, arrows
 * step (Shift: 10), and dragging the label scrubs. `value` null shows "Mixed"; `onEach` then gets the change to apply to
 * each layer's own value.
 */
export function Num({ label, value, onCommit, onEach, step = 1, min, max, title, suffix, disabled }: {
  label: ReactNode; value: number | null; onCommit: (v: number) => void; onEach?: (f: (cur: number) => number) => void;
  step?: number; min?: number; max?: number; title?: string; suffix?: string; disabled?: boolean;
}) {
  const group = useContext(HistoryGroup);
  const [draft, setDraft] = useState(value === null ? "" : fmtNum(value));
  const [scrubbing, setScrubbing] = useState(false);
  const start = useRef<{ x: number; v: number } | null>(null);
  useEffect(() => setDraft(value === null ? "" : fmtNum(value)), [value]);
  const fix = (v: number) => clamp(v, min, max);
  const apply = (f: (cur: number) => number) => { if (value === null && onEach) onEach((cur) => fix(f(cur))); else onCommit(fix(f(value ?? 0))); };
  const commit = () => {
    const t = draft.trim();
    if (!t || (value !== null && t === fmtNum(value))) { setDraft(value === null ? "" : fmtNum(value)); return; }
    const probe = resolveInput(t, value ?? 0);
    if (probe === null) { setDraft(value === null ? "" : fmtNum(value)); return; }
    apply((cur) => resolveInput(t, cur) ?? cur);
  };
  return (
    <label title={title} className={cn("group/num flex h-7 min-w-0 items-center gap-1.5 rounded-md bg-white/[0.045] pr-2 ring-1 ring-transparent transition-[box-shadow] focus-within:ring-orange-400/60 hover:ring-white/10",
      scrubbing && "ring-orange-400/60", disabled && "pointer-events-none opacity-40")}>
      <span
        onPointerDown={(e) => {
          if (value === null || e.button !== 0) return;
          e.preventDefault();
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          start.current = { x: e.clientX, v: value };
          setScrubbing(true);
          group.begin();
        }}
        onPointerMove={(e) => { if (start.current) onCommit(fix(scrub(start.current.v, e.clientX - start.current.x, step, { shift: e.shiftKey, alt: e.altKey }))); }}
        onPointerUp={() => { if (start.current) { start.current = null; setScrubbing(false); group.end(); } }}
        className={cn("flex h-full shrink-0 items-center pl-2 font-mono text-[11px] text-muted-foreground select-none", value !== null && "cursor-ew-resize hover:text-foreground", scrubbing && "text-orange-300")}>
        {label}
      </span>
      <input value={draft} placeholder={value === null ? "Mixed" : undefined} onChange={(e) => setDraft(e.target.value)} onBlur={commit} inputMode="decimal" aria-label={typeof label === "string" ? label : title}
        onFocus={(e) => e.currentTarget.select()}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "Escape") { setDraft(value === null ? "" : fmtNum(value)); (e.target as HTMLInputElement).blur(); }
          if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            const d = (e.key === "ArrowUp" ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
            apply((cur) => cur + d);
          }
        }}
        className="w-full min-w-0 bg-transparent font-mono text-xs outline-none placeholder:text-muted-foreground/80" />
      {suffix && <span className="font-mono text-[11px] text-muted-foreground">{suffix}</span>}
    </label>
  );
}

/** A keyboard shortcut chip. */
export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return <kbd className={cn("rounded bg-white/[0.08] px-1 py-0.5 font-mono text-[11px] leading-none text-foreground/80", className)}>{children}</kbd>;
}

/**
 * An icon button with its own tooltip (name and shortcut) after a short pause, instead of the browser's slow title.
 * `side` says where the tooltip opens.
 */
export function IconBtn({ label, keys, onClick, active, disabled, children, className, side = "bottom" }: {
  label: string; keys?: string; onClick: () => void; active?: boolean; disabled?: boolean; children: ReactNode; className?: string; side?: "top" | "bottom";
}) {
  return (
    <button type="button" aria-label={keys ? `${label} (${keys})` : label} onClick={onClick} disabled={disabled} aria-pressed={active}
      className={cn("group/tip relative grid size-8 shrink-0 place-items-center rounded-md transition-colors duration-150 disabled:opacity-30",
        active ? "bg-orange-400 text-black" : "text-muted-foreground hover:bg-white/[0.07] hover:text-foreground", className)}>
      {children}
      <span role="tooltip" className={cn("pointer-events-none absolute left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-md border border-white/10 bg-[#242220] px-2 py-1 text-xs whitespace-nowrap text-foreground opacity-0 shadow-lg transition-opacity duration-150",
        "group-hover/tip:opacity-100 group-hover/tip:delay-300 group-focus-visible/tip:opacity-100", side === "bottom" ? "top-full mt-1.5" : "bottom-full mb-1.5")}>
        {label}{keys && <span className="font-mono text-[11px] text-muted-foreground">{keys}</span>}
      </span>
    </button>
  );
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, ReactNode])[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-md bg-white/[0.045] p-0.5">
      {options.map(([v, text]) => (
        <button key={v} type="button" role="radio" aria-checked={v === value} onClick={() => onChange(v)}
          className={cn("flex h-7 flex-1 items-center justify-center rounded px-2 text-xs max-md:h-10 transition-colors duration-150", v === value ? "bg-white/[0.12] text-foreground" : "text-muted-foreground hover:text-foreground")}>{text}</button>
      ))}
    </div>
  );
}

/** The kit's colors as the only choices: a color outside the kit cannot be picked. */
export function Swatches({ kit, value, onPick, allowNone }: { kit: Kit; value: Paint | null; onPick: (p: Paint | null) => void; allowNone?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {kit.colors.map((c) => (
        <button key={c.role} type="button" title={`${ROLE_NAME[c.role]} ${c.value}`} aria-label={`${ROLE_NAME[c.role]} ${c.value}`} aria-pressed={value === c.role} onClick={() => onPick(c.role)}
          className={cn("flex h-7 items-center gap-1.5 rounded-md px-1.5 ring-1 transition-[box-shadow] duration-150", value === c.role ? "bg-white/[0.06] ring-orange-400" : "ring-white/10 hover:ring-white/25")}>
          <span className="size-4 rounded-[4px] ring-1 ring-white/20" style={{ background: c.value }} />
          <span className="text-xs text-muted-foreground">{ROLE_NAME[c.role]}</span>
        </button>
      ))}
      {allowNone && (
        <button type="button" onClick={() => onPick(null)} aria-pressed={value === null} className={cn("h-7 rounded-md px-2 text-xs ring-1 transition-[box-shadow]", value === null ? "bg-white/[0.06] text-foreground ring-orange-400" : "text-muted-foreground ring-white/10 hover:ring-white/25")}>None</button>
      )}
      {value && !kit.colors.some((c) => c.role === value) && <span className="text-xs text-rose-300">{ROLE_NAME[value]} is not in this kit</span>}
    </div>
  );
}

const TYPE_ICON: Record<Node["type"], typeof LuType> = { frame: LuFrame, text: LuType, rect: LuSquare, ellipse: LuCircle, image: LuImage, logo: LuShapes, qr: LuQrCode, material: LuGem, device: LuSmartphone, mosaic: LuGrip };

// ---- layers ----------------------------------------------------------------------------------------------------

/**
 * The layers panel: a searchable tree, top of the paint order first. Click selects, Shift-click takes a range,
 * Ctrl-click adds or removes one; a layer picked on the canvas is opened and scrolled into view. Rows drag to reorder or
 * into a frame; double-click or F2 renames; right-click opens the same menu as the canvas.
 */
export function LayersPanel({ doc, kit, selection, reports, renaming, onRenaming, onSelect, onChange, onMenu }: {
  doc: Doc; kit: Kit; selection: string[]; reports: Record<string, FrameReport>; renaming: string | null; onRenaming: (id: string | null) => void;
  onSelect: (ids: string[]) => void; onChange: (d: Doc, group?: string) => void; onMenu: (e: RMouseEvent, id: string) => void;
}) {
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState("");
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropAt, setDropAt] = useState<{ id: string; where: "before" | "after" | "into" } | null>(null);
  const anchor = useRef<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const bad = useMemo(() => new Set(Object.values(reports).flatMap((r) => r.checks.flatMap((c) => (c.pass ? [] : c.nodes)))), [reports]);
  const rows = useMemo(() => layerRows(doc, closed, query), [doc, closed, query]);

  // A layer picked on the canvas: open its frames and bring its row into view.
  useEffect(() => {
    setClosed((c) => openTo(doc, c, selection));
    const last = selection[selection.length - 1];
    if (!last) return;
    requestAnimationFrame(() => list.current?.querySelector(`[data-layer="${CSS.escape(last)}"]`)?.scrollIntoView({ block: "nearest" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selection.join(",")]);

  function drop(e: DragEvent) {
    e.preventDefault();
    if (!dragId || !dropAt || dragId === dropAt.id) { setDragId(null); setDropAt(null); return; }
    const target = doc.nodes[dropAt.id];
    let out = doc;
    if (dropAt.where === "into" && target.type === "frame") out = reparent(doc, kit, dragId, target.id);
    else {
      const parent = target.parent;
      const kids = (parent ? (doc.nodes[parent] as FrameNode).children : doc.roots).filter((c) => c !== dragId);
      // The list shows the top of the paint order first, so "before" in the list is "after" in paint order.
      const i = kids.indexOf(target.id) + (dropAt.where === "before" ? 1 : 0);
      out = reparent(doc, kit, dragId, parent, i);
    }
    onChange(out);
    setDragId(null);
    setDropAt(null);
  }

  function click(e: RMouseEvent, id: string) {
    if (e.shiftKey && anchor.current) { onSelect(rowRange(rows, anchor.current, id)); return; }
    anchor.current = id;
    if (e.ctrlKey || e.metaKey) onSelect(selection.includes(id) ? selection.filter((s) => s !== id) : [...selection, id]);
    else onSelect([id]);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="px-2 pt-2 pb-1">
        <label className="flex h-7 items-center gap-1.5 rounded-md bg-white/[0.045] px-2 ring-1 ring-transparent focus-within:ring-orange-400/60">
          <LuSearch aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find layers" aria-label="Find layers"
            onKeyDown={(e) => { if (e.key === "Escape") { setQuery(""); (e.target as HTMLInputElement).blur(); } }}
            className="min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground" />
          {query && <button type="button" aria-label="Clear search" onClick={() => setQuery("")} className="text-muted-foreground hover:text-foreground"><LuX className="size-3.5" /></button>}
        </label>
      </div>
      <div ref={list} role="tree" aria-label="Layers" aria-multiselectable="true" className="min-h-0 flex-1 space-y-px overflow-y-auto px-1.5 pb-3" onDragOver={(e) => e.preventDefault()}>
        {!rows.length && (
          <p className="px-2 py-6 text-center text-xs text-muted-foreground">{query ? `No layer named “${query}”.` : "No layers yet. Pick a size on the canvas, or press F and drag."}</p>
        )}
        {rows.map(({ id, depth, hasKids, open, match }) => {
          const n = doc.nodes[id];
          const Icon = n.type === "text" && n.source ? LuLink : TYPE_ICON[n.type];
          const isFrame = n.type === "frame";
          const sel = selection.includes(id);
          const rep = n.type === "frame" && n.parent === null ? reports[id] : undefined;
          return (
            <div key={id} data-layer={id} role="treeitem" aria-selected={sel} aria-level={depth + 1} aria-expanded={hasKids ? open : undefined}
              draggable={renaming !== id && !query} onDragStart={(e) => { setDragId(id); e.dataTransfer.effectAllowed = "move"; }}
              onDragOver={(e) => { e.preventDefault(); const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); const t = (e.clientY - r.top) / r.height; setDropAt({ id, where: isFrame && t > 0.3 && t < 0.7 ? "into" : t < 0.5 ? "before" : "after" }); }}
              onDrop={drop} onDragEnd={() => { setDragId(null); setDropAt(null); }}
              onClick={(e) => click(e, id)}
              onDoubleClick={() => onRenaming(id)}
              onContextMenu={(e) => { e.preventDefault(); if (!sel) onSelect([id]); onMenu(e, id); }}
              className={cn("group relative flex h-7 cursor-default items-center gap-1 rounded-md pr-1 text-[12.5px] transition-colors duration-100",
                sel ? "bg-orange-400/[0.14] text-orange-50" : "text-foreground/85 hover:bg-white/[0.045]", n.hidden && "opacity-50", depth === 0 && "font-medium text-foreground",
                dropAt?.id === id && dropAt.where === "into" && "ring-1 ring-orange-400")}
              style={{ paddingLeft: 4 + depth * 14 }}>
              {sel && <span aria-hidden="true" className="absolute inset-y-1 left-0 w-0.5 rounded-full bg-orange-400" />}
              {dropAt?.id === id && dropAt.where !== "into" && <span className={cn("pointer-events-none absolute inset-x-1 h-0.5 bg-orange-400", dropAt.where === "before" ? "top-0" : "bottom-0")} />}
              {hasKids ? (
                <button type="button" aria-label={open ? "Collapse" : "Expand"} onClick={(e) => { e.stopPropagation(); setClosed((c) => ({ ...c, [id]: open })); }} className="grid size-4 place-items-center text-muted-foreground hover:text-foreground">
                  {open ? <LuChevronDown className="size-3" /> : <LuChevronRight className="size-3" />}
                </button>
              ) : <span className="size-4" />}
              <Icon aria-hidden="true" className={cn("size-3.5 shrink-0", bad.has(id) ? "text-rose-400" : "text-muted-foreground")} />
              {renaming === id ? (
                <input autoFocus defaultValue={n.name} aria-label="Layer name" className="h-5 min-w-0 flex-1 rounded bg-black/40 px-1 outline-none ring-1 ring-orange-400/60"
                  onFocus={(e) => e.currentTarget.select()}
                  onBlur={(e) => { const v = e.target.value.trim().slice(0, 80); if (v && v !== n.name) onChange(updateNode(doc, kit, id, { name: v })); onRenaming(null); }}
                  onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") onRenaming(null); e.stopPropagation(); }} />
              ) : (
                <span className={cn("min-w-0 flex-1 truncate", match && "text-orange-200")}>{n.name}</span>
              )}
              {rep && <span className={cn("font-mono text-[11px]", rep.pass ? "text-emerald-400" : "text-rose-400")}>{rep.passed}/{rep.checks.length}</span>}
              <button type="button" aria-label={n.locked ? `Unlock ${n.name}` : `Lock ${n.name}`} onClick={(e) => { e.stopPropagation(); onChange(updateNode(doc, kit, id, { locked: !n.locked })); }}
                className={cn("grid size-5 place-items-center rounded text-muted-foreground hover:text-foreground focus-visible:opacity-100", !n.locked && "opacity-0 group-hover:opacity-100")}>
                {n.locked ? <LuLock className="size-3" /> : <LuLockOpen className="size-3" />}
              </button>
              <button type="button" aria-label={n.hidden ? `Show ${n.name}` : `Hide ${n.name}`} onClick={(e) => { e.stopPropagation(); onChange(updateNode(doc, kit, id, { hidden: !n.hidden })); }}
                className={cn("grid size-5 place-items-center rounded text-muted-foreground hover:text-foreground focus-visible:opacity-100", !n.hidden && "opacity-0 group-hover:opacity-100")}>
                {n.hidden ? <LuEyeOff className="size-3" /> : <LuEye className="size-3" />}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** The kit at a glance: its logo, its colors with their roles, and its typefaces. */
export function KitPanel({ kit, onLogo }: { kit: Kit; onLogo: () => void }) {
  const row = "flex min-h-9 items-center gap-2.5 border-b border-white/[0.07] text-[13px] last:border-0", said = "ml-auto text-xs text-muted-foreground";
  return (
    <div className="grid grid-cols-1 gap-5 px-4 pt-1 pb-5">
      <p className="text-[13px] leading-snug text-muted-foreground">Layers take every color and typeface from the kit. Switch the kit at the top and the whole design follows. <a href="/studio" className="text-orange-300 underline underline-offset-2">Edit kits in Studio</a>. New kit? <a href="/rebrand" className="text-orange-300 underline underline-offset-2">Rebrand all designs</a> at once.</p>
      <section><h3 className="mb-2 text-[13px] font-semibold">Logo</h3>
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={kit.logo.src} alt={`${kit.name} logo`} className="h-12 max-w-28 rounded-lg bg-white/[0.06] object-contain p-1.5" />
          <button type="button" onClick={onLogo} className="flex min-h-9 items-center rounded-lg bg-white/[0.07] px-3 text-[13px] font-medium hover:bg-white/[0.12] max-md:min-h-11">Place logo</button>
        </div>
      </section>
      <section><h3 className="mb-1 text-[13px] font-semibold">Colors</h3>
        <ul>{kit.colors.map((c) => <li key={c.role} className={row}><span className="size-[18px] rounded-[5px] ring-1 ring-white/20 ring-inset" style={{ background: c.value }} />{ROLE_NAME[c.role]}<span className={cn(said, "font-mono")}>{c.value.toUpperCase()}</span></li>)}</ul>
      </section>
      <section><h3 className="mb-1 text-[13px] font-semibold">Typefaces</h3>
        <ul>{([["Display", FONT_NAME[kit.type.display]], ["Body", FONT_NAME[kit.type.text]], ["Mono", FONT_NAME.mono]] as const).map(([k, v]) => <li key={k} className={row}>{k}<span className={said}>{v}</span></li>)}</ul>
      </section>
    </div>
  );
}

// ---- checks ----------------------------------------------------------------------------------------------------

/** The one line that is always in view: how many checks the selected frame passes, or how many frames do. Opens Checks. */
export function ChecksMark({ report, reports, onOpen }: { report: FrameReport | null; reports: Record<string, FrameReport>; onOpen: () => void }) {
  const all = Object.values(reports), n = report ? report.passed : all.filter((r) => r.pass).length, of = report ? report.checks.length : all.length, ok = n === of;
  if (!of) return null;
  const bad = report?.checks.find((c) => !c.pass);
  return (
    <button type="button" onClick={onOpen} className={cn("mx-3 mt-3 mb-2 flex min-h-12 items-center gap-3 rounded-xl px-3.5 py-2 text-left text-[13px] leading-snug outline-none focus-visible:ring-2 focus-visible:ring-orange-400", ok ? "bg-emerald-400/[0.1]" : "bg-rose-400/[0.12]")}>
      <b className={cn("font-heading text-2xl leading-none font-bold", ok ? "text-emerald-300" : "text-rose-300")}>{n}/{of}</b>
      <span className="line-clamp-3">{report ? (bad ? `${bad.name}: ${bad.detail}` : "On brand. Ready to download.") : ok ? "Every frame passes its checks." : "frames pass. Open the others to fix them."}</span>
    </button>
  );
}

/**
 * The brand checks in full: each with what was measured. A failing one selects the layers at fault; Auto-fix repairs
 * the frame. With no frame selected, the design's frames are listed with their marks.
 */
export function ChecksPanel({ report, frameName, reports, names, onFix, onShow }: {
  report: FrameReport | null; frameName: string | null; reports: Record<string, FrameReport>; names: Record<string, string>; onFix: () => void; onShow: (ids: string[]) => void;
}) {
  if (!report) {
    const all = Object.values(reports);
    return (
      <section aria-label="Brand checks" className="px-3 py-3">
        <p className="mb-2 px-1 text-[13px] text-muted-foreground">{all.length ? "Select a frame to see what was measured." : "Checks show here as soon as there is a frame."}</p>
        <ul>{all.map((r) => (
          <li key={r.frame}><button type="button" onClick={() => onShow([r.frame])} className="flex min-h-9 w-full items-center gap-2.5 rounded-lg px-1.5 text-left text-[13px] hover:bg-white/[0.06] max-md:min-h-11">
            {r.pass ? <LuCircleCheck aria-hidden="true" className="size-4 shrink-0 text-emerald-400" /> : <LuCircleX aria-hidden="true" className="size-4 shrink-0 text-rose-400" />}
            <span className="min-w-0 flex-1 truncate">{names[r.frame] ?? "Frame"}</span><span className={cn("font-mono text-xs", r.pass ? "text-emerald-300" : "text-rose-300")}>{r.passed}/{r.checks.length}</span>
          </button></li>
        ))}</ul>
      </section>
    );
  }
  return (
    <section aria-label={`Brand checks: ${report.passed} of ${report.checks.length} pass`} className="grid grid-cols-1 gap-3.5 px-4 py-4">
      <h3 className="truncate text-[13px] font-semibold">{frameName}</h3>
      <ul className="grid grid-cols-1 gap-3">{report.checks.map((c) => {
        const words = <span className="min-w-0"><b className="block text-sm font-semibold">{c.name}</b><span className={cn("block text-[13px] leading-snug", c.pass ? "text-muted-foreground" : "text-rose-200")}>{c.detail}</span></span>;
        return (
          <li key={c.name}>{c.pass ? <div className="flex gap-2.5"><LuCircleCheck aria-label="Passes" className="mt-0.5 size-4 shrink-0 text-emerald-400" />{words}</div>
            : <button type="button" onClick={() => onShow(c.nodes)} className="-mx-2 flex w-[calc(100%+16px)] gap-2.5 rounded-lg bg-rose-400/[0.1] p-2 text-left hover:bg-rose-400/[0.16]"><LuCircleX aria-label="Needs a fix" className="mt-0.5 size-4 shrink-0 text-rose-400" />{words}</button>}</li>
        );
      })}</ul>
      {report.pass ? <p className="text-[13px] text-muted-foreground">Measured again with every change.</p>
        : <button type="button" onClick={onFix} className="flex min-h-9 items-center justify-center gap-2 rounded-lg bg-primary text-[13px] font-semibold text-primary-foreground hover:bg-white max-md:min-h-11"><LuWandSparkles aria-hidden="true" className="size-4" />Auto-fix</button>}
    </section>
  );
}

// ---- design (properties) ---------------------------------------------------------------------------------------

const canTurn = (n: Node) => n.type !== "logo" && n.type !== "qr" && n.parent !== null;

export function DesignPanel({ doc, kit, selection, onChange, onDevice, onScreenshot }: { doc: Doc; kit: Kit; selection: string[]; onChange: (d: Doc, group?: string) => void; onDevice: () => void; onScreenshot: () => void }) {
  const nodes = selection.map((id) => doc.nodes[id]).filter(Boolean);
  if (!nodes.length) {
    return (
      <Section title="Getting around">
        {/* On a touch screen: the gestures instead of the keys. */}
        <ul className="hidden space-y-1.5 text-[13px] text-muted-foreground [@media(pointer:coarse)]:block">
          <li>Tap a layer to select it, drag to move it.</li>
          <li>One finger on the empty canvas pans; two fingers pan and zoom.</li>
          <li className="pt-1">Colors and type come from the kit only.</li>
        </ul>
        <ul className="space-y-1.5 text-xs text-muted-foreground [@media(pointer:coarse)]:hidden">
          <li className="flex justify-between"><span>Frame, text, rectangle</span><span className="space-x-1"><Kbd>F</Kbd><Kbd>T</Kbd><Kbd>R</Kbd></span></li>
          <li className="flex justify-between"><span>Pan</span><Kbd>Space drag</Kbd></li>
          <li className="flex justify-between"><span>Zoom</span><Kbd>Ctrl scroll</Kbd></li>
          <li className="flex justify-between"><span>Measure</span><Kbd>Alt hover</Kbd></li>
          <li className="flex justify-between"><span>Command menu</span><Kbd>Ctrl K</Kbd></li>
          <li className="flex justify-between"><span>All shortcuts</span><Kbd>?</Kbd></li>
          <li className="pt-1">Colors and type come from the kit only.</li>
        </ul>
      </Section>
    );
  }
  const n = nodes[0];
  const many = nodes.length > 1;
  const set = (patch: Patch, group?: string) => onChange(updateNodes(doc, kit, selection, patch), group);
  const one = (patch: Patch, group?: string) => onChange(updateNode(doc, kit, n.id, patch), group);
  /** Applies a change per layer, from each layer's own value. */
  const each = (key: "x" | "y" | "w" | "h", f: (cur: number) => number) =>
    onChange(nodes.reduce((d, x) => updateNode(d, kit, x.id, sizePatch(kit, x, key, f(x[key]))), doc));
  const align = (a: Align) => onChange(alignNodes(doc, kit, selection, a));
  const placed = nodes.some((x) => inAutoLayout(doc, x.id));
  const allType = (t: Node["type"]) => nodes.every((x) => x.type === t);
  const val = (k: "x" | "y" | "w" | "h") => shared(nodes.map((x) => x[k]));
  const turnable = nodes.every(canTurn);
  const heightFixed = nodes.some((x) => x.type === "text" || x.type === "logo" || x.type === "qr");

  return (
    <>
      <Section title="" head={<span className="min-w-0 truncate text-[13px] font-medium">{many ? `${nodes.length} layers` : n.name}</span>}
        aside={<Label className="shrink-0 normal-case tracking-normal">{many ? "Mixed" : n.type === "frame" && n.parent === null ? "Frame" : n.type === "frame" ? "Group" : n.type === "rect" ? "Rectangle" : n.type === "qr" ? "Proof QR" : n.type[0].toUpperCase() + n.type.slice(1)}</Label>}>
        <div className="flex justify-between">
          <IconBtn label="Align left" keys="Alt A" onClick={() => align("left")}><LuAlignStartVertical className="size-4" /></IconBtn>
          <IconBtn label="Align centre" keys="Alt H" onClick={() => align("center")}><LuAlignCenterVertical className="size-4" /></IconBtn>
          <IconBtn label="Align right" keys="Alt D" onClick={() => align("right")}><LuAlignEndVertical className="size-4" /></IconBtn>
          <IconBtn label="Align top" keys="Alt W" onClick={() => align("top")}><LuAlignStartHorizontal className="size-4" /></IconBtn>
          <IconBtn label="Align middle" keys="Alt V" onClick={() => align("middle")}><LuAlignCenterHorizontal className="size-4" /></IconBtn>
          <IconBtn label="Align bottom" keys="Alt S" onClick={() => align("bottom")}><LuAlignEndHorizontal className="size-4" /></IconBtn>
          <IconBtn label="Distribute horizontally" disabled={nodes.length < 3} onClick={() => onChange(distributeNodes(doc, kit, selection, "x"))}><LuAlignHorizontalSpaceAround className="size-4" /></IconBtn>
          <IconBtn label="Distribute vertically" disabled={nodes.length < 3} onClick={() => onChange(distributeNodes(doc, kit, selection, "y"))}><LuAlignVerticalSpaceAround className="size-4" /></IconBtn>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <Num label="X" value={val("x")} disabled={placed} onCommit={(v) => set({ x: v })} onEach={(f) => each("x", f)} />
          <Num label="Y" value={val("y")} disabled={placed} onCommit={(v) => set({ y: v })} onEach={(f) => each("y", f)} />
          <Num label="W" value={val("w")} min={1} onCommit={(v) => each("w", () => v)} onEach={(f) => each("w", f)} />
          <Num label="H" value={val("h")} min={1} disabled={heightFixed} title={heightFixed ? "Height follows the text, or the logo's own ratio" : undefined} onCommit={(v) => each("h", () => v)} onEach={(f) => each("h", f)} />
          {turnable && <Num label={<LuRotateCw aria-label="Turn" className="size-3" />} title="Turn, in degrees about the layer's centre" value={shared(nodes.map((x) => x.rotate ?? 0))} step={1} min={-180} max={180} suffix="°"
            onCommit={(v) => set({ rotate: v || undefined } as Patch)} onEach={(f) => onChange(nodes.reduce((d, x) => updateNode(d, kit, x.id, { rotate: clamp(f(x.rotate ?? 0), -180, 180) || undefined } as Patch), doc))} />}
          {(many || n.parent !== null) && <Num label="Op" title="Opacity" value={shared(nodes.map((x) => Math.round(x.opacity * 100)))} min={0} max={100} suffix="%"
            onCommit={(v) => set({ opacity: v / 100 })} onEach={(f) => onChange(nodes.reduce((d, x) => updateNode(d, kit, x.id, { opacity: clamp(f(x.opacity * 100), 0, 100) / 100 }), doc))} />}
        </div>
        {placed && <p className="text-xs text-muted-foreground">Placed by its frame&apos;s auto layout.</p>}
        {!many && <p className="text-xs text-muted-foreground">{n.parent === null ? "Aligns on the canvas." : "One layer aligns to its frame's safe area; several align to each other."}</p>}
      </Section>

      {!many && n.type === "frame" && <FramePanel doc={doc} kit={kit} f={n} onChange={onChange} />}
      {allType("text") && <TextPanel kit={kit} t={n as TextNode} many={many} set={set} />}
      {(allType("rect") || allType("ellipse")) && (
        <Section title="Fill · kit only">
          <Swatches kit={kit} value={(n as ShapeNode).fill} onPick={(p) => p && set({ fill: p })} />
          <Seg label="Fill type" value={fadeKey((n as ShapeNode).fade)} onChange={(v) => set({ fade: FADES[v] } as Patch)}
            options={[["solid", "Solid"], ["x", "Fade →"], ["y", "Fade ↓"], ["r", "Glow"]] as const} />
          {n.type === "rect" && <div className="grid grid-cols-2 gap-1.5"><Num label="Radius" value={shared(nodes.map((x) => (x as ShapeNode).radius))} min={0} onCommit={(v) => set({ radius: v })} /></div>}
        </Section>
      )}
      {!many && n.type === "image" && (
        <Section title="Image">
          <div className="grid grid-cols-2 gap-1.5"><Num label="Radius" value={n.radius} min={0} onCommit={(v) => one({ radius: v })} /></div>
          <button type="button" onClick={onDevice} className="flex min-h-9 w-full items-center justify-center gap-2 rounded-lg bg-white/[0.07] px-3 text-[13px] font-medium transition-colors hover:bg-white/[0.12] max-md:min-h-11"><LuSmartphone aria-hidden="true" className="size-4" />Put in a device</button>
          <p className="text-xs text-muted-foreground">Fills its box (cover). Stays in this browser and in your .lumeo file.</p>
        </Section>
      )}
      {!many && n.type === "material" && <MaterialProps kit={kit} n={n} onPatch={one} />}
      {!many && n.type === "mosaic" && <MosaicProps kit={kit} n={n} onPatch={one} />}
      {!many && n.type === "device" && <DeviceProps kit={kit} n={n} onPatch={one} onScreenshot={onScreenshot} />}
      {!many && n.type === "logo" && (
        <Section title="Logo">
          <p className="flex items-start gap-2 text-xs text-muted-foreground"><LuLock className="mt-0.5 size-3.5 shrink-0" />The kit&apos;s own file at its own ratio ({kit.logo.aspect.toFixed(2)}). It cannot be redrawn, recolored or stretched.</p>
        </Section>
      )}
      {nodes.every((x) => x.type !== "logo" && x.type !== "qr" && x.parent !== null) && <EffectsPanel kit={kit} nodes={nodes} set={set} />}
      {!many && n.type === "qr" && (
        <Section title="Proof QR">
          <p className="text-xs text-muted-foreground">Opens <span className="font-mono text-foreground/80">{n.data.replace("https://", "").slice(0, 34)}…</span>, drawn in the kit&apos;s text and ground pair. Keep text off it.</p>
        </Section>
      )}
    </>
  );
}

/** A size patch that keeps the logo's ratio and the QR square, as the canvas handles do. */
function sizePatch(kit: Kit, n: Node, key: "x" | "y" | "w" | "h", v: number): Patch {
  if (key === "w" || key === "h") {
    const w = Math.max(1, v);
    if (n.type === "logo") return key === "w" ? { w, h: w / kit.logo.aspect } : ({} as Patch);
    if (n.type === "qr") return { w, h: w };
    if (n.type === "device") return { w: key === "w" ? w : w * deviceAspect(n) };
    if (n.type === "text" && key === "h") return {} as Patch;
    return { [key]: w } as Patch;
  }
  return { [key]: v } as Patch;
}

const FADES: Record<"solid" | "x" | "y" | "r", Fade | null> = {
  solid: null,
  x: { dir: "x", stops: [[0, 1], [1, 0]] },
  y: { dir: "y", stops: [[0, 0], [1, 1]] },
  r: { dir: "r", stops: [[0, 0.8], [0.4, 0.35], [0.75, 0.08], [1, 0]] },
};
const fadeKey = (f: Fade | null | undefined): "solid" | "x" | "y" | "r" => (f ? f.dir : "solid");

function FramePanel({ doc, kit, f, onChange }: { doc: Doc; kit: Kit; f: FrameNode; onChange: (d: Doc, group?: string) => void }) {
  const one = (patch: Patch) => onChange(updateNode(doc, kit, f.id, patch));
  const L = f.layout;
  return (
    <>
      <Section title="Frame">
        <label className="block space-y-1">
          <span className="text-xs text-muted-foreground">Format</span>
          <select value={f.format ?? ""} onChange={(e) => onChange(setFrameFormat(doc, kit, f.id, (e.target.value || null) as FormatId | null))}
            className="h-7 w-full rounded-md bg-white/[0.045] px-2 text-xs ring-1 ring-white/10 outline-none focus:ring-orange-400/60">
            <option value="">Free size ({Math.round(f.w)} × {Math.round(f.h)})</option>
            {FORMATS.map((fm) => <option key={fm.id} value={fm.id}>{fm.name} · {fm.width} × {fm.height}</option>)}
          </select>
        </label>
        <div className="space-y-1">
          <span className="text-xs text-muted-foreground">Fill · kit only</span>
          <Swatches kit={kit} value={f.fill} allowNone onPick={(p) => one({ fill: p } as Patch)} />
        </div>
        <label className="block space-y-1">
          <span className="text-xs text-muted-foreground">Background (in the kit&apos;s colors)</span>
          <div className="flex gap-1.5">
            <select value={f.scene ?? ""} onChange={(e) => one({ scene: (e.target.value || null) as BgStyle | null } as Patch)}
              className="h-7 min-w-0 flex-1 rounded-md bg-white/[0.045] px-2 text-xs ring-1 ring-white/10 outline-none focus:ring-orange-400/60">
              <option value="">None</option>
              {/* The logo pattern stays out of Design for now: its checks treat every logo layer as the one placed logo. */}
              {BG_STYLES.filter((s) => !s.startsWith("mark-")).map((s) => <option key={s} value={s}>{BG_LABEL[s]}</option>)}
            </select>
            <button type="button" disabled={!f.scene} onClick={() => one({ seed: 1 + Math.floor(Math.random() * 99999) } as Patch)} className="h-7 rounded-md px-2.5 text-xs text-muted-foreground ring-1 ring-white/10 hover:text-foreground disabled:opacity-40">New variation</button>
          </div>
        </label>
        {f.parent && <div className="grid grid-cols-2 gap-1.5"><Num label="Radius" value={f.radius} min={0} onCommit={(v) => one({ radius: v } as Patch)} /></div>}
      </Section>
      <Section title="Auto layout" aside={
        <button type="button" onClick={() => onChange(setAutoLayout(doc, kit, f.id, L ? null : DEFAULT_AUTO))} className="rounded px-1.5 text-xs text-orange-300 hover:bg-white/[0.06] hover:text-orange-200">{L ? "Remove" : "Add"} <span className="font-mono text-[11px] text-muted-foreground">Shift A</span></button>
      }>
        {L ? (
          <>
            <Seg label="Direction" value={L.dir} onChange={(dir) => onChange(setAutoLayout(doc, kit, f.id, { ...L, dir }))} options={[["column", "↓ Column"], ["row", "→ Row"]] as const} />
            <div className="grid grid-cols-2 gap-1.5">
              <Num label="Gap" value={L.gap} min={0} onCommit={(gap) => onChange(setAutoLayout(doc, kit, f.id, { ...L, gap }))} />
              <Num label="Pad" value={L.pad} min={0} onCommit={(pad) => onChange(setAutoLayout(doc, kit, f.id, { ...L, pad }))} />
            </div>
            <Seg label="Align" value={L.align} onChange={(align) => onChange(setAutoLayout(doc, kit, f.id, { ...L, align }))} options={[["start", "Start"], ["center", "Centre"], ["end", "End"]] as const} />
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input type="checkbox" checked={L.hug} onChange={(e) => onChange(setAutoLayout(doc, kit, f.id, { ...L, hug: e.target.checked }))} className="accent-orange-400" />
              Hug contents
            </label>
          </>
        ) : <p className="text-xs text-muted-foreground">Stacks this frame&apos;s layers in a row or column with even gaps.</p>}
      </Section>
    </>
  );
}

/**
 * Effects (update 37): soft shadow, outline and the kit's color sweep, the pieces of the ad look. Turning moved to the
 * position block. A top-level frame, the logo and the proof QR have none: the post itself never turns and the kit file
 * is never redrawn.
 */
function EffectsPanel({ kit, nodes, set }: { kit: Kit; nodes: Node[]; set: (p: Patch, group?: string) => void }) {
  const n = nodes[0];
  const stroke = "stroke" in n ? n.stroke ?? null : null;
  const canStroke = nodes.every((x) => x.type === "rect" || x.type === "ellipse" || x.type === "image" || x.type === "frame");
  const canSweep = nodes.every((x) => x.type === "text" || x.type === "rect" || x.type === "ellipse");
  const canShadow = nodes.every((x) => x.type !== "text");
  const sweep = "sweep" in n && !!n.sweep;
  if (!canStroke && !canSweep && !canShadow) return null;
  return (
    <Section title="Effects">
      {canShadow && <div className="grid grid-cols-2 gap-1.5"><Num label="Shadow" value={shared(nodes.map((x) => Math.round((x.shadow ?? 0) * 100)))} min={0} max={100} onCommit={(v) => set({ shadow: v / 100 || undefined } as Patch)} title="Soft drop shadow, 0 to 100, in the kit's darkest color" /></div>}
      {canStroke && (
        <div className="space-y-1">
          <span className="text-xs text-muted-foreground">Outline</span>
          <Swatches kit={kit} allowNone value={stroke?.paint ?? null} onPick={(p) => set({ stroke: p ? { paint: p, width: stroke?.width ?? 2, opacity: stroke?.opacity ?? 0.5 } : null } as Patch)} />
          {stroke && (
            <div className="grid grid-cols-2 gap-1.5">
              <Num label="Width" value={stroke.width} min={0} max={40} step={0.5} onCommit={(width) => set({ stroke: width > 0 ? { ...stroke, width } : null } as Patch)} />
              <Num label="Op" value={Math.round(stroke.opacity * 100)} min={0} max={100} suffix="%" onCommit={(v) => set({ stroke: { ...stroke, opacity: v / 100 } } as Patch)} />
            </div>
          )}
        </div>
      )}
      {canSweep && (
        <label className="flex items-center justify-between gap-2 text-xs">
          <span>Kit color sweep <span className="text-muted-foreground">(accent into {kit.colors.some((c) => c.role === "extra") ? "extra" : "text"})</span></span>
          <input type="checkbox" checked={sweep} onChange={(e) => set({ sweep: e.target.checked || undefined } as Patch)} className="size-4 accent-orange-500" />
        </label>
      )}
    </Section>
  );
}

function TextPanel({ kit, t, many, set }: { kit: Kit; t: TextNode; many: boolean; set: (p: Patch, group?: string) => void }) {
  const [draft, setDraft] = useState(t.text);
  useEffect(() => setDraft(t.text), [t.text, t.id]);
  return (
    <Section title="Type">
      {!many && (t.source ? (
        <p className="flex items-start gap-2 rounded-md bg-emerald-500/10 px-2 py-1.5 text-xs text-emerald-200"><LuLock className="mt-0.5 size-3 shrink-0" />
          {t.source.kind === "figure" ? `Read from Robinhood Chain: must read ${t.source.mustRead}. The words cannot be retyped.` : "The proof line points to the transaction's proof page."}
        </p>
      ) : (
        <textarea value={draft} rows={3} dir="auto" aria-label="Text" onChange={(e) => { setDraft(e.target.value); set({ text: e.target.value } as Patch, `text-${t.id}`); }}
          className="w-full resize-y rounded-md bg-white/[0.045] px-2 py-1.5 text-[13px] ring-1 ring-white/10 outline-none focus:ring-orange-400/60" />
      ))}
      <Seg label="Typeface" value={t.font} onChange={(font) => set({ font, letterSpacing: font === "display" ? -0.02 : font === "mono" ? 0.04 : 0, lineHeight: font === "display" ? 1.05 : 1.3 } as Patch)}
        options={[["display", "Display"], ["body", "Body"], ["mono", "Mono"]] as const} />
      <p className="text-xs text-muted-foreground">{FONT_NAME[fontOf(kit, t.font)]}{t.font === "mono" ? ", for tags, labels and URLs" : ""}</p>
      <div className="grid grid-cols-2 gap-1.5">
        <Num label="Size" value={t.size} min={4} onCommit={(size) => set({ size } as Patch)} />
        <label className="flex h-7 items-center gap-1.5 rounded-md bg-white/[0.045] px-2">
          <span className="font-mono text-[11px] text-muted-foreground">Wt</span>
          <select value={t.weight} aria-label="Weight" onChange={(e) => set({ weight: Number(e.target.value) } as Patch)} className="min-w-0 flex-1 bg-transparent font-mono text-xs outline-none">
            {WEIGHTS.map((w) => <option key={w} value={w}>{w}</option>)}
          </select>
        </label>
        <Num label="Line" value={t.lineHeight} step={0.05} min={0.7} onCommit={(lineHeight) => set({ lineHeight } as Patch)} />
        <Num label="Track" value={t.letterSpacing} step={0.01} onCommit={(letterSpacing) => set({ letterSpacing } as Patch)} title="Letter spacing (em)" />
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <Seg label="Align" value={t.align} onChange={(align) => set({ align } as Patch)} options={[["start", "Left"], ["middle", "Centre"]] as const} />
        <Seg label="Role" value={t.role} onChange={(role) => set({ role } as Patch)} options={[["headline", "Headline"], ["body", "Body"]] as const} />
      </div>
      <div className="space-y-1">
        <span className="text-xs text-muted-foreground">Color · kit only</span>
        <Swatches kit={kit} value={t.color} onPick={(p) => p && set({ color: p } as Patch)} />
      </div>
    </Section>
  );
}
