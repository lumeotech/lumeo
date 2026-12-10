"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LuExternalLink, LuLoaderCircle, LuSparkles } from "react-icons/lu";
import { AGENT_CHAIN, displayFigure, exactUnits } from "@/lib/agent";
import { symbolOf, utcDate, utcTime, type TokenMeta } from "@/lib/chart";
import { parseTop, receivedBy, topWallets, TOP_CANDIDATES } from "@/lib/data-cards";
import { shortAddr } from "@/lib/pnl";

type Got = { token: TokenMeta; time: { from: number; to: number }; from: number; to: number; transfers: number; top: { address: string; amount: bigint }[]; skipped: number };

/** Reads a Leaderboard card's blocks again and ranks the receivers the same way. */
export default function TopProof() {
  const [got, setGot] = useState<Got | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const s = parseTop(new URLSearchParams(window.location.search));
    if (!s) { setError("That leaderboard link is not valid."); return; }
    const ac = new AbortController();
    (async () => {
      const { contractsAmong, readTransfers } = await import("@/lib/chain-read");
      const r = await readTransfers({ ...s, buckets: 12, metric: "transfers" }, { signal: ac.signal, onProgress: setProgress });
      const ranked = receivedBy(r.logs, s.token).slice(0, TOP_CANDIDATES);
      const contracts = await contractsAmong(ranked.map((x) => x.address), s.to, ac.signal);
      setGot({ token: r.token, time: r.time, from: s.from, to: s.to, transfers: r.logs.length, top: topWallets(ranked, contracts), skipped: ranked.filter((x) => contracts.has(x.address)).length });
    })().catch((e) => { if (!ac.signal.aborted) setError((e as Error).message); });
    return () => ac.abort();
  }, []);

  if (error) return <p role="alert" className="rounded-2xl bg-amber-400/[0.06] p-5 text-sm ring-1 ring-amber-400/25">{error}</p>;
  if (!got) return <p className="flex items-center gap-2 rounded-2xl bg-white/[0.03] p-5 text-sm ring-1 ring-white/10"><LuLoaderCircle className="size-4 animate-spin" />Reading blocks {Math.round(progress * 100)}%</p>;
  const sym = symbolOf(got.token);
  return (
    <>
      <section className="rounded-3xl bg-card p-6 ring-1 ring-white/10 sm:p-8">
        <p className="font-mono text-xs tracking-wider text-orange-300 uppercase">{sym} · top receivers</p>
        <ol className="mt-4 space-y-2">
          {got.top.map((r, i) => (
            <li key={r.address} className="flex items-baseline justify-between gap-4 rounded-xl bg-black/30 px-4 py-3 ring-1 ring-white/10">
              <span className="font-heading text-lg font-extrabold">{i + 1}</span>
              <a className="flex-1 font-mono text-sm underline underline-offset-2" href={`${AGENT_CHAIN.explorer}/address/${r.address}`} target="_blank" rel="noreferrer">{shortAddr(r.address)}<LuExternalLink aria-hidden="true" className="ml-1 inline size-3" /></a>
              <span className="text-right"><span className="font-semibold">{displayFigure(exactUnits(r.amount, got.token.decimals), 2)}</span> <span className="block font-mono text-[10px] text-muted-foreground">exact {exactUnits(r.amount, got.token.decimals)}</span></span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-xs text-muted-foreground">
          {got.transfers.toLocaleString("en-US")} transfers in blocks {got.from.toLocaleString("en-US")}–{got.to.toLocaleString("en-US")} ({utcTime(got.time.from)}–{utcTime(got.time.to)} UTC, {utcDate(got.time.to)}). Amounts received are summed per address; burn addresses and the token itself are left out, and so are addresses with contract code at the last block ({got.skipped} of the {TOP_CANDIDATES} biggest, such as pools and routers). Figures cut to two decimals, never rounded up.
        </p>
      </section>
      <Link href="/studio?card=leaderboard" className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1.5 text-xs font-medium ring-1 ring-white/10 hover:bg-white/[0.1]"><LuSparkles aria-hidden="true" className="size-3.5" />Make a Leaderboard card in your brand</Link>
    </>
  );
}
