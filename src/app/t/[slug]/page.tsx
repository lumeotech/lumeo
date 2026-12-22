import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import Term from "@/components/term/Term";
import { termWidth } from "@/lib/term";

/**
 * /t/<slug> in a browser: the same text curl gets, in a faux terminal, with the curl line to copy and a width switch.
 * curl and scripts never reach this page (next.config.ts sends them to src/app/api/t). The page reads nothing on the
 * server; the terminal asks for the text the edge keeps.
 */
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ w?: string }> };
const SLUG = /^[a-z0-9-]{2,42}$/;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const slug = (await params).slug.toLowerCase();
  const name = slug.startsWith("0x") ? `${slug.slice(0, 6)}…${slug.slice(-4)}` : slug;
  return {
    title: `${name} in the terminal · Lumeo`,
    description: `curl lumeo.technology/t/${slug} prints the brand's logo, name and colors right in the terminal, in truecolor.`,
  };
}

export default async function TermPage({ params, searchParams }: Props) {
  const slug = (await params).slug.toLowerCase();
  if (!SLUG.test(slug)) notFound();
  return (
    <div className="relative min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 pt-10 pb-24 sm:px-6 lg:pt-16"><Term slug={slug} initialWidth={termWidth((await searchParams).w)} /></main>
      <SiteFooter />
    </div>
  );
}
