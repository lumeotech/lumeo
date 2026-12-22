import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import World from "@/components/world/World";

export const metadata: Metadata = {
  title: "Brand world · Lumeo",
  description: "Your brand kit as a small 3D place: your logo as a glossy monument, your posters and tagline on the walls. Walk through it, fly a camera path and save a 1080p clip. Share it with one link.",
};

export default function WorldPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <World />
      <SiteFooter />
    </div>
  );
}
