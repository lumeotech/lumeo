import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Lanyard from "@/components/lanyard/Lanyard";

// The badge's own typeface, only on this page. Its widths let a long name fill the same space as a short one.
const face = Archivo({ subsets: ["latin", "latin-ext"], axes: ["wdth"], variable: "--font-lanyard", display: "swap" });

export const metadata: Metadata = {
  title: "Swinging badge · Lumeo",
  description: "Make one event badge from your logo and send the link. Everyone types their own name, gives it a swing, and saves a picture, a video or a file to print.",
};

export default function LanyardPage() {
  return (
    <div className={`${face.variable} relative min-h-screen`}>
      <SiteHeader />
      <Lanyard />
      <SiteFooter />
    </div>
  );
}
