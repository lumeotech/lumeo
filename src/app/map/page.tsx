import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import EcosystemMap from "@/components/map/EcosystemMap";

export const metadata: Metadata = {
  title: "The map · every Hub on Lumeo · Lumeo",
  description: "Every project with a Hub on Lumeo, official Hubs and Robinhood Chain Hub pages, drawn as one 3D city in its own brand colors. Find a project, open its Hub, or save a picture of your spot.",
};

export default function MapPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <EcosystemMap />
      <SiteFooter />
    </div>
  );
}
