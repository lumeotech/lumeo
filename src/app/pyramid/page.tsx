import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Pyramid from "@/components/pyramid/Pyramid";

export const metadata: Metadata = {
  title: "Phone hologram · Lumeo",
  description: "Your logo floating inside a clear plastic pyramid on your phone. Play the four-view loop full screen, save it as a video, and print the cut template for a phone or tablet pyramid.",
};

export default function PyramidPage() {
  return <Pyramid header={<SiteHeader />} footer={<SiteFooter />} />;
}
