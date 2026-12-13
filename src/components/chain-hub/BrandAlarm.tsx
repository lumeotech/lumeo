"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LuArrowRight, LuArrowUpRight, LuBellRing } from "react-icons/lu";
import { Button } from "@/components/ui/button";
import { brandText, CALL, callOf, callText, whyText, type Alike, type Call, type Live } from "@/lib/brand-alarm";
import { short } from "@/lib/brand-check";
import { cn } from "@/lib/utils";
import { send } from "./Claim";

const SHOWN = 5;
const TONE: Record<Call, string> = { copycat: "text-red-300", own: "text-foreground", open: "text-amber-200" };
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Brand alarm on a project's page: the other tokens that use its name, which of them are likely copycats, and the switch that tells the team about the next one. */
export default function BrandAlarm({ token, name, alikes, live, claimed, ownerKey, onClaim }: { token: string; name: string; alikes: Alike[]; live: Live | null; claimed: boolean; ownerKey: string | null; onClaim: () => void }) {
  const [all, setAll] = useState(false);
  const n = alikes.length, copies = alikes.filter((a) => callOf(live, a) === "copycat").length;
  return (
    <div>
      <p className="mt-1 mb-4 max-w-xl text-sm text-muted-foreground">
        {n ? `${n === 50 ? "50 or more other tokens use" : n === 1 ? "One other token uses" : `${n} other tokens use`} this name on Robinhood Chain${!copies ? "" : copies === n ? (n === 1 ? ", likely a copycat" : ", all likely copycats") : `, ${copies} likely ${copies === 1 ? "a copycat" : "copycats"}`}. ${brandText(name, live) ?? ""}`
          : "No other token with this name found so far. Lumeo looks at new Robinhood Chain tokens every five minutes."}
      </p>
      {n > 0 && (
        <ul className="divide-y divide-white/[0.08] rounded-xl bg-white/[0.05] px-5">
          {(all ? alikes : alikes.slice(0, SHOWN)).map((a) => (
            <li key={a.token} className="flex items-center justify-between gap-4 py-3">
              <div className="min-w-0">
                <p className="font-medium break-words">{a.name}{a.symbol && <span className="ml-2 text-sm font-normal text-muted-foreground">{a.symbol}</span>}</p>
                <p className={cn("text-sm font-medium", TONE[callOf(live, a)])}>{CALL[callOf(live, a)]}</p>
                <p className="text-sm text-muted-foreground">{whyText(a.why)}. {callText(a.live)}</p>
                <p className="text-xs text-muted-foreground"><span className="font-mono" title={a.token}>{short(a.token)}</span>, {a.openedAt ? `pool opened ${day(a.openedAt)}` : `seen ${day(a.foundAt)}`}</p>
              </div>
              <Link href={`/check?q=${a.token}`} aria-label={`Check ${a.name}, ${short(a.token)}`} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded text-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">Check it<LuArrowRight aria-hidden="true" className="size-3.5" /></Link>
            </li>
          ))}
        </ul>
      )}
      {n > SHOWN && !all && <Button variant="ghost" className="mt-2 h-11 rounded-lg" onClick={() => setAll(true)}>Show all {n}</Button>}
      {!claimed ? (
        <p className="mt-4 text-sm text-muted-foreground">Do you run {name}? <button type="button" onClick={onClaim} className="rounded font-medium text-foreground underline decoration-white/25 underline-offset-4 outline-none hover:decoration-white focus-visible:ring-2 focus-visible:ring-ring">Claim this brand</button> and Lumeo tells you in Telegram when the next one shows up.</p>
      ) : ownerKey && <Switch token={token} name={name} ownerKey={ownerKey} />}
    </div>
  );
}

/** The team's switch. Telegram tells Lumeo which group was picked, so this page only knows on or off. */
function Switch({ token, name, ownerKey }: { token: string; name: string; ownerKey: string }) {
  const [state, setState] = useState<{ on: boolean; link: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const on = state?.on;
  useEffect(() => {
    let off = false;
    const read = () => send({ action: "alarm", token, key: ownerKey }).then((j) => { if (!off) { setState(j as { on: boolean; link: string | null }); setError(null); } }, (e: Error) => { if (!off) setError(e.message); });
    // Back from Telegram: see if the group is connected, and renew the link.
    const back = () => { if (document.visibilityState === "visible" && !on) void read(); };
    if (on === undefined) void read();
    document.addEventListener("visibilitychange", back);
    return () => { off = true; document.removeEventListener("visibilitychange", back); };
  }, [token, ownerKey, on]);
  const turnOff = async () => {
    setBusy(true); setError(null);
    try { setState((await send({ action: "alarm", token, key: ownerKey, off: true })) as { on: boolean; link: string | null }); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  if (!state && !error) return null;
  return (
    <div className="mt-4 rounded-xl bg-white/[0.05] p-5" aria-live="polite">
      {state && <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        {state.on ? (
          <>
            <p className="flex items-center gap-2 text-sm"><LuBellRing aria-hidden="true" className="size-4 shrink-0 text-emerald-300" />The alarm is on. The next token that uses the name {name} goes to your Telegram group.</p>
            <Button variant="ghost" className="h-11 rounded-lg px-4" disabled={busy} onClick={() => void turnOff()}>Turn off</Button>
          </>
        ) : (
          <>
            <div className="max-w-xl">
              <p className="text-sm font-medium">Get the next one in Telegram</p>
              <p className="mt-1 text-sm text-muted-foreground">{state.link ? "Pick a group you run, and the Lumeo bot writes there when the next token uses the name. Remove the bot to stop it." : "Alarms in Telegram are not open yet. The list above is always up to date."}</p>
            </div>
            {state.link && <a href={state.link} target="_blank" rel="noreferrer" className="inline-flex h-11 shrink-0 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground outline-none hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring">Connect Telegram<LuArrowUpRight aria-hidden="true" className="size-4" /></a>}
          </>
        )}
      </div>}
      {error && <p role="alert" className={cn("rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-200 ring-1 ring-red-400/25", state && "mt-3")}>{error}</p>}
    </div>
  );
}
