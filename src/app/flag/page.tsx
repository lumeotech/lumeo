import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Flag from "@/components/flag/Flag";

export const metadata: Metadata = {
  title: "Your flag · Lumeo",
  description: "Your logo on a real flag. Raise it, turn the wind from calm to storm, then save a looping video, a picture or the full-size file a print shop needs.",
};

export default function FlagPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Flag />
      <SiteFooter />
    </div>
  );
}
