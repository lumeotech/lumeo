"use client";

import { useEffect, useState, type DragEvent, type ReactNode } from "react";
import {
  LuAlignCenterHorizontal, LuAlignCenterVertical, LuAlignEndHorizontal, LuAlignEndVertical, LuAlignHorizontalSpaceAround, LuAlignStartHorizontal,
  LuAlignStartVertical, LuAlignVerticalSpaceAround, LuChevronDown, LuChevronRight, LuCircle, LuCircleCheck, LuCircleX, LuEye, LuEyeOff, LuFrame,
  LuImage, LuLink, LuLock, LuLockOpen, LuQrCode, LuShapes, LuSquare, LuType, LuWandSparkles,
} from "react-icons/lu";
import type { FrameReport } from "@/lib/design/checks";
import { DEFAULT_AUTO, inAutoLayout, reparent, setAutoLayout, setFrameFormat, updateNode, updateNodes, type Patch } from "@/lib/design/ops";
import { alignNodes, distributeNodes, type Align } from "@/lib/design/snap";
import { WEIGHTS, fontOf, type Doc, type Fade, type FrameNode, type Node, type Paint, type ShapeNode, type TextNode } from "@/lib/design/model";
import { FORMATS, type FormatId } from "@/lib/formats";
import type { ColorRole, FontKey, Kit } from "@/lib/kit";
import { BG_LABEL, BG_STYLES, type BgStyle } from "@/lib/layout";
import { cn } from "@/lib/utils";

export const FONT_NAME: Record<FontKey, string> = { display: "Bricolage Grotesque", text: "Instrument Sans", mono: "JetBrains Mono" };
const ROLE_NAME: Record<ColorRole, string> = { ground: "Ground", accent: "Accent", text: "Text", extra: "Extra" };

export function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="space-y-2.5 border-b border-white/[0.07] px-3.5 py-3.5">
      <div className="flex items-center justify-between gap-2"><p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{title}</p>{aside}</div>
      {children}
    </section>
  );
}

export function Num({ label, value, onCommit, step = 1, min, title }: { label: string; value: number; onCommit: (v: number) => void; step?: number; min?: number; title?: string }) {
  const fmt = (v: number) => String(Math.round(v * 100) / 100);
  const [draft, setDraft] = useState(fmt(value));
  useEffect(() => setDraft(fmt(value)), [value]);
  const commit = () => { const v = Number(draft); if (Number.isFinite(v)) onCommit(min !== undefined ? Math.max(min, v) : v); else setDraft(fmt(value)); };
  return (
    <label title={title ?? label} className="flex h-8 min-w-0 items-center gap-1.5 rounded-md bg-white/[0.05] px-2 ring-1 ring-transparent focus-within:ring-orange-400/50 hover:ring-white/10">
      <span className="shrink-0 text-[11px] text-muted-foreground">{label}</span>
      <input value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} inputMode="decimal"
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); const v = (Number(draft) || 0) + (e.key === "ArrowUp" ? 1 : -1) * step * (e.shiftKey ? 10 : 1); setDraft(fmt(v)); onCommit(min !== undefined ? Math.max(min, v) : v); }
        }}
        className="w-full min-w-0 bg-transparent font-mono text-xs outline-none" />
    </label>
  );
}

export function IconBtn({ label, onClick, active, disabled, children, className }: { label: string; onClick: () => void; active?: boolean; disabled?: boolean; children: ReactNode; className?: string }) {
  return (
    <button type="button" title={label} aria-label={label} onClick={onClick} disabled={disabled} aria-pressed={active}
      className={cn("grid size-8 shrink-0 place-items-center rounded-md transition disabled:opacity-30", active ? "bg-orange-400/20 text-orange-200" : "text-muted-foreground hover:bg-white/[0.07] hover:text-foreground", className)}>
      {children}
    </button>
  );
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, ReactNode])[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-md bg-white/[0.05] p-0.5">
      {options.map(([v, text]) => (
        <button key={v} type="button" role="radio" aria-checked={v === value} onClick={() => onChange(v)}
          className={cn("flex h-7 flex-1 items-center justify-center rounded px-2 text-xs transition", v === value ? "bg-white/[0.12] text-foreground" : "text-muted-foreground hover:text-foreground")}>{text}</button>
      ))}
    </div>
  );
}

