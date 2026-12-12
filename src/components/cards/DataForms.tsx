"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { LuLink2, LuLoaderCircle } from "react-icons/lu";
import { isAddress } from "@/lib/agent";
import type { CardSpec } from "@/lib/cards";
import { BUCKETS, chartPath, CHART_METRICS, EXAMPLE_TOKEN, METRIC_LABEL, WINDOWS, type ChartMetric } from "@/lib/chart";
import {
  countdownSpec, COUNTDOWN_EXAMPLE, exampleMark, partnershipSpec, PARTNERSHIP_EXAMPLE, type PartnershipInput, leaderboardSpec, milestoneSpec, MILESTONE_EXAMPLE, recapSpec, RECAP_EXAMPLE, receivedBy, statsSpec, topPath, topWallets, TOP_CANDIDATES,
  type CountdownInput, type MilestoneInput, type RecapInput,
} from "@/lib/data-cards";
import { cn } from "@/lib/utils";

const field = "h-8 w-full rounded-md bg-white/[0.05] px-2 text-xs ring-1 ring-white/10 outline-none focus:ring-orange-400/50";
const btn = "flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-orange-500 text-xs font-semibold text-black transition hover:bg-orange-400 disabled:opacity-40";
const note = "text-[10px] leading-relaxed text-muted-foreground";

function Pills<T extends string>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={label}>
      {options.map(([v, l]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}
          className={cn("rounded-full px-2.5 py-1 text-[11px] ring-1 transition", value === v ? "bg-orange-400/15 text-orange-200 ring-orange-400/40" : "text-muted-foreground ring-white/10 hover:text-foreground")}>{l}</button>
      ))}
    </div>
  );
}

/** Reads from the chain in this browser, with steps, errors and cancel-on-rerun. */
function useChainRead<T>() {
  const [result, setResult] = useState<T | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  async function run(work: (signal: AbortSignal, step: (s: string) => void) => Promise<T>) {
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    setError(null); setResult(null); setBusy("Reading Robinhood Chain…");
    try { setResult(await work(ac.signal, setBusy)); } catch (e) { if (!ac.signal.aborted) setError((e as Error).message); } finally { if (abort.current === ac) setBusy(null); }
  }
  return { result, busy, error, run };
}

function TokenInput({ token, setToken }: { token: string; setToken: (s: string) => void }) {
  return (
    <div className="space-y-1">
      <label className="block text-[11px] text-muted-foreground" htmlFor="card-token">Token contract on Robinhood Chain</label>
      <input id="card-token" value={token} onChange={(e) => setToken(e.target.value.trim())} placeholder="0x…" spellCheck={false} className={cn(field, "font-mono text-[11px]")} />
      <button type="button" onClick={() => setToken(EXAMPLE_TOKEN)} className="text-[10px] text-orange-300 underline underline-offset-2">Use WETH as an example</button>
    </div>
  );
}

type Win = (typeof WINDOWS)[number]["id"];
const WIN_OPTS = WINDOWS.map((w) => [w.id, `Last ${w.label}`] as const);
const blocksOf = (w: Win) => WINDOWS.find((x) => x.id === w)!.blocks;

/** Stats: a token's transfers, volume or active addresses over the last 15 minutes or hour, with bars and the change. */
export function StatsForm({ onSpec }: { onSpec: (s: CardSpec | null) => void }) {
  const [token, setToken] = useState("");
  const [metric, setMetric] = useState<ChartMetric>("volume");
  const [win, setWin] = useState<Win>("1h");
  const [progress, setProgress] = useState(0);
  const read = useChainRead<{ spec: CardSpec; path: string }>();
  useEffect(() => { onSpec(read.result?.spec ?? null); }, [read.result, onSpec]);
  const go = () => read.run(async (signal) => {
    const { latestSpec, readChart } = await import("@/lib/chain-read");
    const spec = await latestSpec(token, blocksOf(win), metric, BUCKETS, signal);
    const d = await readChart(spec, { signal, onProgress: setProgress });
    return { spec: statsSpec(d), path: chartPath(spec) };
  });
  return (
    <div className="space-y-3">
      <TokenInput token={token} setToken={setToken} />
      <Pills label="Figure" value={metric} onChange={setMetric} options={CHART_METRICS.map((m) => [m, METRIC_LABEL[m]] as const)} />
      <Pills label="Window" value={win} onChange={setWin} options={WIN_OPTS} />
      <button type="button" className={btn} disabled={!isAddress(token) || !!read.busy} onClick={() => void go()}>
        {read.busy ? <LuLoaderCircle className="size-3.5 animate-spin" /> : <LuLink2 className="size-3.5" />}{read.busy ? `Reading blocks ${Math.round(progress * 100)}%` : "Read the chain"}
      </button>
      {read.error && <p role="alert" className="text-[11px] text-red-300">{read.error}</p>}
      {read.result && <Link href={read.result.path} target="_blank" className="block text-[11px] text-emerald-200 underline underline-offset-2">Open the proof page</Link>}
      <p className={note}>Every Transfer of the token in those blocks, counted exactly in your browser. The change compares the second half of the window with the first. The QR opens /chart, which reads the same blocks again.</p>
    </div>
  );
}

