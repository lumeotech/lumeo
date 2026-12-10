import type { Metadata } from "next";
import { LuHouse, LuSparkles } from "react-icons/lu";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Dashboard from "@/components/account/Dashboard";

export const metadata: Metadata = {
  title: "Dashboard · Lumeo",
  description: "Your brand kits, your own templates, recent posts and cards, and your Hub's on-brand and proof counts in one place. Sign in with a wallet (one signed message) to keep them on every device.",
  robots: { index: false },
};

export default function DashboardPage() {
  return (
    <div className="relative min-h-screen">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[480px] bg-hero-glow" />
      <SiteHeader here="dashboard" links={[{ href: "/studio", label: "Studio", icon: LuSparkles }]} cta={{ href: "/", label: "Home", icon: LuHouse }} />
      <main className="mx-auto max-w-6xl space-y-8 px-4 pt-12 pb-20 sm:px-6">
        <div className="max-w-2xl space-y-3">
          <p className="font-mono text-xs tracking-wider text-orange-300 uppercase">Dashboard · sign-in optional</p>
          <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-6xl">Your brand, <span className="text-sunset-live">in one place.</span></h1>
          <p className="text-lg text-muted-foreground">Kits, your own templates, what you posted lately and your Hub. Without an account it shows this browser; with one, it follows you to every device.</p>
        </div>
        <Dashboard />
      </main>
      <SiteFooter />
    </div>
  );
}
