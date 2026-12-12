import type { Metadata } from "next";
import BoardGate from "@/components/brand-board/BoardGate";
import { SiteFooter, SiteHeader } from "@/components/Chrome";

export const metadata: Metadata = {
  title: "Brand board · Lumeo",
  description: "Your brand kit on one board: logo, product screen, app icon, tagline, deck cover and posters, on a material made for your brand. Drawn in your browser, saved as PNG or a 12-second loop.",
};

export default function BoardPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader here="board" />
      <main className="mx-auto max-w-6xl space-y-8 px-4 pt-12 pb-20 sm:px-6">
        <div className="max-w-2xl space-y-3">
          <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-6xl">Your whole brand, <span className="text-sunset-live">on one board.</span></h1>
          <p className="text-lg text-muted-foreground">Lumeo reads your kit, makes a moving material for it, and shows both on a screen, an app icon, a deck cover and posters. It is all drawn in your browser.</p>
        </div>
        <BoardGate />
      </main>
      <SiteFooter />
    </div>
  );
}