/** Leaderboard: the wallets that received the most of a token in the window (contracts such as pools left out). */
export function LeaderboardForm({ onSpec }: { onSpec: (s: CardSpec | null) => void }) {
  const [token, setToken] = useState("");
  const [win, setWin] = useState<Win>("1h");
  const [progress, setProgress] = useState(0);
  const read = useChainRead<{ spec: CardSpec; path: string }>();
  useEffect(() => { onSpec(read.result?.spec ?? null); }, [read.result, onSpec]);
  const go = () => read.run(async (signal, step) => {
    const { contractsAmong, latestSpec, readTransfers } = await import("@/lib/chain-read");
    const spec = await latestSpec(token, blocksOf(win), "transfers", BUCKETS, signal);
    const r = await readTransfers(spec, { signal, onProgress: setProgress });
    const ranked = receivedBy(r.logs, spec.token);
    step("Leaving out pools and other contracts…");
    const contracts = await contractsAmong(ranked.slice(0, TOP_CANDIDATES).map((x) => x.address), spec.to, signal);
    const top = topWallets(ranked.slice(0, TOP_CANDIDATES), contracts);
    if (!top.length) throw new Error("No wallet received this token in that window.");
    const s = { token: spec.token, from: spec.from, to: spec.to };
    return { spec: leaderboardSpec(s, r.token, r.time, top), path: topPath(s) };
  });
  return (
    <div className="space-y-3">
      <TokenInput token={token} setToken={setToken} />
      <Pills label="Window" value={win} onChange={setWin} options={WIN_OPTS} />
      <button type="button" className={btn} disabled={!isAddress(token) || !!read.busy} onClick={() => void go()}>
        {read.busy ? <LuLoaderCircle className="size-3.5 animate-spin" /> : <LuLink2 className="size-3.5" />}{read.busy ? (read.busy.startsWith("Reading") ? `Reading blocks ${Math.round(progress * 100)}%` : read.busy) : "Read the chain"}
      </button>
      {read.error && <p role="alert" className="text-[11px] text-red-300">{read.error}</p>}
      {read.result && <Link href={read.result.path} target="_blank" className="block text-[11px] text-emerald-200 underline underline-offset-2">Open the proof page</Link>}
      <p className={note}>The top five wallets by tokens received in those blocks, shortened. Pools, routers and other contracts are left out, so the list is people, not plumbing. The QR opens a page that reads the same blocks again.</p>
    </div>
  );
}

/** Wrapped: one wallet's 2026 on Robinhood Chain, read from the chain in this browser. */
export function WrappedForm({ onSpec }: { onSpec: (s: CardSpec | null) => void }) {
  const [wallet, setWallet] = useState("");
  const read = useChainRead<{ spec: CardSpec; path: string; left: string[] }>();
  useEffect(() => { onSpec(read.result?.spec ?? null); }, [read.result, onSpec]);
  const go = () => read.run(async (signal, step) => {
    const [{ readWrapped }, { wrappedSpec, wrappedPath }] = await Promise.all([import("@/lib/wrapped-read"), import("@/lib/wrapped")]);
    const { figures: f } = await readWrapped(wallet, { signal, onStep: step });
    const left = [
      ...(f.volumeE6 === null ? [`Volume: the dollar size of ${f.unpriced} swap${f.unpriced === 1 ? "" : "s"} could not be read, so the card leaves volume out.`] : []),
      ...(f.best === null ? ["Best token: no token closed in profit with a price the chain could give, so the card leaves it out."] : []),
    ];
    return { spec: wrappedSpec(f), path: wrappedPath(f.wallet, f.to), left };
  });
  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <label className="block text-[11px] text-muted-foreground" htmlFor="wrapped-wallet">Wallet on Robinhood Chain</label>
        <input id="wrapped-wallet" value={wallet} onChange={(e) => setWallet(e.target.value.trim())} placeholder="0x…" spellCheck={false} autoComplete="off" className={cn(field, "font-mono text-[11px]")} />
      </div>
      <button type="button" className={btn} disabled={!isAddress(wallet) || !!read.busy} onClick={() => void go()}>
        {read.busy ? <LuLoaderCircle className="size-3.5 animate-spin" /> : <LuLink2 className="size-3.5" />}{read.busy ? "Reading the year…" : "Read my 2026"}
      </button>
      {read.busy && <p aria-live="polite" className="text-[11px] text-muted-foreground">{read.busy}</p>}
      {read.error && <p role="alert" className="text-[11px] text-red-300">{read.error}</p>}
      {read.result?.left.map((l) => <p key={l} className="text-[11px] text-amber-200">{l}</p>)}
      {read.result && <Link href={read.result.path} target="_blank" className="block text-[11px] text-emerald-200 underline underline-offset-2">Open the proof page</Link>}
      <p className={note}>Every transaction the wallet sent this year is found through its nonce and read in your browser: swaps, tokens, days and the first swap are counted exactly. Volume uses ETH&apos;s price in a WETH/USDG pool at each swap&apos;s block; the best token is its realized PnL at average cost. A busy wallet takes a few minutes the first time; this browser remembers what it found.</p>
    </div>
  );
}

