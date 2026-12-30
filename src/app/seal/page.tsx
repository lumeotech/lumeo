import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Seal from "@/components/seal/Seal";

export const metadata: Metadata = {
  title: "Wax seal · Lumeo",
  description: "Write a short letter, press your logo into wax and share the link. Whoever opens it breaks the seal, and it snaps differently depending on where they press. Save it as a video or a picture too.",
};

export default function SealPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <Seal />
      <SiteFooter />
    </div>
  );
}
