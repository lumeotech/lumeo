import type { Metadata } from "next";
import { LuBookOpen, LuHouse, LuScanLine, LuShieldCheck, LuSparkles } from "react-icons/lu";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import TopProof from "@/components/cards/TopProof";
import { AGENT_CHAIN } from "@/lib/agent";

/**
 * /p/top?t=<token>&a=<from>&b=<to>: the proof page behind a Leaderboard card (update 32). It reads the token's
 * transfers in those blocks again in the visitor's browser and ranks the wallets that received the most, leaving
 * out contracts, exactly as the card did. Static on the server: no chain read, no Worker CPU.
 */
export const metadata: Metadata = {
  title: "Leaderboard proof · Lumeo",
  description: `A Leaderboard card's blocks, read again from ${AGENT_CHAIN.name}.`,
  robots: { index: false },
};

export default function TopProofPage() {
  return (
    <div className="relative min-h-screen">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[420px] bg-hero-glow" />
      <SiteHeader links={[{ href: "/", label: "Home", icon: LuHouse }, { href: "/check", label: "Check an image", icon: LuScanLine }, { href: "/docs", label: "Docs", icon: LuBookOpen }]} cta={{ href: "/studio", label: "Make one", icon: LuSparkles }} />
      <main className="mx-auto max-w-3xl space-y-8 px-4 pt-12 pb-20 sm:px-6">
        <div className="space-y-3">
          <p className="flex items-center gap-2 font-mono text-xs tracking-wider text-emerald-300 uppercase"><LuShieldCheck aria-hidden="true" className="size-3.5" />Leaderboard proof · read from {AGENT_CHAIN.name}</p>
          <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-5xl">Who received the most</h1>
          <p className="text-muted-foreground">This page reads the blocks from the chain in your browser, not from the image. If a card shows a different list, the card is wrong.</p>
        </div>
        <TopProof />
      </main>
      <SiteFooter />
    </div>
  );
}
