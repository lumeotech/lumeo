"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { LuBadgeCheck, LuLoaderCircle, LuSearch } from "react-icons/lu";
import { Input } from "@/components/ui/input";
import { projectPath, type ListItem } from "@/lib/chain-hub";

const usd = (n: number) => `$${Math.trunc(n).toLocaleString("en-US")}`;

function Logo({ p }: { p: ListItem }) {
  const [ok, setOk] = useState(p.hasLogo);
  return (
    <div className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-2xl bg-white/[0.06] ring-1 ring-white/10">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {ok ? <img src={`/api/chain-hub/${p.token}/logo`} alt="" loading="lazy" onError={() => setOk(false)} className="size-9 object-contain" />
        : <span aria-hidden="true" className="font-heading text-lg font-extrabold text-muted-foreground">{p.name.slice(0, 1)}</span>}
    </div>
  );
}

/** /hub/robinhood: every listed Robinhood Chain project, deepest pool first, claimed or not. */
export default function Directory() {
  const [list, setList] = useState<ListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  useEffect(() => {
    fetch("/api/chain-hub").then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (r.ok) setList(j.projects as ListItem[]); else setError(j.error ?? "The directory could not be read.");
    }).catch(() => setError("The directory could not be read. Check your connection."));
  }, []);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (list ?? []).filter((p) => !s || p.name.toLowerCase().includes(s) || p.symbol.toLowerCase().includes(s) || p.token.includes(s));
  }, [list, q]);

  if (error) return <p className="rounded-3xl bg-white/[0.03] p-8 text-center text-muted-foreground ring-1 ring-white/10">{error}</p>;
  if (!list) return <p className="flex items-center justify-center gap-2 p-12 text-muted-foreground"><LuLoaderCircle className="size-4 animate-spin" aria-hidden="true" />Reading the directory…</p>;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative w-full max-w-sm">
          <span className="sr-only">Search projects</span>
          <LuSearch aria-hidden="true" className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, ticker or contract" className="pl-9" />
        </label>
        <p className="text-sm text-muted-foreground" aria-live="polite">{shown.length} of {list.length} projects · {list.filter((p) => p.claimed).length} claimed</p>
      </div>
      {list.length === 0 ? (
        <p className="rounded-3xl bg-white/[0.03] p-8 text-center text-muted-foreground ring-1 ring-white/10">No project has cleared the bar yet. Lumeo checks new pools every few minutes.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((p) => (
            <li key={p.token}>
              <Link href={projectPath(p.token)} className="flex items-center gap-4 rounded-3xl bg-gradient-to-b from-white/[0.07] to-white/[0.02] p-4 ring-1 ring-white/10 transition hover:ring-white/25 focus-visible:ring-2 focus-visible:ring-orange-300/60 focus-visible:outline-none">
                <Logo p={p} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2"><span className="truncate font-medium">{p.name}</span>{p.symbol && <span className="font-mono text-xs text-muted-foreground">${p.symbol}</span>}</span>
                  {p.market && <span className="block text-xs text-muted-foreground tabular-nums">{usd(p.market.liquidityUsd)} liquidity · {p.market.trades24h.toLocaleString("en-US")} trades a day</span>}
                </span>
                {p.claimed
                  ? <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-400/10 px-2.5 py-1 text-[11px] font-medium text-emerald-200 ring-1 ring-emerald-300/25"><LuBadgeCheck aria-hidden="true" className="size-3" />Claimed</span>
                  : <span className="shrink-0 rounded-full bg-amber-400/10 px-2.5 py-1 text-[11px] font-medium text-amber-200 ring-1 ring-amber-300/25">Unclaimed</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
