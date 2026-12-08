"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuClipboardCopy, LuLoaderCircle, LuMessageSquareText } from "react-icons/lu";
import { plainAlt, type Caption } from "@/lib/caption";
import { cn } from "@/lib/utils";

/**
 * Post text and alt text for a finished visual (update 19), shared by /studio, /design and /try. The alt text is there
 * at once, built from the words on the visual; "Write 3 captions" makes one AI call through the art director route,
 * which keeps only captions whose figures are exactly the visual's. Shown for a visual that passes every check.
 */

let configured: Promise<boolean> | null = null;
const aiConfigured = () => (configured ??= fetch("/api/ai/brief").then((r) => r.json()).then((x) => !!x.configured).catch(() => false));

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" aria-label={label} title={label}
      onClick={() => { void navigator.clipboard.writeText(text).then(() => { setDone(true); window.setTimeout(() => setDone(false), 1400); }).catch(() => undefined); }}
      className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md bg-white/[0.06] px-2 text-[11px] hover:bg-white/[0.1]">
      {done ? <LuCheck className="size-3.5 text-emerald-300" /> : <LuClipboardCopy className="size-3.5" />}{done ? "Copied" : "Copy"}
    </button>
  );
}

export default function CaptionPanel({ headline, support, formatId, formatName, brand, proof, pass, className }: {
  headline: string; support: string | null; formatId: string; formatName: string; brand?: string | null; proof?: boolean; pass: boolean; className?: string;
}) {
  const [ai, setAi] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<{ captions: Caption[]; alt: string; dropped: number } | null>(null);
  const key = `${headline}|${support ?? ""}|${formatId}|${brand ?? ""}|${proof ? 1 : 0}`;
  const keyRef = useRef(key);
  keyRef.current = key;
  const plain = useMemo(() => plainAlt(headline, support, { brand, format: formatName, proof }), [headline, support, brand, formatName, proof]);

  useEffect(() => { void aiConfigured().then(setAi); }, []);
  useEffect(() => { setOut(null); setError(null); }, [key]);

  async function write() {
    setBusy(true);
    setError(null);
    const asked = key;
    try {
      const r = await fetch("/api/ai/brief", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "caption", headline, support, format: formatId, brand: brand || undefined, proof: !!proof }) });
      const x = await r.json();
      if (asked !== keyRef.current) return; // the visual changed meanwhile
      if (!r.ok) setError(x.error ?? "The captions could not be written.");
      else setOut({ captions: x.captions, alt: x.alt, dropped: x.dropped ?? 0 });
    } catch {
      setError("The captions could not be written. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  const alt = out?.alt ?? plain;
  return (
    <section className={cn("space-y-2.5 rounded-2xl bg-white/[0.03] p-3 ring-1 ring-white/10", className)} aria-label="Post text and alt text">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold"><LuMessageSquareText className="size-3.5 text-orange-300" />Post text and alt text</p>
        {ai && pass && (
          <button type="button" onClick={() => void write()} disabled={busy}
            className="inline-flex h-7 items-center gap-1.5 rounded-md bg-orange-400/15 px-2.5 text-[11px] font-medium text-orange-200 ring-1 ring-orange-400/30 hover:bg-orange-400/25 disabled:opacity-60">
            {busy && <LuLoaderCircle className="size-3.5 animate-spin" />}{out ? "Write again" : "Write 3 captions"}
          </button>
        )}
      </div>
      {!pass ? (
        <p className="text-[11px] text-muted-foreground">Captions and alt text are written for a visual that passes every check.</p>
      ) : (
        <>
          {ai === false && <p className="text-[11px] text-muted-foreground">Captions need the AI art director, which is not set up on this deployment. The alt text below is ready.</p>}
          {error && <p className="text-[11px] text-amber-300">{error}</p>}
          {out && (
            <ul className="space-y-1.5">
              {out.captions.map((c) => (
                <li key={c.text} className="space-y-1 rounded-xl bg-black/20 p-2 ring-1 ring-white/[0.06]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] tracking-wide text-muted-foreground uppercase">{c.angle} · {c.text.length} chars</span>
                    <CopyButton text={c.text} label={`Copy the ${c.angle} caption`} />
                  </div>
                  <p className="text-[13px] leading-snug">{c.text}</p>
                </li>
              ))}
            </ul>
          )}
          {out && <p className="text-[10px] text-muted-foreground">Every figure in these captions is copied exactly from the visual{out.dropped ? `; ${out.dropped} option${out.dropped > 1 ? "s" : ""} that changed a figure ${out.dropped > 1 ? "were" : "was"} dropped` : ""}.</p>}
          <div className="space-y-1 rounded-xl bg-black/20 p-2 ring-1 ring-white/[0.06]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] tracking-wide text-muted-foreground uppercase">Alt text · add it to the image when you post</span>
              <CopyButton text={alt} label="Copy the alt text" />
            </div>
            <p className="text-[12px] leading-snug text-foreground/85">{alt}</p>
          </div>
        </>
      )}
    </section>
  );
}
