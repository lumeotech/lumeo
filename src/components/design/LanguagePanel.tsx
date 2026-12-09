"use client";

import { useEffect, useMemo, useState } from "react";
import { LuCheck, LuLanguages, LuLoaderCircle, LuSparkles, LuX } from "react-icons/lu";
import { frameWordsOf, makeLanguages, type LangResult } from "@/lib/design/languages";
import type { Doc, FrameNode } from "@/lib/design/model";
import { formatById } from "@/lib/formats";
import type { Kit } from "@/lib/kit";
import { LANGS, langName, translationProblem, type LangId, type Words } from "@/lib/translate";
import { cn } from "@/lib/utils";
import { Section } from "./Panels";

const field = "h-7 w-full min-w-0 rounded-md bg-white/[0.05] px-2 text-[11px] ring-1 ring-white/10 outline-none focus:ring-orange-400/50";

/**
 * One visual in several languages (update 24): the selected frame's words in each language (by AI or typed), then a
 * checked copy of the frame per language, with what had to give way to make each one fit.
 */
export default function LanguagePanel({ doc, kit, frameId, ai, onChange, onSelect, onFocus }: {
  doc: Doc; kit: Kit; frameId: string | null; ai: boolean | null;
  onChange: (d: Doc) => void; onSelect: (ids: string[]) => void; onFocus: (ids: string[]) => void;
}) {
  const frame = frameId ? (doc.nodes[frameId] as FrameNode) : null;
  const source = useMemo(() => (frameId ? frameWordsOf(doc, frameId) : null), [doc, frameId]);
  const maxChars = frame?.format ? formatById(frame.format)?.maxChars ?? 64 : 80;
  const [langs, setLangs] = useState<LangId[]>(["id", "es", "pt"]);
  const [rows, setRows] = useState<Partial<Record<LangId, Words>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<LangResult[] | null>(null);
  // Another frame, other words: start over.
  useEffect(() => { setRows({}); setResults(null); setError(null); }, [frameId, source?.headline, source?.support]);

  if (!frame || !source) {
    return (
      <Section title="Languages">
        <p className="text-[11px] text-muted-foreground">{frame ? "This frame has no words of its own to translate." : "Select a frame to make it in other languages."}</p>
      </Section>
    );
  }

  const toggle = (l: LangId) => setLangs((ls) => (ls.includes(l) ? ls.filter((x) => x !== l) : ls.length < 6 ? [...ls, l] : ls));
  const row = (l: LangId): Words => rows[l] ?? { headline: "", support: source.support ? "" : null };
  const set = (l: LangId, patch: Partial<Words>) => setRows((r) => ({ ...r, [l]: { ...row(l), ...patch } }));
  const ready = langs.filter((l) => row(l).headline.trim() && !translationProblem(source, row(l), maxChars));

  async function translateAll() {
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/ai/brief", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "translate", headline: source!.headline, support: source!.support, langs, format: frame!.format ?? "post-16x9", brand: kit.name }) });
      const j = (await res.json()) as { translations?: { lang: LangId; headline: string; support: string | null }[]; missing?: LangId[]; error?: string };
      if (!res.ok || !j.translations) throw new Error(j.error ?? "The AI did not answer.");
      setRows((r) => ({ ...r, ...Object.fromEntries(j.translations!.map((t) => [t.lang, { headline: t.headline, support: t.support }])) }));
      if (j.missing?.length) setError(`No usable translation for ${j.missing.map(langName).join(", ")}: type ${j.missing.length > 1 ? "them" : "it"}, or try again.`);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  function make() {
    const r = makeLanguages(doc, kit, frame!.id, ready.map((l) => ({ lang: l, words: row(l) })));
    setResults(r.results);
    onChange(r.doc);
    onSelect([frame!.id]);
    onFocus([frame!.id, ...r.results.map((x) => x.id)]);
  }

  return (
    <Section title="Languages" aside={<span className="font-mono text-[10px] text-muted-foreground">{langs.length}/6</span>}>
      <div className="flex flex-wrap gap-1">
        {LANGS.map((l) => (
          <button key={l.id} type="button" onClick={() => toggle(l.id)} aria-pressed={langs.includes(l.id)}
            className={cn("h-6 rounded-full px-2 text-[10px] ring-1 transition", langs.includes(l.id) ? "bg-orange-500/15 text-orange-100 ring-orange-400/40" : "text-muted-foreground ring-white/10 hover:text-foreground")}>
            {l.name}
          </button>
        ))}
      </div>
      <button type="button" onClick={translateAll} disabled={!ai || busy || !langs.length}
        className="flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-white/[0.06] text-xs font-medium ring-1 ring-white/10 transition hover:bg-white/[0.1] disabled:opacity-40">
        {busy ? <LuLoaderCircle className="size-3.5 animate-spin" /> : <LuSparkles className="size-3.5" />}{ai === false ? "AI off here: type the words" : "Translate with AI"}
      </button>
      {langs.map((l) => {
        const w = row(l);
        const problem = w.headline.trim() ? translationProblem(source, w, maxChars) : null;
        return (
          <div key={l} className="space-y-1 rounded-md bg-white/[0.02] p-1.5 ring-1 ring-white/[0.06]">
            <p className="flex items-center justify-between text-[10px] text-muted-foreground"><span>{langName(l)}</span><span className="font-mono">{w.headline.trim().length}/{maxChars}</span></p>
            <input value={w.headline} onChange={(e) => set(l, { headline: e.target.value })} placeholder={source.headline} aria-label={`Headline in ${langName(l)}`} className={field} />
            {source.support !== null && <input value={w.support ?? ""} onChange={(e) => set(l, { support: e.target.value })} placeholder={source.support} aria-label={`Supporting line in ${langName(l)}`} className={field} />}
            {problem && <p className="text-[10px] text-amber-300">Not used: {problem}.</p>}
          </div>
        );
      })}
      <button type="button" onClick={make} disabled={!ready.length}
        className="flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-orange-500/90 text-xs font-medium text-black transition hover:bg-orange-400 disabled:opacity-40">
        <LuLanguages className="size-3.5" />Make {ready.length || ""} language frame{ready.length === 1 ? "" : "s"}
      </button>
      {error && <p className="text-[11px] text-amber-300">{error}</p>}
      {results && (
        <ul className="space-y-1">
          {results.map((x) => (
            <li key={x.id} className="flex items-start gap-1.5 text-[11px]">
              {x.pass ? <LuCheck className="mt-0.5 size-3 shrink-0 text-emerald-400" /> : <LuX className="mt-0.5 size-3 shrink-0 text-rose-400" />}
              <span>
                <span className="font-medium">{langName(x.lang)}</span>{" "}
                <span className="text-muted-foreground">{x.pass
                  ? [x.shrunk ? `text ${x.shrunk}% smaller to fit` : "fits as it is", x.fixed.length ? `auto-fixed: ${x.fixed.join(", ").toLowerCase()}` : null].filter(Boolean).join(", ")
                  : `${x.failing.map((c) => `${c.name.toLowerCase()}: ${c.detail}`).join("; ")}. Shorten the words, then Auto-fix.`}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-[11px] text-muted-foreground">Each language becomes a copy of this frame under it, with the six checks run. Words that run longer step down in size to keep the layout, never below the readable minimum; figures must stay exactly as on the original. Latin-script languages only, so the kit fonts draw every letter.</p>
    </Section>
  );
}
