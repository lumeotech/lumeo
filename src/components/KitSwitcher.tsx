"use client";

import { useMemo, useRef, useState } from "react";
import { LuCheck, LuChevronDown, LuCircleAlert, LuFileDown, LuFileUp, LuSearch } from "react-icons/lu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { kitHealth, searchKits, type KitHealth } from "@/lib/kit-library";
import type { Kit } from "@/lib/kit";
import { cn } from "@/lib/utils";

/**
 * The kit library as a one-click switcher (update 18), shared by /studio and /design: every kit as a card (its logo
 * on its own ground, its colors, its name) with its health, the six checks in the five X formats. Search appears when
 * the library is long. Import takes a library, kit or design file; Export saves the whole library as one file.
 */

export type KitItem = { id: string; name: string; kit: Kit; group?: string };

const healthCache = new Map<string, KitHealth>();
function healthOf(kit: Kit): KitHealth {
  const key = JSON.stringify([kit.colors, kit.type, kit.logo.aspect, kit.rules]);
  let h = healthCache.get(key);
  if (!h) { h = kitHealth(kit); healthCache.set(key, h); }
  return h;
}

function Badge({ h }: { h: KitHealth }) {
  const ok = h.passed === h.total;
  return (
    <span title={ok ? `Passes the six checks in all ${h.total} X formats` : h.failures.map((f) => `${f.format}: ${f.check}, ${f.detail}`).join("\n")}
      className={cn("inline-flex items-center gap-0.5 rounded-full px-1.5 py-px font-mono text-[9px]", ok ? "bg-black/55 text-emerald-300" : "bg-black/55 text-amber-300")}>
      {ok ? <LuCheck className="size-2.5" /> : <LuCircleAlert className="size-2.5" />}{h.passed}/{h.total}
    </span>
  );
}

export function KitCard({ item, active, onPick }: { item: KitItem; active: boolean; onPick: () => void }) {
  const h = healthOf(item.kit);
  const ground = item.kit.colors[0]?.value ?? "#111";
  return (
    <button type="button" onClick={onPick} aria-pressed={active} title={item.name}
      className={cn("group flex min-w-0 flex-col gap-1.5 rounded-xl p-1.5 text-left ring-1 transition duration-150", active ? "bg-orange-400/10 ring-orange-400/60" : "bg-white/[0.03] ring-white/10 hover:bg-white/[0.07] hover:ring-white/25")}>
      <span className="relative grid h-12 place-items-center overflow-hidden rounded-lg" style={{ background: ground }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={item.kit.logo.src} alt="" className="max-h-7 max-w-[60%] object-contain" />
        <span className="absolute top-1 left-1"><Badge h={h} /></span>
        <span className="absolute right-1 bottom-1 flex -space-x-1">
          {item.kit.colors.slice(1).map((c) => <span key={c.role} className="size-2.5 rounded-full ring-1 ring-black/40" style={{ background: c.value }} />)}
        </span>
      </span>
      <span className="min-w-0 truncate px-0.5 text-[11px] font-medium">{item.name}</span>
    </button>
  );
}

export function KitSwitcher({ items, activeId, onPick, onImport, onExport, footer, align = "start", className }: {
  items: KitItem[]; activeId: string | null; onPick: (id: string) => void;
  onImport?: (file: File) => void; onExport?: () => void; footer?: React.ReactNode; align?: "start" | "end"; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const active = items.find((i) => i.id === activeId) ?? items[0];
  const shown = useMemo(() => searchKits(items, q), [items, q]);
  const groups = useMemo(() => [...new Set(shown.map((i) => i.group ?? ""))], [shown]);
  const pick = (id: string) => { onPick(id); setOpen(false); setQ(""); };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" aria-label={`Brand kit: ${active?.name ?? "none"}. Switch kit`} title="Switch brand kit"
          className={cn("flex h-8 min-w-0 items-center gap-2 rounded-lg bg-white/[0.05] px-2 text-xs ring-1 ring-white/10 transition hover:bg-white/[0.08] focus-visible:ring-orange-400/50", className)}>
          <span className="flex shrink-0 -space-x-1">{active?.kit.colors.map((c) => <span key={c.role} className="size-3.5 rounded-full ring-1 ring-black/40" style={{ background: c.value }} />)}</span>
          <span className="min-w-0 flex-1 truncate text-left font-medium">{active?.name ?? "Choose a kit"}</span>
          <LuChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent align={align} className="w-[22rem] gap-2 p-2.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold">Kit library <span className="font-normal text-muted-foreground">· {items.length} {items.length === 1 ? "kit" : "kits"}, saved in this browser</span></p>
        </div>
        {items.length > 6 && (
          <label className="flex h-8 items-center gap-2 rounded-lg bg-white/[0.05] px-2 ring-1 ring-white/10 focus-within:ring-orange-400/50">
            <LuSearch className="size-3.5 text-muted-foreground" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a client kit" aria-label="Find a kit" autoFocus className="min-w-0 flex-1 bg-transparent text-xs outline-none" />
          </label>
        )}
        <div className="max-h-80 space-y-2 overflow-y-auto pr-0.5">
          {groups.map((g) => (
            <div key={g} className="space-y-1">
              {g && <p className="text-[10px] tracking-wide text-muted-foreground uppercase">{g}</p>}
              <div className="grid grid-cols-3 gap-1.5">
                {shown.filter((i) => (i.group ?? "") === g).map((i) => <KitCard key={i.id} item={i} active={i.id === active?.id} onPick={() => pick(i.id)} />)}
              </div>
            </div>
          ))}
          {!shown.length && <p className="py-4 text-center text-xs text-muted-foreground">No kit named “{q}”.</p>}
        </div>
        <p className="text-[10px] leading-snug text-muted-foreground">The badge is how many of the five X formats a typical post passes all six checks in, with this kit.</p>
        {(onImport || onExport || footer) && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2">
            {onImport && <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex h-7 items-center gap-1.5 rounded-md bg-white/[0.05] px-2 text-[11px] hover:bg-white/[0.09]"><LuFileUp className="size-3.5" />Import kits</button>}
            {onExport && <button type="button" onClick={onExport} className="inline-flex h-7 items-center gap-1.5 rounded-md bg-white/[0.05] px-2 text-[11px] hover:bg-white/[0.09]"><LuFileDown className="size-3.5" />Export library</button>}
            {footer}
          </div>
        )}
      </PopoverContent>
      {/* outside the popover, so the picker still answers if the popover closes while the file dialog is open */}
      {onImport && <input ref={fileRef} type="file" accept="application/json,.json,.lumeo" aria-label="Import kits from a file" tabIndex={-1} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) { onImport(f); setOpen(false); } e.target.value = ""; }} />}
    </Popover>
  );
}
