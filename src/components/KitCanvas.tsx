"use client";

import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuFrame, LuImage, LuLayers, LuSquare, LuType, LuX } from "react-icons/lu";
import { Badge } from "@/components/ui/badge";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { formatById, type FormatId } from "@/lib/formats";
import { palette } from "@/lib/kit";
import { planLayouts, type Layout, type Variant } from "@/lib/layout";
import { parseAnnouncement } from "@/lib/parse";
import { SAMPLE_POSTS } from "@/lib/samples";
import { cn } from "@/lib/utils";
import LayoutSvg from "./LayoutSvg";
import { checksPassed } from "./motion/AdjustScene";
import { useMounted } from "./motion/useMounted";

const AdjustPlayer = lazy(() => import("./motion/AdjustPlayer"));

const FRAMES: { format: FormatId; variant: Variant; label: string }[] = [
  { format: "x-banner", variant: "stack", label: "X banner" },
  { format: "post-16x9", variant: "panel", label: "Post image" },
  { format: "square", variant: "center", label: "Square post" },
];

const ROLE_LABEL: Record<string, string> = { ground: "Ground", accent: "Accent", text: "Text", extra: "Extra" };

function layerRows(l: Layout) {
  const rows: { icon: typeof LuType; name: string }[] = [];
  for (const x of [...l.layers].reverse()) {
    if (x.type === "text") rows.push({ icon: LuType, name: x.block.role === "headline" ? "Headline" : x.block.role === "proof" ? "Proof line" : x.block.role === "label" ? "Label" : "Supporting line" });
    else if (x.type === "logo") rows.push({ icon: LuSquare, name: "Logo (kit file)" });
    else if (x.type === "qr") rows.push({ icon: LuSquare, name: "Proof QR (locked)" });
    else if (x.type === "gradient") rows.push({ icon: LuLayers, name: "Scrim" });
    else if (x.type === "fill" && x.rect.w > 20 && x.rect.h > 20) rows.push({ icon: LuLayers, name: "Kit panel" });
    else if (x.type === "fill") rows.push({ icon: LuLayers, name: "Accent bar" });
    else if (x.type === "background") rows.push({ icon: LuImage, name: "Background (generated)" });
  }
  return rows;
}

/**
 * The hero's preview: a design-tool style canvas (layers, canvas, properties) showing real output of the layout
 * engine for Lumeo's own brand kit, in three sample posts that each lead with a different kit color. Backgrounds
 * are the mock scene, as labelled.
 */
export default function KitCanvas() {
  const [kitId, setKitId] = useState(SAMPLE_POSTS[0].id);
  const [selected, setSelected] = useState(0);
  const [passed, setPassed] = useState(6);
  const [auto, setAuto] = useState(true); // cycle the sample posts until the visitor picks one
  const mounted = useMounted();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const next = () => {
    if (!auto) return;
    timer.current = setTimeout(() => {
      setKitId((id) => SAMPLE_POSTS[(SAMPLE_POSTS.findIndex((k) => k.id === id) + 1) % SAMPLE_POSTS.length].id);
      setPassed(0);
    }, 1800);
  };
  const kit = SAMPLE_POSTS.find((k) => k.id === kitId)!;
  const frames = useMemo(() => {
    const p = parseAnnouncement(kit.line);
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
    const still = <LayoutSvg layout={fr.layout} logoSrc={kit.logo.src} bg={bg} label={`${fr.label} for ${kit.label}`} />;
    return (
      <div className={cn("group flex min-w-0 flex-col gap-1.5 text-left", className)}>
        <button type="button" onClick={() => setSelected(i)} aria-pressed={on} className={cn("flex w-fit items-center gap-1.5 font-mono text-[10px]", on ? "text-brand" : "text-muted-foreground hover:text-foreground")}>
          <LuFrame className="size-3" />{fr.label} · {fr.f.width}×{fr.f.height}
        </button>
        <div onClick={() => setSelected(i)} className={cn("relative block cursor-pointer overflow-hidden rounded-[6px] shadow-sm transition duration-300 hover:-translate-y-0.5", on ? "ring-2 ring-brand ring-offset-2 ring-offset-background" : "ring-1 ring-white/10 group-hover:ring-white/25")}>
          {i === 0 && mounted ? (
            <Suspense fallback={still}>
              <AdjustPlayer key={kit.id} layout={fr.layout} logoSrc={kit.logo.src} palette={bg.palette} seed={bg.seed} guides={false} loop={false}
                label={`${fr.label} for ${kit.label}, assembled by the layout engine`} onFrame={(n) => setPassed(checksPassed(n))} onEnded={next} />
            </Suspense>
          ) : (
            <div key={kit.id} className="motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 motion-safe:duration-500">{still}</div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="overflow-hidden rounded-2xl bg-card text-left shadow-[0_30px_80px_-30px_rgba(0,0,0,0.25)] ring-1 ring-white/10">
      {/* toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-b from-white/[0.04] to-transparent px-4 py-2.5">
        <div className="flex items-center gap-2 text-sm">
          <img src="/lumeo-icon.svg" alt="" className="size-5" />
          <span className="font-medium">{kit.name}</span>
          <span className="text-muted-foreground">/ Brand kit v{kit.version}</span>
        </div>
        <ToggleGroup type="single" size="sm" variant="outline" value={kitId} onValueChange={(v) => { if (!v) return; clearTimeout(timer.current); setAuto(false); setKitId(v); setPassed(0); }} aria-label="Sample post">
          {SAMPLE_POSTS.map((k) => (
            <ToggleGroupItem key={k.id} value={k.id} className="gap-1.5 px-2.5 text-xs data-[state=on]:bg-foreground data-[state=on]:text-background">
              <span className="size-2.5 rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,0.12)]" style={{ background: k.colors[0].value }} />
              {k.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <Badge variant="secondary" className="font-mono text-[10px] font-normal">Preview · Lumeo kit · mock backgrounds</Badge>
      </div>

      <div className="grid lg:grid-cols-[200px_1fr_232px]">
        {/* layers */}
        <aside className="hidden bg-white/[0.02] p-3 lg:block">
          <p className="px-2 pb-2 font-mono text-[10px] tracking-wider text-muted-foreground uppercase">Layers</p>
          <ul className="space-y-0.5 text-xs">
            {frames.map((fr, i) => (
              <li key={fr.format}>
                <button type="button" onClick={() => setSelected(i)} className={cn("flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left", i === selected ? "bg-card font-medium shadow-sm ring-1 ring-white/10" : "text-muted-foreground hover:bg-white/[0.06]")}>
                  <LuFrame className="size-3.5" />{fr.label}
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
        <aside className="hidden space-y-5 bg-white/[0.02] p-4 text-xs lg:block">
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
              {sel.layout.checks.map((c, j) => {
                const shown = selected !== 0 || j < passed;
                return (
                  <li key={c.name} className={cn("flex items-center gap-1.5 transition-colors duration-300", shown ? "text-foreground" : "text-muted-foreground/50")}>
                    {!shown ? <span className="grid size-3.5 place-items-center"><span className="size-1.5 rounded-full bg-white/20 motion-safe:animate-pulse" /></span>
                      : c.pass ? <LuCheck className="size-3.5 text-emerald-400 motion-safe:animate-in motion-safe:zoom-in-50" /> : <LuX className="size-3.5 text-red-400" />}
                    {c.name}
                  </li>
                );
              })}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
