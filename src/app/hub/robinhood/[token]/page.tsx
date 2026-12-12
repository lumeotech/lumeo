import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import BackLink from "@/components/chain-hub/BackLink";
import ProjectView from "@/components/chain-hub/ProjectView";
import { isToken, isTokenizedAsset, projectMeta } from "@/lib/chain-hub";
import { chainStore } from "@/server/chain-hub/store";

/**
 * /hub/robinhood/<token>: one Robinhood Chain project's page (docs/chain-hub-plan.md). The server only looks the
 * project up for the title, which says whether the page is unclaimed; the page itself is drawn in the browser.
 */
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const token = (await params).token.toLowerCase();
  let p = null;
  if (isToken(token)) {
    try { p = await chainStore()?.project(token); } catch { /* title without the name */ }
  }
  return p && p.status !== "removed" && !isTokenizedAsset(p.name, p.links) ? projectMeta(p) : { title: "Robinhood Chain Hub · Lumeo", robots: { index: false } };
}

export default async function ProjectPage({ params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token.toLowerCase();
  return (
    <div className="relative min-h-screen">
      <SiteHeader here="hub" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 pt-8 sm:px-6">
        <BackLink />
        {isToken(token) ? <ProjectView token={token} /> : <p className="rounded-xl border border-white/10 p-8 text-center text-muted-foreground">That is not a token address.</p>}
      </main>
      <SiteFooter />
    </div>
  );
}
