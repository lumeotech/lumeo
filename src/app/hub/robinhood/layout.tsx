import type { Metadata } from "next";
import { SITE } from "@/lib/site";

// The picture a shared link shows, for the Hub and every project page under it (drawn by video/src/HubCard.tsx).
// The title and description come from each page.
export const metadata: Metadata = {
  openGraph: { type: "website", siteName: "Lumeo", images: [{ url: "/og/robinhood-chain-hub.png", width: 1200, height: 630, alt: "Every brand on Robinhood Chain: example posts Lumeo drew in each project's own colors" }] },
  twitter: { card: "summary_large_image", site: SITE.xHandle },
};

export default function HubLayout({ children }: { children: React.ReactNode }) {
  return children;
}
