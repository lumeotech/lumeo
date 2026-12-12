import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Directory from "@/components/chain-hub/Directory";

export const metadata: Metadata = {
  title: "Robinhood Chain Hub · Lumeo",
  description: "A brand page for every active Robinhood Chain project: a draft kit read from its own site and live on-chain stats. Teams claim their page to take over their brand.",
};

export default function ChainHubPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader here="hub" />
      <main><Directory /></main>
      <SiteFooter />
    </div>
  );
}
