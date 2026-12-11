import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import ShipView from "@/components/hub/ShipView";

export const metadata: Metadata = { title: "Shipped · Lumeo", robots: { index: false } };

/** One ship of a Hub's Build Record. A small shell: the browser reads the Hub and its record and draws the post. */
export default async function ShipPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  return (
    <div className="relative min-h-screen">
      <SiteHeader here="hub" />
      <main className="mx-auto max-w-6xl px-4 pt-10 pb-20 sm:px-6"><ShipView slug={slug.toLowerCase()} id={id.toLowerCase()} /></main>
      <SiteFooter />
    </div>
  );
}
