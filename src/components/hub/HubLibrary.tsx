"use client";

import { useEffect, useState } from "react";
import { LuDownload } from "react-icons/lu";
import { PIXEL_LABEL, type PixelKind } from "@/lib/pixels";

type Item = { id: string; kind: PixelKind; url: string };

/**
 * Ready backgrounds: pictures holders' tabs drew in this brand's kit for the library (src/server/pixels/library.ts).
 * A download counts as a pick, and picked looks come back more often. Hidden while the brand has none.
 */
export default function HubLibrary({ slug, title = "Ready backgrounds", note = "Drawn in this kit by holders’ browsers at full size. Free to download; the ones people take most come back in new variations." }: { slug: string; title?: string; note?: string }) {
  const [items, setItems] = useState<Item[]>([]);
  useEffect(() => {
    let on = true;
    fetch(`/api/library?brand=${encodeURIComponent(slug)}`).then((r) => (r.ok ? r.json() : { items: [] })).then((j: { items?: Item[] }) => { if (on) setItems(j.items ?? []); }).catch(() => undefined);
    return () => { on = false; };
  }, [slug]);
  if (!items.length) return null;
  return (
    <section aria-labelledby="library">
      <h2 id="library" className="font-heading text-2xl font-extrabold tracking-tight">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{note}</p>
      <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {items.map((i) => (
          <li key={i.id} className="group relative overflow-hidden rounded-2xl bg-white/[0.03] ring-1 ring-white/[0.06]">
            {/* shortcut: the full-size file doubles as the thumbnail; add a small copy at save time if pages get heavy. */}
            {i.kind === "intro" ? (
              <video src={i.url} aria-label={`${PIXEL_LABEL[i.kind]} in this brand's kit`} muted loop playsInline autoPlay preload="metadata" className="aspect-square w-full object-cover" />
            ) : (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={i.url} alt={`${PIXEL_LABEL[i.kind]} in this brand's kit`} loading="lazy" decoding="async" className="aspect-square w-full object-cover" />
            )}
            <div className="flex items-center justify-between gap-2 p-3 text-xs">
              <span className="text-muted-foreground">{PIXEL_LABEL[i.kind]}</span>
              <a href={`${i.url}?dl=1`} download onClick={() => { fetch(i.url, { method: "POST" }).catch(() => undefined); }}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white/[0.06] px-3 font-medium text-foreground ring-1 ring-white/10 transition-colors hover:bg-white/[0.12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <LuDownload className="size-3.5" aria-hidden /> Download
              </a>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
