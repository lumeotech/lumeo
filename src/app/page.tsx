import Link from "next/link";
import type { IconType } from "react-icons";
import { LuActivity, LuArrowRight, LuBadgeCheck, LuBookOpen, LuCheck, LuClock, LuCoins, LuCpu, LuGift, LuHammer, LuLayoutGrid, LuLayoutTemplate, LuLock, LuMousePointerClick, LuPalette, LuRefreshCw, LuRocket, LuScanEye, LuShieldCheck, LuSparkles, LuType, LuWorkflow } from "react-icons/lu";
import ComputeStack from "@/components/ComputeStack";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import ContractAddress from "@/components/ContractAddress";
import FormatPicker from "@/components/FormatPicker";
import KitCanvas from "@/components/KitCanvas";
import { NetworkLoop, PixelsSection } from "@/components/NetworkStory";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Enter, Reveal } from "@/components/motion/Reveal";
import { IconChip } from "@/components/IconChip";
import { SITE } from "@/lib/site";

const STEPS = [
  { n: "01", icon: LuPalette, tag: "Once per project", title: "Build your brand kit", body: "Upload the logo as SVG or PNG. Choose up to four colors and one or two typefaces. Done once per project." },
  { n: "02", icon: LuLayoutTemplate, tag: "Per placement", title: "Pick a format", body: "Choose where the visual is going. Lumeo sets the size, the safe area and the text limits for that placement." },
  { n: "03", icon: LuType, tag: "Every post", title: "Write one sentence", body: "Type what you are announcing. You get several layouts in your brand, ready to download and post." },
];

const FIXED = ["Logo file, proportions and clear space", "Exact color values from the kit", "Typeface, weights and casing", "Size and safe area of the format"];
const CHANGES = ["Headline and numbers you typed", "Layout and composition", "Generated background or scene", "Which kit color leads"];

const STATUS: { when: string; tone: string; title: string; body: string; icon: IconType }[] = [
  { when: "Building now", tone: "now", icon: LuHammer, title: "Brand kit and static images", body: "Kit editor, built-in formats, PNG download." },
  { when: "Building now", tone: "now", icon: LuCpu, title: "Background jobs on idle GPUs", body: "Async jobs to a decentralized GPU network, results back by signed webhook. Mock backgrounds until it is connected." },
  { when: "Planned next", tone: "next", icon: LuClock, title: "Short announcement video", body: "The same kit applied to clips of a few seconds." },
  { when: "Planned later", tone: "later", icon: LuRocket, title: "API and network kits", body: "One endpoint for your own tools and bots, plus ready-made kits for node operators and network projects." },
];

const soft = "bg-gradient-to-b from-white/[0.07] to-white/[0.02]";
const arrow = "transition-transform group-hover/button:translate-x-1";

const CREDIT_POINTS = [
  { icon: LuCoins, label: "Credits paid in $LUMEO" },
  { icon: LuGift, label: "Daily allowance for holders" },
  { icon: LuSparkles, label: "Creator rewards, hourly" },
];

