import Link from "next/link";
import { ArrowRightIcon, CheckIcon, LayoutTemplateIcon, PaletteIcon, RefreshCwIcon, TypeIcon } from "lucide-react";
import ComputeStack from "@/components/ComputeStack";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import ContractAddress from "@/components/ContractAddress";
import FormatPicker from "@/components/FormatPicker";
import KitCanvas from "@/components/KitCanvas";
import { NetworkLoop, PixelsSection } from "@/components/NetworkStory";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const STEPS = [
  { n: "01", icon: PaletteIcon, tag: "Once per project", title: "Build your brand kit", body: "Upload the logo as SVG or PNG. Choose up to four colors and one or two typefaces. Done once per project." },
  { n: "02", icon: LayoutTemplateIcon, tag: "Per placement", title: "Pick a format", body: "Choose where the visual is going. Lumeo sets the size, the safe area and the text limits for that placement." },
  { n: "03", icon: TypeIcon, tag: "Every post", title: "Write one sentence", body: "Type what you are announcing. You get several layouts in your brand, ready to download and post." },
];

const FIXED = ["Logo file, proportions and clear space", "Exact color values from the kit", "Typeface, weights and casing", "Size and safe area of the format"];
const CHANGES = ["Headline and numbers you typed", "Layout and composition", "Generated background or scene", "Which kit color leads"];

const STATUS = [
  { when: "Building now", tone: "now", title: "Brand kit and static images", body: "Kit editor, built-in formats, PNG download." },
  { when: "Building now", tone: "now", title: "Background jobs on idle GPUs", body: "Async jobs to a decentralized GPU network, results back by signed webhook. Mock backgrounds until it is connected." },
  { when: "Planned next", tone: "next", title: "Short announcement video", body: "The same kit applied to clips of a few seconds." },
  { when: "Planned later", tone: "later", title: "API and network kits", body: "One endpoint for your own tools and bots, plus ready-made kits for node operators and network projects." },
];

const soft = "bg-gradient-to-b from-neutral-100 to-white";

