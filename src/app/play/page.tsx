import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Play from "@/components/play/Play";

export const metadata: Metadata = {
  title: "Brand game · Lumeo",
  description: "Your brand kit as a small 3D game: your logo flies through walls cut in its own shape. Share it with one link, no account needed.",
};

export default function PlayPage() {
  return <Play header={<SiteHeader />} footer={<SiteFooter />} />;
}
