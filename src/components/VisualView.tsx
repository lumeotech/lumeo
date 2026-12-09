"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { LuCheck, LuCopy, LuDownload, LuExternalLink, LuRefreshCw, LuShieldCheck, LuWandSparkles } from "react-icons/lu";
import LayoutSvg from "@/components/LayoutSvg";
import { layoutToPng } from "@/components/render";
import { Button } from "@/components/ui/button";
import { isTxHash } from "@/lib/agent";
import { kitFromStored } from "@/lib/design/kits";
import { formatById } from "@/lib/formats";
import type { Hub } from "@/lib/hub";
import { palette, SAMPLE_KIT, type Kit } from "@/lib/kit";
import { planLayouts } from "@/lib/layout";
import { parseAnnouncement } from "@/lib/parse";
import { proofLine, proofPath, proofUrl } from "@/lib/proof";
import { cn } from "@/lib/utils";

/**
 * /v: one visual, drawn in the browser from the address (words, format, a Hub's kit or the sample kit, a transaction
 * for the proof QR). The Telegram bot links here, so the Worker never has to rasterize an image.
 */
export default function VisualView({ text, format, hub, tx }: { text: string; format: string; hub: string | null; tx: string | null }) {
  const [kit, setKit] = useState<Kit | null>(hub ? null : SAMPLE_KIT);
  const [kitName, setKitName] = useState(hub ? "" : "Lumeo sample kit");
  const [error, setError] = useState<string | null>(null);
  const [pick, setPick] = useState(0);
  const [copied, setCopied] = useState(false);
  const proofTx = tx && isTxHash(tx) ? tx.toLowerCase() : null;
  const f = formatById(format);

  useEffect(() => {
    if (!hub) return;
    fetch(`/api/hub/${encodeURIComponent(hub)}`).then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.hub) { const h = j.hub as Hub; setKit(kitFromStored(h.kit)); setKitName(`${h.name}'s kit`); }
      else { setKit(SAMPLE_KIT); setKitName("Lumeo sample kit"); setError(`No Hub at /b/${hub}: shown in the sample kit.`); }
    }).catch(() => { setKit(SAMPLE_KIT); setKitName("Lumeo sample kit"); setError("The Hub could not be read: shown in the sample kit."); });
  }, [hub]);

  const layouts = useMemo(() => {
    if (!kit || !f || !f.text || !text.trim()) return [];
    try {
      return planLayouts(kit, f, parseAnnouncement(text), 1, proofTx ? { proof: proofLine(proofTx), qr: proofUrl(proofTx) } : {}).filter((l) => l.pass);
    } catch { return []; }
  }, [kit, f, text, proofTx]);
  const l = layouts.length ? layouts[pick % layouts.length] : null;
  const bg = useMemo(() => ({ imageUrl: null, palette: kit ? palette(kit) : [], seed: 1 + pick }), [kit, pick]);
  const caption = proofTx ? `${text}\n\nCheck it on the chain: ${proofUrl(proofTx)}` : text;

  async function download() {
    if (!l || !kit) return;
    const blob = await layoutToPng(l, kit.logo.src, bg);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `lumeo-${l.format}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  if (!f || !f.text || !text.trim()) return <p className="py-24 text-center text-muted-foreground">This link has no words or format. Open <Link href="/studio" className="underline">Studio</Link> instead.</p>;
  if (!kit) return <p className="py-24 text-center text-sm text-muted-foreground" aria-live="polite">Reading the kit…</p>;

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-3">
        <div className="grid min-h-72 place-items-center rounded-3xl bg-[#0f0d0c] p-6 ring-1 ring-white/10">
          <div className={cn("w-full", l?.format === "story" && "max-w-xs", l?.format === "square" && "max-w-lg")}>
            {l ? <div className="overflow-hidden rounded-xl ring-1 ring-white/10"><LayoutSvg layout={l} logoSrc={kit.logo.src} bg={bg} label={text} /></div>
              : <p className="text-center text-sm text-amber-300">These words do not pass the six checks in this kit and format. Try them in Studio, shorter.</p>}
          </div>
        </div>
        {error && <p className="text-xs text-amber-300">{error}</p>}
      </div>
      <aside className="min-w-0 space-y-4">
        <div>
          <p className="font-mono text-xs tracking-wider text-muted-foreground uppercase">{f.name} · {kitName}</p>
          {l && <p className="mt-2 flex items-center gap-1.5 text-sm text-emerald-300"><LuShieldCheck aria-hidden="true" className="size-4" />Passes the six checks</p>}
        </div>
        <Button className="w-full rounded-full" disabled={!l} onClick={() => void download()}><LuDownload />Download PNG</Button>
        {layouts.length > 1 && <Button variant="secondary" className="w-full rounded-full" onClick={() => setPick(pick + 1)}><LuRefreshCw />Another layout</Button>}
        <div>
          <div className="flex items-center justify-between"><p className="text-sm font-medium">Caption</p>
            <button type="button" aria-label="Copy the caption" onClick={() => void navigator.clipboard.writeText(caption).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })} className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-white/[0.08] hover:text-foreground">
              {copied ? <LuCheck className="size-3.5 text-emerald-400" /> : <LuCopy className="size-3.5" />}
            </button>
          </div>
          <p className="mt-2 rounded-2xl bg-white/[0.03] p-3 text-sm whitespace-pre-line [overflow-wrap:anywhere] ring-1 ring-white/[0.06]">{caption}</p>
        </div>
        {proofTx && <Button variant="secondary" className="w-full rounded-full" asChild><Link href={proofPath(proofTx)}>Proof page<LuExternalLink /></Link></Button>}
        <Button variant="ghost" className="w-full rounded-full" asChild><Link href={`/studio?${new URLSearchParams({ text, format: f.id })}`}><LuWandSparkles />Edit in Studio</Link></Button>
      </aside>
    </div>
  );
}
