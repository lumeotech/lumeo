"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuDownload, LuLoaderCircle, LuSparkles, LuX } from "react-icons/lu";
import { aiPost, aiReady } from "@/lib/byok";
import { cardLanguages, cardNames, cardParts } from "@/lib/card-languages";
import type { CardSpec, CardStyle } from "@/lib/cards";
import type { Format } from "@/lib/formats";
import type { Kit } from "@/lib/kit";
import type { Layout } from "@/lib/layout";
import { NOT_CHECKED } from "@/lib/pnl";
import { langName, langRtl, MAX_PART, type LangId } from "@/lib/translate";
import { cn } from "@/lib/utils";
import { field, LangChips } from "../LanguageRows";
import LayoutSvg from "../LayoutSvg";
import type { Background } from "../render";

/** A card's words per language, in the order of cardParts. */
export type CardRows = Partial<Record<LangId, string[]>>;

/**
 * Languages for a card of words (countdown, partnership, recap, milestone): translate or type, pick a language to put
 * it on the stage, where every export works on it, or take the original and every passing language as one ZIP.
 */
export default function CardLanguages({ kit, format, spec, original, seed, style, dress, bg, brand, rows, onRows, shown, onShow, onDownload }: {
  kit: Kit; format: Format; spec: CardSpec; original: Layout; seed: number; style: Partial<CardStyle>; dress: (l: Layout) => Layout; bg: Background; brand: string | null;
  rows: CardRows; onRows: (change: (r: CardRows) => CardRows) => void;
  /** The language on the stage; null is the original. */
  shown: LangId | null; onShow: (l: LangId | null) => void;
  onDownload: (items: { name: string; layout: Layout }[]) => Promise<void>;
}) {
  const [langs, setLangs] = useState<LangId[]>(["es", "ja", "ar"]);
  const [ai, setAi] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<"translate" | "zip" | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { void aiReady().then(setAi); }, []);
  const parts = useMemo(() => cardParts(spec), [spec]);
  const texts = parts.map((p) => p.text), key = texts.join("\n");
  const keyRef = useRef(key);
  keyRef.current = key;
  useEffect(() => setError(null), [key]);

  const results = useMemo(
    () => cardLanguages(kit, format, spec, original.variant, seed, style, langs.filter((l) => rows[l]?.some((w) => w.trim())).map((lang) => ({ lang, words: rows[lang]! })))
      .map((r) => ({ ...r, layout: r.layout && dress(r.layout) })),
    [kit, format, spec, original.variant, seed, style, langs, rows, dress],
  );
  const passing = results.filter((r) => r.layout);

  async function translateAll() {
    setBusy("translate"); setError(null);
    try {
      const res = await aiPost("brief", { kind: "translate", parts: texts, names: cardNames(spec), langs, format: format.id, brand: brand ?? undefined });
      const j = (await res.json()) as { translations?: { lang: LangId; parts: string[] }[]; missing?: LangId[]; error?: string };
      if (key !== keyRef.current) return; // the card's words changed meanwhile
      if (!res.ok || !j.translations) throw new Error(j.error ?? "The AI did not answer.");
      onRows((r) => ({ ...r, ...Object.fromEntries(j.translations!.map((t) => [t.lang, t.parts])) }));
      if (j.missing?.length) setError(`No usable translation for ${j.missing.map(langName).join(", ")}: type ${j.missing.length > 1 ? "them" : "it"}, or try again.`);
    } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  }
  const set = (l: LangId, i: number, v: string) => onRows((r) => ({ ...r, [l]: texts.map((_, j) => (j === i ? v : r[l]?.[j] ?? "")) }));
  async function download() {
    setBusy("zip");
    await onDownload([...(original.pass ? [{ name: `${format.id}-original`, layout: original }] : []), ...passing.map((r) => ({ name: `${format.id}-${r.lang}`, layout: r.layout! }))]);
    setBusy(null);
  }

  const row = (l: LangId | null, layout: Layout | null, note: string, bad = false) => (
    <button type="button" aria-pressed={shown === l} aria-label={`${l ? langName(l) : "Original"}: ${note}`} disabled={!layout} onClick={() => onShow(l)}
      className={cn("flex w-full items-center gap-2.5 rounded-md p-1.5 text-left ring-1 transition", shown === l ? "bg-orange-400/10 ring-orange-400/40" : "ring-white/10 enabled:hover:bg-white/[0.06]")}>
      <span className="grid h-14 w-20 shrink-0 place-items-center [&_svg]:max-h-14">
        {layout ? <LayoutSvg layout={layout} logoSrc={kit.logo.src} bg={bg} label="" className="rounded-sm" /> : <span className="size-full rounded-sm bg-white/[0.04]" />}
      </span>
      <span className="min-w-0 text-[11px] leading-snug">
        <span className="flex items-center gap-1 font-medium">{layout ? <LuCheck className="size-3 shrink-0 text-emerald-400" aria-hidden /> : bad && <LuX className="size-3 shrink-0 text-rose-400" aria-hidden />}{l ? langName(l) : "Original"}</span>
        <span className="text-muted-foreground">{note}</span>
      </span>
    </button>
  );

  return (
    <section aria-label="Languages" className="space-y-2.5 border-t border-white/10 pt-4">
      <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">Languages</p>
      <p className="text-[11px] leading-relaxed text-muted-foreground">Only the words change. Figures, dates, times, tickers and project names stay exactly as you typed them, and so does anything written in capitals.{spec.proof.line === NOT_CHECKED && " The Self-reported badge has its own fixed wording in every language."}</p>
      <LangChips langs={langs} onLangs={(next) => { setLangs(next); if (shown && !next.includes(shown)) onShow(null); }} />
      <button type="button" onClick={() => void translateAll()} disabled={!ai || !!busy || !langs.length}
        className="flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-white/[0.06] text-xs font-medium ring-1 ring-white/10 transition hover:bg-white/[0.1] disabled:opacity-40 max-md:h-11">
        {busy === "translate" ? <LuLoaderCircle className="size-3.5 animate-spin" /> : <LuSparkles className="size-3.5" />}{ai === false ? "AI off here: type the words" : `Translate into ${langs.length} language${langs.length === 1 ? "" : "s"} with AI`}
      </button>
      {error && <p role="alert" className="text-[11px] text-amber-300">{error}</p>}
      {row(null, original, "as you typed it")}
      {langs.map((l) => {
        const r = results.find((x) => x.lang === l);
        return (
          <div key={l} className="space-y-1">
            {row(l, r?.layout ?? null, r?.note ?? "translate, or type the words below", !!r)}
            <details open={ai === false} className="px-1.5">
              <summary className="cursor-pointer py-1 text-[11px] text-muted-foreground hover:text-foreground">{langName(l)} words</summary>
              <div className="space-y-1.5 pb-1.5">
                {parts.map((p, i) => (
                  <label key={p.name} className="block space-y-0.5 text-[10px] text-muted-foreground">{p.text}
                    <input value={rows[l]?.[i] ?? ""} maxLength={MAX_PART} lang={l} dir={langRtl(l) ? "rtl" : "ltr"} onChange={(e) => set(l, i, e.target.value)} aria-label={`${p.name}, “${p.text}”, in ${langName(l)}`} className={field} />
                  </label>
                ))}
              </div>
            </details>
          </div>
        );
      })}
      <button type="button" onClick={() => void download()} disabled={!passing.length || !!busy}
        className="flex h-9 w-full items-center justify-center gap-1.5 rounded-full text-xs font-medium ring-1 ring-white/15 transition hover:bg-white/[0.06] disabled:opacity-40 max-md:h-11">
        {busy === "zip" ? <LuLoaderCircle className="size-3.5 animate-spin" /> : <LuDownload className="size-3.5" />}Download every language as ZIP ({passing.length + (original.pass ? 1 : 0)})
      </button>
    </section>
  );
}
