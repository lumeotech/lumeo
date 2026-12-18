import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LuArrowRight, LuCheck, LuLink2 } from "react-icons/lu";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import LinkKitForm from "@/components/LinkKitForm";
import { Button } from "@/components/ui/button";
import UseCaseGrid from "@/components/UseCaseGrid";
import { USE_CASES } from "@/lib/use-cases";

/**
 * /for/base, /for/bnb, /for/solana: the chain trial's first phase. Projects on these chains can already use everything
 * that does not read a chain; the page says plainly what still reads Robinhood Chain only.
 */
const CHAINS = {
  base: { name: "Base", example: "0x… on Base" },
  bnb: { name: "BNB Chain", example: "0x… on BNB Chain" },
  solana: { name: "Solana", example: "the mint address" },
} as const;
type Slug = keyof typeof CHAINS;
const isSlug = (v: string): v is Slug => v in CHAINS;

export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(CHAINS).map((chain) => ({ chain }));

export async function generateMetadata({ params }: { params: Promise<{ chain: string }> }): Promise<Metadata> {
  const { chain } = await params;
  if (!isSlug(chain)) return {};
  const { name } = CHAINS[chain];
  return {
    title: `Lumeo for ${name} projects`,
    description: `Paste your ${name} token's contract address. Lumeo reads its picture, website and colors into a brand kit, then lays out every post in it, checked six ways.`,
  };
}

// Only the samples that need no chain: the cards that read Robinhood Chain are listed below, honestly, instead.
const SAMPLES = ["launch", "countdown", "partnership-card", "recap-card"];

const WORKS = [
  "A brand kit from your contract address, website, X handle or GitHub repo",
  "Studio and Design: every format, each layout checked six ways before export",
  "Countdown, Partnership, Recap and Milestone cards, in 14 languages",
  "A 3D logo made in your browser from your own logo file",
  "Scenes rendered on shared GPU nodes, three free a day",
  "The API and the MCP connector for your bots and agents",
];
const HOME_ONLY = [
  "PnL and Stats cards read from the chain",
  "The proof QR and its proof page",
  "Official Hub pages and the copycat radar",
  "Holder access with $LUMEO",
];

export default async function ForChainPage({ params }: { params: Promise<{ chain: string }> }) {
  const { chain } = await params;
  if (!isSlug(chain)) notFound();
  const { name, example } = CHAINS[chain];
  const cases = SAMPLES.map((slug) => USE_CASES.find((c) => c.slug === slug)).filter((c) => !!c);
  return (
    <div className="relative min-h-screen overflow-x-clip">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[560px] bg-hero-glow" />
      <SiteHeader here={`for ${name}`} />
      <main className="mx-auto max-w-6xl px-4 pt-14 sm:px-6">
        <p className="flex items-center gap-2 font-mono text-xs tracking-wider text-muted-foreground uppercase"><LuLink2 aria-hidden="true" className="size-3.5 text-orange-300" />For {name} projects</p>
        <h1 className="mt-4 max-w-4xl font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] text-balance sm:text-6xl">
          Your {name} token. <span className="text-sunset-live">Every post in its brand.</span>
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-muted-foreground text-pretty">
          Paste your token&apos;s contract address ({example}). Lumeo finds its listing, reads the picture, the website and its colors into a kit, and lays out every post in it.
        </p>
        <div className="mt-8 max-w-xl"><LinkKitForm /></div>

        <UseCaseGrid cases={cases} className="mt-14" />

        <section aria-labelledby="what-works" className="mt-16 grid gap-4 md:grid-cols-[1.4fr_1fr]">
          <div className="rounded-3xl bg-gradient-to-b from-white/[0.07] to-white/[0.02] p-6 ring-1 ring-white/10 sm:p-8">
            <h2 id="what-works" className="font-heading text-2xl font-extrabold tracking-tight">Works for {name} projects today</h2>
            <ul className="mt-4 space-y-2.5">
              {WORKS.map((w) => (
                <li key={w} className="flex gap-2.5 text-foreground/85"><LuCheck aria-hidden="true" className="mt-1 size-4 shrink-0 text-emerald-300" />{w}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-3xl p-6 ring-1 ring-white/10 sm:p-8">
            <h2 className="font-heading text-2xl font-extrabold tracking-tight">Robinhood Chain only, for now</h2>
            <p className="mt-2 text-sm text-muted-foreground">These read the chain itself, and Lumeo reads Robinhood Chain today.</p>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-muted-foreground marker:text-white/30">
              {HOME_ONLY.map((h) => <li key={h}>{h}</li>)}
            </ul>
          </div>
        </section>

        <div className="mt-12 flex flex-col items-start gap-3 sm:flex-row sm:items-center">
          <Button size="lg" className="group/button h-12 rounded-full px-6 text-base" asChild>
            <Link href="/studio">Open Studio <LuArrowRight aria-hidden="true" className="transition-transform group-hover/button:translate-x-1" /></Link>
          </Button>
          <p className="text-sm text-muted-foreground">Built on Robinhood Chain. Works for any token.</p>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
