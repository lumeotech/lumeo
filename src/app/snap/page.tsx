import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Snap from "@/components/snap/Snap";

export const metadata: Metadata = {
  title: "Snap a brand · Lumeo",
  description: "Point your camera at a sneaker, a street or a book cover and get a brand kit from it: colors with jobs that pass contrast, a type pairing, a pattern from the photo's shapes and a first post. Made in the browser, the photo is never uploaded.",
};

export default function SnapPage() {
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 pt-10 pb-24 sm:px-6 lg:pt-16"><Snap /></main>
      <SiteFooter />
    </div>
  );
}
