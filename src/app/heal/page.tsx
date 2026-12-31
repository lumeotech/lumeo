import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Heal from "@/components/heal/Heal";

export const metadata: Metadata = {
  title: "The logo that heals · Lumeo",
  description: "Your logo, built from a few thousand cells that only talk to their neighbors. Cut it and it closes. Cut it in half and you get two. Save the video or send the link.",
};

export default function HealPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Heal />
      <SiteFooter />
    </div>
  );
}
