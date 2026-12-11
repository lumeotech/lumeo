import type { Metadata } from "next";
import { LuSparkles } from "react-icons/lu";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Gallery from "@/components/community/Gallery";

export const metadata: Metadata = {
  title: "Community designs · Lumeo",
  description: "Layouts other teams shared, drawn in your own kit. Take one into My templates and every post from it still passes the six brand checks.",
};

export default function CommunityPage() {
  return (
    <div className="relative min-h-screen">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[480px] bg-hero-glow" />
      <SiteHeader here="community" links={[]} cta={{ href: "/studio", label: "Studio", icon: LuSparkles }} />
      <main className="mx-auto max-w-6xl space-y-8 px-4 pt-12 pb-20 sm:px-6">
        <div className="max-w-2xl space-y-3">
          <p className="font-mono text-xs tracking-wider text-orange-300 uppercase">Community designs</p>
          <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-6xl">Other teams&apos; layouts, <span className="text-sunset-live">in your kit.</span></h1>
          <p className="text-lg text-muted-foreground">Teams share the layout of a post, never their brand. Take one and it lands in My templates with your logo, colors and type, and passes the same six checks as everything else you make.</p>
        </div>
        <Gallery />
      </main>
      <SiteFooter />
    </div>
  );
}
