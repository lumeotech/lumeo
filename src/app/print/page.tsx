import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Print from "@/components/print/Print";

export const metadata: Metadata = {
  title: "Print your logo · Lumeo",
  description: "Your brand's logo as a keychain, coaster, desk sign or fridge magnet for a 3D printer. Sizes in millimetres, a check for lines too thin to print, and STL or two-color 3MF files made in your browser.",
};

export default function PrintPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Print />
      <SiteFooter />
    </div>
  );
}
