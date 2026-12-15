"use client";

import { useCallback, useEffect, useState } from "react";
import { LuLoaderCircle } from "react-icons/lu";
import { DEMO_KITS, type Shared } from "@/lib/community";
import { cn } from "@/lib/utils";
import { Preview } from "../community/Gallery";
import { call, n, post, SignInBox, Title, Ways } from "./shared";

/** /taste: a holder picks the better of two community designs; the picks rank the gallery. */
type Ranked = Shared & { wins: number; games: number };
type State = { pair: [Shared, Shared] | null; top: Ranked[]; wallet: string | null; access: boolean };

export default function Taste() {
  const [s, setS] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [count, setCount] = useState(0);
  const kit = DEMO_KITS[0];

  const load = useCallback(async () => {
    const r = await call<State>("/api/taste");
    if (r.ok) setS(r.j); else setNote({ text: r.error, bad: true });
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function pick(winner: Shared, loser: Shared) {
    setBusy(true);
    const r = await call<{ counted: boolean; points: number }>("/api/taste", post({ winner: winner.id, loser: loser.id }));
    if (r.ok) { setCount((c) => c + 1); setNote({ text: r.j.points ? `Counted, +${r.j.points} point.` : r.j.counted ? "Counted. That is today's 30 points; votes still count." : "You judged these two before." }); await load(); }
    else setNote({ text: r.error, bad: true });
    setBusy(false);
  }

  const can = !!s?.wallet && s.access;
  return (
    <div>
      <Title one="Two designs." two="Pick the better one.">
        <p>Teams share designs in the community gallery. Holders judge them two at a time, and the picks decide which ones the gallery shows first.</p>
      </Title>

      <section className="mt-12" aria-label="The pair to judge">
        {!s ? <LuLoaderCircle className="size-6 animate-spin text-muted-foreground" aria-label="Loading" /> : !s.pair ? (
          <p className="text-muted-foreground">You have judged every pair there is right now. New designs come in every day.</p>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {s.pair.map((d, i) => (
              <button key={d.id} type="button" disabled={!can || busy} onClick={() => void pick(d, s.pair![1 - i])}
                className={cn("group rounded-2xl p-3 text-left ring-1 ring-white/10 transition focus-visible:ring-4 focus-visible:ring-orange-400/60 focus-visible:outline-none", can && "hover:bg-white/[0.04] hover:ring-orange-400/50")}>
                <Preview d={d} kit={kit} />
                <span className="mt-3 flex items-center justify-between gap-3 px-1">
                  <span className="truncate text-sm text-muted-foreground">{d.title}</span>
                  {can && <span className="shrink-0 rounded-full bg-white px-4 py-2 text-sm font-medium text-black transition group-hover:bg-orange-200">This one</span>}
                </span>
              </button>
            ))}
          </div>
        )}
        <div className="mt-6 min-h-6" aria-live="polite">
          {note && <p className={cn("text-sm", note.bad ? "text-amber-300" : "text-muted-foreground")}>{note.text}{count > 0 && !note.bad && ` ${n(count)} this visit.`}</p>}
        </div>
        {s && !s.wallet && <div className="mt-4"><SignInBox why="Votes are for holders: sign in with the wallet that holds 1,000,000 $LUMEO. Each of your first 30 votes a day is a point." onSignedIn={() => void load()} /></div>}
        {s?.wallet && !s.access && <p className="mt-4 max-w-md text-sm text-amber-300">This wallet holds less than 1,000,000 $LUMEO, so it can look but not vote.</p>}
      </section>

      <section className="mt-24">
        <h2 className="font-heading text-4xl font-extrabold tracking-[-0.035em]">Holders&apos; picks</h2>
        <p className="mt-3 text-muted-foreground">Designs that met at least three others, ranked by how often they won.</p>
        {s && !s.top.length && <p className="mt-6 text-muted-foreground">No design has met three others yet.</p>}
        <ol className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {s?.top.map((d, i) => (
            <li key={d.id}>
              <Preview d={d} kit={kit} />
              <p className="mt-2 flex justify-between gap-3 text-sm"><span className="truncate"><span className="text-muted-foreground tabular-nums">{i + 1}.</span> {d.title}</span><span className="shrink-0 text-muted-foreground tabular-nums">won {d.wins} of {d.games}</span></p>
            </li>
          ))}
        </ol>
      </section>
      <Ways here="/taste" />
    </div>
  );
}
