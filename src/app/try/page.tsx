import type { Metadata } from "next";
import { LuBookOpen, LuHouse, LuPalette, LuScanLine } from "react-icons/lu";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Playground from "@/components/proof/Playground";

export const metadata: Metadata = {
  title: "Try Lumeo: any transaction, on-brand",
  description: "Paste a Robinhood Chain transaction, pick a ready-made kit and download the visual with its receipt and a proof link. No account, no wallet.",
};

export default function TryPage() {
  return (
    <div className="relative min-h-screen">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[480px] bg-hero-glow" />
      <SiteHeader here="try" links={[{ href: "/", label: "Home", icon: LuHouse }, { href: "/check", label: "Check an image", icon: LuScanLine }, { href: "/docs", label: "Docs", icon: LuBookOpen }]} cta={{ href: "/studio", label: "Studio", icon: LuPalette }} />
      <main className="mx-auto max-w-6xl space-y-8 px-4 pt-12 pb-20 sm:px-6">
        <div className="max-w-2xl space-y-3">
          <p className="font-mono text-xs tracking-wider text-emerald-300 uppercase">Open playground · no account, no wallet</p>
          <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-6xl">Any transaction, <span className="text-sunset-live">on-brand.</span></h1>
          <p className="text-lg text-muted-foreground">Paste a burn or mint from Robinhood Chain. Lumeo reads the figure from the chain, lays it out in a kit, checks it, and gives the image a proof link and a QR code anyone can open.</p>
        </div>
        <Playground />
      </main>
      <SiteFooter />
    </div>
  );
}
