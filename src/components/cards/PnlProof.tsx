"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LuExternalLink, LuLoaderCircle, LuSparkles } from "react-icons/lu";
import { AGENT_CHAIN } from "@/lib/agent";
import { verifiedWords } from "@/lib/pnl-card";
import { NOT_ADVICE, shortAddr, signedUnits } from "@/lib/pnl";
import type { PnlRead } from "@/lib/pnl-read";

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 border-t border-white/[0.06] py-3 sm:grid-cols-[160px_1fr] sm:gap-4">
      <dt className="text-xs tracking-wide text-muted-foreground uppercase">{k}</dt>
      <dd className="min-w-0 text-sm break-all">{children}</dd>
    </div>
  );
}

/** Reads a PnL card's trades again in this browser and shows every figure the card prints, with how it was worked out. */
export default function PnlProof({ hashes }: { hashes: string[] }) {
  const [read, setRead] = useState<PnlRead | null>(null);
  const [step, setStep] = useState<string | null>("Starting…");
  const [error, setError] = useState<string | null>(null);
  const [holding, setHolding] = useState<bigint | null>(null);
  useEffect(() => {
    const ac = new AbortController();
    import("@/lib/pnl-read")
      .then(({ readPnl }) => readPnl(hashes, { signal: ac.signal, onStep: setStep }))
      .then(async (r) => {
        setRead(r); setStep(null);
        const { holdingOf } = await import("@/lib/pnl-read");
        setHolding(await holdingOf(r.pnl.token, r.pnl.wallet, ac.signal).catch(() => null));
      })
      .catch((e) => { if (!ac.signal.aborted) { setError((e as Error).message); setStep(null); } });
    return () => ac.abort();
  }, [hashes]);

  if (error) return <p role="alert" className="rounded-2xl bg-amber-400/[0.06] p-5 text-sm ring-1 ring-amber-400/25">{error}</p>;
  if (!read) return <p className="flex items-center gap-2 rounded-2xl bg-white/[0.03] p-5 text-sm ring-1 ring-white/10"><LuLoaderCircle className="size-4 animate-spin" />{step}</p>;

  const w = verifiedWords(read);
  const p = read.pnl, gain = p.net >= 0n;
  const q = read.quote, t = read.token;
  return (
    <>
      <section className="rounded-3xl bg-card p-6 ring-1 ring-white/10 sm:p-8">
        <p className="font-mono text-xs tracking-wider text-orange-300 uppercase">{t.symbol} · realized PnL</p>
        <div className="mt-4 rounded-2xl bg-black/30 p-5 ring-1 ring-white/10">
          <p className="text-xs text-muted-foreground">The card must read</p>
          <p className={`mt-1 font-heading text-4xl font-extrabold tracking-tight sm:text-5xl ${gain ? "text-emerald-300" : "text-red-300"}`}>{w.pct}</p>
          <p className="mt-1 text-lg font-semibold">{w.pnl} {q.symbol}{w.usd ? ` · ≈ ${w.usd}` : ""}</p>
          <p className="mt-2 text-xs text-muted-foreground">Cut toward zero, never rounded up. Net after fees{q.symbol === "ETH" ? ", gas included" : ""}; partial sells use the average cost of what was bought.</p>
        </div>
        <dl className="mt-6">
          <Row k="Wallet">{shortAddr(p.wallet)} <span className="text-muted-foreground">(the sender of every trade)</span></Row>
          <Row k="Bought">{signedUnits(p.bought, t.decimals, 4, false)} {t.symbol} for {signedUnits(p.cost, q.decimals, 6, false)} {q.symbol}</Row>
          <Row k="Sold">{signedUnits(p.sold, t.decimals, 4, false)} {t.symbol} for {signedUnits(p.proceeds, q.decimals, 6, false)} {q.symbol}</Row>
          {p.held > 0n && <Row k="Left after these trades">{signedUnits(p.held, t.decimals, 4, false)} {t.symbol} (not counted)</Row>}
          <Row k="Holds now">{holding === null ? "Reading…" : holding === 0n ? `None: the wallet holds no ${t.symbol} now` : `${signedUnits(holding, t.decimals, 4, false)} ${t.symbol}, read just now`}</Row>
          <Row k="Entry → exit">{w.entry} → {w.exit} {q.symbol} per {t.symbol}</Row>
          {q.symbol === "ETH" && <Row k="Gas">{signedUnits(p.gasWei, 18, 6, false)} ETH, subtracted</Row>}
          {w.usd && <Row k="In USD">{w.usd} {read.usdNote}</Row>}
          <Row k="Held">{w.held}, closed {w.date} (UTC)</Row>
          <Row k="Token"><a className="underline underline-offset-2" href={`${AGENT_CHAIN.explorer}/token/${t.address}`} target="_blank" rel="noreferrer">{t.symbol}</a></Row>
          <Row k="Trades">
            <ul className="space-y-1">
              {p.trades.map((x) => (
                <li key={x.tx} className="font-mono text-xs">
                  <span className={x.side === "buy" ? "text-emerald-300" : "text-red-300"}>{x.side}</span> · block {x.block.toLocaleString("en-US")} · <a className="underline underline-offset-2" href={`${AGENT_CHAIN.explorer}/tx/${x.tx}`} target="_blank" rel="noreferrer">{x.tx.slice(0, 10)}…{x.tx.slice(-6)}<LuExternalLink aria-hidden="true" className="ml-0.5 inline size-3" /></a>
                </li>
              ))}
            </ul>
          </Row>
        </dl>
      </section>
      <p className="rounded-2xl bg-white/[0.03] p-5 text-xs text-muted-foreground ring-1 ring-white/10">{NOT_ADVICE}. This page shows what past trades made; it says nothing about what anything will do next.</p>
      <Link href="/studio?card=pnl" className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1.5 text-xs font-medium ring-1 ring-white/10 hover:bg-white/[0.1]"><LuSparkles aria-hidden="true" className="size-3.5" />Make a PnL card in your brand</Link>
    </>
  );
}
