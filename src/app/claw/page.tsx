import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Claw from "@/components/claw/Claw";

export const metadata: Metadata = {
  title: "Claw machine · Lumeo",
  description: "A claw machine full of your logo. Hide up to five short lines in the toys, send the link, and whoever grabs one keeps the sticker.",
};

export default function ClawPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Claw />
      <SiteFooter />
    </div>
  );
}
