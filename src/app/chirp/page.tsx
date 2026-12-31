import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Chirp from "@/components/chirp/Chirp";

export const metadata: Metadata = {
  title: "Send a logo by sound · Lumeo",
  description: "One device plays a few seconds of notes. Another one listens and draws the logo that was in them. Nothing is uploaded and the two never connect.",
};

export default function ChirpPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Chirp />
      <SiteFooter />
    </div>
  );
}
