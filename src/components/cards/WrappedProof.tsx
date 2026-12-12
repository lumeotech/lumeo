"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LuExternalLink, LuLoaderCircle, LuSparkles } from "react-icons/lu";
import { AGENT_CHAIN } from "@/lib/agent";
import { NOT_ADVICE, shortAddr } from "@/lib/pnl";
import { dayText, parseWrapped, usdExact, usdShort } from "@/lib/wrapped";
import type { WrappedRead } from "@/lib/wrapped-read";

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 border-t border-white/[0.06] py-3 sm:grid-cols-[160px_1fr] sm:gap-4">
      <dt className="text-xs tracking-wide text-muted-foreground uppercase">{k}</dt>
      <dd className="min-w-0 text-sm">{children}</dd>
    </div>
  );
}

/** Reads a Wrapped card's year again in this browser and shows each figure the card prints, with every swap behind it. */
export default function WrappedProof() {
  const [read, setRead] = useState<WrappedRead | null>(null);
  const [step, setStep] = useState<string>("Starting…");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const s = parseWrapped(new URLSearchParams(window.location.search));
    if (!s) { setError("That Wrapped link is not valid."); return; }
    const ac = new AbortController();
    import("@/lib/wrapped-read")
      .then(({ readWrapped }) => readWrapped(s.wallet, { to: s.to, signal: ac.signal, onStep: setStep }))
      .then(setRead)
      .catch((e) => { if (!ac.signal.aborted) setError((e as Error).message); });
    return () => ac.abort();
  }, []);

  if (error) return <p role="alert" className="rounded-2xl bg-amber-400/[0.06] p-5 text-sm ring-1 ring-amber-400/25">{error}</p>;
  if (!read) return <p aria-live="polite" className="flex items-center gap-2 rounded-2xl bg-white/[0.03] p-5 text-sm ring-1 ring-white/10"><LuLoaderCircle className="size-4 animate-spin" />{step}</p>;
  const f = read.figures;
  const ex = (h: string) => `${AGENT_CHAIN.explorer}/tx/${h}`;
  return (
    <>
      <section className="rounded-3xl bg-card p-6 ring-1 ring-white/10 sm:p-8">
        <p className="font-mono text-xs tracking-wider text-orange-300 uppercase">{shortAddr(f.wallet)} · 2026 on Robinhood Chain</p>
        <dl className="mt-4">
          <Row k="Swaps">{f.swaps.toLocaleString("en-US")} of the {f.sent.toLocaleString("en-US")} transactions the wallet sent up to block {f.to.toLocaleString("en-US")}. A swap gives one token and gets another back (ETH included); transfers, approvals, wraps and liquidity moves are not swaps.</Row>
          <Row k="Most traded">{f.top ? `${f.top.symbol}, in ${f.top.count.toLocaleString("en-US")} swaps` : "None"}</Row>
          <Row k="Tokens traded">{f.tokens.toLocaleString("en-US")} different tokens (ETH and USDG count only when they are the thing bought or sold).</Row>
          <Row k="Volume">{f.volumeE6 !== null ? `${usdExact(f.volumeE6).replace(/^\+/, "")} (${usdShort(f.volumeE6)} on the card): each swap's USDG side, or its ETH side at ETH's price in the WETH/USDG pool holding the most USDG at that day's first swap, read at the swap's block.` : `Can't verify: the dollar size of ${f.unpriced} swap${f.unpriced === 1 ? "" : "s"} could not be read (no ETH or USDG side, or no pool price).`}</Row>
          <Row k="Days trading">{f.days.toLocaleString("en-US")} UTC days with at least one swap.</Row>
          <Row k="First swap">{f.first ? dayText(f.first) : "None"}</Row>
          <Row k="Best token">{f.best ? `${f.best.symbol}: ${usdExact(f.best.usdE6)} realized, at average cost, gas included for ETH trades; ETH turned into dollars at the last sell's block.` : "Can't verify: no token closed in profit with a price the chain could give."}</Row>
        </dl>
        <p className="mt-4 text-xs text-muted-foreground">How the swaps were found: the wallet&apos;s nonce (how many transactions it has sent) was read at past blocks, splitting the year wherever it grew, until every block it sent from was known; each of those blocks was read and its count checked against the nonce. {NOT_ADVICE}.</p>
      </section>
      <section className="rounded-3xl bg-card p-6 ring-1 ring-white/10 sm:p-8">
        <h2 className="font-heading text-lg font-bold">Every swap</h2>
        <ol className="mt-3 max-h-[480px] space-y-1 overflow-y-auto pr-1 font-mono text-[11px]">
          {read.swaps.map((s, i) => (
            <li key={s.tx} className="flex items-baseline justify-between gap-3 rounded-md bg-black/30 px-3 py-1.5 ring-1 ring-white/10">
              <span className="text-muted-foreground">{dayText(s.time)}</span>
              <span className="flex-1">{s.side} · block {s.block.toLocaleString("en-US")}</span>
              <span>{read.usd[i] !== null ? usdExact(read.usd[i]!).replace(/^\+/, "") : "no price"}</span>
              <a href={ex(s.tx)} target="_blank" rel="noreferrer" aria-label={`Swap ${s.tx.slice(0, 10)} on the explorer`} className="underline underline-offset-2">{s.tx.slice(0, 10)}…<LuExternalLink aria-hidden="true" className="ml-1 inline size-3" /></a>
            </li>
          ))}
        </ol>
      </section>
      <Link href="/studio?card=wrapped" className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1.5 text-xs font-medium ring-1 ring-white/10 hover:bg-white/[0.1]"><LuSparkles aria-hidden="true" className="size-3.5" />Make your own Wrapped card</Link>
    </>
  );
}