function useTyped<I>(initial: I, make: (i: I) => CardSpec | { error: string }, onSpec: (s: CardSpec | null) => void) {
  const [input, setInput] = useState<I>(initial);
  const made = useMemo(() => make(input), [input, make]);
  useEffect(() => { onSpec("error" in made ? null : made); }, [made, onSpec]);
  return { input, setInput, error: "error" in made ? made.error : null };
}
const TYPED_NOTE = "Your own numbers: the card says “Not checked onchain” and has no QR. Holder counts need an indexer, so Lumeo does not read them from the chain.";

export function MilestoneForm({ onSpec }: { onSpec: (s: CardSpec | null) => void }) {
  const { input: m, setInput: set, error } = useTyped<MilestoneInput>(MILESTONE_EXAMPLE, milestoneSpec, onSpec);
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-1.5">
        {([["project", "Project"], ["label", "What"], ["now", "Now"], ["before", "Last week (optional)"]] as const).map(([k, l]) => (
          <label key={k} className="space-y-1 text-[10px] text-muted-foreground">{l}<input value={m[k]} maxLength={28} onChange={(e) => set({ ...m, [k]: e.target.value })} className={field} /></label>
        ))}
      </div>
      {error && <p role="alert" className="text-[11px] text-amber-300">{error}</p>}
      <p className={note}>{TYPED_NOTE}</p>
    </div>
  );
}

export function RecapForm({ onSpec }: { onSpec: (s: CardSpec | null) => void }) {
  const { input: r, setInput: set, error } = useTyped<RecapInput>(RECAP_EXAMPLE, recapSpec, onSpec);
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-1.5">
        <label className="space-y-1 text-[10px] text-muted-foreground">Project<input value={r.project} maxLength={20} onChange={(e) => set({ ...r, project: e.target.value })} className={field} /></label>
        <label className="space-y-1 text-[10px] text-muted-foreground">Title<input value={r.title} maxLength={28} onChange={(e) => set({ ...r, title: e.target.value })} className={field} /></label>
      </div>
      <p className="text-[10px] text-muted-foreground">Tiles (two to four)</p>
      {r.tiles.map((t, i) => (
        <div key={i} className="grid grid-cols-[1fr_80px] gap-1.5">
          <input aria-label={`Tile ${i + 1} label`} value={t.label} maxLength={18} placeholder="Label" onChange={(e) => set({ ...r, tiles: r.tiles.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} className={field} />
          <input aria-label={`Tile ${i + 1} value`} value={t.value} maxLength={10} placeholder="Value" onChange={(e) => set({ ...r, tiles: r.tiles.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })} className={field} />
        </div>
      ))}
      {error && <p role="alert" className="text-[11px] text-amber-300">{error}</p>}
      <p className={note}>Your own numbers: the card says “Not checked onchain” and has no QR. Leave a tile empty to drop it.</p>
    </div>
  );
}

export function CountdownForm({ onSpec }: { onSpec: (s: CardSpec | null) => void }) {
  const now = useMemo(() => new Date(), []);
  const make = useMemo(() => (c: CountdownInput) => countdownSpec(c, now), [now]);
  const { input: c, setInput: set, error } = useTyped<CountdownInput>(COUNTDOWN_EXAMPLE(now), make, onSpec);
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-1.5">
        <label className="space-y-1 text-[10px] text-muted-foreground">Project<input value={c.project} maxLength={20} onChange={(e) => set({ ...c, project: e.target.value })} className={field} /></label>
        <label className="space-y-1 text-[10px] text-muted-foreground">What happens<input value={c.event} maxLength={40} onChange={(e) => set({ ...c, event: e.target.value })} className={field} /></label>
      </div>
      <label className="block space-y-1 text-[10px] text-muted-foreground">When (UTC)<input type="datetime-local" value={c.at} onChange={(e) => set({ ...c, at: e.target.value })} className={field} /></label>
      <Speakers people={c.people ?? []} onChange={(people) => set({ ...c, people })} />
      {error && <p role="alert" className="text-[11px] text-amber-300">{error}</p>}
      <p className={note}>Days are counted to the date in UTC, from today: make the card on the day you post it.</p>
    </div>
  );
}