/** The kit's colors as the only choices: a color outside the kit cannot be picked. */
export function Swatches({ kit, value, onPick, allowNone }: { kit: Kit; value: Paint | null; onPick: (p: Paint | null) => void; allowNone?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {kit.colors.map((c) => (
        <button key={c.role} type="button" title={`${ROLE_NAME[c.role]} ${c.value}`} aria-label={`${ROLE_NAME[c.role]} ${c.value}`} onClick={() => onPick(c.role)}
          className={cn("flex h-8 items-center gap-1.5 rounded-md px-1.5 ring-1 transition", value === c.role ? "bg-white/[0.08] ring-orange-400/70" : "ring-white/10 hover:ring-white/25")}>
          <span className="size-5 rounded ring-1 ring-white/20" style={{ background: c.value }} />
          <span className="text-[11px] text-muted-foreground">{ROLE_NAME[c.role]}</span>
        </button>
      ))}
      {allowNone && (
        <button type="button" onClick={() => onPick(null)} className={cn("h-8 rounded-md px-2 text-[11px] ring-1 transition", value === null ? "bg-white/[0.08] text-foreground ring-orange-400/70" : "text-muted-foreground ring-white/10 hover:ring-white/25")}>None</button>
      )}
      {value && !kit.colors.some((c) => c.role === value) && <span className="text-[11px] text-rose-300">{ROLE_NAME[value]} is not in this kit</span>}
    </div>
  );
}

const TYPE_ICON: Record<Node["type"], typeof LuType> = { frame: LuFrame, text: LuType, rect: LuSquare, ellipse: LuCircle, image: LuImage, logo: LuShapes, qr: LuQrCode };

// ---- layers ----------------------------------------------------------------------------------------------------

export function LayersPanel({ doc, kit, selection, reports, onSelect, onChange }: {
  doc: Doc; kit: Kit; selection: string[]; reports: Record<string, FrameReport>; onSelect: (ids: string[]) => void; onChange: (d: Doc, group?: string) => void;
}) {
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [renaming, setRenaming] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropAt, setDropAt] = useState<{ id: string; where: "before" | "after" | "into" } | null>(null);
  const bad = new Set(Object.values(reports).flatMap((r) => r.checks.flatMap((c) => (c.pass ? [] : c.nodes))));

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

  const row = (id: string, depth: number): ReactNode => {
    const n = doc.nodes[id];
    if (!n) return null;
    const Icon = n.type === "text" && n.source ? LuLink : TYPE_ICON[n.type];
    const isFrame = n.type === "frame";
    const open = !closed[id];
    const sel = selection.includes(id);
    return (
      <div key={id}>
        <div draggable={renaming !== id} onDragStart={(e) => { setDragId(id); e.dataTransfer.effectAllowed = "move"; }}
          onDragOver={(e) => { e.preventDefault(); const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); const t = (e.clientY - r.top) / r.height; setDropAt({ id, where: isFrame && t > 0.3 && t < 0.7 ? "into" : t < 0.5 ? "before" : "after" }); }}
          onDrop={drop} onDragEnd={() => { setDragId(null); setDropAt(null); }}
          onClick={(e) => onSelect(e.shiftKey ? (sel ? selection.filter((s) => s !== id) : [...selection, id]) : [id])}
          className={cn("group relative flex h-7 cursor-default items-center gap-1 rounded-md pr-1 text-xs", sel ? "bg-orange-400/15 text-orange-100" : "text-foreground/85 hover:bg-white/[0.05]", n.hidden && "opacity-50",
            dropAt?.id === id && dropAt.where === "into" && "ring-1 ring-orange-400")}
          style={{ paddingLeft: 6 + depth * 14 }}>
          {dropAt?.id === id && dropAt.where !== "into" && <span className={cn("pointer-events-none absolute inset-x-1 h-0.5 bg-orange-400", dropAt.where === "before" ? "top-0" : "bottom-0")} />}
          {isFrame ? (
            <button type="button" aria-label={open ? "Collapse" : "Expand"} onClick={(e) => { e.stopPropagation(); setClosed((c) => ({ ...c, [id]: open })); }} className="grid size-4 place-items-center text-muted-foreground">
              {open ? <LuChevronDown className="size-3" /> : <LuChevronRight className="size-3" />}
            </button>
          ) : <span className="size-4" />}
          <Icon aria-hidden="true" className={cn("size-3.5 shrink-0", bad.has(id) ? "text-rose-400" : "text-muted-foreground")} />
          {renaming === id ? (
            <input autoFocus defaultValue={n.name} className="h-5 min-w-0 flex-1 rounded bg-black/40 px-1 outline-none ring-1 ring-orange-400/60"
              onBlur={(e) => { onChange(updateNode(doc, kit, id, { name: e.target.value.slice(0, 80) || n.name })); setRenaming(null); }}
              onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setRenaming(null); e.stopPropagation(); }} />
          ) : (
            <span className="min-w-0 flex-1 truncate" onDoubleClick={() => setRenaming(id)}>{n.name}{n.type === "frame" && n.parent === null && reports[id] && <span className={cn("ml-1.5 font-mono text-[10px]", reports[id].pass ? "text-emerald-400" : "text-rose-400")}>{reports[id].passed}/6</span>}</span>
          )}
          <button type="button" aria-label={n.locked ? "Unlock" : "Lock"} onClick={(e) => { e.stopPropagation(); onChange(updateNode(doc, kit, id, { locked: !n.locked })); }}
            className={cn("grid size-5 place-items-center rounded text-muted-foreground hover:text-foreground", !n.locked && "opacity-0 group-hover:opacity-100")}>
            {n.locked ? <LuLock className="size-3" /> : <LuLockOpen className="size-3" />}
          </button>
          <button type="button" aria-label={n.hidden ? "Show" : "Hide"} onClick={(e) => { e.stopPropagation(); onChange(updateNode(doc, kit, id, { hidden: !n.hidden })); }}
            className={cn("grid size-5 place-items-center rounded text-muted-foreground hover:text-foreground", !n.hidden && "opacity-0 group-hover:opacity-100")}>
            {n.hidden ? <LuEyeOff className="size-3" /> : <LuEye className="size-3" />}
          </button>
        </div>
        {isFrame && open && [...n.children].reverse().map((c) => row(c, depth + 1))}
      </div>
    );
  };

  return (
    <div className="space-y-px p-2" onDragOver={(e) => e.preventDefault()}>
      {doc.roots.length ? [...doc.roots].reverse().map((id) => row(id, 0)) : <p className="px-2 py-6 text-center text-xs text-muted-foreground">No layers yet. Press F and drag to draw a frame, or start from a format.</p>}
    </div>
  );
}

