import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Domino from "@/components/domino/Domino";

export const metadata: Metadata = {
  title: "Domino drop · Lumeo",
  description: "Up to 8,000 dominoes in one chain. Standing, they show nothing. Push the first one and the fallen field is your logo. Save the video, or print the building plan and do it with real dominoes.",
};

export default function DominoPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Domino />
      <SiteFooter />
    </div>
  );
}
