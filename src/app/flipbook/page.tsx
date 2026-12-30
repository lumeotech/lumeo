import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Flipbook from "@/components/flipbook/Flipbook";

export const metadata: Metadata = {
  title: "Flipbook · Lumeo",
  description: "Your logo as a pocket flipbook. Flick 48 pages on screen, or print them, cut, stack and clip, and the logo moves on real paper. Saves a print PDF, a video, a GIF and a link.",
};

export default function FlipbookPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Flipbook />
      <SiteFooter />
    </div>
  );
}