function SectionHead({ eyebrow, title, lede, center, icon: Icon }: { eyebrow: string; title: string; lede?: string; center?: boolean; icon?: IconType }) {
  return (
    <Reveal className={center ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      <p className={`flex items-center gap-2 font-mono text-xs tracking-wider text-muted-foreground uppercase ${center ? "justify-center" : ""}`}>
        {Icon && <Icon aria-hidden="true" className="size-3.5 text-orange-300" />}{eyebrow}
      </p>
      <h2 className="mt-3 font-heading text-4xl leading-[0.98] font-extrabold tracking-[-0.035em] sm:text-5xl">{title}</h2>
      {lede && <p className="mt-4 text-lg text-muted-foreground">{lede}</p>}
    </Reveal>
  );
}

export default function Home() {
  return (
    <div className="relative">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[820px] bg-hero-glow motion-safe:animate-drift" />
      <SiteHeader
        links={[{ href: "#how", label: "How it works", icon: LuWorkflow }, { href: "#compute", label: "Compute", icon: LuCpu }, { href: "#formats", label: "Formats", icon: LuLayoutGrid }, { href: "#status", label: "Status", icon: LuActivity }]}
        cta={{ href: "/docs", label: "Docs", icon: LuBookOpen }}
      />

      {/* hero */}
      <section id="top" className="mx-auto max-w-6xl px-6 pt-16 pb-10 text-center sm:pt-24">
        <Enter><a href={SITE.xUrl} target="_blank" rel="noopener noreferrer" className="group inline-flex max-w-full flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-full bg-card px-3.5 py-1.5 font-mono text-[11px] tracking-wider text-muted-foreground uppercase shadow-sm ring-1 ring-white/10 transition-colors hover:text-foreground hover:ring-white/20">
          <span className="relative flex size-2" aria-hidden="true">
            <span className="absolute inline-flex size-full rounded-full bg-amber-400 opacity-70 motion-safe:animate-ping" />
            <span className="relative inline-flex size-2 rounded-full bg-amber-500" />
          </span>
          <span className="text-foreground">Still building</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">Follow on X <LuArrowRight aria-hidden="true" className="size-3 transition-transform group-hover:translate-x-0.5" /></span>
        </a></Enter>
        <Enter delay={0.08}><h1 className="mx-auto mt-6 max-w-4xl font-heading text-[clamp(48px,9vw,112px)] leading-[0.92] font-extrabold tracking-[-0.045em]">
          One brand.<br /><span className="text-sunset-live">Every visual.</span>
        </h1></Enter>
        <Enter delay={0.16}><p className="mx-auto mt-6 max-w-xl text-lg text-muted-foreground sm:text-xl">
          Lock your logo, colors and type once. Type one sentence, get banners, post images and headers that look like the same team made them. Your brand stays in the browser; the backgrounds are built to render on idle GPUs.
        </p></Enter>
        <Enter delay={0.24} className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button size="lg" className="h-11 rounded-full px-6" asChild>
            <Link href="/docs"><LuBookOpen />Read the docs <LuArrowRight className={arrow} /></Link>
          </Button>
          <Button size="lg" variant="secondary" className="h-11 rounded-full bg-card px-6 shadow-sm ring-1 ring-white/10 hover:bg-white/[0.08]" asChild>
            <a href="#how"><LuMousePointerClick />See how it works</a>
          </Button>
        </Enter>
        <Enter delay={0.32}><ContractAddress className="mt-6" /></Enter>
      </section>

      <Enter delay={0.4} className="mx-auto max-w-6xl px-4 sm:px-6">
        <KitCanvas />
        <p className="mt-3 text-center text-xs text-muted-foreground">Sample posts made with Lumeo's own brand kit. Logo and text are placed by the layout engine; the backgrounds here are mock gradients, not GPU output.</p>
      </Enter>

      <ComputeStack />

      {/* problem */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6">
        <Reveal className="spot rounded-3xl bg-glow px-6 py-16 text-white ring-1 ring-white/10 sm:px-14 sm:py-20">
          <p className="flex items-center gap-2 font-mono text-xs tracking-wider text-white/50 uppercase"><LuScanEye aria-hidden="true" className="size-3.5 text-orange-300" />The problem</p>
          <h2 className="mt-4 max-w-4xl font-heading text-4xl leading-[0.96] font-extrabold tracking-[-0.04em] sm:text-6xl">General generators forget your logo by the second image.</h2>
          <p className="mt-6 max-w-2xl text-lg text-white/70">A token project posts a new visual almost every day: a burn, a listing, a release. Each one has to look like the last. Lumeo keeps the logo, colors and type fixed and changes only what the announcement needs.</p>
        </Reveal>
      </section>

      {/* how it works */}
      <section id="how" className="mx-auto max-w-6xl px-6 pt-24">
        <SectionHead eyebrow="How it works" title="Three steps, one brand." center icon={LuWorkflow} />
        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <Reveal key={s.n} delay={i * 0.1} className="h-full"><Card className={`spot group lift h-full border-0 shadow-sm ring-1 ring-white/10 ${soft}`}>
              <CardHeader className="gap-4">
                <div className="flex items-center justify-between">
                  <IconChip icon={s.icon} />
                  <span className="font-heading text-4xl font-extrabold text-white/10 transition-colors duration-300 group-hover:text-white/25">{s.n}</span>
                </div>
                <Badge variant="secondary" className="w-fit bg-card font-mono text-[10px] font-normal tracking-wider uppercase ring-1 ring-white/10">{s.tag}</Badge>
                <CardTitle className="font-heading text-2xl font-extrabold tracking-tight">{s.title}</CardTitle>
                <CardDescription className="text-[15px] leading-relaxed">{s.body}</CardDescription>
              </CardHeader>
            </Card></Reveal>
          ))}
        </div>
      </section>

      <PixelsSection />

      {/* formats */}
      <section id="formats" className="mx-auto max-w-6xl px-6 pt-24">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionHead icon={LuLayoutGrid} eyebrow="Formats · in development" title="Formats built in" lede="Pick one to see its frame. The kit stays the same in every format." />
        </div>
        <Reveal className="mt-10"><FormatPicker /></Reveal>
      </section>

      {/* brand lock */}
      <section className="mx-auto max-w-6xl px-6 pt-24">
        <SectionHead icon={LuLock} eyebrow="Brand lock" title="The model never draws your logo." lede="Logo, color and type are placed by the layout engine from the kit you saved. They are not generated, so they cannot drift." />
        <div className="mt-10 grid gap-4 md:grid-cols-2">
          {[
            { title: "Stays fixed", head: LuShieldCheck, icon: LuCheck, items: FIXED, iconClass: "text-emerald-400" },
            { title: "Changes each time", head: LuRefreshCw, icon: LuRefreshCw, items: CHANGES, iconClass: "text-muted-foreground" },
          ].map((c, i) => (
            <Reveal key={c.title} delay={i * 0.1} className="h-full"><Card className={`spot group lift h-full border-0 shadow-sm ring-1 ring-white/10 ${soft}`}>
              <CardHeader className="flex flex-row items-center gap-3"><IconChip icon={c.head} size="sm" /><CardTitle className="font-mono text-xs font-medium tracking-wider text-muted-foreground uppercase">{c.title}</CardTitle></CardHeader>
              <CardContent>
                <ul className="divide-y divide-white/10">
                  {c.items.map((x) => (
                    <li key={x} className="group/row -mx-2 flex items-center gap-3 rounded-lg px-2 py-3 text-[17px] transition-colors duration-200 hover:bg-white/[0.04]"><c.icon aria-hidden="true" className={`size-4 shrink-0 transition-transform duration-300 motion-safe:group-hover/row:scale-125 ${c.iconClass}`} />{x}</li>
                  ))}
                </ul>
              </CardContent>
            </Card></Reveal>
          ))}
        </div>
      </section>

      <NetworkLoop />

      {/* status */}
      <section id="status" className="mx-auto max-w-6xl px-6 pt-24">
        <SectionHead icon={LuActivity} eyebrow="Status" title="Where Lumeo stands" lede="Nothing on this list is live yet. This page changes as each part ships." />
        <Reveal className="mt-10"><Card className="spot gap-0 border-0 py-0 shadow-sm ring-1 ring-white/10">
          {STATUS.map((s, i) => (
            <div key={s.title} className={`group flex flex-col gap-3 px-6 py-5 transition-colors duration-200 hover:bg-white/[0.03] sm:flex-row sm:items-center sm:gap-6 ${i ? "border-t border-white/10" : ""}`}>
              <IconChip icon={s.icon} size="sm" className={s.tone === "now" ? "text-amber-300" : "text-muted-foreground"} />
              <Badge variant="secondary" className={`w-36 justify-center font-mono text-[10px] font-normal tracking-wider uppercase ${s.tone === "now" ? "bg-amber-400/15 text-amber-300" : ""}`}>{s.when}</Badge>
              <p className="text-[17px]"><span className="font-semibold">{s.title}.</span> <span className="text-muted-foreground">{s.body}</span></p>
            </div>
          ))}
        </Card></Reveal>
      </section>

      {/* credits */}
      <section className="mx-auto max-w-6xl px-6 pt-24">
        <Reveal className={`spot relative overflow-hidden rounded-3xl px-6 py-14 shadow-sm ring-1 ring-white/10 sm:px-14 ${soft}`}>
          <div className="flex flex-wrap items-end justify-between gap-8">
            <div className="max-w-2xl">
              <Badge variant="secondary" className="bg-card font-mono text-[10px] font-normal tracking-wider uppercase ring-1 ring-white/10"><LuBadgeCheck aria-hidden="true" />Not final</Badge>
              <h2 className="mt-4 font-heading text-4xl leading-[0.98] font-extrabold tracking-[-0.035em] sm:text-6xl">Credits run on <span className="text-sunset">$LUMEO</span>.</h2>
              <p className="mt-4 text-lg text-muted-foreground">Each generation costs credits, paid in $LUMEO. Holders get a free daily allowance, and every verified post earns a little back: creator rewards, credited hourly and claimable any time. Prices, tiers and reward ranges will be published before the studio opens.</p>
              <ul className="mt-6 flex flex-wrap gap-2">
                {CREDIT_POINTS.map((c) => (
                  <li key={c.label} className="group inline-flex items-center gap-2 rounded-full bg-card px-3 py-1.5 text-sm text-foreground/85 ring-1 ring-white/10 transition duration-200 hover:ring-orange-400/40 motion-safe:hover:-translate-y-0.5">
                    <c.icon aria-hidden="true" className="size-4 text-orange-300 transition-transform duration-300 motion-safe:group-hover:scale-110" />{c.label}
                  </li>
                ))}
              </ul>
            </div>
            <Button size="lg" className="h-11 rounded-full px-6" asChild>
              <Link href="/docs#credits"><LuCoins />How credits work <LuArrowRight className={arrow} /></Link>
            </Button>
          </div>
        </Reveal>
      </section>

      <SiteFooter />
    </div>
  );
}
