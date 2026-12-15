import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Taste from "@/components/help/Taste";

export const metadata: Metadata = { title: "Taste · Lumeo", description: "Pick the better of two community designs. Holders' picks rank the gallery." };

export default function TastePage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 pt-10 pb-24 sm:px-6 lg:pt-16"><Taste /></main>
      <SiteFooter />
    </div>
  );
}
