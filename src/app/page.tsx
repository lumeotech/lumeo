import Link from "next/link";
import { LuArrowRight, LuClapperboard, LuLayoutGrid, LuUsers, LuWandSparkles } from "react-icons/lu";
import ContractAddress from "@/components/ContractAddress";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import { BrandLock, Roadmap, SectionHead } from "@/components/Features";
import MakeCheckProve from "@/components/MakeCheckProve";
import UseCaseGrid from "@/components/UseCaseGrid";
import KitCanvas from "@/components/KitCanvas";
import LinkKitForm from "@/components/LinkKitForm";
import Trailer from "@/components/Trailer";
import { Button } from "@/components/ui/button";
import { Enter, Reveal } from "@/components/motion/Reveal";
import { USE_CASES } from "@/lib/use-cases";

const arrow = "transition-transform group-hover/button:translate-x-1";
const STEPS = ["Set your brand once", "Write what happened", "Download a checked post"];

// Order: the core (a brand studio for teams that post daily), then the proof, then getting a post out.
export default function Home() {
  return (
    <div className="relative overflow-x-clip">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[max(900px,100svh)] bg-hero-glow" />
      <SiteHeader />

      {/* hero: one headline, one line, two buttons, one picture of the product */}
      <section id="top" className="mx-auto max-w-6xl px-4 pt-14 text-center sm:px-6 md:pt-24">
        <Enter>
          <p className="inline-flex items-center gap-3 font-mono text-[11px] tracking-[0.12em] text-muted-foreground uppercase sm:text-xs">
            <span aria-hidden="true" className="h-px w-6 bg-white/15 sm:w-12" />
            <span aria-hidden="true" className="size-1.5 rounded-full bg-amber-400" />
            Brand studio · in development
            <span aria-hidden="true" className="h-px w-6 bg-white/15 sm:w-12" />
          </p>
        </Enter>
        <Enter delay={0.06}>
          <h1 className="mx-auto mt-6 font-heading text-[clamp(44px,7.4vw,104px)] leading-[0.92] font-extrabold tracking-[-0.045em] md:mt-7">
            <span className="block">Everything you show.</span>
            <span className="text-sunset-live">On-brand. Provable.</span>
          </h1>
        </Enter>
        <Enter delay={0.12}>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-muted-foreground text-pretty sm:text-xl md:mt-7">
            <span className="font-semibold text-foreground">Lumeo is a brand studio for teams that post every day.</span> Every post is checked six ways, and onchain figures come with a QR anyone can check.
          </p>
        </Enter>
        <Enter delay={0.18} className="mt-8 flex flex-col justify-center gap-3 sm:flex-row md:mt-9">
          <Button size="lg" className="group/button h-12 rounded-full px-6 text-base" asChild>
            <Link href="/studio">Start with your logo <LuArrowRight aria-hidden="true" className={arrow} /></Link>
          </Button>
          <Button size="lg" variant="ghost" className="h-12 rounded-full px-6 text-base ring-1 ring-white/15 hover:bg-white/[0.06]" asChild>
            <Link href="/use-cases">See use cases</Link>
          </Button>
        </Enter>

        <Enter delay={0.26} className="relative mt-12 md:mt-16">
          <div aria-hidden="true" className="absolute -inset-x-10 top-10 -bottom-10 -z-10 rounded-[48px] bg-[radial-gradient(50%_60%_at_50%_40%,rgb(255_107_53/16%),transparent_70%),radial-gradient(40%_50%_at_80%_70%,rgb(123_63_228/18%),transparent_70%)] blur-2xl" />
          <figure className="relative overflow-hidden rounded-xl bg-[#100e0d] text-left shadow-[0_40px_120px_-40px_rgba(0,0,0,0.8)] ring-1 ring-white/12 md:rounded-2xl">
            <span aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-sunset opacity-80" />
            <div aria-hidden="true" className="flex h-8 items-center gap-1.5 border-b border-white/[0.06] px-3 md:h-10 md:px-4">
              <span className="size-2 rounded-full bg-white/15 md:size-2.5" /><span className="size-2 rounded-full bg-white/15 md:size-2.5" /><span className="size-2 rounded-full bg-white/15 md:size-2.5" />
              <span className="mx-auto hidden rounded-md bg-white/[0.05] px-4 py-1 font-mono text-xs text-muted-foreground sm:block">lumeo.technology/studio</span>
            </div>
            <img src="/home/studio.webp" width={1800} height={900} alt="Lumeo Studio: a brand kit on the left, checked layouts of one sentence in the middle, formats and the sentence on the right." className="block aspect-[2/1] w-full" fetchPriority="high" />
            <figcaption className="sr-only">Lumeo Studio, as it runs in the browser today.</figcaption>
          </figure>
        </Enter>
        <ol aria-label="How Lumeo works" className="mx-auto mt-8 flex max-w-3xl flex-col items-center gap-3 font-mono text-xs tracking-wider text-muted-foreground uppercase sm:flex-row sm:justify-center sm:gap-4">
          {STEPS.map((s, i) => (
            <li key={s} className="flex items-center gap-4">
              {i > 0 && <span aria-hidden="true" className="hidden h-px w-10 bg-white/15 sm:block" />}
              <span><span className="mr-1.5 text-orange-300">0{i + 1}</span>{s}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* the core: one kit, every format */}
      <section id="how" className="mx-auto max-w-6xl scroll-mt-24 px-4 pt-28 sm:px-6">
        <SectionHead icon={LuLayoutGrid} eyebrow="One kit" title={<>One kit, <span className="text-sunset-live">every format.</span></>} lede="Add your logo, colors and type once. Every post, card and story is laid out in that brand, in every size you post." />
        <Reveal className="mt-10">
          <KitCanvas />
          <p className="mt-3 text-center text-xs text-muted-foreground">Sample posts made with Lumeo&apos;s own brand kit. Logo and text are placed by the layout engine; the backgrounds here are mock gradients, not GPU output.</p>
        </Reveal>
      </section>

      {/* the proof */}
      <MakeCheckProve />
      <BrandLock />

      {/* getting a post out */}
      <section id="use-cases" className="mx-auto max-w-6xl scroll-mt-24 px-4 pt-28 sm:px-6">
        <SectionHead icon={LuUsers} eyebrow="Use cases" title="Made for projects that post every day." lede="Launches, updates, milestones, listings. Each example was laid out by the Lumeo engine from one sentence; Make this opens it in Studio." />
        <UseCaseGrid cases={USE_CASES.slice(0, 4)} className="mt-10" />
        <div className="mt-6 flex justify-center">
          <Button variant="ghost" className="group/button rounded-full ring-1 ring-white/15" asChild><Link href="/use-cases">All examples<LuArrowRight className={arrow} /></Link></Button>
        </div>
      </section>

      <section id="trailer" className="mx-auto max-w-5xl scroll-mt-24 px-4 pt-28 sm:px-6">
        <SectionHead icon={LuClapperboard} eyebrow="Trailer · 0:25" title={<>Lumeo in <span className="text-sunset-live">25 seconds</span>.</>} lede="From one typed line to every format, checked before it ships." center />
        <Reveal className="mt-10"><Trailer /></Reveal>
      </section>

      <Roadmap />

      {/* close: the same first step, or a link and Lumeo builds the kit */}
      <section className="mx-auto max-w-3xl px-4 pt-32 text-center sm:px-6">
        <Reveal>
          <h2 className="font-heading text-4xl leading-[0.98] font-extrabold tracking-[-0.035em] sm:text-6xl">Start with <span className="text-sunset-live">your logo.</span></h2>
          <p className="mx-auto mt-4 max-w-xl text-lg text-muted-foreground">Or paste your site or X handle, and Lumeo reads your logo, colors and fonts into a kit.</p>
          <div className="mx-auto mt-8 flex max-w-md flex-col gap-3">
            <LinkKitForm />
            <Button size="lg" className="group/button h-12 rounded-full text-base" asChild>
              <Link href="/studio"><LuWandSparkles aria-hidden="true" />Open Studio <LuArrowRight aria-hidden="true" className={arrow} /></Link>
            </Button>
          </div>
          <ContractAddress variant="hero" className="mt-8" />
        </Reveal>
      </section>

      <SiteFooter />
    </div>
  );
}
