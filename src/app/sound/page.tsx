import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import SoundLoader from "@/components/sound/SoundLoader";

export const metadata: Metadata = {
  title: "Brand sound · Lumeo",
  description: "Turn your brand kit into a sonic logo. Your colors pick the key, your font picks the instrument, and your logo's outline is the melody. Save it as WAV or as an MP4 of your logo.",
};

export default function SoundPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader here="sound" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 pt-8 pb-20 sm:px-6 lg:pt-10">
        <div className="space-y-3">
          <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-6xl">Press play on <span className="text-sunset-live">your logo.</span></h1>
          <p className="max-w-2xl text-lg text-muted-foreground">Lumeo reads your kit and composes its sound. Your colors pick the key, your font picks the instrument, and the outline of your logo is the melody.</p>
        </div>
        <SoundLoader />
      </main>
      <SiteFooter />
    </div>
  );
}
