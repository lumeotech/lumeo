import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import RebrandLoader from "@/components/rebrand/RebrandLoader";

export const metadata: Metadata = {
  title: "Rebrand all · Lumeo",
  description: "New logo, colors or font? Every design you saved moves to the new kit in one go, with the brand checks run on each, an undo, your old post pictures redone and an old vs new card to post.",
};

export default function RebrandPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader here="rebrand" />
      <main className="mx-auto max-w-6xl space-y-8 px-4 pt-8 pb-20 sm:px-6 lg:pt-10">
        <div className="space-y-3">
          <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-6xl">New kit. Every design <span className="text-sunset-live">moves with it.</span></h1>
          <p className="max-w-2xl text-lg text-pretty text-muted-foreground">Changed your logo, colors or font? Pick the old kit and the new one. Each saved design is redrawn in the new kit and checked again before you apply it, and the old versions stay one click away.</p>
        </div>
        <RebrandLoader />
      </main>
      <SiteFooter />
    </div>
  );
}
