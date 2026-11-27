import type { Metadata } from "next";
import { SiteHeader } from "@/components/Chrome";
import Studio from "@/components/Studio";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = {
  title: "Lumeo studio preview",
  description: "Developer preview of the Lumeo layout engine and compute layer. In development, not a live product.",
  robots: { index: false, follow: false },
};

export default function StudioPage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-white/[0.04] via-transparent to-transparent pb-16">
      <SiteHeader here="studio preview" links={[{ href: "/", label: "Site" }]} cta={{ href: "/docs", label: "Docs" }} />
      <main className="mx-auto max-w-[1400px] space-y-6 px-4 pt-10 sm:px-6">
        <div className="max-w-3xl space-y-3">
          <Badge variant="secondary" className="bg-amber-400/15 font-mono text-[10px] font-normal tracking-wider text-amber-300 uppercase">In development · developer preview</Badge>
          <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-5xl">Layout engine test bench</h1>
          <p className="text-muted-foreground">
            A working preview of the pipeline: parse, plan, generate, compose, check. Not the studio, not open to projects, and nothing here is final.
            Credits and $LUMEO are not wired in.
          </p>
        </div>
        <Studio />
      </main>
    </div>
  );
}
