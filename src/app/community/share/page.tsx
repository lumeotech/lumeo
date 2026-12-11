import type { Metadata } from "next";
import { LuLayoutGrid } from "react-icons/lu";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import ShareForm from "@/components/community/ShareForm";

export const metadata: Metadata = {
  title: "Share a design · Lumeo",
  description: "Share one of your templates to Lumeo's community gallery: the layout goes, your brand and words stay with you.",
  robots: { index: false },
};

export default function SharePage() {
  return (
    <div className="relative min-h-screen">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[480px] bg-hero-glow" />
      <SiteHeader here="community" links={[]} cta={{ href: "/community", label: "Gallery", icon: LuLayoutGrid }} />
      <main className="mx-auto max-w-6xl space-y-8 px-4 pt-12 pb-20 sm:px-6">
        <div className="max-w-2xl space-y-3">
          <p className="font-mono text-xs tracking-wider text-orange-300 uppercase">Share to community</p>
          <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-5xl">Share the layout, <span className="text-sunset-live">keep your brand.</span></h1>
          <p className="text-lg text-muted-foreground">Pick one of your templates. Below is exactly what other teams will get.</p>
        </div>
        <ShareForm />
      </main>
      <SiteFooter />
    </div>
  );
}
