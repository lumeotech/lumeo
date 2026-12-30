import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Vinyl from "@/components/vinyl/Vinyl";

export const metadata: Metadata = {
  title: "Your logo pressed on vinyl · Lumeo",
  description: "Your brand sound cut into a record in your colors. Drop the needle, scratch it with your hand, zoom into the groove, and save the sleeve ready to print.",
};

export default function VinylPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Vinyl />
      <SiteFooter />
    </div>
  );
}
