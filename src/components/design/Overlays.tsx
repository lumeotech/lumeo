"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { LuSearch } from "react-icons/lu";
import { COMMANDS, rank, shownKeys, type Command, type CommandGroup } from "@/lib/design/commands";
import { cn } from "@/lib/utils";
import { Kbd, Label } from "./Panels";

/**
 * The editor's floating pieces: a menu (right-click, the Lumeo menu, the zoom menu), the command menu (Ctrl K) and the
 * keyboard shortcut sheet (?). All close with Escape or a click outside and work from the keyboard alone.
 */

export type MenuItem = { label: string; keys?: string; run: () => void; disabled?: boolean; checked?: boolean } | "sep";

export function Menu({ x, y, items, onClose, label, align = "start" }: { x: number; y: number; items: MenuItem[]; onClose: () => void; label: string; align?: "start" | "end" }) {
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  const [active, setActive] = useState(-1);
  const real = items.map((it, i) => (it !== "sep" && !it.disabled ? i : -1)).filter((i) => i >= 0);

  // Keep the menu on screen.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    const left = align === "end" ? x - w : x;
    setPos({ left: Math.max(6, Math.min(left, window.innerWidth - w - 6)), top: Math.max(6, Math.min(y, window.innerHeight - h - 6)) });
    el.focus();
  }, [x, y, align]);

  useEffect(() => {
    const down = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) onClose(); };
    const away = () => onClose();
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("resize", away);
    window.addEventListener("blur", away);
    return () => { window.removeEventListener("pointerdown", down, true); window.removeEventListener("resize", away); window.removeEventListener("blur", away); };
  }, [onClose]);

  const run = (it: MenuItem) => { if (it === "sep" || it.disabled) return; onClose(); it.run(); };
  return (
    <div ref={box} role="menu" aria-label={label} tabIndex={-1} style={pos}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") { e.preventDefault(); onClose(); return; }
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          const k = real.indexOf(active), n = real.length, down = e.key === "ArrowDown";
          if (n) setActive(real[k < 0 ? (down ? 0 : n - 1) : (k + (down ? 1 : -1) + n) % n]);
        }
        if ((e.key === "Enter" || e.key === " ") && active >= 0) { e.preventDefault(); run(items[active]); }
      }}
      onContextMenu={(e) => e.preventDefault()}
      className="dz-pop fixed z-[60] min-w-56 rounded-lg border border-white/10 bg-[#1f1e1c] p-1 text-[12.5px] shadow-[0_20px_50px_rgba(0,0,0,0.55)] outline-none">
      {items.map((it, i) => it === "sep"
        ? <div key={`s${i}`} role="separator" className="mx-1.5 my-1 border-t border-white/[0.07]" />
        : (
          <button key={it.label} type="button" role="menuitem" disabled={it.disabled} aria-checked={it.checked}
            onPointerEnter={() => setActive(it.disabled ? -1 : i)} onClick={() => run(it)}
            className={cn("flex h-7 w-full items-center gap-3 rounded-md px-2.5 text-left outline-none disabled:opacity-35", active === i ? "bg-orange-400 text-black" : "text-foreground/90")}>
            <span className="w-3 text-center">{it.checked ? "✓" : ""}</span>
            <span className="flex-1">{it.label}</span>
            {it.keys && <span className={cn("font-mono text-[11px]", active === i ? "text-black/70" : "text-muted-foreground")}>{it.keys}</span>}
          </button>
        ))}
    </div>
  );
}

export function Modal({ onClose, children, label, wide, className }: { onClose: () => void; children: ReactNode; label: string; wide?: boolean; className?: string }) {
  return (
    <div className="dz-fade fixed inset-0 z-[70] bg-black/40" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={label}
        className={cn("dz-pop absolute left-1/2 top-[12vh] max-h-[72vh] w-[min(560px,calc(100vw-24px))] -translate-x-1/2 overflow-hidden rounded-xl border border-white/10 bg-[#1f1e1c] shadow-[0_30px_80px_rgba(0,0,0,0.6)]", wide && "w-[min(760px,calc(100vw-24px))]", className)}
        style={{ transformOrigin: "top center" }}>
        {children}
      </div>
    </div>
  );
}

export type PaletteAction = Command & { enabled: boolean };
export type PaletteLayer = { id: string; name: string; where: string };

