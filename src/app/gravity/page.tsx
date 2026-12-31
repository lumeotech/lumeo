import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Gravity from "@/components/gravity/Gravity";

export const metadata: Metadata = {
  title: "Your logo behind a black hole · Lumeo",
  description: "Drag a black hole in front of your logo and watch the light bend around it. Dead center, the strokes close into a ring. The paths come from Einstein's equation. Save a video, a picture or a link.",
};

export default function GravityPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Gravity />
      <SiteFooter />
    </div>
  );
}
