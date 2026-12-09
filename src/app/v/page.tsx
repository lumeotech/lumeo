import type { Metadata } from "next";
import { LuBookOpen, LuHouse, LuWandSparkles } from "react-icons/lu";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import VisualView from "@/components/VisualView";

export const metadata: Metadata = { title: "Your visual · Lumeo", robots: { index: false } };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function VisualPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  return (
    <div className="relative min-h-screen">
      <SiteHeader here="v" links={[{ href: "/", label: "Home", icon: LuHouse }, { href: "/docs", label: "Docs", icon: LuBookOpen }]} cta={{ href: "/studio", label: "Try the studio", icon: LuWandSparkles }} />
      <main className="mx-auto max-w-6xl px-4 pt-10 pb-20 sm:px-6">
        <VisualView text={one(q.text).slice(0, 400)} format={one(q.format)} hub={one(q.hub) || null} tx={one(q.tx) || null} />
      </main>
      <SiteFooter />
    </div>
  );
}
