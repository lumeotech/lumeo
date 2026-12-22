import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Qr from "@/components/qr/Qr";

export const metadata: Metadata = {
  title: "Brand QR · Lumeo",
  description: "A QR code in your kit's colors, with modules in your logo's own shape, a logo in the middle and an optional call to action. It is read back in the browser before you can save it, so it scans. SVG and PNG, as a code, a sticker or a poster.",
};

export default function QrPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 pt-10 pb-24 sm:px-6 lg:pt-16"><Qr /></main>
      <SiteFooter />
    </div>
  );
}
