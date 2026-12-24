import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Scope from "@/components/scope/Scope";

export const metadata: Metadata = {
  title: "Logo in sound · Lumeo",
  description: "Your logo as a stereo sound that draws it on an oscilloscope: the left channel moves the beam sideways, the right one up and down. Hear it, watch it, save the WAV, and check any WAV on the same screen.",
};

export default function ScopePage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Scope />
      <SiteFooter />
    </div>
  );
}
