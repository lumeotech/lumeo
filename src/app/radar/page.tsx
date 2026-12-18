import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import RefreshEvery from "@/components/RefreshEvery";
import RadarList, { type Item, type Original, type Show } from "@/components/radar/RadarList";
import { projectPath } from "@/lib/chain-hub";
import { CALL_LABEL, mostCopied, radarAsk, type Call, type Checked, type Launch } from "@/lib/radar";
import { radarStore } from "@/server/radar/store";

export const metadata: Metadata = {
  title: "Copycat radar · Lumeo",
  description: "Every new launch on Robinhood Chain, checked as it comes in: does its own X account or site show the contract, is its logo someone else's profile picture, or the logo of an earlier launch.",
};
export const dynamic = "force-dynamic";

const SHOWS: readonly Show[] = ["flagged", "copycat", "lifted", "official", "unclear", "all"];
const CALLS: Call[] = ["copycat", "lifted", "official", "unclear"];
const pons = (token: string) => `https://ponsfamily.com/launchpad/${token}`;

function originalOf(l: Checked, twins: Map<string, Launch>): Original | null {
  const v = l.verdict;
  if (!v || (v.call !== "copycat" && v.call !== "lifted")) return null;
  const twin = v.twin ? twins.get(v.twin) : undefined;
  if (twin) return { logo: twin.logo, label: `$${twin.symbol}`, href: pons(twin.token), external: true };
  if (v.brand) return { logo: null, label: v.brand.name, href: projectPath(v.brand.token), external: false };
  if (v.handle) return { logo: null, label: `@${v.handle}`, href: `https://x.com/${v.handle}`, external: true };
  return null;
}
/** The verdict in a few words, for a dense row; the full sentence is in the panel. */
function reason(l: Checked, o: Original | null): string {
  const v = l.verdict!;
  if (v.call === "official") return v.handle ? `@${v.handle} posts this contract` : "Its site shows this contract";
  if (v.call === "lifted") return `Logo is ${o?.label ?? "an X account"}'s picture`;
  if (v.call === "copycat") return v.brand ? `Uses ${v.brand.name}'s name` : `Same logo as ${o?.label ?? "an earlier launch"}`;
  return v.text;
}

export default async function RadarPage({ searchParams }: { searchParams: Promise<{ show?: string; q?: string; t?: string }> }) {
  const sp = await searchParams, find = (sp.q ?? "").trim().slice(0, 200);
  // One box for every question: accounts, sites and posts are the brand check's.
  if (find && radarAsk(find) === "check") redirect(`/check?q=${encodeURIComponent(find)}`);
  const start = SHOWS.find((s) => s === sp.show) ?? "all", open = /^0x[0-9a-f]{40}$/i.test(sp.t ?? "") ? sp.t!.toLowerCase() : null;
  const store = radarStore(), none = () => null;
  // The page filters these in the browser, so each tab has launches to show without asking again.
  const [latest, flagged, official, found, counts, week, picked] = store ? await Promise.all([
    store.recent(150).catch(none),
    store.recent(60, ["copycat", "lifted"]).catch(none),
    store.recent(60, ["official"]).catch(none),
    find ? store.find(find.slice(0, 60), 30).catch(none) : null,
    store.counts(new Date(Date.now() - 86_400_000)).catch(none),
    store.recent(1000, ["copycat", "lifted"]).catch(none),
    open ? store.find(open, 1).catch(none) : null,
  ]) : [null, null, null, null, null, null, null];
  const byToken = new Map([...(latest ?? []), ...(flagged ?? []), ...(official ?? []), ...(found ?? []), ...(picked ?? [])].map((l) => [l.token, l]));
  const shown = [...byToken.values()].filter((l) => l.verdict).sort((a, b) => b.at.localeCompare(a.at));
  const twinIds = [...new Set(shown.flatMap((l) => (l.verdict?.twin ? [l.verdict.twin] : [])))];
  const twins = new Map(((store && twinIds.length ? await store.byTokens(twinIds).catch(() => []) : []) as Launch[]).map((l) => [l.token, l]));
  const items: Item[] = shown.map((l) => {
    const o = originalOf(l, twins), v = l.verdict!;
    return { token: l.token, name: l.name, symbol: l.symbol, logo: l.logo, x: l.x, site: l.site, at: l.at, call: v.call, label: CALL_LABEL[v.call], text: v.text, reason: reason(l, o), original: o, hub: v.call === "official" ? projectPath(l.token) : null, pons: pons(l.token) };
  });
  const top = (week ? mostCopied(week, new Date(Date.now() - 7 * 86_400_000).toISOString()) : []).map((c) => c.token ? { name: c.name, copies: c.copies, href: projectPath(c.token), external: false } : { name: c.name, copies: c.copies, href: `https://x.com/${c.handle}`, external: true });
  const stats = CALLS.map((call) => ({ call, label: CALL_LABEL[call], n: counts?.[call] ?? null }));

  return (
    <div className="relative min-h-screen">
      <SiteHeader here="radar" />
      <main className="mx-auto max-w-6xl space-y-3 px-3 pt-4 pb-16 sm:px-4">
        {!store ? <p className="text-sm text-muted-foreground">The radar is not running here.</p>
          : <RadarList items={items} stats={stats} top={top} start={start} find={find} openToken={open} now={Date.now()} />}
        <p className="max-w-3xl pt-2 text-xs leading-relaxed text-muted-foreground">
          A flag is not proof. An Official launch gets its page on the <Link className="underline underline-offset-2 hover:text-foreground" href="/hub/robinhood">Official Hub</Link> right away, for the team to claim; it joins the directory once it clears the activity bar. Every brand on the Hub is compared with each new launch, by name and by its X profile picture.
        </p>
      </main>
      <SiteFooter />
      <RefreshEvery seconds={60} />
    </div>
  );
}
