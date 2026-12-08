"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from "react";
import {
  LuAlignCenterHorizontal, LuAlignCenterVertical, LuAlignEndHorizontal, LuAlignEndVertical, LuAlignStartHorizontal, LuAlignStartVertical,
  LuArrowLeft, LuCheck, LuCircle, LuCopy, LuDownload, LuEye, LuEyeOff, LuImage, LuLoaderCircle, LuLock, LuMousePointer2, LuRedo2,
  LuAlignCenter, LuAlignLeft, LuClipboardCopy, LuCommand, LuFrame, LuKeyboard, LuLink, LuMinus, LuPlus, LuScanSearch, LuSendHorizontal, LuSparkles, LuSquare, LuText, LuTrash2, LuType, LuUndo2, LuWandSparkles, LuX,
} from "react-icons/lu";
import { Button } from "@/components/ui/button";
import type { Suggestion } from "@/lib/ai-guard";
import {
  addShape, alignLayer, applyOps, autoFix, duplicateShape, editables, moveLayer, placeLayer, recheck, removeShape, resizeShape, retext, scaleLayer,
  setAnchor, setColor, setHidden, setShapeStyle, snap, textOf, textZone, type Editable, type EditableKind,
} from "@/lib/edit";
import type { Format } from "@/lib/formats";
import type { Kit } from "@/lib/kit";
import type { Layout, Rect } from "@/lib/layout";
import type { Parsed } from "@/lib/parse";
import { cn } from "@/lib/utils";
import LayoutSvg from "./LayoutSvg";
import type { Background } from "./render";

/**
 * The studio workspace, laid out like a design tool: a top bar with tools, zoom and the check status; layers on the
 * left; the canvas in the middle with smart guides and shape drawing; and on the right a Design panel (position, size,
 * alignment, text, type size, kit colors) and the AI assistant (review, one-click suggestions, requests). Everything
 * the person or the AI changes is re-checked against the brand rules before it can be downloaded.
 */

type Tool = "move" | "rect" | "circle";
type Drag =
  | { mode: "move" | "scale"; index: number; start: { x: number; y: number }; base: Layout; rect: Rect }
  | { mode: "draw"; shape: "rect" | "circle"; start: { x: number; y: number }; base: Layout };
type AssistAnswer = { reply: string; score: number | null; suggestions: Suggestion[] };

const LABEL: Record<EditableKind, string> = { logo: "Logo", headline: "Headline", support: "Supporting line", proof: "Proof line", shape: "Shape" };
const ICON: Record<EditableKind, typeof LuType> = { logo: LuImage, headline: LuType, support: LuText, proof: LuLink, shape: LuSquare };
const QUICK = ["More breathing room", "Make the headline bolder", "Shorter headline", "Center everything"];

function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="space-y-2.5 border-b border-white/[0.07] px-4 py-4">
      <div className="flex items-center justify-between"><p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{title}</p>{aside}</div>
      {children}
    </section>
  );
}

function NumField({ label, value, onCommit }: { label: string; value: number; onCommit: (v: number) => void }) {
  const [draft, setDraft] = useState(String(Math.round(value)));
  useEffect(() => setDraft(String(Math.round(value))), [value]);
  const commit = () => { const v = Number(draft); if (Number.isFinite(v)) onCommit(v); else setDraft(String(Math.round(value))); };
  return (
    <label className="flex h-8 items-center gap-2 rounded-md bg-white/[0.05] px-2 ring-1 ring-transparent focus-within:ring-orange-400/50 hover:ring-white/10">
      <span className="w-3 text-[11px] text-muted-foreground">{label}</span>
      <input value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} inputMode="numeric" className="w-full min-w-0 bg-transparent font-mono text-xs outline-none" />
    </label>
  );
}

function IconBtn({ label, onClick, active, disabled, children }: { label: string; onClick: () => void; active?: boolean; disabled?: boolean; children: ReactNode }) {
  return (
    <button type="button" title={label} aria-label={label} onClick={onClick} disabled={disabled}
      className={cn("grid size-8 place-items-center rounded-md transition disabled:opacity-30", active ? "bg-orange-400/20 text-orange-200" : "text-muted-foreground hover:bg-white/[0.07] hover:text-foreground")}>
      {children}
    </button>
  );
}

/** The layout a suggestion would produce, without committing it (used for previews and for Apply). */
function withSuggestion(l: Layout, s: Suggestion, kit: Kit): Layout {
  let out = l;
  if (s.ops.length) out = applyOps(out, s.ops);
  const head = editables(out).find((e) => e.kind === "headline");
  const sup = editables(out).find((e) => e.kind === "support");
  if (s.headline && head) out = retext(out, head.index, s.headline);
  if (s.support && sup) out = retext(setHidden(out, sup.index, false), sup.index, s.support);
  if (s.headlineColor && head) {
    const c = kit.colors.find((k) => k.role === s.headlineColor)?.value;
    if (c) out = setColor(out, head.index, c);
  }
  return out;
}

/** Six segments, one per brand check: green when it passes, red when it fails. */
function HealthRing({ checks, size = 30 }: { checks: { pass: boolean }[]; size?: number }) {
  const n = checks.length || 1, r = 12, c = 2 * Math.PI * r, gap = 2.2, seg = c / n - gap;
  const ok = checks.filter((x) => x.pass).length;
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <g transform="rotate(-90 16 16)">
        {checks.map((x, i) => (
          <circle key={i} cx="16" cy="16" r={r} fill="none" strokeWidth="3.2" strokeLinecap="round" stroke={x.pass ? "#3ddc97" : "#f87171"}
            strokeDasharray={`${seg} ${c - seg}`} strokeDashoffset={-i * (seg + gap)} style={{ transition: "stroke 300ms" }} />
        ))}
      </g>
      <text x="16" y="19.5" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="currentColor" fontFamily="var(--font-jetbrains)">{ok}</text>
    </svg>
  );
}

const SHORTCUTS: [string, string][] = [
  ["V", "Move tool"], ["R", "Draw a rectangle"], ["O", "Draw an ellipse"], ["G", "Show or hide guides"],
  ["Arrows", "Nudge the selection (Shift: bigger steps)"], ["Alt + drag", "Move without snapping"], ["Shift + drag", "Draw a square or circle"],
  ["Ctrl Z / Ctrl Shift Z", "Undo and redo"], ["Ctrl D", "Duplicate a shape"], ["Delete", "Delete a shape"],
  ["Ctrl + / Ctrl − / Ctrl 0", "Zoom in, zoom out, fit"], ["Ctrl Shift C", "Copy the image"], ["Ctrl K", "Commands and Ask AI"], ["?", "This list"], ["Esc", "Deselect"],
];

