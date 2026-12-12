"use client";

import { useEffect, useState } from "react";
import { byok, BYOK_CHANGED, connect, disconnect, MODELS, setModel, usd, type Byok } from "@/lib/byok";

const link = "inline-flex min-h-11 items-center text-xs font-medium underline underline-offset-4 hover:text-foreground lg:min-h-8";

/** Under the AI art director: run the AI on your own OpenRouter credit, and what each answer really cost. */
export default function OwnKey() {
  const [b, setB] = useState<Byok | null>(null);
  useEffect(() => {
    const read = () => setB(byok());
    read();
    window.addEventListener(BYOK_CHANGED, read);
    window.addEventListener("storage", read);
    return () => { window.removeEventListener(BYOK_CHANGED, read); window.removeEventListener("storage", read); };
  }, []);
  if (!b) return <button type="button" onClick={() => void connect()} className={`${link} text-muted-foreground`}>Use your own OpenRouter credit</button>;
  return (
    <div className="space-y-1 text-xs text-muted-foreground">
      <div className="flex items-center gap-2">
        <label htmlFor="own-model" className="shrink-0">Your OpenRouter, with</label>
        <select id="own-model" value={b.model} onChange={(e) => setModel(e.target.value)} className="h-11 min-w-0 flex-1 rounded-lg bg-white/[0.06] px-2 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-orange-400/60 lg:h-8">
          {MODELS.map((m) => <option key={m.id} value={m.id} className="bg-[#141211]">{m.name}, {m.note}</option>)}
        </select>
      </div>
      <p aria-live="polite">{b.last === null ? "OpenRouter's price for each answer shows here." : `Last answer ${usd(b.last)}. ${b.calls} ${b.calls === 1 ? "call" : "calls"}, ${usd(b.usd)} in all.`}</p>
      <button type="button" onClick={disconnect} className={link}>Disconnect</button>
    </div>
  );
}
