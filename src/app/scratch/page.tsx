import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Scratch from "@/components/scratch/Scratch";

export const metadata: Metadata = {
  title: "Scratch card · Lumeo",
  description: "Put your news under foil in your brand's colors and share the link. Whoever opens it scratches the card with a finger or the mouse and finds the news. Save it as a video or a picture too.",
};

export default function ScratchPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Scratch />
      <SiteFooter />
    </div>
  );
}
