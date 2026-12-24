import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Embroider from "@/components/embroider/Embroider";

export const metadata: Metadata = {
  title: "Embroider your logo · Lumeo",
  description: "Your brand's logo as a machine-embroidery file for a cap, a hoodie or a patch: up to four thread colors from your kit, a stitch-by-stitch preview, and a Tajima DST made in your browser.",
};

export default function EmbroiderPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Embroider />
      <SiteFooter />
    </div>
  );
}
