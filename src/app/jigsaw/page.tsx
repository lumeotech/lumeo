import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Jigsaw from "@/components/jigsaw/Jigsaw";

export const metadata: Metadata = {
  title: "Logo jigsaw · Lumeo",
  description: "Your logo as a jigsaw with a message on the back. Write it, send the link, and people solve the puzzle to read what it says.",
};

export default function JigsawPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Jigsaw />
      <SiteFooter />
    </div>
  );
}
