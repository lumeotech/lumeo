import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Balloon from "@/components/balloon/Balloon";

export const metadata: Metadata = {
  title: "Your logo as a foil balloon · Lumeo",
  description: "Hold the button and blow your logo up: two sheets of shiny foil, real wrinkles along the weld, and a pop if you go too far. Save the video or a see-through picture.",
};

export default function BalloonPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Balloon />
      <SiteFooter />
    </div>
  );
}