function SectionHead({ eyebrow, title, lede, center }: { eyebrow: string; title: string; lede?: string; center?: boolean }) {
  return (
    <div className={center ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      <p className="font-mono text-xs tracking-wider text-muted-foreground uppercase">{eyebrow}</p>
      <h2 className="mt-3 font-heading text-4xl leading-[0.98] font-extrabold tracking-[-0.035em] sm:text-5xl">{title}</h2>
      {lede && <p className="mt-4 text-lg text-muted-foreground">{lede}</p>}
    </div>
  );
}

export default function Home() {
  return (
    <div className="relative">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[820px] bg-gradient-to-b from-neutral-100 via-neutral-50 to-white" />
      <SiteHeader
        links={[{ href: "#how", label: "How it works" }, { href: "#compute", label: "Compute" }, { href: "#formats", label: "Formats" }, { href: "#status", label: "Status" }]}
        cta={{ href: "/docs", label: "Docs" }}
      />

      {/* hero */}
      <section id="top" className="mx-auto max-w-6xl px-6 pt-16 pb-10 text-center sm:pt-24">
        <Badge variant="secondary" className="h-auto max-w-full rounded-full bg-white px-3 py-1 text-center font-mono text-[11px] font-normal tracking-wider whitespace-normal text-muted-foreground uppercase shadow-sm ring-1 ring-black/5">
          <span className="mr-1.5 inline-block size-1.5 rounded-full bg-amber-500" aria-hidden="true" />
          Visual studio for token projects · in development
        </Badge>
        <h1 className="mx-auto mt-6 max-w-4xl font-heading text-[clamp(48px,9vw,112px)] leading-[0.92] font-extrabold tracking-[-0.045em]">
          One brand.<br /><span className="text-sunset">Every visual.</span>
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-lg text-muted-foreground sm:text-xl">
          Lock your logo, colors and type once. Type one sentence, get banners, post images and headers that look like the same team made them. Your brand stays in the browser; the backgrounds are built to render on idle GPUs.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button size="lg" className="h-11 rounded-full px-6" asChild>
            <Link href="/docs">Read the docs <ArrowRightIcon /></Link>
          </Button>
          <Button size="lg" variant="secondary" className="h-11 rounded-full bg-white px-6 shadow-sm ring-1 ring-black/5 hover:bg-neutral-50" asChild>
            <a href="#how">See how it works</a>
          </Button>
        </div>
        <ContractAddress className="mt-6" />
      </section>

      <section className="mx-auto max-w-6xl px-4 sm:px-6">
        <KitCanvas />
        <p className="mt-3 text-center text-xs text-muted-foreground">Sample posts made with Lumeo's own brand kit. Logo and text are placed by the layout engine; the backgrounds here are mock gradients, not GPU output.</p>
      </section>

      <ComputeStack />

      {/* problem */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="rounded-3xl bg-neutral-950 px-6 py-16 text-white sm:px-14 sm:py-20">
          <p className="font-mono text-xs tracking-wider text-white/50 uppercase">The problem</p>
          <h2 className="mt-4 max-w-4xl font-heading text-4xl leading-[0.96] font-extrabold tracking-[-0.04em] sm:text-6xl">General generators forget your logo by the second image.</h2>
          <p className="mt-6 max-w-2xl text-lg text-white/70">A token project posts a new visual almost every day: a burn, a listing, a release. Each one has to look like the last. Lumeo keeps the logo, colors and type fixed and changes only what the announcement needs.</p>
        </div>
      </section>

      {/* how it works */}
      <section id="how" className="mx-auto max-w-6xl px-6 pt-24">
        <SectionHead eyebrow="How it works" title="Three steps, one brand." center />
        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {STEPS.map((s) => (
            <Card key={s.n} className={`border-0 shadow-sm ring-1 ring-black/5 ${soft}`}>
              <CardHeader className="gap-4">
                <div className="flex items-center justify-between">
                  <span className="grid size-11 place-items-center rounded-xl bg-white shadow-sm ring-1 ring-black/5"><s.icon className="size-5" /></span>
                  <span className="font-heading text-4xl font-extrabold text-neutral-200">{s.n}</span>
                </div>
                <Badge variant="secondary" className="w-fit bg-white font-mono text-[10px] font-normal tracking-wider uppercase ring-1 ring-black/5">{s.tag}</Badge>
                <CardTitle className="font-heading text-2xl font-extrabold tracking-tight">{s.title}</CardTitle>
                <CardDescription className="text-[15px] leading-relaxed">{s.body}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      </section>

      <PixelsSection />

      {/* formats */}
      <section id="formats" className="mx-auto max-w-6xl px-6 pt-24">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionHead eyebrow="Formats · in development" title="Formats built in" lede="Pick one to see its frame. The kit stays the same in every format." />
        </div>
        <div className="mt-10"><FormatPicker /></div>
      </section>

      {/* brand lock */}
      <section className="mx-auto max-w-6xl px-6 pt-24">
        <SectionHead eyebrow="Brand lock" title="The model never draws your logo." lede="Logo, color and type are placed by the layout engine from the kit you saved. They are not generated, so they cannot drift." />
        <div className="mt-10 grid gap-4 md:grid-cols-2">
          {[
            { title: "Stays fixed", icon: CheckIcon, items: FIXED, iconClass: "text-emerald-600" },
            { title: "Changes each time", icon: RefreshCwIcon, items: CHANGES, iconClass: "text-muted-foreground" },
          ].map((c) => (
            <Card key={c.title} className={`border-0 shadow-sm ring-1 ring-black/5 ${soft}`}>
              <CardHeader><CardTitle className="font-mono text-xs font-medium tracking-wider text-muted-foreground uppercase">{c.title}</CardTitle></CardHeader>
              <CardContent>
                <ul className="divide-y divide-black/5">
                  {c.items.map((x) => (
                    <li key={x} className="flex items-center gap-3 py-3 text-[17px]"><c.icon className={`size-4 shrink-0 ${c.iconClass}`} />{x}</li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <NetworkLoop />

      {/* status */}
      <section id="status" className="mx-auto max-w-6xl px-6 pt-24">
        <SectionHead eyebrow="Status" title="Where Lumeo stands" lede="Nothing on this list is live yet. This page changes as each part ships." />
        <Card className="mt-10 gap-0 border-0 py-0 shadow-sm ring-1 ring-black/5">
          {STATUS.map((s, i) => (
            <div key={s.title} className={`flex flex-col gap-3 px-6 py-5 sm:flex-row sm:items-center sm:gap-8 ${i ? "border-t border-black/5" : ""}`}>
              <Badge variant="secondary" className={`w-36 justify-center font-mono text-[10px] font-normal tracking-wider uppercase ${s.tone === "now" ? "bg-amber-100 text-amber-900" : ""}`}>{s.when}</Badge>
              <p className="text-[17px]"><span className="font-semibold">{s.title}.</span> <span className="text-muted-foreground">{s.body}</span></p>
            </div>
          ))}
        </Card>
      </section>

      {/* credits */}
      <section className="mx-auto max-w-6xl px-6 pt-24">
        <div className={`relative overflow-hidden rounded-3xl px-6 py-14 shadow-sm ring-1 ring-black/5 sm:px-14 ${soft}`}>
          <div className="flex flex-wrap items-end justify-between gap-8">
            <div className="max-w-2xl">
              <Badge variant="secondary" className="bg-white font-mono text-[10px] font-normal tracking-wider uppercase ring-1 ring-black/5">Not final</Badge>
              <h2 className="mt-4 font-heading text-4xl leading-[0.98] font-extrabold tracking-[-0.035em] sm:text-6xl">Credits run on <span className="text-sunset">$LUMEO</span>.</h2>
              <p className="mt-4 text-lg text-muted-foreground">Each generation costs credits, paid in $LUMEO. Holders get a free daily allowance. Prices and tiers will be published before the studio opens.</p>
            </div>
            <Button size="lg" className="h-11 rounded-full px-6" asChild>
              <Link href="/docs#credits">How credits work <ArrowRightIcon /></Link>
            </Button>
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
