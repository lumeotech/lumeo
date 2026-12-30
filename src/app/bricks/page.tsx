import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Bricks from "@/components/bricks/Bricks";

export const metadata: Metadata = {
  title: "Brick build · Lumeo",
  description: "Your logo as a set of toy bricks. The site works out every brick, writes the building steps and the parts list, and you can really build it. Print the instructions or save the video.",
};

export default function BricksPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Bricks />
      <SiteFooter />
    </div>
  );
}
