import type { Metadata } from "next";
import { LuSparkles } from "react-icons/lu";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import CheckImage from "@/components/proof/CheckImage";
import BrandCheck from "@/components/proof/BrandCheck";

export const metadata: Metadata = {
  title: "Brand check · Lumeo",
  description: "Saw an account, a site or a post using a brand you know? Paste it, and Lumeo shows whose it is and how it knows. Or drop a screenshot and check its figures. No account, no wallet.",
};

export default function CheckPage() {
  return (
    <div className="relative min-h-screen">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[480px] bg-hero-glow" />
      <SiteHeader here="check" cta={{ href: "/try", label: "Try it", icon: LuSparkles }} />
      <main className="mx-auto max-w-6xl px-4 pt-12 pb-20 sm:px-6">
        <div className="max-w-3xl">
          <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-6xl">Whose brand <span className="text-sunset-live">is it, really?</span></h1>
          <p className="mt-4 max-w-2xl text-lg text-muted-foreground">Anyone can copy a logo. Paste the account, site or post you saw, and Lumeo shows the Robinhood Chain brand it belongs to, and how it knows.</p>
          <BrandCheck sync className="mt-8" />
        </div>

        <section id="image" className="scroll-mt-24 pt-24">
          <h2 className="font-heading text-3xl leading-none font-extrabold tracking-[-0.035em] sm:text-4xl">Or check an image</h2>
          <p className="mt-3 mb-8 max-w-2xl text-lg text-muted-foreground">Saw a burn, a mint or a PnL in your feed? Drop a screenshot. Lumeo reads the figures on it, reads the chain, and tells you whether they match, which one doesn&apos;t, or why it can&apos;t tell.</p>
          <CheckImage />
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
