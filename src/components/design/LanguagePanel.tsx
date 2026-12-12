"use client";

import { useEffect, useMemo, useState } from "react";
import { LuCheck, LuFileArchive, LuLanguages, LuLoaderCircle, LuX } from "react-icons/lu";
import { checkFrame } from "@/lib/design/checks";
import { flattenFrame, kitPalette } from "@/lib/design/flatten";
import { frameWordsOf, languageSet, makeLanguages, type LangResult } from "@/lib/design/languages";
import type { Doc, FrameNode } from "@/lib/design/model";
import { formatById } from "@/lib/formats";
import type { Kit } from "@/lib/kit";
import { langName, MAX_LANGS, type LangId } from "@/lib/translate";
import { saveBlob, slug, zipBlobs } from "../export";
import LanguageRows, { readyLangs, rowOf, type LangRows } from "../LanguageRows";
import { layoutToBlob } from "../render";
import { Section } from "./Panels";

/**
 * One visual in several languages (updates 24 and 34): the selected frame's words in each language (by AI or typed), then a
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
  const [rows, setRows] = useState<LangRows>({});
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<LangResult[] | null>(null);
  const [zipping, setZipping] = useState(false);
  const langFrames = useMemo(() => (frameId ? languageSet(doc, frameId) : []), [doc, frameId]);
  // Another frame, other words: start over.
  useEffect(() => { setRows({}); setResults(null); setError(null); }, [frameId, source?.headline, source?.support]);

  if (!frame || !source) {
    return (
      <Section title="Copy this frame into">
        <p className="text-xs text-muted-foreground">{frame ? "This frame has no words of its own to translate." : "Select a frame to make it in other languages."}</p>
      </Section>
    );
  }

  const ready = readyLangs(langs, rows, source, maxChars);

  // Download every language (update 34): the source frame and its latest copy per language, as PNGs in one ZIP.
  // A frame that does not pass its checks is left out and named, as the Export tab does.
  async function downloadAll() {
    setZipping(true); setError(null);
    try {
      const bg = { imageUrl: null, palette: kitPalette(kit), seed: 1 };
      const base = slug((doc.nodes[langFrames[0].id] as FrameNode).name.replace(/ · [A-Z]{2}$/, ""));
      const files: { name: string; blob: Blob }[] = [], left: string[] = [];
      for (const x of langFrames) {
        const rep = checkFrame(doc, kit, x.id);
        if (!rep.pass) { left.push(x.lang ? langName(x.lang) : "the original"); continue; }
        const { layout } = flattenFrame(doc, kit, x.id);
        files.push({ name: `${base}-${x.lang ?? "original"}.png`, blob: await layoutToBlob({ ...layout, checks: rep.checks, pass: true }, kit.logo.src, bg) });
      }
      if (files.length) saveBlob(await zipBlobs(files), `${base}-languages.zip`);
      if (left.length) setError(`Left out (checks not passing): ${left.join(", ")}. Auto-fix or shorten the words, then download again.`);
    } catch (e) { setError((e as Error).message || "The export failed."); } finally { setZipping(false); }
  }

  function make() {
    const r = makeLanguages(doc, kit, frame!.id, ready.map((l) => ({ lang: l, words: rowOf(rows, source!, l) })));
    setResults(r.results);
    onChange(r.doc);
    onSelect([frame!.id]);
    onFocus([frame!.id, ...r.results.map((x) => x.id)]);
  }

  return (
    <Section title="Copy this frame into" aside={<span className="font-mono text-[11px] text-muted-foreground">{langs.length}/{MAX_LANGS}</span>}>
      <LanguageRows source={source} maxChars={maxChars} format={frame.format ?? "post-16x9"} brand={kit.name} ai={ai} langs={langs} onLangs={setLangs} rows={rows} onRows={setRows}
        resetKey={`${frameId}|${source.headline}|${source.support}`} />
      <button type="button" onClick={make} disabled={!ready.length}
        className="flex h-8 max-md:h-11 w-full items-center justify-center gap-1.5 rounded-md bg-primary text-xs font-semibold text-primary-foreground transition hover:bg-white disabled:opacity-40">
        <LuLanguages className="size-3.5" />Make {ready.length || ""} language frame{ready.length === 1 ? "" : "s"}
      </button>
      <button type="button" onClick={downloadAll} disabled={langFrames.length < 2 || zipping}
        className="flex h-8 max-md:h-11 w-full items-center justify-center gap-1.5 rounded-md bg-white/[0.06] text-xs font-medium ring-1 ring-white/10 transition hover:bg-white/[0.1] disabled:opacity-40">
        {zipping ? <LuLoaderCircle className="size-3.5 animate-spin" /> : <LuFileArchive className="size-3.5" />}Download every language ({Math.max(0, langFrames.length - 1)}) as ZIP
      </button>
      {error && <p className="text-xs text-amber-300">{error}</p>}
      {results && (
        <ul className="space-y-1">
          {results.map((x) => (
            <li key={x.id} className="flex items-start gap-1.5 text-xs">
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
      <p className="text-xs text-muted-foreground">Each language becomes a copy of this frame under it, with the six checks run. Words that run longer step down in size to keep the layout, never below the readable minimum; figures must stay exactly as on the original, and chain text is never translated. Japanese, Korean, Chinese, Hindi, Thai and Arabic are drawn with a matching Noto face next to the kit's, loaded only when used; Arabic reads right to left.</p>
    </Section>
  );
}
