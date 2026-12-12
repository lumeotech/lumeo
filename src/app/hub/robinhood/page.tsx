import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Directory from "@/components/chain-hub/Directory";
import { BAR } from "@/lib/chain-hub";

export const metadata: Metadata = {
  title: "Robinhood Chain Hub · Lumeo",
  description: "A brand page for every active Robinhood Chain project: a draft kit read from its own site and live on-chain stats. Teams claim their page to take over their brand.",
};

export default function ChainHubPage() {
  return (
    <div className="relative min-h-screen">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px] bg-hero-glow" />
      <SiteHeader here="hub" />
      <main className="mx-auto max-w-6xl space-y-10 px-4 pt-12 pb-20 sm:px-6">
        <div className="max-w-2xl space-y-3">
          <p className="font-mono text-xs tracking-wider text-muted-foreground uppercase">Hub · Robinhood Chain</p>
          <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-6xl">Every project on <span className="text-sunset-live">Robinhood Chain.</span></h1>
          <p className="text-lg text-muted-foreground">
            Lumeo makes a page for each active project: a draft kit read from its own website and live stats from the chain. Pages say &ldquo;unclaimed&rdquo; until the team proves the brand is theirs, then the team runs it.
          </p>
          <p className="text-sm text-muted-foreground">Listed: a pool with at least ${BAR.liquidityUsd.toLocaleString("en-US")} of liquidity, {BAR.trades24h} or more trades a day, at least a day old, and a website or X account on DEX Screener.</p>
        </div>
        <Directory />
      </main>
      <SiteFooter />
    </div>
  );
}
