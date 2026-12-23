"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { HOLDER_MIN, LUMEO_TOKEN, POLL, type HolderView } from "@/lib/holders";
import { SITE, shortAddress } from "@/lib/site";
import { cn } from "@/lib/utils";

// Only people who sign in here need it, and it brings the whole dashboard along.
const SignIn = dynamic(() => import("../account/Dashboard").then((m) => m.SignIn), { loading: () => <p>Looking for a browser wallet…</p> });

const BuyLumeo = dynamic(() => import("./BuyLumeo"), { ssr: false, loading: () => <p role="status">Opening Spice Flow…</p> });

const n = (v: number) => v.toLocaleString("en-US");
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "America/New_York" });
const button = "inline-flex min-h-11 items-center justify-center rounded-xl bg-[#171412] px-5 font-medium text-[#f4f1ea] transition-colors hover:bg-[#322c28] focus-visible:ring-2 focus-visible:ring-[#b8400d] focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-40";

/** /holders: what a wallet's access is, and the open vote. Signing in is the dashboard's: one message, no transaction. */
export default function Holders() {
  const [v, setV] = useState<HolderView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [choice, setChoice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [buying, setBuying] = useState(false);
  const [asking, setAsking] = useState(false);

  async function load(init?: RequestInit) {
    setError(null);
    try {
      const r = await fetch("/api/holders", init);
      const j = (await r.json()) as HolderView & { error?: string };
      if (!r.ok) throw new Error(j.error);
      setV(j); setChoice(j.poll.mine);
      return j;
    } catch (e) { setError((e as Error).message || "Lumeo did not answer. Try again in a minute."); }
  }
  useEffect(() => { void load(); }, []);

  async function send(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    await load({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ choice }) });
    setBusy(false);
  }

  const poll = v?.poll ?? { ...POLL, closed: false, counts: null, mine: null };
  const total = poll.counts ? Object.values(poll.counts).reduce((a, b) => a + b, 0) : 0;
  const canVote = !!v?.holder && !poll.closed;
  return (
    <>
      <section aria-labelledby="vote" className="mt-10 grid gap-10 rounded-3xl bg-[#f4f1ea] p-6 [color-scheme:light] text-[#171412] sm:p-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        <div className="flex flex-col items-start gap-4">
          {v?.wallet ? (
            <>
              <p className="font-mono text-sm">{shortAddress(v.wallet)}</p>
              <p className="font-heading text-5xl leading-none font-extrabold tracking-[-0.04em]">{v.tokens === null ? "Not read" : n(v.tokens)}<span className="mt-2 block text-xl tracking-normal">$LUMEO</span></p>
              <p className="font-medium">{v.testing ? "Test access. Your vote works here but isn't counted." : v.holder ? "You have holder access." : v.tokens === null ? "The chain could not be read. Reload in a minute." : `${n(HOLDER_MIN - v.tokens)} more for holder access.`}</p>
              {SITE.contractAddress?.toLowerCase() === LUMEO_TOKEN && (buying ? (
                <BuyLumeo key={v.wallet} wallet={v.wallet} held={v.tokens} button={button} refresh={load} onClose={() => setBuying(false)} />
              ) : (
                <button type="button" className={button} onClick={() => setBuying(true)}>Get $LUMEO with Spice Flow</button>
              ))}
            </>
          ) : asking ? (
            // The sign-in is drawn for the dark site, so it keeps its ground here.
            <div className="dark w-full rounded-2xl bg-[#171412] p-4 text-[#f4f1ea]"><SignIn bare onSignedIn={() => { setAsking(false); void load(); }} /></div>
          ) : (
            <>
              <p className="font-heading text-3xl leading-tight font-extrabold tracking-[-0.03em]">See if your wallet has access.</p>
              <p>Your wallet signs one message. No transaction, no approval, and your tokens don&apos;t move.</p>
              <button type="button" className={button} onClick={() => setAsking(true)}>Check my wallet</button>
            </>
          )}
        </div>

        <form onSubmit={send}>
          <fieldset disabled={!canVote || busy}>
            <legend id="vote" className="font-heading text-3xl leading-tight font-extrabold tracking-[-0.03em]">{poll.question}</legend>
            <p className="mt-2 text-[15px]">{poll.closed ? (poll.counts ? `Closed. ${n(total)} ${total === 1 ? "vote" : "votes"} counted.` : "Closed. The final count isn't ready yet.") : `One vote per wallet, open until ${day(poll.closesAt)}. You can change it until then.`}</p>
            <div className="mt-5 space-y-2">
              {POLL.options.map((o) => {
                const c = poll.counts?.[o.id] ?? 0;
                return (
                  <label key={o.id} className={cn("relative flex min-h-16 items-center gap-4 overflow-hidden rounded-xl bg-[#e4dfd4] px-4 py-3 has-focus-visible:ring-2 has-focus-visible:ring-[#b8400d]", canVote && "cursor-pointer hover:bg-[#dbd5c8]")}>
                    <span aria-hidden="true" className="absolute inset-y-0 left-0 bg-[#ffb59a] transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${total ? (c / total) * 100 : 0}%` }} />
                    <input type="radio" name="choice" value={o.id} checked={choice === o.id} onChange={() => setChoice(o.id)} className="relative size-5 shrink-0 accent-[#171412] outline-none" />
                    <span className="relative flex-1"><span className="block font-medium">{o.label}</span><span className="block text-[15px] text-[#4a443d]">{o.note}</span></span>
                    {poll.counts && <span className="relative font-mono text-lg tabular-nums">{n(c)}<span className="sr-only"> votes</span></span>}
                  </label>
                );
              })}
            </div>
            {!poll.closed && (
              <div className="mt-5 flex flex-wrap items-center gap-4">
                <button type="submit" className={button} disabled={!choice || choice === poll.mine}>{busy ? "Saving…" : poll.mine ? "Change my vote" : "Vote"}</button>
                <p aria-live="polite" className="text-[15px]">{poll.mine && choice === poll.mine ? "Your vote is in." : !canVote ? "Voting needs holder access." : ""}</p>
              </div>
            )}
          </fieldset>
          {error && <p role="alert" className="mt-4 font-medium text-[#a3260b]">{error}</p>}
        </form>
      </section>

      <div className="mt-14 grid gap-x-12 gap-y-8 text-[17px] text-foreground/80 sm:grid-cols-2 [&_h2]:mb-2 [&_h2]:font-heading [&_h2]:text-2xl [&_h2]:font-extrabold [&_h2]:tracking-[-0.03em] [&_h2]:text-foreground">
        <section><h2>New tools, 7 days early</h2><p>The <Link href="/board" className="underline underline-offset-4">brand board</Link> comes first: one kit in, a full set of brand visuals out. Holders open it on day one, everyone else a week later.</p></section>
        <section><h2>Three times the AI</h2><p>The AI art director, captions, translations and the editor&apos;s assistant have a limit on how often you can ask. Sign in as a holder and you get three times as many requests.</p></section>
        <section><h2>How it&apos;s checked</h2><p>Lumeo reads your $LUMEO balance from Robinhood Chain when you use your access or vote. Votes are checked again when the poll closes, so moved tokens count once.</p></section>
        <section><h2>What it isn&apos;t</h2><p>Access to the product, not an investment. Lumeo promises nothing about price or income. What is stored is listed in <Link href="/privacy" className="underline underline-offset-4">Privacy</Link>.</p></section>
      </div>
    </>
  );
}
