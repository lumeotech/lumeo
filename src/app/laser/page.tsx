import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Laser from "@/components/laser/Laser";

export const metadata: Metadata = {
  title: "Laser logo · Lumeo",
  description: "One beam of light draws your logo on a tower, a brick wall or a screen of water. Slow it down to watch the dot at work, then save the ILDA file, the path, a video or a picture.",
};

export default function LaserPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Laser />
      <SiteFooter />
    </div>
  );
}
