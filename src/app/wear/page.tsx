import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Wear from "@/components/wear/Wear";

export const metadata: Metadata = {
  title: "Wear the brand · Lumeo",
  description: "Put your own picture in a brand's scene and take its wallpapers, for phone and desktop. Everything happens in your browser.",
};

export default function WearPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 pt-10 pb-24 sm:px-6 lg:pt-16"><Wear /></main>
      <SiteFooter />
    </div>
  );
}
