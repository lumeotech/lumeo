import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Ferro from "@/components/ferro/Ferro";

export const metadata: Metadata = {
  title: "Your logo in magnetic liquid · Lumeo",
  description: "Switch the magnet on and a flat pool of black liquid climbs into your logo in sharp, mirror-smooth spikes. Move your hand and they follow. Save the video, a picture or a link.",
};

export default function FerroPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Ferro />
      <SiteFooter />
    </div>
  );
}
