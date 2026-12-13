"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LuArrowRight, LuBellRing, LuLoaderCircle } from "react-icons/lu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
        <p className="mt-4 text-sm text-muted-foreground">Do you run {name}? <button type="button" onClick={onClaim} className="rounded font-medium text-foreground underline decoration-white/25 underline-offset-4 outline-none hover:decoration-white focus-visible:ring-2 focus-visible:ring-ring">Claim this brand</button> and Lumeo tells you in Discord when the next one shows up.</p>
      ) : ownerKey && <Switch token={token} name={name} ownerKey={ownerKey} />}
    </div>
  );
}

/** The team's switch. The webhook's address goes to Lumeo once and never comes back, so "on" is all this page knows. */
function Switch({ token, name, ownerKey }: { token: string; name: string; ownerKey: string }) {
  const [on, setOn] = useState<boolean | null>(null);
  const [hook, setHook] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let off = false;
    send({ action: "alarm", token, key: ownerKey }).then((j) => { if (!off) setOn(!!j.on); }, (e: Error) => { if (!off) setError(e.message); });
    return () => { off = true; };
  }, [token, ownerKey]);
  const set = async (value: string) => {
    setBusy(true); setError(null);
    try { setOn(!!(await send({ action: "alarm", token, key: ownerKey, hook: value })).on); setHook(""); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  if (on === null && !error) return null;
  return (
    <div className="mt-4 rounded-xl bg-white/[0.05] p-5" aria-live="polite">
      {on ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-sm"><LuBellRing aria-hidden="true" className="size-4 text-emerald-300" />The alarm is on. The next token that uses the name {name} goes to your Discord channel.</p>
          <Button variant="ghost" className="h-11 rounded-lg px-4" disabled={busy} onClick={() => void set("")}>Turn off</Button>
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); void set(hook); }}>
          <label htmlFor="alarm-hook" className="text-sm font-medium">Discord webhook address</label>
          <p id="alarm-help" className="mt-1 text-sm text-muted-foreground">Lumeo posts in that channel when the next token uses the name. Find the address in Discord under channel settings, Integrations, Webhooks. Lumeo sends a first message to check it and never shows the address again.</p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <Input id="alarm-hook" type="password" autoComplete="off" spellCheck={false} aria-describedby="alarm-help" aria-invalid={!!error} value={hook} onChange={(e) => setHook(e.target.value)} placeholder="https://discord.com/api/webhooks/…" maxLength={250} className="h-11 sm:flex-1" />
            <Button type="submit" className="h-11 shrink-0 rounded-lg px-5" disabled={busy || !hook.trim()}>{busy ? <LuLoaderCircle aria-hidden="true" className="animate-spin" /> : <LuBellRing aria-hidden="true" />}Turn on</Button>
          </div>
        </form>
      )}
      {error && <p role="alert" className="mt-3 rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-200 ring-1 ring-red-400/25">{error}</p>}
    </div>
  );
}
