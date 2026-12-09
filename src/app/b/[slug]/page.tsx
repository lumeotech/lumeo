import type { Metadata } from "next";
import { LuBookOpen, LuHouse, LuWandSparkles } from "react-icons/lu";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import HubView from "@/components/hub/HubView";
import { SLUG } from "@/lib/hub";
import { hubDb } from "@/server/hub/store";

/**
 * /b/<slug>: a project's official Hub (update 27). The server only looks up the name for the page title (one small
 * query); the Hub itself is read and drawn in the visitor's browser, so a page view costs almost no Worker CPU.
 */
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  let name: string | null = null;
  if (SLUG.test(slug)) {
    try { name = (await hubDb()?.bySlug(slug))?.name ?? null; } catch { /* title without the name */ }
  }
  return name
    ? { title: `${name} · official Hub · Lumeo`, description: `${name}'s official brand kit, checked posts and links, verified by its domain.` }
    : { title: "Hub · Lumeo", robots: { index: false } };
}

export default async function HubPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return (
    <div className="relative min-h-screen">
      <SiteHeader here="hub" links={[{ href: "/", label: "Home", icon: LuHouse }, { href: "/docs", label: "Docs", icon: LuBookOpen }]} cta={{ href: "/studio", label: "Try the studio", icon: LuWandSparkles }} />
      <main className="mx-auto max-w-6xl px-4 pt-10 sm:px-6"><HubView slug={slug.toLowerCase()} /></main>
      <SiteFooter />
    </div>
  );
}
