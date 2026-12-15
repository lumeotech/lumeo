import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Pixels from "@/components/help/Pixels";

export const metadata: Metadata = { title: "Pixel share · Lumeo", description: "Lend your browser's GPU to draw brand scenes, wallpapers and logo intros that Telegram groups ask the Lumeo bot for." };

export default function PixelsPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 pt-10 pb-24 sm:px-6 lg:pt-16"><Pixels /></main>
      <SiteFooter />
    </div>
  );
}