// ---- checks ----------------------------------------------------------------------------------------------------

export function ChecksCard({ report, frameName, onFix, onShow }: { report: FrameReport | null; frameName: string | null; onFix: () => void; onShow: (ids: string[]) => void }) {
  if (!report) {
    return (
      <Section title="Brand checks">
        <p className="text-xs text-muted-foreground">Select a frame (or a layer in one) to see its six checks. Every frame is checked live against the kit.</p>
      </Section>
    );
  }
  return (
    <Section title="Brand checks" aside={<span className={cn("rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold", report.pass ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/15 text-rose-300")}>{report.passed}/6</span>}>
      <p className="-mt-1 truncate text-[11px] text-muted-foreground">{frameName}</p>
      <ul className="space-y-1">
        {report.checks.map((c) => (
          <li key={c.name}>
            <button type="button" disabled={c.pass} onClick={() => onShow(c.nodes)} className={cn("flex w-full items-start gap-2 rounded-md px-1.5 py-1 text-left", !c.pass && "hover:bg-rose-500/10")}>
              {c.pass ? <LuCircleCheck aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-emerald-400" /> : <LuCircleX aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-rose-400" />}
              <span className="min-w-0">
                <span className="block text-xs text-foreground/90">{c.name}</span>
                <span className={cn("block text-[11px] leading-snug", c.pass ? "text-muted-foreground" : "text-rose-200/90")}>{c.detail}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {!report.pass && (
        <button type="button" onClick={onFix} className="flex h-8 w-full items-center justify-center gap-2 rounded-md bg-orange-500/90 text-xs font-semibold text-black transition hover:bg-orange-400">
          <LuWandSparkles aria-hidden="true" className="size-3.5" />Auto-fix
        </button>
      )}
    </Section>
  );
}

// ---- design (properties) ---------------------------------------------------------------------------------------

export function DesignPanel({ doc, kit, selection, onChange }: { doc: Doc; kit: Kit; selection: string[]; onChange: (d: Doc, group?: string) => void }) {
  const nodes = selection.map((id) => doc.nodes[id]).filter(Boolean);
  if (!nodes.length) {
    return (
      <Section title="Design">
        <ul className="space-y-1.5 text-xs text-muted-foreground">
          <li><Kbd>F</Kbd> frame, <Kbd>T</Kbd> text, <Kbd>R</Kbd> rectangle, <Kbd>O</Kbd> ellipse</li>
          <li><Kbd>Space</Kbd> drag to pan, <Kbd>Ctrl</Kbd> scroll to zoom</li>
          <li><Kbd>Ctrl Z</Kbd> undo, <Kbd>Ctrl Shift Z</Kbd> redo, <Kbd>Ctrl D</Kbd> duplicate</li>
          <li><Kbd>Ctrl G</Kbd> group, <Kbd>Shift A</Kbd> auto layout</li>
          <li>Colors and type come from the kit only.</li>
        </ul>
      </Section>
    );
  }
  const n = nodes[0];
  const set = (patch: Patch, group?: string) => onChange(updateNodes(doc, kit, selection, patch), group);
  const one = (patch: Patch, group?: string) => onChange(updateNode(doc, kit, n.id, patch), group);
  const align = (a: Align) => onChange(alignNodes(doc, kit, selection, a));
  const placed = inAutoLayout(doc, n.id);
  const allType = (t: Node["type"]) => nodes.every((x) => x.type === t);

  return (
    <>
      <Section title={nodes.length > 1 ? `${nodes.length} layers` : n.name}>
        <div className="flex flex-wrap gap-0.5">
          <IconBtn label="Align left" onClick={() => align("left")}><LuAlignStartVertical className="size-4" /></IconBtn>
          <IconBtn label="Align centre" onClick={() => align("center")}><LuAlignCenterVertical className="size-4" /></IconBtn>
          <IconBtn label="Align right" onClick={() => align("right")}><LuAlignEndVertical className="size-4" /></IconBtn>
          <IconBtn label="Align top" onClick={() => align("top")}><LuAlignStartHorizontal className="size-4" /></IconBtn>
          <IconBtn label="Align middle" onClick={() => align("middle")}><LuAlignCenterHorizontal className="size-4" /></IconBtn>
          <IconBtn label="Align bottom" onClick={() => align("bottom")}><LuAlignEndHorizontal className="size-4" /></IconBtn>
          <IconBtn label="Distribute horizontally" disabled={nodes.length < 3} onClick={() => onChange(distributeNodes(doc, kit, selection, "x"))}><LuAlignHorizontalSpaceAround className="size-4" /></IconBtn>
          <IconBtn label="Distribute vertically" disabled={nodes.length < 3} onClick={() => onChange(distributeNodes(doc, kit, selection, "y"))}><LuAlignVerticalSpaceAround className="size-4" /></IconBtn>
        </div>
        {nodes.length === 1 && <p className="text-[11px] text-muted-foreground">One layer aligns to its frame&apos;s safe area; several align to each other.</p>}
        {nodes.length === 1 && (
          <div className="grid grid-cols-2 gap-1.5">
            <Num label="X" value={n.x} onCommit={(v) => !placed && one({ x: v })} />
            <Num label="Y" value={n.y} onCommit={(v) => !placed && one({ y: v })} />
            <Num label="W" value={n.w} min={1} onCommit={(v) => one(n.type === "logo" ? { w: v, h: v / kit.logo.aspect } : n.type === "qr" ? { w: v, h: v } : { w: v })} />
            <Num label="H" value={n.h} min={1} onCommit={(v) => n.type !== "text" && n.type !== "logo" && n.type !== "qr" && one({ h: v })} title={n.type === "text" ? "Height follows the text" : "H"} />
          </div>
        )}
        {placed && <p className="text-[11px] text-muted-foreground">Placed by its frame&apos;s auto layout.</p>}
      </Section>

      {nodes.length === 1 && n.type === "frame" && <FramePanel doc={doc} kit={kit} f={n} onChange={onChange} />}
      {allType("text") && <TextPanel kit={kit} t={n as TextNode} many={nodes.length > 1} set={set} />}
      {(allType("rect") || allType("ellipse")) && (
        <Section title="Fill">
          <Swatches kit={kit} value={(n as ShapeNode).fill} onPick={(p) => p && set({ fill: p })} />
          <Seg label="Fill type" value={fadeKey((n as ShapeNode).fade)} onChange={(v) => set({ fade: FADES[v] } as Patch)}
            options={[["solid", "Solid"], ["x", "Fade →"], ["y", "Fade ↓"], ["r", "Glow"]] as const} />
          <div className="grid grid-cols-2 gap-1.5">
            <Num label="Opacity" value={Math.round(n.opacity * 100)} onCommit={(v) => set({ opacity: v / 100 })} />
            {n.type === "rect" && <Num label="Radius" value={(n as ShapeNode).radius} min={0} onCommit={(v) => set({ radius: v })} />}
          </div>
        </Section>
      )}
      {nodes.length === 1 && n.type === "image" && (
        <Section title="Image">
          <div className="grid grid-cols-2 gap-1.5">
            <Num label="Opacity" value={Math.round(n.opacity * 100)} onCommit={(v) => one({ opacity: v / 100 })} />
            <Num label="Radius" value={n.radius} min={0} onCommit={(v) => one({ radius: v })} />
          </div>
          <p className="text-[11px] text-muted-foreground">Fills its box (cover). Stays in this browser and in your .lumeo file.</p>
        </Section>
      )}
      {nodes.length === 1 && n.type === "logo" && (
        <Section title="Logo">
          <p className="flex items-start gap-2 text-xs text-muted-foreground"><LuLock className="mt-0.5 size-3.5 shrink-0" />The kit&apos;s own file at its own ratio ({kit.logo.aspect.toFixed(2)}). It cannot be redrawn, recolored or stretched.</p>
        </Section>
      )}
      {nodes.every((x) => x.type !== "logo" && x.type !== "qr" && x.parent !== null) && <EffectsPanel kit={kit} nodes={nodes} set={set} />}
      {nodes.length === 1 && n.type === "qr" && (
        <Section title="Proof QR">
          <p className="text-xs text-muted-foreground">Opens <span className="font-mono text-foreground/80">{n.data.replace("https://", "").slice(0, 34)}…</span>, drawn in the kit&apos;s text and ground pair. Keep text off it.</p>
        </Section>
      )}
    </>
  );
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
          <span className="text-[11px] text-muted-foreground">Format</span>
          <select value={f.format ?? ""} onChange={(e) => onChange(setFrameFormat(doc, kit, f.id, (e.target.value || null) as FormatId | null))}
            className="h-8 w-full rounded-md bg-white/[0.05] px-2 text-xs ring-1 ring-white/10 outline-none focus:ring-orange-400/50">
            <option value="">Free size ({Math.round(f.w)} × {Math.round(f.h)})</option>
            {FORMATS.map((fm) => <option key={fm.id} value={fm.id}>{fm.name} · {fm.width} × {fm.height}</option>)}
          </select>
        </label>
        <div className="space-y-1">
          <span className="text-[11px] text-muted-foreground">Fill</span>
          <Swatches kit={kit} value={f.fill} allowNone onPick={(p) => one({ fill: p } as Patch)} />
        </div>
        <label className="block space-y-1">
          <span className="text-[11px] text-muted-foreground">Scene (in the kit&apos;s colors)</span>
          <div className="flex gap-1.5">
            <select value={f.scene ?? ""} onChange={(e) => one({ scene: (e.target.value || null) as BgStyle | null } as Patch)}
              className="h-8 min-w-0 flex-1 rounded-md bg-white/[0.05] px-2 text-xs ring-1 ring-white/10 outline-none">
              <option value="">None</option>
              {BG_STYLES.map((s) => <option key={s} value={s}>{BG_LABEL[s]}</option>)}
            </select>
            <button type="button" disabled={!f.scene} onClick={() => one({ seed: 1 + Math.floor(Math.random() * 99999) } as Patch)} className="h-8 rounded-md px-2.5 text-xs text-muted-foreground ring-1 ring-white/10 hover:text-foreground disabled:opacity-40">Shuffle</button>
          </div>
        </label>
        {f.parent && <Num label="Radius" value={f.radius} min={0} onCommit={(v) => one({ radius: v } as Patch)} />}
      </Section>
      <Section title="Auto layout" aside={
        <button type="button" onClick={() => onChange(setAutoLayout(doc, kit, f.id, L ? null : DEFAULT_AUTO))} className="text-[11px] text-orange-300 hover:text-orange-200">{L ? "Remove" : "Add"}</button>
      }>
        {L ? (
          <>
            <Seg label="Direction" value={L.dir} onChange={(dir) => onChange(setAutoLayout(doc, kit, f.id, { ...L, dir }))} options={[["column", "Column"], ["row", "Row"]] as const} />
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
        ) : <p className="text-[11px] text-muted-foreground">Stacks this frame&apos;s layers in a row or column with even gaps.</p>}
      </Section>
    </>
  );
}

/**
 * Effects (update 37): turn, soft shadow, outline and the kit's color sweep, the pieces of the ad look. A top-level frame,
 * the logo and the proof QR have none: the post itself never turns and the kit file is never redrawn.
 */
function EffectsPanel({ kit, nodes, set }: { kit: Kit; nodes: Node[]; set: (p: Patch, group?: string) => void }) {
  const n = nodes[0];
  const stroke = "stroke" in n ? n.stroke ?? null : null;
  const canStroke = nodes.every((x) => x.type === "rect" || x.type === "ellipse" || x.type === "image" || x.type === "frame");
  const canSweep = nodes.every((x) => x.type === "text" || x.type === "rect" || x.type === "ellipse");
  const sweep = "sweep" in n && !!n.sweep;
  return (
    <Section title="Effects">
      <div className="grid grid-cols-2 gap-1.5">
        <Num label="Turn °" value={n.rotate ?? 0} step={0.5} onCommit={(v) => set({ rotate: Math.max(-180, Math.min(180, v)) || undefined } as Patch)} title="Rotation in degrees about the layer's centre" />
        {n.type !== "text" && <Num label="Shadow" value={Math.round((n.shadow ?? 0) * 100)} min={0} onCommit={(v) => set({ shadow: Math.max(0, Math.min(100, v)) / 100 || undefined } as Patch)} title="Soft drop shadow, 0 to 100, in the kit's darkest color" />}
      </div>
      {canStroke && (
        <div className="space-y-1">
          <span className="text-[11px] text-muted-foreground">Outline</span>
          <Swatches kit={kit} allowNone value={stroke?.paint ?? null} onPick={(p) => set({ stroke: p ? { paint: p, width: stroke?.width ?? 2, opacity: stroke?.opacity ?? 0.5 } : null } as Patch)} />
          {stroke && (
            <div className="grid grid-cols-2 gap-1.5">
              <Num label="Width" value={stroke.width} min={0} step={0.5} onCommit={(width) => set({ stroke: width > 0 ? { ...stroke, width: Math.min(40, width) } : null } as Patch)} />
              <Num label="Opacity" value={Math.round(stroke.opacity * 100)} min={0} onCommit={(v) => set({ stroke: { ...stroke, opacity: Math.max(0, Math.min(100, v)) / 100 } } as Patch)} />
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
    <Section title="Text">
      {!many && (t.source ? (
        <p className="flex items-start gap-2 rounded-md bg-emerald-500/10 px-2 py-1.5 text-[11px] text-emerald-200"><LuLock className="mt-0.5 size-3 shrink-0" />
          {t.source.kind === "figure" ? `Read from Robinhood Chain: must read ${t.source.mustRead}. The words cannot be retyped.` : "The proof line points to the transaction's proof page."}
        </p>
      ) : (
        <textarea value={draft} rows={3} dir="auto" onChange={(e) => { setDraft(e.target.value); set({ text: e.target.value } as Patch, `text-${t.id}`); }}
          className="w-full resize-y rounded-md bg-white/[0.05] px-2 py-1.5 text-xs ring-1 ring-white/10 outline-none focus:ring-orange-400/50" />
      ))}
      <Seg label="Typeface" value={t.font} onChange={(font) => set({ font, letterSpacing: font === "display" ? -0.02 : font === "mono" ? 0.04 : 0, lineHeight: font === "display" ? 1.05 : 1.3 } as Patch)}
        options={[["display", "Display"], ["body", "Body"], ["mono", "Mono"]] as const} />
      <p className="text-[11px] text-muted-foreground">{FONT_NAME[fontOf(kit, t.font)]}{t.font === "mono" ? ", for tags, labels and URLs" : ""}</p>
      <div className="grid grid-cols-2 gap-1.5">
        <Num label="Size" value={t.size} min={4} onCommit={(size) => set({ size } as Patch)} />
        <label className="flex h-8 items-center gap-1.5 rounded-md bg-white/[0.05] px-2">
          <span className="text-[11px] text-muted-foreground">Weight</span>
          <select value={t.weight} onChange={(e) => set({ weight: Number(e.target.value) } as Patch)} className="min-w-0 flex-1 bg-transparent font-mono text-xs outline-none">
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
        <span className="text-[11px] text-muted-foreground">Color</span>
        <Swatches kit={kit} value={t.color} onPick={(p) => p && set({ color: p } as Patch)} />
      </div>
    </Section>
  );
}

function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded bg-white/[0.08] px-1 py-0.5 font-mono text-[10px] text-foreground/80">{children}</kbd>;
}

