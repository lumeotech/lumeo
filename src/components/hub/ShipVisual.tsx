"use client";

import { useMemo, useState } from "react";
import { LuCpu, LuDownload } from "react-icons/lu";
import LayoutSvg from "@/components/LayoutSvg";
import { layoutToPng } from "@/components/render";
import { Button } from "@/components/ui/button";
import { shipLine, shipUrl } from "@/lib/build-record";
import { kitFromStored } from "@/lib/design/kits";
import { formatById, type FormatId } from "@/lib/formats";
import type { Hub, HubKit } from "@/lib/hub";
import { palette } from "@/lib/kit";
import { planLayouts, type Layout } from "@/lib/layout";
import { parseAnnouncement } from "@/lib/parse";
import { makeReceipt } from "@/lib/receipt";
import { cn } from "@/lib/utils";

export type Render = { job: string; outputHash: string; outputUrl: string };
export const renderSrc = (r: Render | null | undefined) => (r ? `/api/compute/output?u=${encodeURIComponent(r.outputUrl)}` : null);

/** The ship's post laid out in the Hub's kit, with its line and QR pointing at the ship's page. */
export function shipLayout(kit: HubKit, slug: string, shipId: string, headline: string, format: FormatId, usesImage: boolean): Layout | null {
  const f = formatById(format);
  if (!f) return null;
  try {
    const ok = planLayouts(kitFromStored(kit), f, parseAnnouncement(headline), 1, { proof: shipLine(slug, shipId), qr: shipUrl(slug, shipId) }).filter((l) => l.pass);
    return (usesImage && ok.find((l) => l.usesBackground)) || ok[0] || null;
  } catch { return null; }
}

function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/** Opens a ship's post in Design as a new frame, in the Hub's kit (read once by the editor). */
export const HUB_DRAFT_HANDOFF = "lumeo.design.hubdraft";
export type HubDraftHandoff = { slug: string; hubName: string; kit: HubKit; shipId: string; headline: string; format: FormatId };
export function openInDesign(h: HubDraftHandoff) {
  try { sessionStorage.setItem(HUB_DRAFT_HANDOFF, JSON.stringify(h)); } catch { /* storage blocked: Design opens as it was */ }
  window.location.href = "/design";
}

export default function ShipVisual({ hub, shipId, headline, format, render, className, compact }: { hub: Hub; shipId: string; headline: string; format: FormatId; render?: Render | null; className?: string; compact?: boolean }) {
  const l = useMemo(() => shipLayout(hub.kit, hub.slug, shipId, headline, format, !!render), [hub, shipId, headline, format, render]);
  const bg = useMemo(() => ({ imageUrl: renderSrc(render), palette: palette(kitFromStored(hub.kit)), seed: 1 }), [hub.kit, render]);
  const [busy, setBusy] = useState(false);
  async function download() {
    if (!l) return;
    setBusy(true);
    try {
      const blob = await layoutToPng(l, hub.kit.logo.src, bg);
      const file = `${hub.slug}-${shipId}-${l.format}.png`;
      const receipt = await makeReceipt({
        file, blob,
        layout: { id: l.id, variant: l.variant, format: l.format, width: l.width, height: l.height, checks: l.checks },
        kit: { name: hub.kit.name, colors: hub.kit.colors, logoSrc: hub.kit.logo.src },
        background: render ? { source: "gpu", job: render.job, sha256: render.outputHash } : { source: "drawn", style: "glow", seed: 1 },
      });
      save(blob, file);
      save(new Blob([JSON.stringify(receipt, null, 2)], { type: "application/json" }), `${file}.receipt.json`);
    } finally { setBusy(false); }
  }
  if (!l) return <p className="text-xs text-amber-300">These words do not pass the six checks in this kit.</p>;
  return (
    <div className={cn("space-y-2", className)}>
      <div className="overflow-hidden rounded-lg ring-1 ring-white/10"><LayoutSvg layout={l} logoSrc={hub.kit.logo.src} bg={bg} label={headline} /></div>
      {render && <p className="flex items-center gap-1.5 text-[11px] text-emerald-300"><LuCpu aria-hidden="true" className="size-3.5 shrink-0" />Rendered on GPU nodes, verified · output SHA-256 <span className="font-mono">{render.outputHash.slice(0, 12)}…</span></p>}
      {!compact && <Button size="sm" variant="secondary" className="rounded-full" disabled={busy} onClick={() => void download()}><LuDownload />{busy ? "Drawing…" : "PNG and receipt"}</Button>}
    </div>
  );
}
