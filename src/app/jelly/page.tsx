import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Jelly from "@/components/jelly/Jelly";

export const metadata: Metadata = {
  title: "Your logo as jelly · Lumeo",
  description: "Your logo as see-through jelly on a plate. Poke it, drag it, slap the table or drop a coin on it, and it wobbles until it settles. Save the video or a picture.",
};

export default function JellyPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Jelly />
      <SiteFooter />
    </div>
  );
}
