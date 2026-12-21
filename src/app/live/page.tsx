import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Live from "@/components/live/Live";

export const metadata: Metadata = {
  title: "Play your logo a song · Lumeo",
  description: "Drop in a song, record your voice or turn on the mic, and your logo moves with it in your brand's colors. Run it full screen or save it as an MP4 with the sound. Everything happens in your browser.",
};

export default function LivePage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader here="live" />
      <main><Live /></main>
      <SiteFooter />
    </div>
  );
}
