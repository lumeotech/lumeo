import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Noise from "@/components/noise/Noise";

export const metadata: Metadata = {
  title: "Pause and it's gone · Lumeo",
  description: "Your logo in random tiles, there only while they move. Pause it, or take a screenshot, and all that is left is noise. Save the video, a GIF or a link.",
};

export default function NoisePage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Noise />
      <SiteFooter />
    </div>
  );
}
