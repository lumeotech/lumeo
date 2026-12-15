import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Points from "@/components/help/Points";

export const metadata: Metadata = { title: "Points · Lumeo", description: "Who helps run Lumeo most: pictures drawn, copycats caught, designs judged." };

export default function PointsPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 pt-10 pb-24 sm:px-6 lg:pt-16"><Points /></main>
      <SiteFooter />
    </div>
  );
}
