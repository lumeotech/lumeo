import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import EngraveLoader from "@/components/engrave/EngraveLoader";

export const metadata: Metadata = {
  title: "Engraved note · Lumeo",
  description: "Your logo engraved the way banknotes are: hundreds of fine lines, rosettes worked out from its own outline, and a rule that turns out to be your name. All vector. Save it as SVG, PDF, PNG or a video of the dive.",
};

export default function EngravePage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <EngraveLoader />
      <SiteFooter />
    </div>
  );
}
