import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Crew from "@/components/crew/Crew";

export const metadata: Metadata = {
  title: "Crew photos · Lumeo",
  description: "Send your team one link. Each person takes a photo and comes out in your brand's colors, light and ring, so the whole crew matches: profile pictures, X headers and a team wall. Made in the browser, nothing uploaded.",
};

export default function CrewPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 pt-10 pb-24 sm:px-6 lg:pt-16"><Crew /></main>
      <SiteFooter />
    </div>
  );
}
