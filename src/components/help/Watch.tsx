"use client";

import { useCallback, useEffect, useState } from "react";
import { LuLoaderCircle } from "react-icons/lu";
import { Button } from "@/components/ui/button";
import type { Answer } from "@/lib/brand-check";
import type { WatchRow } from "@/lib/watch";
import { cn } from "@/lib/utils";
import { call, post, SignInBox, Title, Ways } from "./shared";

/** /watch: report an account, site, post or contract that copies a brand. Lumeo checks it; the team confirms the catch. */
type State = { caught: WatchRow[]; mine: WatchRow[]; open: WatchRow[]; wallet: string | null; admin: boolean };
type Result = { state: "clean" | "known" | "open"; answer: Answer; row: WatchRow | null };
const SAID: Record<Result["state"], string> = {
  clean: "This one belongs to the brand it names. Nothing to report.",
  known: "Someone reported this one first. Thanks for looking.",
  open: "Reported. The Lumeo team looks at it, and if it is a copycat the 50 points are yours.",
};
const STATUS: Record<WatchRow["status"], string> = { open: "Waiting", caught: "Caught", dismissed: "Not a copycat" };
const when = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

function Row({ r, children }: { r: WatchRow; children?: React.ReactNode }) {
  return (
    <li className="rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/10">
      <p className="break-all font-medium">{r.input}</p>
      <p className="mt-1 text-sm text-muted-foreground">{r.title}. {when(r.at)}, by <span className="tabular-nums">{r.wallet}</span></p>
      {children}
    </li>
  );
}

export default function Watch() {
  const [s, setS] = useState<State | null>(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => { const r = await call<State>("/api/watch"); if (r.ok) setS(r.j); else setError(r.error); }, []);
  useEffect(() => { void load(); }, [load]);

  async function report(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setRes(null); setError(null);
    const r = await call<Result>("/api/watch", post({ input: q }));
    if (r.ok) { setRes(r.j); if (r.j.state === "open") setQ(""); await load(); } else setError(r.error);
    setBusy(false);
  }
  async function decide(id: string, status: "caught" | "dismissed") {
    const r = await call("/api/watch", post({ id, status }, "PATCH"));
    if (r.ok) await load(); else setError(r.error);
  }

  return (
    <div>
      <Title one="Seen a copycat?" two="Report it here.">
        <p>Fake accounts and look-alike tokens borrow a brand&apos;s name. Paste one. Lumeo runs the brand check on it at once, and the team confirms the catch. The first holder to report a copycat gets 50 points.</p>
      </Title>

      <section className="mt-10 max-w-2xl">
        {s && !s.wallet ? <SignInBox why="Sign in first, so the catch is credited to your wallet." onSignedIn={() => void load()} /> : (
          <form onSubmit={(e) => void report(e)} className="flex flex-col gap-3 sm:flex-row">
            <label htmlFor="watch-q" className="sr-only">An X account, post, website or contract</label>
            <input id="watch-q" value={q} onChange={(e) => setQ(e.target.value)} required maxLength={300} placeholder="@account, a post, a website or 0x…" autoComplete="off"
              className="h-12 flex-1 rounded-full bg-white/[0.05] px-5 text-base ring-1 ring-white/15 outline-none placeholder:text-muted-foreground/70 focus:ring-orange-400/60" />
            <Button type="submit" className="h-12 rounded-full px-6 text-base" disabled={busy || !s}>{busy && <LuLoaderCircle className="animate-spin" aria-hidden />}Check and report</Button>
          </form>
        )}
        <div aria-live="polite" className="mt-5">
          {error && <p role="alert" className="text-sm text-amber-300">{error}</p>}
          {res && (
            <div className={cn("rounded-2xl p-5 ring-1", res.answer.tone === "good" ? "bg-emerald-400/[0.06] ring-emerald-400/30" : "bg-orange-400/[0.06] ring-orange-400/30")}>
              <p className="font-heading text-xl font-extrabold tracking-[-0.02em]">{res.answer.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{res.answer.detail}</p>
              <p className="mt-3 text-sm">{SAID[res.state]}</p>
            </div>
          )}
        </div>
      </section>

      {s?.admin && (
        <section className="mt-16">
          <h2 className="font-heading text-3xl font-extrabold tracking-[-0.03em]">Waiting for you</h2>
          {!s.open.length ? <p className="mt-3 text-muted-foreground">No open reports.</p> : (
            <ul className="mt-6 grid gap-3 md:grid-cols-2">
              {s.open.map((r) => (
                <Row key={r.id} r={r}>
                  <p className="mt-1 text-sm text-muted-foreground">{r.detail}</p>
                  <div className="mt-3 flex gap-2">
                    <Button className="h-10 rounded-full px-4" onClick={() => void decide(r.id, "caught")}>Copycat</Button>
                    <Button variant="secondary" className="h-10 rounded-full px-4" onClick={() => void decide(r.id, "dismissed")}>Not one</Button>
                  </div>
                </Row>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="mt-16 grid gap-12 lg:grid-cols-2">
        <div>
          <h2 className="font-heading text-3xl font-extrabold tracking-[-0.03em]">Caught by holders</h2>
          {s && !s.caught.length && <p className="mt-3 text-muted-foreground">None yet. The first catch shows here.</p>}
          <ul className="mt-6 space-y-3">{s?.caught.map((r) => <Row key={r.id} r={r} />)}</ul>
        </div>
        {!!s?.mine.length && (
          <div>
            <h2 className="font-heading text-3xl font-extrabold tracking-[-0.03em]">Your reports</h2>
            <ul className="mt-6 space-y-3">
              {s.mine.map((r) => <Row key={r.id} r={r}><p className={cn("mt-2 text-sm font-medium", r.status === "caught" ? "text-emerald-300" : "text-muted-foreground")}>{STATUS[r.status]}{r.status === "caught" && ", +50 points"}</p></Row>)}
            </ul>
          </div>
        )}
      </section>
      <p className="mt-12 max-w-2xl text-sm text-muted-foreground">The check says whose brand something is. &quot;Not proven&quot; does not mean fake, and nothing here is a safety check or advice to buy.</p>
      <Ways here="/watch" />
    </div>
  );
}
