import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import StageSetup from "@/components/stage/StageSetup";

export const metadata: Metadata = {
  title: "Brand stage for streams · Lumeo",
  description: "Starting soon, live, be right back and ending scenes in your brand kit, with a lower third and a countdown. Copy one link into OBS or Streamlabs as a browser source. No sign-in.",
};

export default function StagePage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader here="stage" />
      <StageSetup />
      <SiteFooter />
    </div>
  );
}
