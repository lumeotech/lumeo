import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Watch from "@/components/help/Watch";

export const metadata: Metadata = { title: "Brand watch · Lumeo", description: "Report an account, site, post or contract that copies a brand. Lumeo checks it and the team confirms the catch." };

export default function WatchPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 pt-10 pb-24 sm:px-6 lg:pt-16"><Watch /></main>
      <SiteFooter />
    </div>
  );
}
