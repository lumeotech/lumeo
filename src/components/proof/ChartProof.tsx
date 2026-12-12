"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LuArrowUpRight, LuCircleCheck, LuLoaderCircle, LuTriangleAlert } from "react-icons/lu";
import { AGENT_CHAIN } from "@/lib/agent";
import { readChart } from "@/lib/chain-read";
import { chartWords, exactValue, METRIC_LABEL, parseChartQuery, symbolOf, type ChartData, type ChartSpec } from "@/lib/chart";
import ChartBars from "./ChartBars";

/**
 * /chart (update 22): the proof behind a chart card's QR. The link names a token, a block range, the number of bars
 * and the figure; this page reads those blocks again in the visitor's own browser and shows every bar's exact value.
 */
export default function ChartProof() {
  const [spec, setSpec] = useState<ChartSpec | null | undefined>(undefined);
  const [data, setData] = useState<ChartData | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const s = parseChartQuery(new URLSearchParams(window.location.search));
    setSpec(s);
    if (!s) return;
    const ac = new AbortController();
    readChart(s, { signal: ac.signal, onProgress: setProgress }).then(setData).catch((e) => { if (!ac.signal.aborted) setError((e as Error).message || "The chain could not be read."); });
    return () => ac.abort();
  }, []);

  if (spec === undefined) return null;
  if (spec === null) {
    return (
      <div className="rounded-2xl bg-white/[0.03] p-6 ring-1 ring-white/10">
        <p className="flex items-center gap-2 font-semibold"><LuTriangleAlert className="size-4 text-amber-300" />This is not a chart link.</p>
        <p className="mt-2 text-sm text-muted-foreground">A chart card&apos;s QR opens this page with its token, block range and figure. Make one in <Link href="/design" className="underline underline-offset-2">Design</Link>, in the Cards panel under Chart from the chain.</p>
      </div>
    );
  }

  const blocks = `${spec.from.toLocaleString("en-US")}–${spec.to.toLocaleString("en-US")}`;
  if (!data) {
    return (
      <div className="space-y-3 rounded-2xl bg-white/[0.03] p-6 ring-1 ring-white/10">
        {error ? (
          <>
            <p className="flex items-center gap-2 font-semibold"><LuTriangleAlert className="size-4 text-amber-300" />The chain could not be read just now.</p>
            <p className="text-sm text-muted-foreground">{error} Reload to try again.</p>
          </>
        ) : (
          <>
            <p className="flex items-center gap-2 font-semibold"><LuLoaderCircle className="size-4 animate-spin text-emerald-300" />Reading blocks {blocks} from {AGENT_CHAIN.name}…</p>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-emerald-400 transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} /></div>
            <p className="text-xs text-muted-foreground">In your browser, straight from the chain&apos;s public endpoint, 100 blocks at a time.</p>
          </>
        )}
      </div>
    );
  }

  const w = chartWords(data);
  const sym = symbolOf(data.token);
  const unit = spec.metric === "volume" ? ` ${sym}` : "";
  return (
    <div className="space-y-6">
      <div className="space-y-4 rounded-2xl bg-emerald-500/[0.06] p-6 ring-1 ring-emerald-400/20">
        <p className="flex items-center gap-2 text-sm font-semibold text-emerald-200"><LuCircleCheck className="size-4" />Read again from {AGENT_CHAIN.name}, just now, in your browser</p>
        <p className="font-heading text-3xl font-extrabold tracking-[-0.03em] sm:text-4xl">{w.headline}</p>
        <p className="text-sm text-muted-foreground">{w.support}</p>
        <ChartBars data={data} className="h-32 w-full text-emerald-300" />
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div><dt className="text-xs text-muted-foreground">Exact total ({METRIC_LABEL[spec.metric].toLowerCase()})</dt><dd className="font-mono break-all">{exactValue(spec.metric, data.total, data.token.decimals)}{unit}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Token</dt><dd><a href={`${AGENT_CHAIN.explorer}/token/${data.token.address}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 underline underline-offset-2">{data.token.name || sym}<LuArrowUpRight className="size-3" /></a> <span className="font-mono text-xs text-muted-foreground">{data.token.address.slice(0, 6)}…{data.token.address.slice(-4)}</span></dd></div>
          <div><dt className="text-xs text-muted-foreground">Blocks</dt><dd className="font-mono">{blocks}</dd></div>
        </dl>
        <p className="text-xs text-muted-foreground">If the card you scanned shows a different figure, it is not this chart.</p>
      </div>
      <div className="overflow-x-auto rounded-2xl ring-1 ring-white/10">
        <table className="w-full text-sm">
          <thead className="bg-white/[0.03] text-left text-xs text-muted-foreground"><tr><th className="px-4 py-2 font-medium">Bar</th><th className="px-4 py-2 font-medium">Blocks</th><th className="px-4 py-2 text-right font-medium">{METRIC_LABEL[spec.metric]}</th></tr></thead>
          <tbody>
            {data.buckets.map((b, i) => (
              <tr key={i} className="border-t border-white/[0.06]">
                <td className="px-4 py-2 font-mono text-xs">{i + 1}</td>
                <td className="px-4 py-2 font-mono text-xs">{b.from.toLocaleString("en-US")}–{b.to.toLocaleString("en-US")}</td>
                <td className="px-4 py-2 text-right font-mono text-xs break-all">{exactValue(spec.metric, b, data.token.decimals)}{unit}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-muted-foreground">Every figure here is a count or an exact sum of the token&apos;s Transfer logs in these blocks. Make a card like this in <Link href="/design" className="underline underline-offset-2">Design</Link>, in the Cards panel under Chart from the chain.</p>
    </div>
  );
}
