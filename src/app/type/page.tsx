import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import TypeLoader from "@/components/type/TypeLoader";

export const metadata: Metadata = {
  title: "Brand type · Lumeo",
  description: "A display font drawn from your logo. Lumeo reads its corners, curves and strokes, draws every letter in your browser, and gives you a font file to install.",
};

export default function TypePage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader here="type" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 pt-8 pb-20 sm:px-6 lg:pt-10">
        <div className="space-y-3">
          <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-6xl">A font drawn <span className="text-sunset-live">from your logo.</span></h1>
          <p className="max-w-2xl text-lg text-pretty text-muted-foreground">Lumeo reads the corners, curves and strokes of your logo and draws a display font to match. Change it, name it, install it.</p>
        </div>
        <TypeLoader />
      </main>
      <SiteFooter />
    </div>
  );
}
