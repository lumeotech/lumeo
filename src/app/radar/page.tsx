import type { Metadata } from "next";
import Link from "next/link";
import { LuRadar, LuSearch } from "react-icons/lu";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import RefreshEvery from "@/components/RefreshEvery";
import { short } from "@/lib/brand-check";
import { projectPath } from "@/lib/chain-hub";
import { CALL_LABEL, mostCopied, type Call, type Checked, type Copied } from "@/lib/radar";
import { radarStore } from "@/server/radar/store";

export const metadata: Metadata = {
  title: "Copycat radar · Lumeo",
  description: "Every new launch on Robinhood Chain, checked as it comes in: does its own X account or site show the contract, is its logo someone else's profile picture, or the logo of an earlier launch.",
};
export const dynamic = "force-dynamic";

const SHOW = { flagged: ["lifted", "copycat"], official: ["official"], all: undefined } as const satisfies Record<string, Call[] | undefined>;
type Show = keyof typeof SHOW;
const TONE: Record<Call, string> = {
  lifted: "bg-amber-300/15 text-amber-200 ring-amber-300/30",
  copycat: "bg-rose-400/15 text-rose-200 ring-rose-400/30",
  official: "bg-emerald-400/15 text-emerald-200 ring-emerald-400/30",
  unclear: "bg-white/[0.06] text-muted-foreground ring-white/15",
};
const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
};

function Row({ l }: { l: Checked }) {
  const v = l.verdict!;
  return (
    <li className="flex gap-4 px-4 py-4 sm:px-5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {l.logo ? <img src={l.logo} alt={`${l.name} logo`} width={48} height={48} loading="lazy" referrerPolicy="no-referrer" className="size-12 shrink-0 rounded-xl bg-white/5 object-cover" /> : <span aria-hidden="true" className="size-12 shrink-0 rounded-xl bg-white/5" />}
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="truncate font-semibold">{l.name || l.symbol}</span>
          <span className="font-mono text-xs text-muted-foreground">${l.symbol}</span>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${TONE[v.call]}`}>{CALL_LABEL[v.call]}</span>
          <span className="ml-auto text-xs text-muted-foreground">{ago(l.at)}</span>
        </div>
        <p className="text-sm text-muted-foreground">{v.text}</p>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
          <a className="font-mono underline-offset-2 hover:text-foreground hover:underline" href={`https://ponsfamily.com/launchpad/${l.token}`} rel="noopener noreferrer" target="_blank">{short(l.token)}</a>
          {l.x && <a className="underline-offset-2 hover:text-foreground hover:underline" href={`https://x.com/${l.x}`} rel="noopener noreferrer nofollow" target="_blank">Lists @{l.x}</a>}
          {v.call === "official" && <Link className="font-medium text-emerald-200 underline-offset-2 hover:underline" href={projectPath(l.token)}>Its Hub page</Link>}
          {v.handle && v.handle !== l.x && <a className="underline-offset-2 hover:text-foreground hover:underline" href={`https://x.com/${v.handle}`} rel="noopener noreferrer nofollow" target="_blank">See @{v.handle}</a>}
        </p>
      </div>
    </li>
  );
}

function MostCopied({ top }: { top: Copied[] }) {
  return (
    <section aria-labelledby="most-copied" className="space-y-3">
      <h2 id="most-copied" className="font-heading text-2xl font-extrabold tracking-tight">Most copied this week</h2>
      <ol className="divide-y divide-white/10 rounded-2xl ring-1 ring-white/10">
        {top.map((c, i) => (
          <li key={c.token ?? c.handle} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 sm:px-5">
            <span className="w-5 font-mono text-sm text-muted-foreground tabular-nums">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate font-semibold">{c.name}</span>
            <span className="text-sm text-muted-foreground tabular-nums">{c.copies} {c.copies === 1 ? "copy" : "copies"}</span>
            {c.token ? <Link className="inline-flex min-h-11 items-center text-sm font-medium text-emerald-200 underline-offset-2 hover:underline" href={projectPath(c.token)}>The real one</Link>
              : <a className="inline-flex min-h-11 items-center text-sm underline-offset-2 hover:text-foreground hover:underline" href={`https://x.com/${c.handle}`} rel="noopener noreferrer nofollow" target="_blank">The real @{c.handle}</a>}
          </li>
        ))}
      </ol>
      <p className="text-xs text-muted-foreground">Launches of the last 7 days that used a Hub brand&apos;s name, or wore an X account&apos;s profile picture without its contract.</p>
    </section>
  );
}

