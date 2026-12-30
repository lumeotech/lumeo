import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Globe from "@/components/globe/Globe";

export const metadata: Metadata = {
  title: "Your logo in a snow globe · Lumeo",
  description: "Put your logo in a snow globe and shake it with the mouse, a finger or your phone. Snow, gold or tiny copies of the logo fall and settle on it. Save a video, a picture or a link.",
};

export default function GlobePage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Globe />
      <SiteFooter />
    </div>
  );
}
