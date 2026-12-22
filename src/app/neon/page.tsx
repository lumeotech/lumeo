import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Neon from "@/components/neon/Neon";

export const metadata: Metadata = {
  title: "Neon sign · Lumeo",
  description: "Your logo and name bent into glass neon tubes in your brand colors, on a brick, concrete, tile or dark glass wall. Switch it on, save a picture or a looping video, or send the link.",
};

export default function NeonPage() {
  return <Neon header={<SiteHeader />} footer={<SiteFooter />} />;
}