/** The command menu: every action with its shortcut, and every layer and frame by name. */
export function CommandPalette({ actions, layers, mac, onRun, onPick, onClose }: {
  actions: PaletteAction[]; layers: PaletteLayer[]; mac: boolean; onRun: (id: string) => void; onPick: (id: string) => void; onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const results = useMemo(() => {
    const acts = rank(actions.filter((a) => !a.hidden), q, (a) => `${a.label} ${a.words ?? ""} ${a.group}`).slice(0, q ? 12 : 40);
    const lays = q ? rank(layers, q, (l) => l.name).slice(0, 8) : [];
    return [...acts.map((a) => ({ kind: "action" as const, a })), ...lays.map((l) => ({ kind: "layer" as const, l }))];
  }, [actions, layers, q]);
  useEffect(() => setAt(0), [q]);
  useEffect(() => { list.current?.querySelector(`[data-i="${at}"]`)?.scrollIntoView({ block: "nearest" }); }, [at]);
  const go = (i: number) => {
    const r = results[i];
    if (!r) return;
    if (r.kind === "action") { if (!r.a.enabled) return; onClose(); onRun(r.a.id); }
    else { onClose(); onPick(r.l.id); }
  };
  let lastHead = "";
  return (
    <Modal onClose={onClose} label="Command menu">
      <div className="flex h-12 items-center gap-2.5 border-b border-white/[0.07] px-4">
        <LuSearch aria-hidden="true" className="size-4 text-muted-foreground" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search actions and layers" aria-label="Search actions and layers"
          role="combobox" aria-expanded="true" aria-controls="dz-palette-list" aria-activedescendant={results[at] ? `dz-p-${at}` : undefined}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Escape") { e.preventDefault(); onClose(); }
            if (e.key === "ArrowDown") { e.preventDefault(); setAt((a) => Math.min(results.length - 1, a + 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setAt((a) => Math.max(0, a - 1)); }
            if (e.key === "Enter") { e.preventDefault(); go(at); }
          }}
          className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground" />
        <Kbd>Esc</Kbd>
      </div>
      <div ref={list} id="dz-palette-list" role="listbox" aria-label="Results" className="max-h-[56vh] overflow-y-auto py-1.5">
        {!results.length && <p className="px-4 py-6 text-center text-sm text-muted-foreground">Nothing matches “{q}”.</p>}
        {results.map((r, i) => {
          const head = r.kind === "layer" ? "Layers" : r.a.group;
          const showHead = head !== lastHead;
          lastHead = head;
          return (
            <div key={r.kind === "action" ? r.a.id : r.l.id}>
              {showHead && <div className="px-4 pt-2.5 pb-1"><Label>{head}</Label></div>}
              <div id={`dz-p-${i}`} data-i={i} role="option" aria-selected={i === at} aria-disabled={r.kind === "action" && !r.a.enabled}
                onPointerMove={() => setAt(i)} onClick={() => go(i)}
                className={cn("flex h-9 cursor-default items-center gap-3 px-4 text-[13px]", i === at ? "bg-orange-400/[0.13] text-foreground" : "text-foreground/85", r.kind === "action" && !r.a.enabled && "opacity-40")}>
                {r.kind === "action" ? (
                  <><span className="flex-1">{r.a.label}</span>{r.a.keys && <span className="font-mono text-[11px] text-muted-foreground">{shownKeys(r.a, mac)}</span>}</>
                ) : (
                  <><span className="flex-1 truncate">{r.l.name}</span><span className="font-mono text-[11px] text-muted-foreground">{r.l.where}</span></>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

const MOUSE: [string, string][] = [
  ["Space drag, middle drag", "Pan the canvas"],
  ["Ctrl scroll, pinch", "Zoom about the pointer"],
  ["Alt hover", "Measure from the selection"],
  ["Alt drag", "Move without snapping"],
  ["Shift drag", "Move straight, keep a ratio"],
  ["Ctrl click", "Select the deepest layer"],
  ["Double-click", "Go into a frame, edit a text"],
  ["Right-click", "Actions for the selection"],
];
const GROUPS: CommandGroup[] = ["Tools", "Edit", "Object", "View", "Lumeo", "File"];

/** Every shortcut on one sheet, grouped as the command menu groups them. */
export function ShortcutSheet({ mac, onClose }: { mac: boolean; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [onClose]);
  return (
    <Modal onClose={onClose} label="Keyboard shortcuts" wide>
      <div className="flex h-12 items-center justify-between border-b border-white/[0.07] px-4">
        <span className="text-sm font-medium">Keyboard shortcuts</span>
        <button type="button" autoFocus onClick={onClose} className="rounded px-2 py-1 text-xs text-muted-foreground hover:bg-white/[0.06] hover:text-foreground">Close <Kbd className="ml-1">Esc</Kbd></button>
      </div>
      <div className="grid max-h-[62vh] gap-x-8 overflow-y-auto px-4 py-3 sm:grid-cols-2">
        {GROUPS.map((g) => (
          <section key={g} className="mb-3">
            <div className="mb-1.5"><Label>{g}</Label></div>
            <ul className="space-y-1">
              {COMMANDS.filter((c) => c.group === g && c.keys?.length && !c.hidden).map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 text-[12.5px]"><span className="text-foreground/85">{c.label}</span><span className="font-mono text-[11px] text-muted-foreground">{shownKeys(c, mac)}</span></li>
              ))}
              {g === "Edit" && <li className="flex items-center justify-between gap-3 text-[12.5px]"><span className="text-foreground/85">Nudge 1 or 10</span><span className="font-mono text-[11px] text-muted-foreground">Arrows, Shift Arrows</span></li>}
            </ul>
          </section>
        ))}
        <section className="mb-3">
          <div className="mb-1.5"><Label>Mouse</Label></div>
          <ul className="space-y-1">
            {MOUSE.map(([k, v]) => <li key={k} className="flex items-center justify-between gap-3 text-[12.5px]"><span className="text-foreground/85">{v}</span><span className="font-mono text-[11px] text-muted-foreground">{k}</span></li>)}
          </ul>
        </section>
      </div>
    </Modal>
  );
}
