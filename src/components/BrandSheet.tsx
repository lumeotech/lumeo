"use client";

import { useEffect, useState } from "react";
import { LuDownload, LuFileText, LuGrid2X2, LuLoaderCircle } from "react-icons/lu";
import { toast } from "sonner";
import type { Kit } from "@/lib/kit";
import { cn } from "@/lib/utils";
import { brandSheetPdf, drawBrandSheet, patternPng } from "./brand-sheet";
import { saveBlob, slug } from "./export";

/**
 * The auto brand sheet of a kit: a preview of the page and its downloads (PNG, PDF, the pattern presets). Takes a
 * plain Kit, so Studio and a Hub brand page can both show it (a Hub's kit goes through kitFromStored first).
 */
export default function BrandSheet({ kit, className, downloads = true }: { kit: Kit; className?: string; downloads?: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const key = JSON.stringify([kit.name, kit.ticker, kit.colors, kit.type, kit.logo, kit.rules]);

  useEffect(() => {
    let gone = false, made: string | null = null;
    setUrl(null);
    void drawBrandSheet(kit)
      .then((c) => new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png")))
      .then((b) => { if (b && !gone) { made = URL.createObjectURL(b); setUrl(made); } })
      .catch(() => { if (!gone) toast.error("The brand sheet could not be drawn. Check that the logo loads."); });
    return () => { gone = true; if (made) URL.revokeObjectURL(made); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is the kit's content
  }, [key]);

  const run = async (what: string, make: () => Promise<Blob>, name: string) => {
    setBusy(what);
    try { saveBlob(await make(), name); } catch { toast.error("That download failed. Try again."); } finally { setBusy(null); }
  };
  const base = slug(kit.name);
  const btn = "flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-xs ring-1 ring-white/15 transition hover:bg-white/[0.06] disabled:opacity-40";

  return (
    <div className={cn("space-y-3", className)}>
      <div className="overflow-hidden rounded-xl ring-1 ring-white/10" style={{ aspectRatio: "2400 / 1700" }}>
        {url ? <img src={url} alt={`${kit.name} brand sheet: logo construction, palette, type, pattern and applications`} className="block h-full w-full" />
          : <div className="grid h-full place-items-center text-xs text-muted-foreground" role="status"><LuLoaderCircle className="size-5 animate-spin" aria-label="Drawing the brand sheet" /></div>}
      </div>
      {downloads && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={cn(btn, "bg-white text-black ring-0 hover:bg-white/90")} disabled={!url} onClick={() => url && void fetch(url).then((r) => r.blob()).then((b) => saveBlob(b, `${base}-brand-sheet.png`))}>
            <LuDownload className="size-3.5" aria-hidden />PNG
          </button>
          <button type="button" className={btn} disabled={!url || !!busy} onClick={() => void run("pdf", () => brandSheetPdf(kit), `${base}-brand-sheet.pdf`)}>
            {busy === "pdf" ? <LuLoaderCircle className="size-3.5 animate-spin" aria-hidden /> : <LuFileText className="size-3.5" aria-hidden />}PDF
          </button>
          <button type="button" className={btn} disabled={!url || !!busy} onClick={() => void run("pattern", () => patternPng(kit), `${base}-pattern.png`)}>
            {busy === "pattern" ? <LuLoaderCircle className="size-3.5 animate-spin" aria-hidden /> : <LuGrid2X2 className="size-3.5" aria-hidden />}Pattern presets
          </button>
        </div>
      )}
    </div>
  );
}
