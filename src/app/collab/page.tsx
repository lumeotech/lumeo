import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import CollabLoader from "@/components/collab/CollabLoader";

export const metadata: Metadata = {
  title: "Collab · Lumeo",
  description: "Two brand kits become one launch kit: an A × B lockup, a shared palette, the announcement post in three sizes and a short clip. One link lets the partner team export the same thing.",
};

export default function CollabPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader here="collab" />
      <main className="mx-auto max-w-6xl space-y-8 px-4 pt-8 pb-20 sm:px-6 lg:pt-10">
        <div className="space-y-3">
          <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-6xl">Two brands, <span className="text-sunset-live">one launch.</span></h1>
          <p className="max-w-2xl text-lg text-pretty text-muted-foreground">Put your kit next to your partner&apos;s and get the lockup, a palette you both share, the announcement post and a short clip. Send the other team one link and they post the same thing.</p>
        </div>
        <CollabLoader />
      </main>
      <SiteFooter />
    </div>
  );
}
