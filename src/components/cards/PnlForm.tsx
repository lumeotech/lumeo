"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { LuLink2, LuLoaderCircle, LuPencil, LuShieldCheck } from "react-icons/lu";
import type { CardSpec } from "@/lib/cards";
import { isTxHash } from "@/lib/agent";
import { manualWords, PNL_EXAMPLE, pnlSpec, verifiedWords, type ManualInput } from "@/lib/pnl-card";
import { pnlPath, MAX_TRADES } from "@/lib/pnl";
import type { PnlRead } from "@/lib/pnl-read";
import { cn } from "@/lib/utils";


const field = "h-8 w-full rounded-md bg-white/[0.05] px-2 text-xs ring-1 ring-white/10 outline-none focus:ring-orange-400/50";

/**
 * The PnL card's inputs (update 31). From the chain: the buy and sell transactions (2–4 hashes, the wallet is their
 * sender), read in this browser from Robinhood Chain; every figure on the card is then the chain's, and the card
 * carries a proof QR to a page that reads them again. Typed: the maker's own numbers, marked "Not checked onchain",
 * with no QR. Nothing is sent to Lumeo's server or stored.
 */
export default function PnlForm({ onSpec, compact, startTyped }: { onSpec: (s: CardSpec | null) => void; compact?: boolean; startTyped?: boolean }) {
  const [mode, setMode] = useState<"chain" | "typed">(startTyped ? "typed" : "chain");
  const [hashes, setHashes] = useState("");
  const [showWallet, setShowWallet] = useState(false);
  const [showHolds, setShowHolds] = useState(false);
  const [holding, setHolding] = useState<bigint | null>(null);
  const [read, setRead] = useState<PnlRead | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [m, setM] = useState<ManualInput>(PNL_EXAMPLE);
  const abort = useRef<AbortController | null>(null);

  const list = useMemo(() => hashes.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean), [hashes]);
  const valid = list.length >= 2 && list.length <= MAX_TRADES && list.every(isTxHash);

  const typed = useMemo(() => manualWords(m), [m]);
  const spec = useMemo((): CardSpec | null => {
    if (mode === "chain") return read ? pnlSpec(verifiedWords({ ...read, holding: showHolds ? holding : null }, showWallet)) : null;
    return "error" in typed ? null : pnlSpec(typed);
  }, [mode, read, showWallet, showHolds, holding, typed]);
  useEffect(() => { onSpec(spec); }, [spec, onSpec]);

  // What the wallet holds of the token now, read once per set of trades when the maker asks for it on the card.
  useEffect(() => {
    setHolding(null);
    if (!read || !showHolds) return;
    const ac = new AbortController();
    import("@/lib/pnl-read").then(({ holdingOf }) => holdingOf(read.pnl.token, read.pnl.wallet, ac.signal)).then(setHolding).catch(() => undefined);
    return () => ac.abort();
  }, [read, showHolds]);

  async function readChain() {
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    setError(null); setRead(null);
    try {
      const { readPnl } = await import("@/lib/pnl-read");
      setRead(await readPnl(list, { signal: ac.signal, onStep: setStep }));
    } catch (e) {
      if (!ac.signal.aborted) setError((e as Error).message);
    } finally {
      if (abort.current === ac) setStep(null);
    }
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-1 rounded-full bg-black/30 p-1 ring-1 ring-white/10" role="tablist" aria-label="Where the numbers come from">
        {([["chain", "From the chain", LuShieldCheck], ["typed", "Type it", LuPencil]] as const).map(([v, label, Icon]) => (
          <button key={v} type="button" role="tab" aria-selected={mode === v} onClick={() => setMode(v)}
            className={cn("flex items-center justify-center gap-1.5 rounded-full px-2 py-1.5 text-xs transition", mode === v ? "bg-white text-black" : "text-muted-foreground hover:text-foreground")}>
            <Icon className="size-3.5" />{label}
          </button>
        ))}
      </div>

      {mode === "chain" ? (
        <div className="space-y-2">
          <label className="block text-[11px] text-muted-foreground" htmlFor="pnl-hashes">Your buy and sell transactions on Robinhood Chain, one per line (2 to {MAX_TRADES})</label>
          <textarea id="pnl-hashes" value={hashes} onChange={(e) => setHashes(e.target.value)} rows={compact ? 3 : 4} spellCheck={false} placeholder={"0x… (the buy)\n0x… (the sell)"}
            className="w-full resize-none rounded-md bg-white/[0.05] px-2 py-1.5 font-mono text-[11px] ring-1 ring-white/10 outline-none focus:ring-orange-400/50" />
          <button type="button" disabled={!valid || !!step} onClick={() => void readChain()}
            className="flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-orange-500 text-xs font-semibold text-black transition hover:bg-orange-400 disabled:opacity-40">
            {step ? <LuLoaderCircle className="size-3.5 animate-spin" /> : <LuLink2 className="size-3.5" />}{step ?? "Read the trades"}
          </button>
          {error && <p role="alert" className="rounded-md bg-red-500/10 px-2.5 py-2 text-[11px] text-red-200 ring-1 ring-red-400/20">{error}</p>}
          {read && (
            <div className="space-y-1 rounded-md bg-emerald-500/[0.07] px-2.5 py-2 text-[11px] ring-1 ring-emerald-400/20">
              <p className="font-semibold text-emerald-100">{read.token.symbol}: {read.pnl.trades.length} trades read from the chain</p>
              <p className="text-emerald-200/70">Net after fees{read.quote.symbol === "ETH" ? " (gas included)" : ""}, average cost for partial sells.{read.usdNote ? ` USD ${read.usdNote}.` : " No onchain USD price for this quote."}</p>
              <Link href={pnlPath(read.hashes)} target="_blank" className="inline-block text-emerald-200 underline underline-offset-2">Open the proof page</Link>
            </div>
          )}
          <label className="flex items-start gap-2 text-[11px] text-muted-foreground">
            <input type="checkbox" checked={showWallet} onChange={(e) => setShowWallet(e.target.checked)} className="mt-0.5 accent-orange-500" />
            <span>Show the wallet on the card, shortened. Only for your own wallet.</span>
          </label>
          <label className="flex items-start gap-2 text-[11px] text-muted-foreground">
            <input type="checkbox" checked={showHolds} onChange={(e) => setShowHolds(e.target.checked)} className="mt-0.5 accent-orange-500" />
            <span>Show whether the wallet still holds {read?.token.symbol ?? "the token"}, read from the chain now.{showHolds && read && holding === null ? " Reading…" : ""}</span>
          </label>
          <p className="text-[10px] leading-relaxed text-muted-foreground">Read in this browser from Robinhood Chain; nothing is sent to Lumeo or stored. The proof QR opens a page that reads the same trades again.</p>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-1.5">
            {([["token", "Token"], ["quote", "Paid in"], ["entry", "Entry price"], ["exit", "Exit price"], ["amount", "Amount"], ["held", "Held"]] as const).map(([key, label]) => (
              <label key={key} className="space-y-1 text-[10px] text-muted-foreground">{label}
                <input value={m[key]} onChange={(e) => setM({ ...m, [key]: e.target.value })} maxLength={24} className={field} inputMode={key === "entry" || key === "exit" || key === "amount" ? "decimal" : undefined} />
              </label>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <label className="space-y-1 text-[10px] text-muted-foreground">Side
              <select value={m.side ?? "spot"} onChange={(e) => setM({ ...m, side: e.target.value as ManualInput["side"] })} className={field}>
                <option value="spot">Spot</option><option value="long">Long</option><option value="short">Short</option>
              </select>
            </label>
            <label className="space-y-1 text-[10px] text-muted-foreground">Leverage
              <input value={m.leverage ?? ""} onChange={(e) => setM({ ...m, leverage: e.target.value })} maxLength={5} inputMode="decimal" placeholder="1"
                disabled={!m.side || m.side === "spot"} className={cn(field, "disabled:opacity-40")} />
            </label>
          </div>
          <label className="block space-y-1 text-[10px] text-muted-foreground">Date
            <input value={m.date} onChange={(e) => setM({ ...m, date: e.target.value })} maxLength={20} className={field} />
          </label>
          {"error" in typed && <p role="alert" className="text-[11px] text-amber-300">{typed.error}</p>}
          <p className="text-[10px] leading-relaxed text-muted-foreground">Typed numbers are your own: the card says “Not checked onchain” and has no QR.</p>
        </div>
      )}
      <p className="text-[10px] text-muted-foreground">Every PnL card carries “Not financial advice”.</p>
    </div>
  );
}
