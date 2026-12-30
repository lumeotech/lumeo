import type { Metadata } from "next";
import { Barlow_Condensed } from "next/font/google";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Departures from "@/components/departures/Departures";

// The letters printed on the flaps, only this page's.
const flap = Barlow_Condensed({ subsets: ["latin"], weight: ["600"], variable: "--font-flap", display: "swap" });

export const metadata: Metadata = {
  title: "Departure board · Lumeo",
  description: "Type your news and it clatters onto a split-flap board letter by letter, then the whole board turns into your logo. Share the link, play it full screen, or save the video with its sound.",
};

export default function DeparturesPage() {
  return (
    <div className={`${flap.variable} relative min-h-screen`}>
      <SiteHeader />
      <Departures />
      <SiteFooter />
    </div>
  );
}
