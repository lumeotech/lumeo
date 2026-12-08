import type { Metadata } from "next";
import { LuBookOpen, LuHouse, LuSparkles } from "react-icons/lu";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import CheckImage from "@/components/proof/CheckImage";

export const metadata: Metadata = {
  title: "Check an image · Lumeo",
  description: "Drop a screenshot of a Lumeo visual. Its proof code and its figure are read in your browser, and the figure is checked against Robinhood Chain. No account, no wallet.",
};

export default function CheckPage() {
  return (
    <div className="relative min-h-screen">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[480px] bg-hero-glow" />
      <SiteHeader here="check" links={[{ href: "/", label: "Home", icon: LuHouse }, { href: "/docs", label: "Docs", icon: LuBookOpen }]} cta={{ href: "/try", label: "Try it", icon: LuSparkles }} />
      <main className="mx-auto max-w-6xl space-y-8 px-4 pt-12 pb-20 sm:px-6">
        <div className="max-w-2xl space-y-3">
          <p className="font-mono text-xs tracking-wider text-emerald-300 uppercase">Check an image · no account, no wallet</p>
          <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-6xl">The image <span className="text-sunset-live">checks itself.</span></h1>
          <p className="text-lg text-muted-foreground">Saw a burn or mint visual in your feed? Drop a screenshot. Lumeo reads its proof code, reads the transaction from the chain, and tells you whether the figure on the image is the one on the chain.</p>
        </div>
        <CheckImage />
      </main>
      <SiteFooter />
    </div>
  );
}
