import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Tiny from "@/components/tiny/Tiny";

export const metadata: Metadata = {
  title: "Logo in a tweet · Lumeo",
  description: "Your whole logo as text that fits in one 280-character post. Anyone can paste the text back here and get the logo as an SVG or a PNG.",
};

export default function TinyPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Tiny />
      <SiteFooter />
    </div>
  );
}
