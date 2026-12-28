import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Stands from "@/components/stands/Stands";

export const metadata: Metadata = {
  title: "Card stunt · Lumeo",
  description: "A whole stand holds up colored cards and together they show your logo. Flip them and it is a word. See it in the browser, save the video, and get the seat sheet that says which card goes on which seat.",
};

export default function StandsPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Stands />
      <SiteFooter />
    </div>
  );
}
