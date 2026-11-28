"use client";

import { useEffect, useState } from "react";
import { LuCheck, LuCopy } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DOC_ICONS } from "@/lib/doc-icons";
import { cn } from "@/lib/utils";

export type DocNavGroup = { title: string; items: { id: string; label: string }[] };

/** Watches which section is on screen, for the sidebar and the "On this page" list. */
function useActive(ids: string[]) {
  const [active, setActive] = useState(ids[0]);
  useEffect(() => {
    const els = ids.map((id) => document.getElementById(id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (vis[0]) setActive(vis[0].target.id);
      },
      { rootMargin: "-90px 0px -65% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [ids]);
  return active;
}

export function DocsSidebar({ groups, onNavigate }: { groups: DocNavGroup[]; onNavigate?: () => void }) {
  const active = useActive(groups.flatMap((g) => g.items.map((i) => i.id)));
  return (
    <nav aria-label="Docs" className="space-y-6 text-sm">
      {groups.map((g) => (
        <div key={g.title} className="space-y-1">
          <p className="px-3 pb-1 text-xs font-semibold text-foreground">{g.title}</p>
          {g.items.map((it) => {
            const Icon = DOC_ICONS[it.id];
            const on = active === it.id;
            return (
              <a
                key={it.id}
                href={`#${it.id}`}
                onClick={onNavigate}
                className={cn("group flex items-center gap-2.5 rounded-md px-3 py-1.5 transition duration-200", on ? "bg-white/[0.06] font-medium text-foreground" : "text-muted-foreground hover:bg-white/[0.03] hover:text-foreground")}
              >
                {Icon && <Icon aria-hidden="true" className={cn("size-4 shrink-0 transition duration-200 motion-safe:group-hover:scale-110", on ? "text-orange-300" : "group-hover:text-orange-300")} />}
                <span className="transition-transform duration-200 motion-safe:group-hover:translate-x-0.5">{it.label}</span>
              </a>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function DocsToc({ items }: { items: { id: string; label: string }[] }) {
  const active = useActive(items.map((i) => i.id));
  return (
    <nav aria-label="On this page" className="space-y-2 text-sm">
      <p className="text-xs font-semibold">On this page</p>
      <ul className="space-y-1.5">
        {items.map((it) => (
          <li key={it.id}>
            <a href={`#${it.id}`} className={cn("block border-l-2 pl-3 transition duration-200", active === it.id ? "border-orange-400 font-medium text-foreground" : "border-transparent text-muted-foreground hover:border-white/30 hover:text-foreground")}>{it.label}</a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function CodeBlock({ code, label }: { code: string; label: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast.success(`${label} copied`);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Could not copy");
    }
  }
  return (
    <div className="overflow-hidden rounded-xl bg-[#100e0d] shadow-sm ring-1 ring-white/10">
      <div className="flex items-center justify-between px-4 py-2">
        <span className="font-mono text-[11px] text-neutral-400">{label}</span>
        <Button size="icon" variant="ghost" onClick={copy} aria-label={`Copy ${label}`} className="size-7 text-neutral-400 hover:bg-white/10 hover:text-white">
          {copied ? <LuCheck className="size-3.5" /> : <LuCopy className="size-3.5" />}
        </Button>
      </div>
      <pre tabIndex={0} aria-label={label} className="scrollbar-thin overflow-x-auto px-4 pb-4 font-mono text-[13px] leading-relaxed text-neutral-100 outline-none focus-visible:ring-1 focus-visible:ring-orange-400/50"><code>{code}</code></pre>
    </div>
  );
}