function Shortcuts({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-black/55 p-4 backdrop-blur-sm" onPointerDown={onClose}>
      <div role="dialog" aria-label="Keyboard shortcuts" className="w-[min(520px,100%)] rounded-2xl bg-[#171413] p-5 shadow-2xl ring-1 ring-white/10" onPointerDown={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <p className="flex items-center gap-2 text-sm font-semibold"><LuKeyboard className="size-4 text-orange-300" />Keyboard shortcuts</p>
          <button type="button" aria-label="Close" onClick={onClose} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-white/[0.07] hover:text-foreground"><LuX className="size-4" /></button>
        </div>
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {SHORTCUTS.map(([k, v]) => (
            <div key={k} className="flex items-baseline justify-between gap-3 text-xs">
              <dt className="text-muted-foreground">{v}</dt>
              <dd className="shrink-0 rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px]">{k}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

const ZOOMS = [0.25, 0.5, 0.75, 1, 1.5, 2];

type Command = { id: string; label: string; hint?: string; icon: typeof LuType; run: () => void; disabled?: boolean };

/** Ctrl/Cmd+K: every action by name; anything that matches no action can be sent to the AI assistant. */
function CommandPalette({ commands, ai, onAsk, onClose }: { commands: Command[]; ai: boolean; onAsk: (q: string) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const list = commands.filter((c) => !c.disabled && c.label.toLowerCase().includes(q.trim().toLowerCase()));
  const askRow = ai && q.trim().length >= 3;
  const total = list.length + (askRow ? 1 : 0);
  const pick = (k: number) => {
    if (k < list.length) { list[k].run(); onClose(); }
    else if (askRow) { onAsk(q.trim()); onClose(); }
  };
  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center bg-black/50 pt-[14vh] backdrop-blur-sm" onPointerDown={onClose}>
      <div className="w-[min(560px,92vw)] overflow-hidden rounded-2xl bg-[#171413]/95 shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9),0_0_0_1px_rgba(255,255,255,0.1)]" onPointerDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-white/[0.08] px-4">
          <LuCommand className="size-4 text-orange-300" />
          <input autoFocus value={q} placeholder={ai ? "Type a command, or ask the AI…" : "Type a command…"}
            onChange={(e) => { setQ(e.target.value); setI(0); }}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              if (e.key === "ArrowDown") { e.preventDefault(); setI((x) => Math.min(total - 1, x + 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setI((x) => Math.max(0, x - 1)); }
              if (e.key === "Enter") { e.preventDefault(); pick(i); }
            }}
            className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground" />
          <kbd className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">esc</kbd>
        </div>
        <ul className="max-h-[50vh] overflow-y-auto p-2">
          {list.map((c, k) => (
            <li key={c.id}>
              <button type="button" onMouseEnter={() => setI(k)} onClick={() => pick(k)}
                className={cn("flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm", i === k ? "bg-white/[0.08] text-foreground" : "text-foreground/80")}>
                <c.icon className={cn("size-4", i === k ? "text-orange-300" : "text-muted-foreground")} />
                <span className="flex-1">{c.label}</span>
                {c.hint && <kbd className="font-mono text-[10px] text-muted-foreground">{c.hint}</kbd>}
              </button>
            </li>
          ))}
          {askRow && (
            <li>
              <button type="button" onMouseEnter={() => setI(list.length)} onClick={() => pick(list.length)}
                className={cn("flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm", i === list.length ? "bg-orange-400/15 text-foreground" : "text-foreground/80")}>
                <LuSparkles className="size-4 text-orange-300" /><span className="flex-1">Ask AI: “{q.trim()}”</span><kbd className="font-mono text-[10px] text-muted-foreground">enter</kbd>
              </button>
            </li>
          )}
          {!total && <li className="px-3 py-6 text-center text-sm text-muted-foreground">No command matches.</li>}
        </ul>
      </div>
    </div>
  );
}

export default function Workspace({ planned, initial, kit, format, parsed, bg, source, ai, onClose, onChange, onDownload, onCopy }: {
  onCopy?: (l: Layout) => void;
  planned: Layout;
  initial?: Layout;
  kit: Kit;
  format: Format;
  parsed: Parsed | null;
  bg: Background;
  source: string;
  ai: boolean;
  onClose: () => void;
  onChange: (l: Layout) => void;
  onDownload: (l: Layout) => void;
}) {
  const [history, setHistory] = useState<Layout[]>(initial ? [planned, initial] : [planned]);
  const [at, setAt] = useState(initial ? 1 : 0);
  const [live, setLive] = useState<Layout | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [tool, setTool] = useState<Tool>("move");
  const [zoom, setZoom] = useState<number | null>(null);
  const [tab, setTab] = useState<"layers" | "design" | "ai">(ai ? "ai" : "design");
  const [showGuides, setShowGuides] = useState(false);
  const [help, setHelp] = useState(false);
  const zoomBy = (dir: 1 | -1) => setZoom((z) => { const i = z === null ? 1 : ZOOMS.indexOf(z); return ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, i + dir))]; });
  const [guides, setGuides] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });
  const [draft, setDraft] = useState<Rect | null>(null);
  const [ask, setAsk] = useState("");
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<AssistAnswer | null>(null);
  const [applied, setApplied] = useState<number[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [palette, setPalette] = useState(false);
  const [showChecks, setShowChecks] = useState(false);
  const drag = useRef<Drag | null>(null);
  const svg = useRef<SVGSVGElement>(null);

  const current = live ?? history[at];
  const checked = useMemo(() => recheck(kit, format, parsed, planned, current), [kit, format, parsed, planned, current]);
  const zone = useMemo(() => textZone(planned), [planned]);
  const items = editables(current);
  const sel = items.find((e) => e.index === selected) ?? null;
  const selLayer = sel ? current.layers[sel.index] : null;
  const failing = checked.checks.filter((c) => !c.pass);

  useEffect(() => onChange(checked), [checked, onChange]);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  const commit = useCallback((l: Layout) => {
    setHistory((h) => [...h.slice(0, at + 1), l]);
    setAt((i) => i + 1);
    setLive(null);
  }, [at]);
  const undo = () => { setLive(null); setAt((i) => Math.max(0, i - 1)); };
  const redo = () => { setLive(null); setAt((i) => Math.min(history.length - 1, i + 1)); };

  const toFormat = (e: { clientX: number; clientY: number }) => {
    const el = svg.current;
    if (!el) return { x: 0, y: 0 };
    const pt = el.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const m = el.getScreenCTM();
    return m ? pt.matrixTransform(m.inverse()) : { x: 0, y: 0 };
  };

  const beginLayer = (e: RPointerEvent, mode: "move" | "scale", it: Editable) => {
    if (tool !== "move") return;
    e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
    setSelected(it.index);
    drag.current = { mode, index: it.index, start: toFormat(e), base: current, rect: it.rect };
  };

  const beginCanvas = (e: RPointerEvent) => {
    if (tool === "move") { setSelected(null); return; }
    (e.target as Element).setPointerCapture(e.pointerId);
    drag.current = { mode: "draw", shape: tool, start: toFormat(e), base: current };
  };

  const move = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = toFormat(e);
    if (d.mode === "draw") {
      const x = Math.min(p.x, d.start.x), y = Math.min(p.y, d.start.y);
      let w = Math.abs(p.x - d.start.x), h = Math.abs(p.y - d.start.y);
      if (e.shiftKey) w = h = Math.max(w, h);
      setDraft({ x, y, w, h });
      return;
    }
    const dx = p.x - d.start.x, dy = p.y - d.start.y;
    if (d.mode === "move") {
      const r = { ...d.rect, x: d.rect.x + dx, y: d.rect.y + dy };
      const others = editables(d.base).filter((o) => o.index !== d.index && !o.hidden).map((o) => o.rect);
      const s = e.altKey ? { dx: 0, dy: 0, guideX: null, guideY: null } : snap(d.base, r, d.base.width * 0.01, others);
      setGuides({ x: s.guideX, y: s.guideY });
      setLive(moveLayer(d.base, d.index, dx + s.dx, dy + s.dy));
    } else {
      const it = editables(d.base).find((o) => o.index === d.index);
      if (it?.kind === "shape") setLive(resizeShape(d.base, d.index, d.rect.w + dx, d.rect.h + dy));
      else setLive(scaleLayer(d.base, d.index, Math.min(3, Math.max(0.3, (d.rect.w + dx) / d.rect.w))));
    }
  };

  const end = () => {
    const d = drag.current;
    drag.current = null;
    setGuides({ x: null, y: null });
    if (d?.mode === "draw") {
      const r = draft;
      setDraft(null);
      setTool("move");
      if (r && r.w > current.width * 0.01 && r.h > current.height * 0.01) {
        const color = kit.colors.find((c) => c.role === "accent")?.value ?? kit.colors[0].value;
        const out = addShape(current, d.shape, r, color);
        commit(out.layout);
        setSelected(out.index);
      }
      return;
    }
    if (live) commit(live);
  };

  const addCentered = (shape: "rect" | "circle") => {
    const s = Math.min(current.width, current.height) * 0.22;
    const color = kit.colors.find((c) => c.role === "accent")?.value ?? kit.colors[0].value;
    const out = addShape(current, shape, { x: current.width - current.safe.x - s * 1.6, y: current.height / 2 - s / 2, w: s, h: s }, color);
    commit(out.layout);
    setSelected(out.index);
  };

  const fix = () => {
    const out = autoFix(kit, format, parsed, planned, current);
    const after = recheck(kit, format, parsed, planned, out);
    commit(out);
    setNote(after.pass ? "Fixed: every check passes." : `Fixed what layout can fix. Still failing: ${after.checks.filter((c) => !c.pass).map((c) => c.name).join(", ")}.`);
  };

  /** A suggestion as it lands: applied, then auto-fixed, so it keeps its intent and stays on brand when layout can. */
  const landed = (s: Suggestion) => autoFix(kit, format, parsed, planned, withSuggestion(current, s, kit));

  function applySuggestion(s: Suggestion, i: number) {
    commit(landed(s));
    setApplied((a) => [...a, i]);
  }

  async function runAssist(intent: "review" | "ask", instruction?: string) {
    setBusy(true);
    setNote(null);
    setAnswer(null);
    setApplied([]);
    try {
      const textItem = (k: EditableKind) => { const it = items.find((e) => e.kind === k && !e.hidden); const x = it && current.layers[it.index]; return x?.type === "text" ? textOf(x.block) : null; };
      const body = {
        intent, instruction, source,
        layout: { format: format.id, width: current.width, height: current.height, safe: current.safe, textZone: zone, items: items.filter((e) => !e.hidden).map((e) => ({ kind: e.kind, rect: e.rect })) },
        checks: checked.checks.map(({ name, pass, detail }) => ({ name, pass, detail })),
        copy: { headline: textItem("headline") ?? "", support: textItem("support") },
        roles: kit.colors.map((c) => c.role),
      };
      const res = await fetch("/api/ai/assist", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const j = (await res.json()) as AssistAnswer & { error?: string };
      if (!res.ok) throw new Error(j.error ?? "The assistant could not answer.");
      setAnswer(j);
      if (intent === "ask" && j.suggestions[0]) applySuggestion(j.suggestions[0], 0);
      setAsk("");
    } catch (err) {
      setNote((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === "INPUT" || t.tagName === "TEXTAREA") return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette((v) => !v); return; }
      if (mod && (e.key === "=" || e.key === "+")) { e.preventDefault(); zoomBy(1); return; }
      if (mod && e.key === "-") { e.preventDefault(); zoomBy(-1); return; }
      if (mod && e.key === "0") { e.preventDefault(); setZoom(null); return; }
      if (mod && e.shiftKey && e.key.toLowerCase() === "c" && onCopy && checked.pass) { e.preventDefault(); onCopy(checked); return; }
      if (e.key === "?") { setHelp((v) => !v); return; }
      if (!mod && (e.key === "g" || e.key === "G")) setShowGuides((v) => !v);
      if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (mod && e.key.toLowerCase() === "d" && sel?.kind === "shape") { e.preventDefault(); const o = duplicateShape(current, sel.index); commit(o.layout); setSelected(o.index); return; }
      if (e.key === "v" || e.key === "V") setTool("move");
      if (e.key === "r" || e.key === "R") setTool("rect");
      if (e.key === "o" || e.key === "O") setTool("circle");
      if (e.key === "Escape") { setSelected(null); setTool("move"); }
      if ((e.key === "Delete" || e.key === "Backspace") && sel?.kind === "shape") { commit(removeShape(current, sel.index)); setSelected(null); }
      if (sel === null) return;
      const step = (e.shiftKey ? 10 : 1) * (current.width / 1000);
      const dirs: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      const d = dirs[e.key];
      if (d) { e.preventDefault(); commit(moveLayer(current, sel.index, d[0], d[1])); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const commands: Command[] = [
    { id: "review", label: "Review my design", icon: LuScanSearch, run: () => { setTab("ai"); void runAssist("review"); }, disabled: !ai },
    { id: "fix", label: "Auto-fix failing checks", icon: LuWandSparkles, run: fix, disabled: checked.pass },
    { id: "rect", label: "Add a rectangle", hint: "R", icon: LuSquare, run: () => addCentered("rect") },
    { id: "circle", label: "Add an ellipse", hint: "O", icon: LuCircle, run: () => addCentered("circle") },
    ...(["left", "center", "right", "top", "middle", "bottom"] as const).map((a) => ({ id: "align-" + a, label: `Align selection ${a}`, icon: LuAlignCenterVertical, run: () => sel && commit(alignLayer(current, sel.index, a)), disabled: !sel })),
    { id: "bigger", label: "Make selection bigger", icon: LuPlus, run: () => sel && commit(sel.kind === "shape" ? resizeShape(current, sel.index, sel.rect.w * 1.1, sel.rect.h * 1.1) : scaleLayer(current, sel.index, 1.1)), disabled: !sel },
    { id: "smaller", label: "Make selection smaller", icon: LuMinus, run: () => sel && commit(sel.kind === "shape" ? resizeShape(current, sel.index, sel.rect.w * 0.9, sel.rect.h * 0.9) : scaleLayer(current, sel.index, 0.9)), disabled: !sel },
    { id: "undo", label: "Undo", hint: "Ctrl Z", icon: LuUndo2, run: undo, disabled: at === 0 },
    { id: "redo", label: "Redo", hint: "Ctrl Shift Z", icon: LuRedo2, run: redo, disabled: at >= history.length - 1 },
    { id: "fit", label: "Zoom to fit", hint: "Ctrl 0", icon: LuMousePointer2, run: () => setZoom(null) },
    { id: "guides", label: showGuides ? "Hide guides" : "Show guides", hint: "G", icon: LuFrame, run: () => setShowGuides((v) => !v) },
    { id: "copy", label: "Copy image to the clipboard", hint: "Ctrl Shift C", icon: LuClipboardCopy, run: () => onCopy?.(checked), disabled: !onCopy || !checked.pass },
    { id: "keys", label: "Keyboard shortcuts", hint: "?", icon: LuKeyboard, run: () => setHelp(true) },
    { id: "download", label: "Download PNG", icon: LuDownload, run: () => onDownload(checked), disabled: !checked.pass },
    { id: "close", label: "Back to layouts", icon: LuArrowLeft, run: onClose },
  ];

  const handle = current.width * 0.012;
  const stroke = current.width * 0.0018;
  const aspect = current.width / current.height;
  const textBlock = selLayer?.type === "text" ? selLayer.block : null;

  const layersPanel = (
    <>
          <Section title="Layers">
            <div className="-mx-2 space-y-0.5">
              {[...items].reverse().map((it) => {
                const Icon = ICON[it.kind];
                const canHide = it.kind === "support" || it.kind === "proof" || it.kind === "shape";
                return (
                  <div key={it.index} className={cn("group flex items-center gap-2 rounded-md px-2 py-1.5 text-xs", selected === it.index ? "bg-orange-400/15 text-foreground" : "text-muted-foreground hover:bg-white/[0.05] hover:text-foreground", it.hidden && "opacity-50")}>
                    <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => setSelected(it.index)}>
                      <Icon className="size-3.5 shrink-0" /><span className="truncate">{LABEL[it.kind]}</span>
                    </button>
                    {canHide ? (
                      <button type="button" aria-label={it.hidden ? "Show layer" : "Hide layer"} onClick={() => commit(setHidden(current, it.index, !it.hidden))} className="opacity-0 transition group-hover:opacity-100 focus:opacity-100">
                        {it.hidden ? <LuEyeOff className="size-3.5" /> : <LuEye className="size-3.5" />}
                      </button>
                    ) : it.kind === "logo" ? <LuLock className="size-3 opacity-50" aria-label="Logo file locked" /> : null}
                  </div>
                );
              })}
              <div className="flex items-center gap-2 px-2 py-1.5 text-xs text-muted-foreground"><LuLock className="size-3.5" />Background <span className="ml-auto font-mono text-[10px]">locked</span></div>
            </div>
          </Section>
          <Section title="Insert">
            <div className="grid grid-cols-2 gap-1.5">
              <Button variant="secondary" size="sm" className="h-8 justify-start rounded-md bg-white/[0.05] text-xs" onClick={() => addCentered("rect")}><LuSquare className="size-3.5" />Rectangle</Button>
              <Button variant="secondary" size="sm" className="h-8 justify-start rounded-md bg-white/[0.05] text-xs" onClick={() => addCentered("circle")}><LuCircle className="size-3.5" />Ellipse</Button>
            </div>
          </Section>
          <Section title="Kit colors">
            <div className="flex flex-wrap gap-2">
              {kit.colors.map((c) => (
                <button key={c.role} type="button" title={`${c.role} ${c.value}`} disabled={!sel || sel.kind === "logo"} onClick={() => sel && commit(setColor(current, sel.index, c.value))}
                  className="size-7 rounded-full ring-1 ring-white/20 transition enabled:hover:scale-110 disabled:opacity-40" style={{ background: c.value }} />
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground">Select text or a shape, then pick a kit color. Nothing outside the kit is possible.</p>
          </Section>
    </>
  );

  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-[#0b0a0a] text-foreground" role="dialog" aria-modal="true" aria-label="Lumeo editor">
      {/* top bar */}
      <header className="flex h-14 shrink-0 items-center gap-1.5 border-b border-white/[0.08] bg-[#121010] px-2 sm:gap-2 sm:px-3">
        <Button variant="ghost" size="sm" className="h-8 rounded-md px-2 text-xs" onClick={onClose} aria-label="Back to layouts"><LuArrowLeft className="size-4" /><span className="hidden sm:inline">Layouts</span></Button>
        <span className="hidden truncate font-mono text-[11px] text-muted-foreground md:inline">{format.name} · {planned.variant} · {format.width}×{format.height}</span>
        <div className="mx-auto flex items-center gap-0.5 rounded-lg bg-black/40 p-0.5 ring-1 ring-white/10">
          <IconBtn label="Move (V)" onClick={() => setTool("move")} active={tool === "move"}><LuMousePointer2 className="size-4" /></IconBtn>
          <IconBtn label="Rectangle (R)" onClick={() => setTool("rect")} active={tool === "rect"}><LuSquare className="size-4" /></IconBtn>
          <IconBtn label="Ellipse (O)" onClick={() => setTool("circle")} active={tool === "circle"}><LuCircle className="size-4" /></IconBtn>
          <span className="mx-1 h-5 w-px bg-white/10" />
          <IconBtn label="Undo (Ctrl+Z)" onClick={undo} disabled={at === 0}><LuUndo2 className="size-4" /></IconBtn>
          <IconBtn label="Redo (Ctrl+Shift+Z)" onClick={redo} disabled={at >= history.length - 1}><LuRedo2 className="size-4" /></IconBtn>
          <IconBtn label="Guides (G)" onClick={() => setShowGuides((v) => !v)} active={showGuides}><LuFrame className="size-4" /></IconBtn>
          <span className="mx-1 hidden h-5 w-px bg-white/10 sm:block" />
          <select aria-label="Zoom" value={zoom === null ? "fit" : String(zoom)} onChange={(e) => setZoom(e.target.value === "fit" ? null : Number(e.target.value))}
            className="hidden h-8 rounded-md bg-transparent px-1 font-mono text-[11px] text-muted-foreground outline-none hover:text-foreground sm:block [&>option]:bg-[#1a1716]">
            <option value="fit">Fit</option>
            <option value="0.25">25%</option>
            <option value="0.5">50%</option>
            <option value="0.75">75%</option>
            <option value="1">100%</option>
            <option value="1.5">150%</option>
            <option value="2">200%</option>
          </select>
        </div>
        <div className="relative flex items-center gap-1 sm:gap-2">
          <button type="button" onClick={() => setHelp(true)} aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)" className="hidden size-8 place-items-center rounded-md text-muted-foreground transition hover:bg-white/[0.07] hover:text-foreground lg:grid"><LuKeyboard className="size-4" /></button>
          <button type="button" onClick={() => setPalette(true)} className="hidden h-8 items-center gap-2 rounded-md bg-white/[0.04] px-2.5 text-[11px] text-muted-foreground ring-1 ring-white/10 transition hover:text-foreground lg:flex">
            <LuCommand className="size-3.5" />Commands<kbd className="font-mono text-[10px]">Ctrl K</kbd>
          </button>
          <button type="button" onClick={() => setShowChecks((v) => !v)} aria-label="Brand checks" title="Brand checks"
            className={cn("flex h-8 items-center gap-1.5 rounded-md px-1 text-[11px] transition hover:bg-white/[0.06] sm:pr-2.5", checked.pass ? "text-emerald-300" : "text-red-300")}>
            <HealthRing checks={checked.checks} /><span className="hidden sm:inline">{checked.pass ? "On brand" : `${failing.length} to fix`}</span>
          </button>
          <span className="sr-only">{checked.checks.filter((c) => c.pass).length}/{checked.checks.length} checks</span>
          {showChecks && (
            <div className="absolute top-11 right-0 z-20 w-[min(20rem,calc(100vw-1rem))] space-y-2 rounded-xl bg-[#1a1716] p-3 shadow-2xl ring-1 ring-white/10 sm:right-28">
              {checked.checks.map((c) => (
                <div key={c.name} className="flex gap-2 text-xs">
                  {c.pass ? <LuCheck className="mt-0.5 size-3.5 shrink-0 text-emerald-400" /> : <LuX className="mt-0.5 size-3.5 shrink-0 text-red-400" />}
                  <span><span className="font-medium">{c.name}</span> <span className="text-muted-foreground">{c.detail}</span></span>
                </div>
              ))}
            </div>
          )}
          {!checked.pass && <Button size="sm" variant="secondary" className="h-8 rounded-md bg-white/[0.06] px-2 text-xs" onClick={fix} aria-label="Auto-fix failing checks"><LuWandSparkles className="size-3.5" /><span className="hidden sm:inline">Auto-fix</span></Button>}
          {onCopy && <Button size="icon" variant="secondary" className="hidden size-8 rounded-md bg-white/[0.06] md:inline-flex" disabled={!checked.pass} onClick={() => onCopy(checked)} aria-label="Copy image to the clipboard" title="Copy image (Ctrl Shift C)"><LuClipboardCopy className="size-3.5" /></Button>}
          <Button size="sm" className="h-8 rounded-md px-2.5 text-xs" disabled={!checked.pass} onClick={() => onDownload(checked)} aria-label="Download"><LuDownload className="size-3.5" /><span className="hidden sm:inline">Download</span></Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[220px_minmax(0,1fr)_300px]">
        {/* layers */}
        <aside className="hidden min-h-0 overflow-y-auto border-r border-white/[0.08] bg-[#121010] lg:block">{layersPanel}</aside>

        {/* canvas */}
        <main tabIndex={0} aria-label="Canvas" className="relative min-h-0 flex-1 overflow-auto bg-dots outline-none [--canvas-h:calc(54vh+100px)] lg:[--canvas-h:100vh]">
          <div className="flex min-h-full items-center justify-center p-4 pt-12 lg:p-10">
            <div className="relative shadow-[0_30px_80px_-30px_rgba(0,0,0,0.8),0_0_0_1px_rgba(255,255,255,0.06)]" style={zoom === null ? { width: "100%", maxWidth: `calc((var(--canvas-h, 100vh) - 180px) * ${aspect})` } : { width: current.width * zoom, flexShrink: 0 }}>
              <div aria-hidden="true" className="pointer-events-none absolute -inset-16 -z-10 rounded-[40px] bg-[radial-gradient(60%_60%_at_50%_40%,rgba(255,107,53,0.16),transparent_70%),radial-gradient(50%_50%_at_80%_90%,rgba(123,63,228,0.14),transparent_70%)]" />
              <div className="absolute -top-7 left-0 flex items-center gap-2 font-mono text-[11px] text-muted-foreground">
                <span className="size-2 rounded-full bg-[linear-gradient(135deg,#ffb627,#ff6b35,#e0348c)]" />{format.name}<span className="text-white/30">{current.width} × {current.height}</span>
              </div>
              <LayoutSvg layout={current} logoSrc={kit.logo.src} bg={bg} showGuides={showGuides || !!drag.current} label={`${format.name}, editing`} />
              <svg ref={svg} viewBox={`0 0 ${current.width} ${current.height}`} className={cn("absolute inset-0 h-full w-full touch-none", tool !== "move" && "cursor-crosshair")}
                onPointerDown={beginCanvas} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
                {guides.x !== null && <line x1={guides.x} y1={0} x2={guides.x} y2={current.height} stroke="#ff6b35" strokeWidth={stroke} />}
                {guides.y !== null && <line x1={0} y1={guides.y} x2={current.width} y2={guides.y} stroke="#ff6b35" strokeWidth={stroke} />}
                {draft && (draft.w > 0) && (tool === "circle"
                  ? <ellipse cx={draft.x + draft.w / 2} cy={draft.y + draft.h / 2} rx={draft.w / 2} ry={draft.h / 2} fill="rgba(255,107,53,.25)" stroke="#ff6b35" strokeWidth={stroke} />
                  : <rect x={draft.x} y={draft.y} width={draft.w} height={draft.h} fill="rgba(255,107,53,.25)" stroke="#ff6b35" strokeWidth={stroke} />)}
                {items.filter((it) => !it.hidden).map((it) => {
                  const on = selected === it.index;
                  const r = it.rect;
                  return (
                    <g key={it.index}>
                      <rect x={r.x} y={r.y} width={r.w} height={r.h} fill="transparent" stroke={on ? "#ff6b35" : "transparent"} strokeWidth={stroke}
                        className={cn(tool === "move" && "cursor-move hover:stroke-[#ffb627]")} onPointerDown={(e) => beginLayer(e, "move", it)} />
                      {on && (
                        <>
                          {[[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h]].map(([cx, cy], k) => <rect key={k} x={cx - handle / 2} y={cy - handle / 2} width={handle} height={handle} fill="#fff" stroke="#ff6b35" strokeWidth={stroke} pointerEvents="none" />)}
                          <rect x={r.x + r.w - handle / 2} y={r.y + r.h - handle / 2} width={handle} height={handle} fill="#fff" stroke="#ff6b35" strokeWidth={stroke} className="cursor-nwse-resize" onPointerDown={(e) => beginLayer(e, "scale", it)} />
                          <g transform={`translate(${r.x + r.w / 2}, ${r.y + r.h + handle * 1.6})`} pointerEvents="none">
                            <rect x={-current.width * 0.045} y={-current.width * 0.011} width={current.width * 0.09} height={current.width * 0.022} rx={current.width * 0.005} fill="#ff6b35" />
                            <text textAnchor="middle" y={current.width * 0.0055} fontSize={current.width * 0.012} fill="#fff" fontFamily="var(--font-jetbrains)">{Math.round(r.w)} × {Math.round(r.h)}</text>
                          </g>
                        </>
                      )}
                    </g>
                  );
                })}
              </svg>
              {sel && !drag.current && tool === "move" && (() => {
                const left = ((sel.rect.x + sel.rect.w / 2) / current.width) * 100;
                const top = (sel.rect.y / current.height) * 100;
                const colors = sel.kind !== "logo";
                return (
                  <div className="absolute z-10 flex -translate-x-1/2 -translate-y-[calc(100%+10px)] items-center gap-0.5 rounded-xl bg-[#1d1a19]/95 p-1 shadow-[0_12px_40px_-10px_rgba(0,0,0,0.8)] ring-1 ring-white/10 backdrop-blur"
                    style={{ left: `clamp(160px, ${left}%, calc(100% - 160px))`, top: `max(36px, ${top}%)` }} onPointerDown={(e) => e.stopPropagation()}>
                    <IconBtn label="Smaller" onClick={() => commit(sel.kind === "shape" ? resizeShape(current, sel.index, sel.rect.w * 0.9, sel.rect.h * 0.9) : scaleLayer(current, sel.index, 0.9))}><LuMinus className="size-3.5" /></IconBtn>
                    <IconBtn label="Bigger" onClick={() => commit(sel.kind === "shape" ? resizeShape(current, sel.index, sel.rect.w * 1.1, sel.rect.h * 1.1) : scaleLayer(current, sel.index, 1.1))}><LuPlus className="size-3.5" /></IconBtn>
                    <span className="mx-0.5 h-5 w-px bg-white/10" />
                    <IconBtn label="Center horizontally" onClick={() => commit(alignLayer(current, sel.index, "center"))}><LuAlignCenterVertical className="size-3.5" /></IconBtn>
                    <IconBtn label="Center vertically" onClick={() => commit(alignLayer(current, sel.index, "middle"))}><LuAlignCenterHorizontal className="size-3.5" /></IconBtn>
                    {colors && <span className="mx-0.5 h-5 w-px bg-white/10" />}
                    {colors && kit.colors.map((c) => (
                      <button key={c.role} type="button" title={c.role} onClick={() => commit(setColor(current, sel.index, c.value))} className="mx-0.5 size-5 rounded-full ring-1 ring-white/25 transition hover:scale-110" style={{ background: c.value }} />
                    ))}
                    {ai && sel.kind !== "shape" && (
                      <>
                        <span className="mx-0.5 h-5 w-px bg-white/10" />
                        <button type="button" disabled={busy} onClick={() => { setTab("ai"); void runAssist("ask", `Improve the ${LABEL[sel.kind].toLowerCase()}`); }}
                          className="flex h-8 items-center gap-1 rounded-lg bg-[linear-gradient(135deg,rgba(255,182,39,0.2),rgba(224,52,140,0.2))] px-2.5 text-[11px] font-medium text-orange-100 transition hover:brightness-125 disabled:opacity-50">
                          <LuSparkles className="size-3.5" />Improve
                        </button>
                      </>
                    )}
                    {sel.kind === "shape" && <IconBtn label="Delete" onClick={() => { commit(removeShape(current, sel.index)); setSelected(null); }}><LuTrash2 className="size-3.5" /></IconBtn>}
                  </div>
                );
              })()}
            </div>
          </div>
          {!sel && tool === "move" && (
            <div className="pointer-events-none absolute bottom-5 left-1/2 hidden -translate-x-1/2 items-center gap-3 rounded-full lg:flex bg-[#1a1716]/90 px-4 py-2 font-mono text-[11px] text-muted-foreground ring-1 ring-white/10">
              <span>Click a layer</span><span className="text-white/20">·</span><span><kbd className="text-foreground">R</kbd> rectangle</span><span className="text-white/20">·</span><span><kbd className="text-foreground">O</kbd> ellipse</span><span className="text-white/20">·</span><span><kbd className="text-foreground">Ctrl K</kbd> commands</span>
            </div>
          )}
          {note && (
            <div className="absolute top-4 left-1/2 flex max-w-lg -translate-x-1/2 items-center gap-2 rounded-full bg-[#1a1716] px-4 py-2 text-xs shadow-lg ring-1 ring-white/10" role="status">
              <LuSparkles className="size-3.5 shrink-0 text-orange-300" /><span>{note}</span>
              <button type="button" aria-label="Dismiss" onClick={() => setNote(null)}><LuX className="size-3.5 text-muted-foreground" /></button>
            </div>
          )}
        </main>

        {/* design / AI */}
        <aside className="flex h-[46vh] shrink-0 flex-col border-t border-white/[0.08] bg-[#121010] lg:h-auto lg:min-h-0 lg:border-t-0 lg:border-l">
          <div className="flex shrink-0 gap-1 border-b border-white/[0.08] p-2" role="tablist">
            {([["layers", "Layers"], ["design", "Design"], ["ai", "AI assistant"]] as const).map(([t, label]) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                className={cn("flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs transition", t === "layers" && "lg:hidden", tab === t ? "bg-white/[0.09] text-foreground" : "text-muted-foreground hover:text-foreground")}>
                {t === "ai" && <LuSparkles className="size-3.5 text-orange-300" />}{label}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {tab === "layers" ? layersPanel : tab === "design" ? (
              <>
                {sel ? (
                  <>
                    <Section title={LABEL[sel.kind]} aside={sel.kind === "shape" ? (
                      <div className="flex gap-0.5">
                        <IconBtn label="Duplicate (Ctrl+D)" onClick={() => { const o = duplicateShape(current, sel.index); commit(o.layout); setSelected(o.index); }}><LuCopy className="size-3.5" /></IconBtn>
                        <IconBtn label="Delete" onClick={() => { commit(removeShape(current, sel.index)); setSelected(null); }}><LuTrash2 className="size-3.5" /></IconBtn>
                      </div>
                    ) : null}>
                      <div className="grid grid-cols-2 gap-1.5">
                        <NumField label="X" value={sel.rect.x} onCommit={(v) => commit(placeLayer(current, sel.index, v, sel.rect.y))} />
                        <NumField label="Y" value={sel.rect.y} onCommit={(v) => commit(placeLayer(current, sel.index, sel.rect.x, v))} />
                        <NumField label="W" value={sel.rect.w} onCommit={(v) => v > 0 && commit(sel.kind === "shape" ? resizeShape(current, sel.index, v, sel.rect.h) : scaleLayer(current, sel.index, v / sel.rect.w))} />
                        <NumField label="H" value={sel.rect.h} onCommit={(v) => v > 0 && commit(sel.kind === "shape" ? resizeShape(current, sel.index, sel.rect.w, v) : scaleLayer(current, sel.index, v / sel.rect.h))} />
                      </div>
                      <div className="flex justify-between rounded-md bg-white/[0.03] p-0.5">
                        <IconBtn label="Align left" onClick={() => commit(alignLayer(current, sel.index, "left"))}><LuAlignStartVertical className="size-4" /></IconBtn>
                        <IconBtn label="Align center" onClick={() => commit(alignLayer(current, sel.index, "center"))}><LuAlignCenterVertical className="size-4" /></IconBtn>
                        <IconBtn label="Align right" onClick={() => commit(alignLayer(current, sel.index, "right"))}><LuAlignEndVertical className="size-4" /></IconBtn>
                        <IconBtn label="Align top" onClick={() => commit(alignLayer(current, sel.index, "top"))}><LuAlignStartHorizontal className="size-4" /></IconBtn>
                        <IconBtn label="Align middle" onClick={() => commit(alignLayer(current, sel.index, "middle"))}><LuAlignCenterHorizontal className="size-4" /></IconBtn>
                        <IconBtn label="Align bottom" onClick={() => commit(alignLayer(current, sel.index, "bottom"))}><LuAlignEndHorizontal className="size-4" /></IconBtn>
                      </div>
                      <p className="text-[11px] text-muted-foreground">Aligns to the safe area.</p>
                    </Section>

                    {textBlock && (
                      <Section title="Text">
                        <textarea key={`${sel.index}-${textOf(textBlock)}`} defaultValue={textOf(textBlock)} rows={3} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== textOf(textBlock)) commit(retext(current, sel.index, v)); }}
                          className="w-full resize-none rounded-md bg-white/[0.05] px-2.5 py-2 text-sm outline-none ring-1 ring-transparent focus:ring-orange-400/50" />
                        <div className="flex gap-0.5 rounded-md bg-white/[0.03] p-0.5">
                          <IconBtn label="Align text left" active={textBlock.anchor === "start"} onClick={() => commit(setAnchor(current, sel.index, "start"))}><LuAlignLeft className="size-4" /></IconBtn>
                          <IconBtn label="Center text" active={textBlock.anchor === "middle"} onClick={() => commit(setAnchor(current, sel.index, "middle"))}><LuAlignCenter className="size-4" /></IconBtn>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <NumField label="Aa" value={textBlock.size} onCommit={(v) => v > 4 && commit(scaleLayer(current, sel.index, v / textBlock.size))} />
                          <div className="flex h-8 items-center rounded-md bg-white/[0.03] px-2 font-mono text-[10px] text-muted-foreground">{textBlock.font === "display" ? "Bricolage" : textBlock.font === "text" ? "Instrument" : "JetBrains"} · {textBlock.weight}</div>
                        </div>
                        <div className="flex items-center gap-2">
                          {kit.colors.map((c) => (
                            <button key={c.role} type="button" title={c.role} onClick={() => commit(setColor(current, sel.index, c.value))}
                              className={cn("size-6 rounded-full ring-1 transition hover:scale-110", textBlock.color === c.value ? "ring-2 ring-orange-400 ring-offset-2 ring-offset-[#121010]" : "ring-white/20")} style={{ background: c.value }} />
                          ))}
                        </div>
                      </Section>
                    )}

                    {selLayer?.type === "fill" && (
                      <Section title="Fill">
                        <div className="flex items-center gap-2">
                          {kit.colors.map((c) => (
                            <button key={c.role} type="button" title={c.role} onClick={() => commit(setColor(current, sel.index, c.value))}
                              className={cn("size-6 rounded-full ring-1 transition hover:scale-110", selLayer.color === c.value ? "ring-2 ring-orange-400 ring-offset-2 ring-offset-[#121010]" : "ring-white/20")} style={{ background: c.value }} />
                          ))}
                        </div>
                        <label className="flex items-center gap-3 text-[11px] text-muted-foreground">Opacity
                          <input type="range" min={10} max={100} value={Math.round(selLayer.opacity * 100)} onChange={(e) => setLive(setShapeStyle(current, sel.index, { opacity: Number(e.target.value) / 100 }))} onPointerUp={() => live && commit(live)} className="flex-1 accent-orange-400" />
                          <span className="w-8 font-mono">{Math.round(selLayer.opacity * 100)}%</span>
                        </label>
                        {selLayer.shape === "rect" && (
                          <label className="flex items-center gap-3 text-[11px] text-muted-foreground">Radius
                            <input type="range" min={0} max={Math.round(Math.min(selLayer.rect.w, selLayer.rect.h) / 2)} value={Math.round(selLayer.radius)} onChange={(e) => setLive(setShapeStyle(current, sel.index, { radius: Number(e.target.value) }))} onPointerUp={() => live && commit(live)} className="flex-1 accent-orange-400" />
                            <span className="w-8 font-mono">{Math.round(selLayer.radius)}</span>
                          </label>
                        )}
                      </Section>
                    )}
                    {sel.kind === "logo" && <Section title="Logo"><p className="text-[11px] text-muted-foreground">Your kit file, placed at its own ratio. It can move and resize; it is never redrawn.</p></Section>}
                  </>
                ) : (
                  <Section title="Frame">
                    <p className="font-mono text-xs">{format.name} · {current.width} × {current.height}</p>
                    <p className="text-[11px] text-muted-foreground">Select a layer to edit it, or press R or O to draw a shape in a kit color.</p>
                  </Section>
                )}

                <Section title="Brand checks" aside={!checked.pass ? <button type="button" onClick={fix} className="flex items-center gap-1 text-[11px] text-orange-300 hover:text-orange-200"><LuWandSparkles className="size-3" />Auto-fix</button> : <span className="text-[11px] text-emerald-300">All pass</span>}>
                  <ul className="space-y-1.5 text-xs">
                    {checked.checks.map((c) => (
                      <li key={c.name} className="flex gap-1.5">
                        {c.pass ? <LuCheck className="mt-0.5 size-3.5 shrink-0 text-emerald-400" /> : <LuX className="mt-0.5 size-3.5 shrink-0 text-red-400" />}
                        <span><span className="font-medium">{c.name}</span> <span className="text-muted-foreground">{c.detail}</span></span>
                      </li>
                    ))}
                  </ul>
                </Section>
              </>
            ) : (
              <div className="space-y-4 p-4">
                {!ai && <p className="rounded-xl bg-white/[0.04] p-3 text-xs text-muted-foreground ring-1 ring-white/10">The AI assistant is not set up on this deployment yet. Auto-fix still works.</p>}
                <Button className="h-10 w-full rounded-lg" onClick={() => runAssist("review")} disabled={!ai || busy}>
                  {busy ? <LuLoaderCircle className="animate-spin" /> : <LuScanSearch />}{busy ? "Looking at your design…" : "Review my design"}
                </Button>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" onClick={fix} disabled={checked.pass} className="flex items-center gap-1 rounded-full bg-orange-400/10 px-2.5 py-1 text-[11px] text-orange-200 ring-1 ring-orange-400/30 transition hover:bg-orange-400/20 disabled:opacity-40"><LuWandSparkles className="size-3" />Fix what fails</button>
                  {QUICK.map((q) => (
                    <button key={q} type="button" disabled={!ai || busy} onClick={() => runAssist("ask", q)} className="rounded-full bg-white/[0.04] px-2.5 py-1 text-[11px] text-muted-foreground ring-1 ring-white/10 transition hover:bg-white/[0.08] hover:text-foreground disabled:opacity-40">{q}</button>
                  ))}
                </div>
                <form onSubmit={(e) => { e.preventDefault(); if (ask.trim().length >= 3) void runAssist("ask", ask.trim()); }} className="flex items-center gap-2 rounded-lg bg-white/[0.05] p-1 pl-3 ring-1 ring-white/10 focus-within:ring-orange-400/50">
                  <input value={ask} onChange={(e) => setAsk(e.target.value)} maxLength={200} disabled={!ai} placeholder="Ask for a change…" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
                  <Button type="submit" size="icon" className="size-8 rounded-md" disabled={!ai || busy || ask.trim().length < 3} aria-label="Send"><LuSendHorizontal className="size-3.5" /></Button>
                </form>

                {busy && <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-white/[0.04]" />)}</div>}
                {answer && (
                  <div className="space-y-3">
                    <div className="flex gap-3 rounded-xl bg-white/[0.03] p-3 ring-1 ring-white/10">
                      {answer.score !== null && (
                        <div className="grid size-12 shrink-0 place-items-center rounded-full font-mono text-sm font-semibold" style={{ background: `conic-gradient(#ff6b35 ${answer.score * 3.6}deg, rgba(255,255,255,0.08) 0)` }}>
                          <span className="grid size-10 place-items-center rounded-full bg-[#121010]">{answer.score}</span>
                        </div>
                      )}
                      <p className="text-xs leading-relaxed">{answer.reply}</p>
                    </div>
                    {answer.suggestions.map((s, i) => {
                      const preview = recheck(kit, format, parsed, planned, landed(s));
                      return (
                      <div key={i} className="space-y-2 rounded-xl bg-white/[0.03] p-3 ring-1 ring-white/10 transition hover:ring-orange-400/40">
                        <div className="relative overflow-hidden rounded-lg ring-1 ring-white/10">
                          <LayoutSvg layout={preview} logoSrc={kit.logo.src} bg={bg} label={`Preview: ${s.title}`} />
                          <span className={cn("absolute top-1.5 right-1.5 rounded-full px-1.5 py-0.5 font-mono text-[9px]", preview.pass ? "bg-emerald-500/90 text-black" : "bg-red-500/90 text-white")}>
                            {preview.checks.filter((c) => c.pass).length}/{preview.checks.length}
                          </span>
                        </div>
                        <p className="text-sm font-semibold">{s.title}</p>
                        <p className="text-[11px] text-muted-foreground">{s.why}</p>
                        <div className="flex flex-wrap gap-1">
                          {s.ops.length > 0 && <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">layout</span>}
                          {s.headline && <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-foreground/80">“{s.headline}”</span>}
                          {s.support && <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-foreground/80">“{s.support}”</span>}
                          {s.headlineColor && <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">headline: {s.headlineColor}</span>}
                        </div>
                        <Button size="sm" variant={applied.includes(i) ? "secondary" : "default"} className="h-8 w-full rounded-md text-xs" disabled={applied.includes(i)} onClick={() => applySuggestion(s, i)}>
                          {applied.includes(i) ? <><LuCheck className="size-3.5" />Applied</> : <><LuSparkles className="size-3.5" />Apply</>}
                        </Button>
                      </div>
                      );
                    })}
                  </div>
                )}
                <p className="text-[11px] leading-relaxed text-muted-foreground">The assistant sees the layout&apos;s geometry, the check results and the words on the canvas. Never your logo file or colors. Every suggestion is checked again before you can download.</p>
              </div>
            )}
          </div>
        </aside>
      </div>
      {help && <Shortcuts onClose={() => setHelp(false)} />}
      {palette && <CommandPalette commands={commands} ai={ai} onAsk={(q) => { setTab("ai"); void runAssist("ask", q); }} onClose={() => setPalette(false)} />}
    </div>
  );
}
