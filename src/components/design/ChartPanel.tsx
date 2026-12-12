"use client";

import { useRef, useState } from "react";
import { LuChartColumn, LuLoaderCircle } from "react-icons/lu";
import { latestSpec, readChart } from "@/lib/chain-read";
import { BUCKETS, CHART_METRICS, chartWords, EXAMPLE_TOKEN, METRIC_LABEL, WINDOWS, type ChartData, type ChartMetric } from "@/lib/chart";
import { CHART_FORMATS, chartFrame } from "@/lib/design/chart-frame";
import type { Doc } from "@/lib/design/model";
import { formatById, type FormatId } from "@/lib/formats";
import type { Kit } from "@/lib/kit";
import { cn } from "@/lib/utils";
import { Section } from "./Panels";
import ChartBars from "../proof/ChartBars";

const seg = (on: boolean) => cn("h-7 max-md:h-11 flex-1 rounded-md text-xs transition", on ? "bg-white/[0.1] text-foreground" : "text-muted-foreground hover:text-foreground");

/** The onchain chart card (update 22): a token's recent activity read in the browser, then added as a frame. */
export default function ChartPanel({ doc, kit, format, onChange, onSelect, onFocus }: {
  doc: Doc; kit: Kit; format: FormatId; onChange: (d: Doc) => void; onSelect: (ids: string[]) => void; onFocus: (ids: string[]) => void;
}) {
  const [token, setToken] = useState("");
  const [metric, setMetric] = useState<ChartMetric>("transfers");
  const [win, setWin] = useState<(typeof WINDOWS)[number]["id"]>("15m");
  const [progress, setProgress] = useState<number | null>(null);
  const [data, setData] = useState<ChartData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const fmt = CHART_FORMATS.includes(format) ? format : "post-16x9";
  const valid = /^0x[0-9a-fA-F]{40}$/.test(token.trim());

  async function read(address: string) {
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    setError(null); setData(null); setProgress(0);
    try {
      const spec = await latestSpec(address.trim(), WINDOWS.find((w) => w.id === win)!.blocks, metric, BUCKETS, ac.signal);
      setData(await readChart(spec, { signal: ac.signal, onProgress: setProgress }));
    } catch (e) {
      if (!ac.signal.aborted) setError((e as Error).message || "The chain could not be read. Try again.");
    } finally {
      if (abort.current === ac) { abort.current = null; setProgress(null); }
    }
  }

  function addFrame() {
    if (!data) return;
    const r = chartFrame(doc, kit, data, fmt);
    if (!r) { setError(`The chart does not fit the ${formatById(fmt)!.name.toLowerCase()} format.`); return; }
    onChange(r.doc);
    onSelect([r.id]);
    onFocus([r.id]);
  }

  const busy = progress !== null;
  return (
    <Section title="Chart from the chain">
      <input value={token} onChange={(e) => setToken(e.target.value)} placeholder="Token contract on Robinhood Chain (0x…)" spellCheck={false}
        className="h-8 max-md:h-11 w-full rounded-md bg-white/[0.05] px-2 font-mono text-xs ring-1 ring-white/10 outline-none focus:ring-orange-400/50" />
      <div className="flex gap-0.5 rounded-lg bg-white/[0.03] p-0.5 ring-1 ring-white/10" role="radiogroup" aria-label="Figure">
        {CHART_METRICS.map((m) => <button key={m} type="button" role="radio" aria-checked={metric === m} onClick={() => setMetric(m)} className={seg(metric === m)}>{m === "addresses" ? "Addresses" : METRIC_LABEL[m]}</button>)}
      </div>
      <div className="flex gap-0.5 rounded-lg bg-white/[0.03] p-0.5 ring-1 ring-white/10" role="radiogroup" aria-label="Window">
        {WINDOWS.map((w) => <button key={w.id} type="button" role="radio" aria-checked={win === w.id} onClick={() => setWin(w.id)} className={seg(win === w.id)}>Last {w.label}</button>)}
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <button type="button" disabled={!valid || busy} onClick={() => read(token)}
          className="flex h-8 max-md:h-11 items-center justify-center gap-1.5 rounded-md bg-primary px-2.5 text-xs font-semibold text-primary-foreground transition hover:bg-white disabled:opacity-40">
          {busy ? <LuLoaderCircle className="size-3.5 animate-spin" /> : <LuChartColumn className="size-3.5" />}Read the chain
        </button>
        {busy
          ? <button type="button" onClick={() => abort.current?.abort()} className="h-8 max-md:h-11 rounded-md bg-white/[0.06] text-xs ring-1 ring-white/10 hover:bg-white/[0.1]">Cancel · {Math.round(progress! * 100)}%</button>
          : <button type="button" onClick={() => { setToken(EXAMPLE_TOKEN); read(EXAMPLE_TOKEN); }} className="h-8 max-md:h-11 rounded-md bg-white/[0.06] text-xs ring-1 ring-white/10 hover:bg-white/[0.1]">Try WETH</button>}
      </div>
      {data && (
        <div className="space-y-1.5 rounded-md bg-emerald-500/[0.07] px-2.5 py-2 ring-1 ring-emerald-400/20">
          <p className="text-xs font-semibold text-emerald-100">{chartWords(data).headline}</p>
          <p className="text-[11px] text-emerald-200/70">{data.token.name || data.token.symbol} · {chartWords(data).support}</p>
          <ChartBars data={data} className="h-14 w-full text-emerald-300" />
          <button type="button" onClick={addFrame} className="flex h-8 max-md:h-11 w-full items-center justify-center rounded-md bg-primary text-xs font-semibold text-primary-foreground hover:bg-white">
            Add as a {formatById(fmt)!.name.toLowerCase()} frame
          </button>
        </div>
      )}
      {error && <p className="text-xs text-rose-300">{error}</p>}
      <p className="text-xs text-muted-foreground">Read in your browser from Robinhood Chain&apos;s public endpoint: every transfer of the token in the window, counted exactly. The card&apos;s QR opens a page that reads the same blocks again, so anyone can check the figure.</p>
    </Section>
  );
}
