import type { Metadata } from "next";
import { LuBookOpen, LuHouse, LuSparkles } from "react-icons/lu";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import ChartProof from "@/components/proof/ChartProof";

export const metadata: Metadata = {
  title: "Chart proof · Lumeo",
  description: "The figures behind a Lumeo chart card, read again from Robinhood Chain in your browser: the token, the block range and every bar's exact value.",
  robots: { index: false },
};

export default function ChartPage() {
  return (
    <div className="relative min-h-screen">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[480px] bg-hero-glow" />
      <SiteHeader links={[{ href: "/", label: "Home", icon: LuHouse }, { href: "/docs", label: "Docs", icon: LuBookOpen }]} cta={{ href: "/try", label: "Try it", icon: LuSparkles }} />
      <main className="mx-auto max-w-4xl space-y-8 px-4 pt-12 pb-20 sm:px-6">
        <div className="max-w-2xl space-y-3">
          <p className="font-mono text-xs tracking-wider text-emerald-300 uppercase">Chart proof · no account, no wallet</p>
          <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-5xl">The chart, <span className="text-sunset-live">read again.</span></h1>
          <p className="text-lg text-muted-foreground">This page reads the same blocks the card was made from, in your browser, and shows every bar&apos;s exact value.</p>
        </div>
        <ChartProof />
      </main>
      <SiteFooter />
    </div>
  );
}
