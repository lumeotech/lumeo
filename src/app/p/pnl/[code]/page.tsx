import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LuBookOpen, LuHouse, LuScanLine, LuShieldCheck, LuSparkles } from "react-icons/lu";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import PnlProof from "@/components/cards/PnlProof";
import { AGENT_CHAIN } from "@/lib/agent";
import { decodeTrades } from "@/lib/pnl";

/**
 * /p/pnl/<code>: the proof page behind a PnL card (update 31). The code is the card's trades (2–4 tx hashes); this
 * page reads them again from Robinhood Chain in the visitor's browser and shows the result as the card prints it, so
 * anyone who sees the card can check its numbers. Static on the server (no chain read, no Worker CPU), read-only.
 */
type Params = { params: Promise<{ code: string }> };

export const metadata: Metadata = {
  title: "PnL proof · Lumeo",
  description: `A PnL card's trades, read again from ${AGENT_CHAIN.name}. Not financial advice.`,
  robots: { index: false },
};

export default async function PnlProofPage({ params }: Params) {
  const { code } = await params;
  const hashes = decodeTrades(code);
  if (!hashes) notFound();
  return (
    <div className="relative min-h-screen">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[420px] bg-hero-glow" />
      <SiteHeader links={[{ href: "/", label: "Home", icon: LuHouse }, { href: "/check", label: "Check an image", icon: LuScanLine }, { href: "/docs", label: "Docs", icon: LuBookOpen }]} cta={{ href: "/studio", label: "Make one", icon: LuSparkles }} />
      <main className="mx-auto max-w-3xl space-y-8 px-4 pt-12 pb-20 sm:px-6">
        <div className="space-y-3">
          <p className="flex items-center gap-2 font-mono text-xs tracking-wider text-emerald-300 uppercase"><LuShieldCheck aria-hidden="true" className="size-3.5" />PnL proof · read from {AGENT_CHAIN.name}</p>
          <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-5xl">What these trades made</h1>
          <p className="text-muted-foreground">This page reads the trades from the chain in your browser, not from the image. If a card shows a different number, the card is wrong.</p>
        </div>
        <PnlProof hashes={hashes} />
      </main>
      <SiteFooter />
    </div>
  );
}