export default async function RadarPage({ searchParams }: { searchParams: Promise<{ show?: string; q?: string }> }) {
  const sp = await searchParams, show: Show = sp.show === "official" || sp.show === "all" ? sp.show : "flagged";
  const find = (sp.q ?? "").trim().slice(0, 60);
  const store = radarStore();
  const [rows, counts, flagged] = store ? await Promise.all([(find ? store.find(find, 30) : store.recent(60, SHOW[show] ? [...SHOW[show]] : undefined)).catch(() => null), store.counts(new Date(Date.now() - 86_400_000)).catch(() => null), find ? null : store.recent(1000, ["copycat", "lifted"]).catch(() => null)]) : [null, null, null];
  const top = flagged ? mostCopied(flagged, new Date(Date.now() - 7 * 86_400_000).toISOString()) : [];
  return (
    <div className="relative min-h-screen">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[480px] bg-hero-glow" />
      <SiteHeader here="radar" />
      <main className="mx-auto max-w-4xl space-y-10 px-4 pt-12 pb-20 sm:px-6">
        <div className="max-w-2xl space-y-3">
          <p className="flex items-center gap-2 font-mono text-xs tracking-wider text-emerald-300 uppercase"><LuRadar aria-hidden="true" className="size-3.5" />Robinhood Chain · checked every 5 minutes</p>
          <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-6xl">Copycat radar</h1>
          <p className="text-lg text-muted-foreground">Every new launch on Pons, checked as it comes in. Does the X account or site it lists show its contract? Is its logo someone else&apos;s profile picture, or the logo of an earlier launch from another wallet?</p>
        </div>

        {counts && (
          <section aria-label="Last 24 hours" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(["lifted", "copycat", "official", "unclear"] as const).map((c) => (
              <div key={c} className="rounded-2xl bg-white/[0.04] p-4 ring-1 ring-white/10">
                <p className="font-mono text-[11px] tracking-wider text-muted-foreground uppercase">{CALL_LABEL[c]}</p>
                <p className="mt-1 font-heading text-3xl font-extrabold tabular-nums">{counts[c]}</p>
              </div>
            ))}
            <p className="col-span-full text-xs text-muted-foreground">Launches of the last 24 hours.</p>
          </section>
        )}

        {top.length > 0 && <MostCopied top={top} />}

        <form action="/radar" role="search" className="flex gap-2">
          <label htmlFor="radar-q" className="sr-only">Contract, name or ticker</label>
          <input id="radar-q" name="q" defaultValue={find} maxLength={60} placeholder="Paste a contract, or type a name or ticker" className="min-h-12 min-w-0 flex-1 rounded-full bg-white/[0.04] px-5 text-base ring-1 ring-white/10 placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none sm:text-sm" />
          <button type="submit" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-white px-5 text-sm font-medium text-black transition hover:bg-white/90 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"><LuSearch aria-hidden="true" className="size-4" />Check</button>
        </form>

        <section aria-labelledby="launches" className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="launches" className="font-heading text-2xl font-extrabold tracking-tight">{find ? <>Results for &ldquo;{find}&rdquo;</> : "Latest launches"}</h2>
            {find ? <Link href="/radar" className="ml-auto inline-flex min-h-11 items-center text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">Back to the latest</Link> : <nav aria-label="Show" className="ml-auto flex gap-1 rounded-full bg-white/[0.04] p-1 ring-1 ring-white/10">
              {(["flagged", "official", "all"] as const).map((s) => (
                <Link key={s} href={s === "flagged" ? "/radar" : `/radar?show=${s}`} aria-current={s === show ? "page" : undefined} className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm transition focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none ${s === show ? "bg-white text-black" : "text-muted-foreground hover:text-foreground"}`}>{s === "flagged" ? "Flagged" : s === "official" ? "Official" : "All"}</Link>
              ))}
            </nav>}
          </div>
          {rows?.length ? (
            <ul className="divide-y divide-white/10 rounded-2xl ring-1 ring-white/10">{rows.map((l) => <Row key={l.token} l={l} />)}</ul>
          ) : (
            <p className="text-sm text-muted-foreground">{!rows ? "The radar is not running here." : find ? "No launch the radar checked matches that. It reads Pons launches of the last two days, every 5 minutes." : "Nothing here yet. New launches are checked every 5 minutes."}</p>
          )}
        </section>

        <p className="max-w-2xl text-xs text-muted-foreground">
          A flag is not proof. A team can post its contract after launch, and Lumeo reads only the bio of the X account and the home page of the site a launch lists.
          An Official launch gets its page on the <Link className="underline underline-offset-2 hover:text-foreground" href="/hub/robinhood">Official Hub</Link> right away, for the team to claim; it joins the directory once it clears the activity bar. Every brand on the Hub is compared with each new launch, by name and by its X profile picture.
        </p>
      </main>
      <SiteFooter />
      <RefreshEvery seconds={60} />
    </div>
  );
}