function PictureInput({ label, onPick, has }: { label: string; onPick: (p: { src: string; aspect: number } | null) => void; has: boolean }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-1">
      <label className="flex h-8 cursor-pointer items-center justify-center rounded-md text-[11px] ring-1 ring-white/15 transition hover:bg-white/[0.06]">
        {has ? `Change ${label.toLowerCase()}` : label}
        <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" onChange={async (e) => {
          const f = e.target.files?.[0]; e.target.value = "";
          if (!f) return;
          try { setError(null); const { readPicture } = await import("./extrude"); onPick(await readPicture(f)); } catch (err) { setError((err as Error).message); }
        }} />
      </label>
      {has && <button type="button" onClick={() => onPick(null)} className="text-[10px] text-muted-foreground underline underline-offset-2">Remove</button>}
      {error && <p role="alert" className="text-[11px] text-amber-300">{error}</p>}
    </div>
  );
}

/** Partnership: the partner's logo after yours, a ×, and the news in a few words. */
export function PartnershipForm({ onSpec, markColor }: { onSpec: (s: CardSpec | null) => void; markColor: string }) {
  const [p, setP] = useState<PartnershipInput>(PARTNERSHIP_EXAMPLE);
  const [logo, setLogo] = useState<{ src: string; aspect: number } | null>(null);
  // Until the partner's own logo is added, an example wordmark in the kit's text color stands in, so there is a card to see.
  const made = useMemo(() => partnershipSpec(p, logo ? { ...logo, name: p.partner } : exampleMark(p.partner.trim() || "Partner", markColor)), [p, logo, markColor]);
  useEffect(() => { onSpec("error" in made ? null : made); }, [made, onSpec]);
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-1.5">
        {([["project", "You"], ["partner", "Partner"]] as const).map(([k, l]) => (
          <label key={k} className="space-y-1 text-[10px] text-muted-foreground">{l}<input value={p[k]} maxLength={20} onChange={(e) => setP({ ...p, [k]: e.target.value })} className={field} /></label>
        ))}
      </div>
      <PictureInput label="Add the partner's logo" has={!!logo} onPick={setLogo} />
      {!logo && <p className={note}>Showing an example mark until you add the partner&apos;s logo.</p>}
      {([["line", "The news, in a few words", 48], ["detail", "One more line (optional)", 80], ["date", "When (optional)", 24]] as const).map(([k, l, n]) => (
        <label key={k} className="block space-y-1 text-[10px] text-muted-foreground">{l}<input value={p[k]} maxLength={n} onChange={(e) => setP({ ...p, [k]: e.target.value })} className={field} /></label>
      ))}
      {"error" in made && <p role="alert" className="text-[11px] text-amber-300">{made.error}</p>}
      <p className={note}>Use the partner&apos;s logo with their permission. Your logo stays the kit file, with its clear space.</p>
    </div>
  );
}

/** Up to three speakers for a countdown (an AMA, a launch call): name, role, and a photo or initials. */
function Speakers({ people, onChange }: { people: NonNullable<CountdownInput["people"]>; onChange: (p: NonNullable<CountdownInput["people"]>) => void }) {
  return (
    <div className="space-y-1.5">
      <p className="text-[10px] text-muted-foreground">Speakers (optional, up to three)</p>
      {people.map((s, i) => (
        <div key={i} className="space-y-1 rounded-md bg-white/[0.03] p-1.5 ring-1 ring-white/10">
          <div className="grid grid-cols-2 gap-1.5">
            <input aria-label={`Speaker ${i + 1} name`} value={s.name} maxLength={24} placeholder="Name" onChange={(e) => onChange(people.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} className={field} />
            <input aria-label={`Speaker ${i + 1} role`} value={s.role} maxLength={28} placeholder="Role" onChange={(e) => onChange(people.map((x, j) => (j === i ? { ...x, role: e.target.value } : x)))} className={field} />
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <PictureInput label="Photo" has={!!s.src} onPick={(pic) => onChange(people.map((x, j) => (j === i ? { ...x, src: pic?.src ?? null } : x)))} />
            <button type="button" onClick={() => onChange(people.filter((_, j) => j !== i))} className="h-8 rounded-md text-[11px] text-muted-foreground ring-1 ring-white/10 hover:text-foreground">Remove speaker</button>
          </div>
        </div>
      ))}
      {people.length < 3 && <button type="button" onClick={() => onChange([...people, { src: null, name: "", role: "" }])} className="h-8 w-full rounded-md text-[11px] ring-1 ring-white/15 hover:bg-white/[0.06]">Add a speaker</button>}
    </div>
  );
}
