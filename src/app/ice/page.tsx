import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Ice from "@/components/ice/Ice";

export const metadata: Metadata = {
  title: "A countdown that melts · Lumeo",
  description: "Freeze your logo in a block of clear ice and pick the moment it is out. Everyone who opens the link sees the same block, melted just as far as it should be right now.",
};

export default function IcePage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Ice />
      <SiteFooter />
    </div>
  );
}
