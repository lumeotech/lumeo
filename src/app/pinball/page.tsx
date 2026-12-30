import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Pinball from "@/components/pinball/Pinball";

export const metadata: Metadata = {
  title: "Logo pinball · Lumeo",
  description: "Your logo as a pinball table you can play. Its shapes are the bumpers, its colors dress the machine. Light every part, then send the link with your score.",
};

export default function PinballPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Pinball />
      <SiteFooter />
    </div>
  );
}
