import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Drones from "@/components/drones/Drones";

export const metadata: Metadata = {
  title: "Drone show · Lumeo",
  description: "Your logo drawn by hundreds of drones over a city at night: they trace the outline, fill it in your kit's colors, spell your words and land. Save it as a 1080p video or share it with one link.",
};

export default function DronesPage() {
  return <Drones header={<SiteHeader />} footer={<SiteFooter />} />;
}
