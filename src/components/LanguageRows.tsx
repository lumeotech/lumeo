"use client";

import { useEffect, useState } from "react";
import { LuLoaderCircle, LuSparkles } from "react-icons/lu";
import { aiPost } from "@/lib/byok";
import { LANGS, langName, langRtl, MAX_LANGS, translationProblem, type LangId, type Words } from "@/lib/translate";
import { cn } from "@/lib/utils";

export const field = "h-7 w-full max-md:h-11 min-w-0 rounded-md bg-white/[0.05] px-2 text-[11px] ring-1 ring-white/10 outline-none focus:ring-orange-400/50";

export type LangRows = Partial<Record<LangId, Words>>;

/** The words of one language row (empty until translated or typed). */
export const rowOf = (rows: LangRows, source: Words, l: LangId): Words => rows[l] ?? { headline: "", support: source.support ? "" : null };

/** The languages whose words pass the guard: figures exact, within the limit, in the language's own script. */
export const readyLangs = (langs: LangId[], rows: LangRows, source: Words, maxChars: number) =>
  langs.filter((l) => rowOf(rows, source, l).headline.trim() && !translationProblem(source, rowOf(rows, source, l), maxChars, l));

/** The languages to pick from, at most MAX_LANGS at a time. */
export function LangChips({ langs, onLangs }: { langs: LangId[]; onLangs: (l: LangId[]) => void }) {
  const toggle = (l: LangId) => onLangs(langs.includes(l) ? langs.filter((x) => x !== l) : langs.length < MAX_LANGS ? [...langs, l] : langs);
  return (
    <div className="flex flex-wrap gap-1">
      {LANGS.map((l) => (
        <button key={l.id} type="button" onClick={() => toggle(l.id)} aria-pressed={langs.includes(l.id)}
          className={cn("h-6 rounded-full px-2 text-[11px] max-md:h-10 max-md:px-3 max-md:text-xs ring-1 transition", langs.includes(l.id) ? "bg-orange-500/15 text-orange-100 ring-orange-400/40" : "text-muted-foreground ring-white/10 hover:text-foreground")}>
          {l.name}
        </button>
      ))}
    </div>
  );
}

/**
 * The language picker, "Translate with AI" and one editable row per language (updates 24 and 34), shared by Design's
 * Languages panel and Studio's. The AI's answers pass the server's guard; typed words pass the same guard here, and
 * a row that breaks it says why and is not used.
 */
export default function LanguageRows({ source, maxChars, format, brand, ai, langs, onLangs, rows, onRows, resetKey }: {
  source: Words; maxChars: number; format: string; brand: string; ai: boolean | null;
  langs: LangId[]; onLangs: (l: LangId[]) => void; rows: LangRows; onRows: (r: LangRows | ((r: LangRows) => LangRows)) => void;
  /** Changes when the source words change: errors are cleared. */
  resetKey: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setError(null), [resetKey]);

  const set = (l: LangId, patch: Partial<Words>) => onRows((r) => ({ ...r, [l]: { ...rowOf(r, source, l), ...patch } }));

  async function translateAll() {
    setBusy(true); setError(null);
    try {
      const res = await aiPost("brief", { kind: "translate", headline: source.headline, support: source.support, langs, format, brand });
      const j = (await res.json()) as { translations?: { lang: LangId; headline: string; support: string | null }[]; missing?: LangId[]; error?: string };
      if (!res.ok || !j.translations) throw new Error(j.error ?? "The AI did not answer.");
      onRows((r) => ({ ...r, ...Object.fromEntries(j.translations!.map((t) => [t.lang, { headline: t.headline, support: t.support }])) }));
      if (j.missing?.length) setError(`No usable translation for ${j.missing.map(langName).join(", ")}: type ${j.missing.length > 1 ? "them" : "it"}, or try again.`);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <div className="space-y-2">
      <LangChips langs={langs} onLangs={onLangs} />
      <button type="button" onClick={translateAll} disabled={!ai || busy || !langs.length}
        className="flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-white/[0.06] text-xs font-medium ring-1 ring-white/10 transition hover:bg-white/[0.1] disabled:opacity-40">
        {busy ? <LuLoaderCircle className="size-3.5 animate-spin" /> : <LuSparkles className="size-3.5" />}{ai === false ? "AI off here: type the words" : `Translate into ${langs.length} language${langs.length === 1 ? "" : "s"} with AI`}
      </button>
      {langs.map((l) => {
        const w = rowOf(rows, source, l);
        const problem = w.headline.trim() ? translationProblem(source, w, maxChars, l) : null;
        const dir = langRtl(l) ? "rtl" : "ltr";
        return (
          <div key={l} className="space-y-1 rounded-md bg-white/[0.02] p-1.5 ring-1 ring-white/[0.06]">
            <p className="flex items-center justify-between text-[10px] text-muted-foreground"><span>{langName(l)}</span><span className="font-mono">{w.headline.trim().length}/{maxChars}</span></p>
            <input value={w.headline} lang={l} dir={dir} onChange={(e) => set(l, { headline: e.target.value })} placeholder={source.headline} aria-label={`Headline in ${langName(l)}`} className={field} />
            {source.support !== null && <input value={w.support ?? ""} lang={l} dir={dir} onChange={(e) => set(l, { support: e.target.value })} placeholder={source.support} aria-label={`Supporting line in ${langName(l)}`} className={field} />}
            {problem && <p className="text-[10px] text-amber-300">Not used: {problem}.</p>}
          </div>
        );
      })}
      {error && <p className="text-[11px] text-amber-300">{error}</p>}
    </div>
  );
}
