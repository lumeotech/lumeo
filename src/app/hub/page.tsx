import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import HubManager from "@/components/hub/HubManager";

export const metadata: Metadata = {
  title: "Make your Hub · Lumeo",
  description: "Your project's official brand page on Lumeo: kit and logo files, checked posts, the Verified by Lumeo badge and official links. Owned by whoever controls your domain.",
};

export default function HubPage() {
  return (
    <div className="relative min-h-screen">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px] bg-hero-glow" />
      <SiteHeader here="hub" />
      <main className="mx-auto max-w-6xl space-y-10 px-4 pt-12 sm:px-6">
        <div className="max-w-2xl space-y-3">
          <p className="font-mono text-xs tracking-wider text-muted-foreground uppercase">Hub · official brand page</p>
          <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-6xl">One official page <span className="text-sunset-live">for your brand.</span></h1>
          <p className="text-lg text-muted-foreground">Your kit with logo files, posts whose figures were checked against the chain, the Verified by Lumeo badge and your official links, at lumeo.technology/b/your-project. Only whoever controls your domain can publish or edit it.</p>
          <p className="text-sm text-muted-foreground">On Robinhood Chain? Lumeo may already have made a page for you. <a href="/hub/robinhood" className="text-orange-300 underline-offset-2 hover:underline">Find it in the Robinhood Chain Hub</a> and claim it.</p>
        </div>
        <HubManager />
      </main>
      <SiteFooter />
    </div>
  );
}
