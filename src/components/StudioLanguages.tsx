"use client";

import { useEffect, useMemo, useState } from "react";
import { LuCheck, LuChevronDown, LuDownload, LuLanguages, LuX } from "react-icons/lu";
import type { Format } from "@/lib/formats";
import type { Kit } from "@/lib/kit";
import type { Layout } from "@/lib/layout";
import type { Parsed } from "@/lib/parse";
import { studioLanguages } from "@/lib/studio-languages";
import { langName, type LangId } from "@/lib/translate";
import { cn } from "@/lib/utils";
import LanguageRows, { readyLangs, rowOf, type LangRows } from "./LanguageRows";
import LayoutSvg from "./LayoutSvg";
import type { Background } from "./render";

/**
 * Languages in Studio (update 34): the post on screen in other languages in one step. Translate (or type), and every
 * language is planned at once in the same layout, through the same figure guard and the engine's checks; each shows
 * as a thumbnail, and one button downloads the original and every passing language as one ZIP.
 */
export default function StudioLanguages({ kit, format, parsed, original, seed, proof, qr, bg, ai, brand, onDownload }: {
  kit: Kit; format: Format; parsed: Parsed; original: Layout; seed: number; proof: string | null; qr: string | null; bg: Background;
  ai: boolean; brand: string;
  onDownload: (items: { name: string; layout: Layout }[], zipName: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [langs, setLangs] = useState<LangId[]>(["es", "ja", "ar"]);
  const [rows, setRows] = useState<LangRows>({});
  const source = useMemo(() => ({ headline: parsed.headline, support: parsed.support }), [parsed.headline, parsed.support]);
  // Other words: start over.
  useEffect(() => setRows({}), [source]);

  const ready = readyLangs(langs, rows, source, format.maxChars);
  const results = useMemo(
    () => studioLanguages(kit, format, parsed, original.variant, seed, { proof, qr }, ready.map((l) => ({ lang: l, words: rowOf(rows, source, l) }))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [kit, format, parsed, original.variant, seed, proof, qr, ready.join(","), rows, source],
  );
  const passing = results.filter((r) => r.layout);

  function download() {
    onDownload([
      ...(original.pass ? [{ name: `${format.id}-original`, layout: original }] : []),
      ...passing.map((r) => ({ name: `${format.id}-${r.lang}`, layout: r.layout! })),
    ], `languages-${format.id}`);
  }

  return (
    <div className="rounded-xl bg-white/[0.02] ring-1 ring-white/10">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-semibold">
        <LuLanguages className="size-4 text-orange-300" />Languages
        <span className="ml-auto font-mono text-[10px] font-normal text-muted-foreground">{passing.length ? `${passing.length} ready` : "14 languages"}</span>
        <LuChevronDown className={cn("size-4 text-muted-foreground transition", open && "rotate-180")} />
      </button>
      {open && (
        <div className="space-y-2.5 px-3 pb-3">
          <p className="text-[11px] leading-relaxed text-muted-foreground">This post in other languages, in the same layout: figures stay exactly as on the original, the proof line is never translated, and text never goes below the readable size. Arabic reads right to left; Japanese, Korean, Chinese, Hindi and Thai get a matching Noto face.</p>
          <LanguageRows source={source} maxChars={format.maxChars} format={format.id} brand={brand} ai={ai} langs={langs} onLangs={setLangs} rows={rows} onRows={setRows}
            resetKey={`${source.headline}|${source.support}`} />
          {results.length > 0 && (
            <ul className="grid grid-cols-2 gap-2">
              {results.map((r) => (
                <li key={r.lang} className="min-w-0 space-y-1">
                  {r.layout
                    ? <LayoutSvg layout={r.layout} logoSrc={kit.logo.src} bg={bg} label={`${langName(r.lang)} version`} className="w-full rounded-md ring-1 ring-white/10" />
                    : <div className="grid aspect-video place-items-center rounded-md bg-white/[0.03] ring-1 ring-rose-400/30"><LuX className="size-4 text-rose-300" /></div>}
                  <p className="flex items-start gap-1 text-[10px] leading-snug">
                    {r.layout ? <LuCheck className="mt-px size-3 shrink-0 text-emerald-400" /> : <LuX className="mt-px size-3 shrink-0 text-rose-400" />}
                    <span><span className="font-medium">{langName(r.lang)}</span> <span className="text-muted-foreground">{r.note}</span></span>
                  </p>
                </li>
              ))}
            </ul>
          )}
          <button type="button" onClick={download} disabled={!passing.length}
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-full bg-orange-500/90 text-xs font-medium text-black transition hover:bg-orange-400 disabled:opacity-40">
            <LuDownload className="size-3.5" />Download every language as ZIP ({passing.length + (original.pass ? 1 : 0)})
          </button>
        </div>
      )}
    </div>
  );
}
