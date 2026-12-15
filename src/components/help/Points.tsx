"use client";

import { useCallback, useEffect, useState } from "react";
import { LuLoaderCircle } from "react-icons/lu";
import { KIND_LABEL, POINTS, type Standing } from "@/lib/points";
import { cn } from "@/lib/utils";
import { call, n, short, SignInBox, Title, Ways } from "./shared";

/** /points: who helped Lumeo most, and the signed-in wallet's own count. */
type State = { board: Standing[]; mine: Standing | null; wallet: string | null };
const KINDS = ["pixel", "watch", "taste"] as const;
const EARN: Record<(typeof KINDS)[number], string> = { pixel: `${POINTS.pixel} a picture your browser draws`, watch: `${POINTS.watch} a copycat you catch first`, taste: `${POINTS.taste} a taste vote, 30 a day` };

export default function Points() {
  const [s, setS] = useState<State | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => { const r = await call<State>("/api/points"); if (r.ok) setS(r.j); else setError(r.error); }, []);
  useEffect(() => { void load(); }, [load]);

  return (
    <div>
      <Title one="Help run Lumeo." two="It all counts.">
        <p>Holders draw pictures for brands, catch copycats and judge designs. Each one adds points. Points are a record of help, not tokens: they can&apos;t be sold, and what they unlock is put to a holder vote.</p>
      </Title>

      <section className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <div className="rounded-2xl bg-white/[0.04] p-6 ring-1 ring-white/10">
          {!s ? <LuLoaderCircle className="size-6 animate-spin text-muted-foreground" aria-label="Loading" /> : s.mine ? (
            <>
              <p className="text-sm text-muted-foreground">Your points, {short(s.mine.wallet)}</p>
              <p className="mt-1 font-heading text-6xl font-extrabold tracking-[-0.04em] tabular-nums">{n(s.mine.total)}</p>
              <dl className="mt-5 space-y-2 text-sm">{KINDS.map((k) => <div key={k} className="flex justify-between gap-4"><dt className="text-muted-foreground">{KIND_LABEL[k]}</dt><dd className="tabular-nums">{n(s.mine![k])}</dd></div>)}</dl>
            </>
          ) : <SignInBox why="Sign in to see your own points." onSignedIn={() => void load()} />}
        </div>
        <ul className="grid content-start gap-3 sm:grid-cols-3">
          {KINDS.map((k) => <li key={k} className="rounded-2xl bg-white/[0.03] p-5 ring-1 ring-white/10"><p className="font-heading text-lg font-extrabold">{KIND_LABEL[k]}</p><p className="mt-1 text-sm text-muted-foreground">{EARN[k]}</p></li>)}
        </ul>
      </section>

      <section className="mt-20">
        <h2 className="font-heading text-4xl font-extrabold tracking-[-0.035em]">Who helps most</h2>
        {error && <p role="alert" className="mt-4 text-sm text-amber-300">{error}</p>}
        {s && !s.board.length && <p className="mt-4 text-muted-foreground">No points yet. The first one starts the list.</p>}
        {!!s?.board.length && (
          <div className="mt-8 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="text-muted-foreground"><tr className="border-b border-white/10"><th className="py-3 pr-4 font-normal">#</th><th className="py-3 pr-4 font-normal">Wallet</th>{KINDS.map((k) => <th key={k} className="py-3 pr-4 text-right font-normal">{KIND_LABEL[k]}</th>)}<th className="py-3 text-right font-normal">Points</th></tr></thead>
              <tbody>
                {s.board.map((b, i) => (
                  <tr key={b.wallet} className={cn("border-b border-white/5", b.wallet === s.wallet && "bg-orange-400/[0.07]")}>
                    <td className="py-3 pr-4 text-muted-foreground tabular-nums">{i + 1}</td><td className="py-3 pr-4 tabular-nums">{short(b.wallet)}{b.wallet === s.wallet && " (you)"}</td>
                    {KINDS.map((k) => <td key={k} className="py-3 pr-4 text-right text-muted-foreground tabular-nums">{n(b[k])}</td>)}<td className="py-3 text-right font-medium tabular-nums">{n(b.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <Ways here="/points" />
    </div>
  );
}
