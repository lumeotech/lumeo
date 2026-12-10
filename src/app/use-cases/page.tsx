import type { Metadata } from "next";
import Link from "next/link";
import { LuBookOpen, LuHouse, LuShieldCheck, LuUsers, LuWandSparkles } from "react-icons/lu";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import { Button } from "@/components/ui/button";
import UseCaseGrid from "@/components/UseCaseGrid";
import { USE_CASES } from "@/lib/use-cases";

export const metadata: Metadata = {
  title: "Use cases · Lumeo",
  description: "Eight posts every crypto project makes, laid out by Lumeo in its brand: launch, weekly update, partnership, milestone, listing, AMA, feature release and monthly recap. Make this opens each one in Studio.",
};

export default function UseCasesPage() {
  return (
    <div className="relative min-h-screen">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px] bg-hero-glow" />
      <SiteHeader here="use cases" links={[{ href: "/", label: "Home", icon: LuHouse }, { href: "/try", label: "Try a transaction", icon: LuShieldCheck }, { href: "/docs", label: "Docs", icon: LuBookOpen }]} cta={{ href: "/studio", label: "Try the studio", icon: LuWandSparkles }} />
      <main className="mx-auto max-w-6xl px-4 pt-14 sm:px-6">
        <p className="flex items-center gap-2 font-mono text-xs tracking-wider text-muted-foreground uppercase"><LuUsers aria-hidden="true" className="size-3.5 text-orange-300" />Use cases</p>
        <h1 className="mt-4 max-w-3xl font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-6xl">What your project posts, <span className="text-sunset-live">ready in its brand.</span></h1>
        <p className="mt-5 max-w-2xl text-lg text-muted-foreground">The posts crypto projects make most often, and the cards they share. Each sample below is real output from the Lumeo engine with its sample kit, passing all six brand checks: one sentence, or a card type built around a figure. Make this opens it in Studio; switch to your own kit and export.</p>
        <UseCaseGrid cases={USE_CASES} className="mt-12" />
        <div className="mt-12 rounded-3xl bg-gradient-to-b from-white/[0.07] to-white/[0.02] p-6 ring-1 ring-white/10 sm:p-8">
          <p className="font-heading text-2xl font-extrabold tracking-tight">Is your news a transaction?</p>
          <p className="mt-2 max-w-2xl text-muted-foreground">Paste a Robinhood Chain transaction instead of a sentence: the figure comes from the chain, and the visual carries a QR to a proof page anyone can check.</p>
          <Button className="mt-5 rounded-full" asChild><Link href="/try"><LuShieldCheck />Try a transaction, no wallet</Link></Button>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
