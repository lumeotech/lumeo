import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Ar from "@/components/ar/Ar";

export const metadata: Metadata = {
  title: "Logo in the room · Lumeo",
  description: "Your brand kit's logo as a glossy 3D object in your room, through your phone's camera. Chrome, liquid or holo. Take a photo or a clip; the camera picture never leaves your device.",
};

export default function ArPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Ar />
      <SiteFooter />
    </div>
  );
}
