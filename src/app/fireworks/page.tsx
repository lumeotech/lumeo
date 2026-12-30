import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Fireworks from "@/components/fireworks/Fireworks";

export const metadata: Metadata = {
  title: "Midnight fireworks · Lumeo",
  description: "Your logo goes off as fireworks at midnight. Add two lines of words and share the link: it counts down to the new year in each viewer's own time zone. Save it as a video or a picture too.",
};

export default function FireworksPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Fireworks />
      <SiteFooter />
    </div>
  );
}
