"use client";

import { useState } from "react";
import { LuCheck, LuClipboardCopy } from "react-icons/lu";
import { BADGE_ALT, BADGE_H, BADGE_W, badgeHtml, badgeImg, badgeMarkdown, badgePath, type BadgeTheme } from "@/lib/badge";
import { cn } from "@/lib/utils";

/** "Verified by Lumeo" (update 23): the badge for a project's own site, linking to this proof page, ready to copy. */
type Kind = "html" | "img" | "md";
const KINDS: { id: Kind; label: string; note: string }[] = [
  { id: "html", label: "HTML", note: "Draws the badge itself: no script, and nothing loads from Lumeo, so your visitors are not tracked." },
  { id: "img", label: "Image", note: "For site builders that strip inline SVG. The badge image loads from lumeo.technology." },
  { id: "md", label: "Markdown", note: "For READMEs and docs sites. The badge image loads from lumeo.technology." },
];

export default function BadgeSnippet({ tx }: { tx: string }) {
  const [theme, setTheme] = useState<BadgeTheme>("dark");
  const [kind, setKind] = useState<Kind>("html");
  const [copied, setCopied] = useState(false);
  const code = (kind === "html" ? badgeHtml : kind === "img" ? badgeImg : badgeMarkdown)(tx, theme);
  if (!code) return null;

  async function copy() {
    try {
      await navigator.clipboard.writeText(code!);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* the code stays selectable */ }
  }

  return (
    <div className="space-y-3 rounded-2xl bg-white/[0.03] p-5 ring-1 ring-white/10">
      <div role="radiogroup" aria-label="Badge theme" className="flex flex-wrap gap-3">
        {(["dark", "light"] as const).map((t) => (
          <button key={t} type="button" role="radio" aria-checked={theme === t} onClick={() => setTheme(t)}
            className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5 ring-1 transition", t === "dark" ? "bg-black/60" : "bg-[#F4F1EA]", theme === t ? "ring-2 ring-orange-400" : "ring-white/15 hover:ring-white/30")}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={badgePath(t)} alt={BADGE_ALT} width={BADGE_W} height={BADGE_H} />
            <span className={cn("text-xs", t === "dark" ? "text-muted-foreground" : "text-neutral-600")}>{t === "dark" ? "Dark" : "Light"}</span>
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2">
        <div role="tablist" aria-label="Snippet" className="flex rounded-md bg-white/[0.05] p-0.5">
          {KINDS.map((k) => (
            <button key={k.id} type="button" role="tab" aria-selected={kind === k.id} onClick={() => setKind(k.id)}
              className={cn("h-7 rounded px-3 text-xs transition", kind === k.id ? "bg-white/[0.12] text-foreground" : "text-muted-foreground hover:text-foreground")}>{k.label}</button>
          ))}
        </div>
        <button type="button" onClick={copy} className="inline-flex h-7 items-center gap-1 rounded-md bg-white/[0.06] px-2.5 text-xs hover:bg-white/[0.1]">
          {copied ? <LuCheck className="size-3.5 text-emerald-300" /> : <LuClipboardCopy className="size-3.5" />}{copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="max-h-40 overflow-auto rounded-lg bg-black/40 p-3 font-mono text-[11px] leading-relaxed break-all whitespace-pre-wrap text-muted-foreground ring-1 ring-white/10">{code}</pre>
      <p className="text-xs text-muted-foreground">{KINDS.find((k) => k.id === kind)!.note}</p>
    </div>
  );
}
