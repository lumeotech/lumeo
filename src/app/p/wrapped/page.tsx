import type { Metadata } from "next";
import { LuShieldCheck, LuSparkles } from "react-icons/lu";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import WrappedProof from "@/components/cards/WrappedProof";
import { AGENT_CHAIN } from "@/lib/agent";

/**
 * /p/wrapped?w=<wallet>&b=<block>: the proof page behind a Wrapped card. It reads the wallet's year up to that block
 * again in the visitor's browser, the same way the card did, and lists every swap with its dollar size. Static on
 * the server: no chain read, no Worker CPU.
 */
export const metadata: Metadata = {
  title: "Wrapped proof · Lumeo",
  description: `A Wrapped card's year, read again from ${AGENT_CHAIN.name}. Not financial advice.`,
  robots: { index: false },
};

export default function WrappedProofPage() {
  return (
    <div className="relative min-h-screen">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[420px] bg-hero-glow" />
      <SiteHeader cta={{ href: "/studio?card=wrapped", label: "Make yours", icon: LuSparkles }} />
      <main className="mx-auto max-w-3xl space-y-8 px-4 pt-12 pb-20 sm:px-6">
        <div className="space-y-3">
          <p className="flex items-center gap-2 font-mono text-xs tracking-wider text-emerald-300 uppercase"><LuShieldCheck aria-hidden="true" className="size-3.5" />Wrapped proof · read from {AGENT_CHAIN.name}</p>
          <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-5xl">One wallet&apos;s 2026</h1>
          <p className="text-muted-foreground">This page reads the wallet&apos;s year from the chain in your browser, not from the image. If a card shows a different number, the card is wrong.</p>
        </div>
        <WrappedProof />
      </main>
      <SiteFooter />
    </div>
  );
}
