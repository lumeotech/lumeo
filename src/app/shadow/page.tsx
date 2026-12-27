import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Shadow from "@/components/shadow/Shadow";

export const metadata: Metadata = {
  title: "One object, two shadows · Lumeo",
  description: "Two logos in one solid object. Light it from the front and the shadow is yours, light it from the side and it is your partner's. Turn it in the browser, save the video, or download the STL for a 3D printer.",
};

export default function ShadowPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Shadow />
      <SiteFooter />
    </div>
  );
}
