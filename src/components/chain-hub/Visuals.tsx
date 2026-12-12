"use client";

import { useState } from "react";
import { LuDownload, LuLoaderCircle } from "react-icons/lu";
import { toast } from "sonner";
import { saveBlob, slug } from "@/components/export";
import LayoutSvg from "@/components/LayoutSvg";
import { layoutToBlob } from "@/components/render";
import { Button } from "@/components/ui/button";
import { exampleLabel, labelled, type Visual } from "@/lib/chain-visuals";
import { cn } from "@/lib/utils";

const BG = { imageUrl: null, palette: [], seed: 0 };

/** A project's visuals, one at a time at a useful size. An unclaimed project's download carries "Example by Lumeo" in the picture. */
export default function Visuals({ visuals, name, logoSrc, unclaimed }: { visuals: Visual[]; name: string; logoSrc: string; unclaimed: boolean }) {
  const [at, setAt] = useState(0);
  const [busy, setBusy] = useState(false);
  const { label, layout: l } = visuals[Math.min(at, visuals.length - 1)];
  const save = async () => {
    setBusy(true);
    try { saveBlob(await layoutToBlob(unclaimed ? labelled(l, name) : l, logoSrc, BG), `${slug(name)}-${slug(label)}${unclaimed ? "-example-by-lumeo" : ""}.png`); }
    catch { toast.error("The picture could not be made. Try again."); }
    setBusy(false);
  };
  return (
    <div>
      <div role="group" aria-label="Choose a visual" className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-0">
        {visuals.map((v, i) => (
          <button key={v.label} type="button" aria-pressed={i === at} onClick={(e) => { setAt(i); e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" }); }}
            className={cn("shrink-0 rounded-lg p-2 text-left text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", i === at ? "bg-white/[0.12] text-foreground" : "text-muted-foreground hover:bg-white/[0.06] hover:text-foreground")}>
            <span aria-hidden="true" className="block h-16 overflow-hidden rounded" style={{ aspectRatio: `${v.layout.width} / ${v.layout.height}` }}><LayoutSvg layout={v.layout} logoSrc={logoSrc} bg={BG} label="" /></span>
            <span className="mt-1.5 block whitespace-nowrap">{v.label}</span>
          </button>
        ))}
      </div>
      <figure>
        <div className="grid place-items-center rounded-xl bg-white/[0.04] sm:aspect-video sm:overflow-hidden">
          <LayoutSvg key={label} layout={l} logoSrc={logoSrc} bg={BG} label={`${label} for ${name}`} className={cn("rounded-xl ring-1 ring-white/10", l.height > l.width ? "h-[min(70svh,34rem)] w-auto sm:h-full" : l.height === l.width && "sm:h-full sm:w-auto")} />
        </div>
        <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <span className="text-sm"><span className="font-medium">{label}</span> <span className="text-muted-foreground tabular-nums">{l.width} × {l.height}</span>{unclaimed && <span className="block text-amber-200/80">{exampleLabel(name)}</span>}</span>
          <Button variant="secondary" className="h-11 rounded-lg px-4" onClick={save} disabled={busy}>{busy ? <LuLoaderCircle className="animate-spin" /> : <LuDownload />}Download PNG</Button>
        </figcaption>
      </figure>
    </div>
  );
}
