import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import MorphLoader from "@/components/morph/MorphLoader";

export const metadata: Metadata = {
  title: "Logo morph · Lumeo",
  description: "One logo turns into another, outline by outline, in the colors of both kits. For a rebrand reveal or a collab post: a 16:9 or square video and a looping GIF, made in your browser.",
};

export default function MorphPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader here="morph" />
      <main className="mx-auto max-w-6xl space-y-8 px-4 pt-8 pb-20 sm:px-6 lg:pt-10">
        <div className="space-y-3">
          <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-6xl">One logo, <span className="text-sunset-live">into the next.</span></h1>
          <p className="max-w-2xl text-lg text-pretty text-muted-foreground">A new logo lands better when people watch the old one turn into it. Pick two kits or two logo files and Lumeo lines up their outlines point by point, then morphs one into the other in flat color, chrome or liquid. Save it as a video or a GIF.</p>
        </div>
        <MorphLoader />
      </main>
      <SiteFooter />
    </div>
  );
}
