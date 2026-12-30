import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Glass from "@/components/glass/Glass";

export const metadata: Metadata = {
  title: "Your logo as a stained glass window · Lumeo",
  description: "Your logo cut into glass and lead, with the sun behind it. Drag the time of day and watch its colors cross the room, then print the numbered pattern at true size.",
};

export default function GlassPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Glass />
      <SiteFooter />
    </div>
  );
}
