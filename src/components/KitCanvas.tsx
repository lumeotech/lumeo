"use client";

import { useMemo, useState } from "react";
import { CheckIcon, FrameIcon, ImageIcon, LayersIcon, SquareIcon, TypeIcon, XIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { formatById, type FormatId } from "@/lib/formats";
import { palette } from "@/lib/kit";
import { planLayouts, type Layout, type Variant } from "@/lib/layout";
import { parseAnnouncement } from "@/lib/parse";
import { SAMPLE_KITS, SAMPLE_LINES } from "@/lib/samples";
import { cn } from "@/lib/utils";
import LayoutSvg from "./LayoutSvg";

const FRAMES: { format: FormatId; variant: Variant; label: string }[] = [
  { format: "x-banner", variant: "stack", label: "X banner" },
  { format: "post-16x9", variant: "panel", label: "Post image" },
  { format: "square", variant: "center", label: "Square post" },
];

const ROLE_LABEL: Record<string, string> = { ground: "Ground", accent: "Accent", text: "Text", extra: "Extra" };

function layerRows(l: Layout) {
  const rows: { icon: typeof TypeIcon; name: string }[] = [];
  for (const x of [...l.layers].reverse()) {
    if (x.type === "text") rows.push({ icon: TypeIcon, name: x.block.role === "headline" ? "Headline" : "Supporting line" });
    else if (x.type === "logo") rows.push({ icon: SquareIcon, name: "Logo (kit file)" });
    else if (x.type === "gradient") rows.push({ icon: LayersIcon, name: "Scrim" });
    else if (x.type === "fill" && x.rect.w > 20 && x.rect.h > 20) rows.push({ icon: LayersIcon, name: "Kit panel" });
    else if (x.type === "fill") rows.push({ icon: LayersIcon, name: "Accent bar" });
    else if (x.type === "background") rows.push({ icon: ImageIcon, name: "Background (generated)" });
  }
  return rows;
}

/**
 * The hero's preview: a design-tool style canvas (layers, canvas, properties) showing real output of the layout
 * engine for three made-up sample kits. Backgrounds are the mock scene, as labelled.
 */
export default function KitCanvas() {
  const [kitId, setKitId] = useState(SAMPLE_KITS[0].id);
  const [selected, setSelected] = useState(0);
  const kit = SAMPLE_KITS.find((k) => k.id === kitId)!;
  const frames = useMemo(() => {
    const p = parseAnnouncement(SAMPLE_LINES[kit.id]);
    return FRAMES.map((fr) => {
      const f = formatById(fr.format)!;
      const all = planLayouts(kit, f, p, 7);
      return { ...fr, f, layout: all.find((l) => l.variant === fr.variant) ?? all[0] };
    });
  }, [kit]);
  const bg = { imageUrl: null, palette: palette(kit), seed: 7 };
  const sel = frames[selected];

  const frame = (i: number, className: string) => {
    const fr = frames[i];
    const on = i === selected;
    return (
      <button type="button" onClick={() => setSelected(i)} className={cn("group flex min-w-0 flex-col gap-1.5 text-left", className)} aria-pressed={on}>
        <span className={cn("flex items-center gap-1.5 font-mono text-[10px]", on ? "text-brand" : "text-muted-foreground")}>
          <FrameIcon className="size-3" />{fr.label} · {fr.f.width}×{fr.f.height}
        </span>
        <span className={cn("relative block overflow-hidden rounded-[6px] shadow-sm transition", on ? "ring-2 ring-brand ring-offset-2 ring-offset-neutral-50" : "ring-1 ring-black/5 group-hover:ring-black/15")}>
          <LayoutSvg layout={fr.layout} logoSrc={kit.logo.src} bg={bg} label={`${fr.label} for ${kit.label}`} />
        </span>
      </button>
    );
  };

  return (
    <div className="overflow-hidden rounded-2xl bg-white text-left shadow-[0_30px_80px_-30px_rgba(0,0,0,0.25)] ring-1 ring-black/5">
      {/* toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-b from-neutral-50 to-white px-4 py-2.5">
        <div className="flex items-center gap-2 text-sm">
          <img src="/lumeo-icon.svg" alt="" className="size-5" />
          <span className="font-medium">{kit.name}</span>
          <span className="text-muted-foreground">/ Brand kit v{kit.version}</span>
        </div>
        <ToggleGroup type="single" size="sm" variant="outline" value={kitId} onValueChange={(v) => v && setKitId(v)} aria-label="Sample kit">
          {SAMPLE_KITS.map((k) => (
            <ToggleGroupItem key={k.id} value={k.id} className="gap-1.5 px-2.5 text-xs">
              <span className="flex -space-x-1">
                {k.colors.map((c) => <span key={c.value} className="size-2.5 rounded-full ring-1 ring-white" style={{ background: c.value }} />)}
              </span>
              <span className="hidden sm:inline">{k.label}</span><span className="sm:hidden">{k.label.replace("Sample ", "")}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <Badge variant="secondary" className="font-mono text-[10px] font-normal">Preview · sample kits · mock backgrounds</Badge>
      </div>

      <div className="grid lg:grid-cols-[200px_1fr_232px]">
        {/* layers */}
        <aside className="hidden bg-neutral-50/70 p-3 lg:block">
          <p className="px-2 pb-2 font-mono text-[10px] tracking-wider text-muted-foreground uppercase">Layers</p>
          <ul className="space-y-0.5 text-xs">
            {frames.map((fr, i) => (
              <li key={fr.format}>
                <button type="button" onClick={() => setSelected(i)} className={cn("flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left", i === selected ? "bg-white font-medium shadow-sm ring-1 ring-black/5" : "text-muted-foreground hover:bg-white/70")}>
                  <FrameIcon className="size-3.5" />{fr.label}
                </button>
                {i === selected && (
                  <ul className="mt-0.5 mb-1 ml-4 space-y-0.5">
                    {layerRows(fr.layout).map((r, j) => (
                      <li key={j} className="flex items-center gap-2 px-2 py-1 text-muted-foreground"><r.icon className="size-3" />{r.name}</li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </aside>

        {/* canvas */}
        <div className="bg-dots p-4 sm:p-8">
          <div className="mx-auto flex max-w-2xl flex-col gap-5">
            {frame(0, "w-full")}
            <div className="grid grid-cols-[1.75fr_1fr] items-end gap-5">
              {frame(1, "")}
              {frame(2, "")}
            </div>
          </div>
        </div>

        {/* properties */}
        <aside className="hidden space-y-5 bg-neutral-50/70 p-4 text-xs lg:block">
          <section className="space-y-2">
            <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">Logo</p>
            <div className="flex items-center gap-3">
              <img src={kit.logo.src} alt="" className="size-10 rounded-lg shadow-sm" />
              <span className="text-muted-foreground">Kit file, placed as is</span>
            </div>
          </section>
          <section className="space-y-2">
            <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">Colors</p>
            <ul className="space-y-1.5">
              {kit.colors.map((c) => (
                <li key={c.value} className="flex items-center gap-2.5">
                  <span className="size-6 rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,0.06)]" style={{ background: c.value }} />
                  <span className="w-12 text-muted-foreground">{ROLE_LABEL[c.role]}</span>
                  <span className="font-mono">{c.value}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="space-y-1.5">
            <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">Type</p>
            <p className="font-heading text-base leading-none font-extrabold">Bricolage 800</p>
            <p className="text-sm">Instrument Sans</p>
          </section>
          <section className="space-y-1.5">
            <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">Brand check · {sel.label}</p>
            <ul className="space-y-1">
              {sel.layout.checks.map((c) => (
                <li key={c.name} className="flex items-center gap-1.5">
                  {c.pass ? <CheckIcon className="size-3.5 text-emerald-600" /> : <XIcon className="size-3.5 text-red-600" />}
                  {c.name}
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
