import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Holders from "@/components/holders/Holders";

export const metadata: Metadata = {
  title: "Holder access · Lumeo",
  description: "Hold 1,000,000 $LUMEO to use Lumeo's new tools 7 days early, get three times the AI use, and vote on what gets built next. Everything that is free stays free.",
};

export default function HoldersPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader here="holders" />
      <main className="mx-auto max-w-6xl px-4 pt-14 pb-20 sm:px-6">
        <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-7xl">Hold 1M $LUMEO.<br /><span className="text-sunset-live">Get the new tools first.</span></h1>
        <p className="mt-5 max-w-2xl text-lg text-muted-foreground">Holders use new tools 7 days before everyone else, get three times the AI use, and choose what gets built next. Everything that is free today stays free.</p>
        <Holders />
      </main>
      <SiteFooter />
    </div>
  );
}
