import Link from "next/link";
import { LuSparkles, LuBookOpen, LuArrowRight, LuClapperboard, LuLayoutGrid, LuPlay, LuScanEye, LuShieldCheck, LuWandSparkles, LuWorkflow } from "react-icons/lu";
import ComputeStack from "@/components/ComputeStack";
import ContractAddress from "@/components/ContractAddress";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import HeroScene from "@/components/HeroScene";
import { AiFeatures, BrandLock, HowItWorks, Roadmap, SectionHead, StudioFeatures, UseCases } from "@/components/Features";
import FormatPicker from "@/components/FormatPicker";
import KitCanvas from "@/components/KitCanvas";
import Trailer from "@/components/Trailer";
import { Button } from "@/components/ui/button";
import { Enter, Reveal } from "@/components/motion/Reveal";
import { SITE } from "@/lib/site";

const arrow = "transition-transform group-hover/button:translate-x-1";

export default function Home() {
  return (
    <div className="relative">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[max(860px,100svh)] bg-hero-glow motion-safe:animate-drift" />
      <SiteHeader
        links={[
          { href: "#ai", label: "AI", icon: LuSparkles },
          { href: "#trailer", label: "Trailer", icon: LuClapperboard },
          { href: "#how", label: "How it works", icon: LuWorkflow },
          { href: "#formats", label: "Formats", icon: LuLayoutGrid },
          { href: "/try", label: "Try a transaction", icon: LuShieldCheck },
          { href: "/docs", label: "Docs", icon: LuBookOpen },
        ]}
        cta={{ href: "/studio", label: "Try the studio", icon: LuWandSparkles }}
      />

      {/* hero: the headline in the middle, a ring of real visuals around it (3D, from md up), copy and actions in the corners */}
      <section id="top" className="relative isolate flex flex-col md:min-h-[max(720px,calc(100svh-5rem))]">
        <HeroScene className="absolute inset-0 z-10" />
        <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-6 pt-10 pb-10 text-center md:pb-8">
          <Enter><a data-hero-keep href={SITE.xUrl} target="_blank" rel="noopener noreferrer" className="group inline-flex max-w-full flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-full bg-card px-3.5 py-1.5 font-mono text-[11px] tracking-wider text-muted-foreground uppercase shadow-sm ring-1 ring-white/10 transition-colors hover:text-foreground hover:ring-white/20">
            <span className="relative flex size-2" aria-hidden="true">
              <span className="absolute inline-flex size-full rounded-full bg-amber-400 opacity-70 motion-safe:animate-ping" />
              <span className="relative inline-flex size-2 rounded-full bg-amber-500" />
            </span>
            <span className="text-foreground">Still building</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">Follow on X <LuArrowRight aria-hidden="true" className="size-3 transition-transform group-hover:translate-x-0.5" /></span>
          </a></Enter>

          <div className="flex flex-1 flex-col items-center justify-center py-14 md:py-10">
            <Enter delay={0.08}><h1 data-hero-title className="mx-auto w-fit font-heading text-[clamp(48px,8.6vw,128px)] leading-[0.92] font-extrabold tracking-[-0.045em]">
              One brand.<br /><span className="text-sunset-live">Every visual.</span>
            </h1></Enter>
            <Enter delay={0.14}><p data-hero-keep className="mt-5 font-mono text-[11px] tracking-wider text-muted-foreground uppercase">AI art director · eight formats · checked against your kit</p></Enter>
          </div>

          <div className="grid gap-8 md:grid-cols-2 md:items-end md:text-left">
            <Enter delay={0.2} className="mx-auto max-w-md md:mx-0">
              <div data-hero-keep>
              <p className="font-heading text-2xl leading-tight font-semibold tracking-tight sm:text-[28px]">Your news, on brand.<br /><span className="text-muted-foreground">Checked before export.</span></p>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
                Lumeo&apos;s AI art director turns your news into banners, post images and headers. Your logo, colors and type are locked once, and every visual is checked against them before you can export it.
              </p>
              </div>
            </Enter>
            <Enter delay={0.26} className="flex flex-col items-center gap-3 md:items-end">
              <div data-hero-keep className="flex flex-wrap items-center justify-center gap-3 md:justify-end">
                <Button size="lg" className="h-11 rounded-full px-6" asChild>
                  <Link href="/studio"><LuWandSparkles />Try the studio <LuArrowRight className={arrow} /></Link>
                </Button>
                <Button size="lg" variant="secondary" className="h-11 rounded-full bg-card px-6 shadow-sm ring-1 ring-white/10 hover:bg-white/[0.08]" asChild>
                  <a href="#trailer"><LuPlay className="fill-current" />Watch the trailer</a>
                </Button>
              </div>
              <div data-hero-keep className="flex flex-wrap items-center justify-center gap-2 md:justify-end">
                <Button size="sm" variant="ghost" className="h-9 rounded-full px-3 text-muted-foreground hover:text-foreground" asChild>
                  <Link href="/try"><LuShieldCheck />Try any transaction, no wallet</Link>
                </Button>
                <ContractAddress variant="hero" />
              </div>
            </Enter>
          </div>
        </div>
      </section>

      <Enter delay={0.4} className="mx-auto mt-8 max-w-6xl px-4 sm:px-6">
        <KitCanvas />
        <p className="mt-3 text-center text-xs text-muted-foreground">Sample posts made with Lumeo&apos;s own brand kit. Logo and text are placed by the layout engine; the backgrounds here are mock gradients, not GPU output.</p>
      </Enter>

      {/* trailer */}
      <section id="trailer" className="mx-auto max-w-5xl scroll-mt-24 px-4 pt-24 sm:px-6">
        <SectionHead icon={LuClapperboard} eyebrow="Trailer · 0:25" title={<>Lumeo in <span className="text-sunset-live">25 seconds</span>.</>} lede="From one typed line to every format, checked before it ships." center />
        <Reveal className="mt-10"><Trailer /></Reveal>
      </section>

      <AiFeatures />

      <ComputeStack />

      {/* problem */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6">
        <Reveal className="spot rounded-3xl bg-glow px-6 py-16 text-white ring-1 ring-white/10 sm:px-14 sm:py-20">
          <p className="flex items-center gap-2 font-mono text-xs tracking-wider text-white/50 uppercase"><LuScanEye aria-hidden="true" className="size-3.5 text-orange-300" />The problem</p>
          <h2 className="mt-4 max-w-4xl font-heading text-4xl leading-[0.96] font-extrabold tracking-[-0.04em] sm:text-6xl">General generators forget your logo by the second image.</h2>
          <p className="mt-6 max-w-2xl text-lg text-white/70">A busy project posts a new visual almost every day: a release, an update, an event. Each one has to look like the last. Lumeo keeps the logo, colors and type fixed and changes only what the announcement needs.</p>
        </Reveal>
      </section>

      <HowItWorks />

      {/* formats */}
      <section id="formats" className="mx-auto max-w-6xl scroll-mt-24 px-6 pt-24">
        <SectionHead icon={LuLayoutGrid} eyebrow="Formats · in development" title="Formats built in" lede="Pick one to see its frame. The kit stays the same in every format." />
        <Reveal className="mt-10"><FormatPicker /></Reveal>
      </section>

      <StudioFeatures />

      <BrandLock />

      <UseCases />

      <Roadmap />

      <SiteFooter />
    </div>
  );
}
