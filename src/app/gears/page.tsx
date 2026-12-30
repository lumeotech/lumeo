import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Gears from "@/components/gears/Gears";

export const metadata: Metadata = {
  title: "Gear logo · Lumeo",
  description: "Your logo cut across a set of real gears. Turn the crank and it falls apart, and after an exact number of turns every piece lines up again. Save the video, a picture or files to cut it for real.",
};

export default function GearsPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Gears />
      <SiteFooter />
    </div>
  );
}
