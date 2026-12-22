import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Holo from "@/components/holo/Holo";

export const metadata: Metadata = {
  title: "Holo card · Lumeo",
  description: "Your brand kit as a poster that behaves like a hologram card: tilt your phone or move the mouse and the foil catches the light. Share it with one link, or save it as a looping video.",
};

export default function HoloPage() {
  return <Holo header={<SiteHeader />} footer={<SiteFooter />} />;
}
