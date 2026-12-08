import type { Metadata } from "next";
import { LuBookOpen, LuHouse, LuSparkles } from "react-icons/lu";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import BrandAudit from "@/components/audit/BrandAudit";

export const metadata: Metadata = {
  title: "Brand audit · Lumeo",
  description: "Drop the post images you already published. Each one is scored against your brand kit with the six brand checks, in your browser: colors, contrast, safe area, logo, clear space and text. Nothing is uploaded.",
};

export default function AuditPage() {
  return (
    <div className="relative min-h-screen">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[480px] bg-hero-glow" />
      <SiteHeader here="audit" links={[{ href: "/studio", label: "Studio", icon: LuSparkles }, { href: "/docs", label: "Docs", icon: LuBookOpen }]} cta={{ href: "/", label: "Home", icon: LuHouse }} />
      <main className="mx-auto max-w-6xl space-y-8 px-4 pt-12 pb-20 sm:px-6">
        <div className="max-w-2xl space-y-3">
          <p className="font-mono text-xs tracking-wider text-emerald-300 uppercase">Brand audit · in your browser, nothing uploaded</p>
          <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-6xl">How on-brand is <span className="text-sunset-live">your feed?</span></h1>
          <p className="text-lg text-muted-foreground">Drop the posts you already published. Each one gets the six brand checks against your kit, a reason for every check it fails, and a way to remake it on-brand in Lumeo Design.</p>
        </div>
        <BrandAudit />
      </main>
      <SiteFooter />
    </div>
  );
}
