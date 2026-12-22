import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Bio from "@/components/bio/Bio";

export const metadata: Metadata = {
  title: "Link in bio · Lumeo",
  description: "One link for your X bio: a page with all your links, drawn in your brand kit. Every button shows the address it opens. Nothing is stored; the page lives inside its link.",
};

export default function LinkPage() {
  return <Bio header={<SiteHeader />} footer={<SiteFooter />} />;
}
