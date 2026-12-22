"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { LuCheck, LuCopy, LuTerminal } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ansiSpans, WIDTHS, type Span, type TermWidth } from "@/lib/term";
import { cn } from "@/lib/utils";

type Shown = { key: string; status: number; lines: Span[][] };

// Fonts that carry the block elements (▀ ▄ █) at the same width as letters; the site's own mono face lacks them.
const TERM_FONT = `"Cascadia Mono", "Cascadia Code", Consolas, ui-monospace, "SF Mono", Menlo, "DejaVu Sans Mono", "Liberation Mono", monospace`;

const curlLine = (slug: string, w: TermWidth) => `curl lumeo.technology/t/${slug}${w === 80 ? "" : `?w=${w}`}`;

function Line({ spans }: { spans: Span[] }) {
  if (!spans.length) return <div>{" "}</div>;
  return (
    <div>
      {spans.map((s, i) => (
        <span key={i} style={{ color: s.fg ?? undefined, backgroundColor: s.bg ?? undefined, fontWeight: s.bold ? 700 : undefined, opacity: s.dim ? 0.6 : undefined, textDecoration: s.underline ? "underline" : undefined }}>{s.text}</span>
      ))}
    </div>
  );
}

export default function Term({ slug, initialWidth }: { slug: string; initialWidth: TermWidth }) {
  const router = useRouter(), inputId = useId();
  const [w, setW] = useState<TermWidth>(initialWidth);
  const [shown, setShown] = useState<Shown | null>(null);
  const [copied, setCopied] = useState(false);
  const [other, setOther] = useState("");
  const key = `${slug}:${w}`;

  // The same text curl gets, asked as a script would (no text/html), in color.
  useEffect(() => {
    let gone = false;
    fetch(`/t/${slug}?w=${w}&color=1`, { headers: { accept: "text/plain" } })
      .then(async (r) => ({ status: r.status, text: await r.text() }))
      .catch(() => ({ status: 0, text: "Could not reach Lumeo. Check the connection and try again.\n" }))
      .then(({ status, text }) => { if (!gone) setShown({ key, status, lines: text.replace(/\n$/, "").split("\n").map(ansiSpans) }); });
    return () => { gone = true; };
  }, [slug, w, key]);

  function pickWidth(n: TermWidth) {
    setW(n);
    const u = new URL(window.location.href);
    if (n === 80) u.searchParams.delete("w"); else u.searchParams.set("w", String(n));
    window.history.replaceState(null, "", u);
  }

  async function copy() {
    try { await navigator.clipboard.writeText(curlLine(slug, w)); setCopied(true); window.setTimeout(() => setCopied(false), 1600); }
    catch { toast.error("The browser did not allow copying. Select the line and copy it by hand."); }
  }

  function go(e: React.FormEvent) {
    e.preventDefault();
    const s = other.trim().toLowerCase().replace(/^\$/, "");
    if (!/^[a-z0-9-]{2,42}$/.test(s)) { toast.error("Use a Hub name, a token address (0x…) or a symbol."); return; }
    router.push(`/t/${s}${w === 80 ? "" : `?w=${w}`}`);
  }

  const ready = shown?.key === key;
  return (
    <>
      <div className="max-w-3xl">
        <p className="font-mono text-xs font-semibold tracking-[0.18em] text-muted-foreground uppercase">Brand in the terminal</p>
        <h1 className="mt-3 font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em] sm:text-6xl">
          Your brand,<br />
          <span className="bg-[linear-gradient(90deg,#FFB627,#FF6B35_34%,#E0348C_68%,#7B3FE4)] bg-clip-text text-transparent">in any terminal.</span>
        </h1>
        <p className="mt-5 text-[15px] leading-relaxed text-muted-foreground sm:text-base">
          One command prints a brand&apos;s logo, name and colors right where developers live. It works for every official Hub, every Robinhood Chain Hub page and Lumeo itself. Scripts and AI agents get the same card as plain text.
        </p>
      </div>

      <div className="mt-9 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl bg-secondary/60 pr-1.5 pl-4 ring-1 ring-white/10">
          <LuTerminal aria-hidden="true" className="size-4 shrink-0 text-orange-300" />
          <code className="min-w-0 flex-1 truncate font-mono text-sm" title={curlLine(slug, w)}>{curlLine(slug, w)}</code>
          <Button type="button" variant="secondary" className="h-9 shrink-0 px-3" onClick={() => void copy()} aria-label="Copy the curl line">
            {copied ? <LuCheck aria-hidden="true" /> : <LuCopy aria-hidden="true" />}{copied ? "Copied" : "Copy"}
          </Button>
        </div>
        <div role="radiogroup" aria-label="Terminal width in columns" className="flex h-11 shrink-0 items-center gap-1 self-start rounded-xl bg-secondary/60 p-1 ring-1 ring-white/10 lg:self-auto">
          {WIDTHS.map((n) => (
            <button key={n} type="button" role="radio" aria-checked={w === n} onClick={() => pickWidth(n)}
              className={cn("h-9 min-w-14 rounded-lg px-3 font-mono text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none", w === n ? "bg-foreground text-background" : "text-muted-foreground hover:bg-white/[0.06] hover:text-foreground")}>
              {n}
            </button>
          ))}
        </div>
      </div>

      {/* The window: a chrome bezel round a black glass screen. */}
      <div className="mt-6 rounded-[18px] bg-[linear-gradient(155deg,#fafafa_0%,#71717a_18%,#e4e4e7_38%,#3f3f46_62%,#d4d4d8_82%,#52525b_100%)] p-[1.5px] shadow-[0_40px_90px_-40px_rgba(0,0,0,0.9)]">
        <div className="overflow-hidden rounded-[16.5px] bg-[#0B0A0A]">
          <div className="flex h-10 items-center justify-between gap-3 border-b border-white/[0.08] bg-[linear-gradient(180deg,rgba(255,255,255,0.08),rgba(255,255,255,0))] px-4 font-mono text-xs text-zinc-400">
            <span className="truncate">lumeo.technology/t/{slug}</span>
            <span className="shrink-0">{w} columns</span>
          </div>
          <div className="@container px-3 py-4 sm:px-5 sm:py-5">
            <pre aria-label={`What ${curlLine(slug, w)} prints`} aria-busy={!ready}
              className="overflow-x-auto leading-[1.15] text-zinc-200"
              style={{ fontFamily: TERM_FONT, fontSize: `min(15px, calc(100cqw / ${(w * 0.62).toFixed(1)}))` }}>
              <div><span className="text-orange-300">$</span> <span className="text-zinc-400">{curlLine(slug, w)}</span></div>
              {ready && shown.lines.map((l, i) => <Line key={i} spans={l} />)}
              <div><span className="text-orange-300">$</span> <span aria-hidden="true" className="inline-block motion-safe:animate-pulse">▍</span></div>
            </pre>
          </div>
        </div>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_minmax(0,22rem)]">
        <ul className="space-y-2.5 text-sm leading-relaxed text-muted-foreground">
          <li><code className="font-mono text-foreground">?w=40</code> or <code className="font-mono text-foreground">?w=120</code> fits a narrow or a wide terminal. The default is 80 columns.</li>
          <li>Colors go to curl, Wget, HTTPie, xh and PowerShell. Everything else gets plain text; <code className="font-mono text-foreground">?color=1</code> or <code className="font-mono text-foreground">?color=0</code> decides.</li>
          <li>On Windows PowerShell, type <code className="font-mono text-foreground">curl.exe</code>, since plain <code className="font-mono text-foreground">curl</code> there is another command.</li>
          <li>The logo needs a terminal with truecolor (most current ones). Only the brand&apos;s public kit is printed.</li>
        </ul>
        <form onSubmit={go} className="flex flex-col gap-2">
          <label htmlFor={inputId} className="text-sm font-medium">Another brand</label>
          <div className="flex gap-2">
            <input id={inputId} value={other} onChange={(e) => setOther(e.target.value)} placeholder="Hub, 0x address or symbol" autoComplete="off" spellCheck={false}
              className="h-11 min-w-0 flex-1 rounded-xl bg-secondary/60 px-4 font-mono text-sm ring-1 ring-white/10 placeholder:text-muted-foreground/70 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none" />
            <Button type="submit" className="h-11 px-5">Show</Button>
          </div>
        </form>
      </div>
    </>
  );
}
