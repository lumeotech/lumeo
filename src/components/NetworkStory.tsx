import { CpuIcon, LayoutTemplateIcon, MegaphoneIcon, MessageSquareTextIcon, RefreshCwIcon, ServerIcon, ShieldCheckIcon, SparklesIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { backgroundJob, listedMicroUsdg } from "@/lib/background";
import { formatById } from "@/lib/formats";
import { SAMPLE_KIT, palette } from "@/lib/kit";
import { cn } from "@/lib/utils";
import { Reveal } from "./motion/Reveal";
import { Flywheel, JobFlow } from "./motion/Scenes";

/**
 * The compute story, told without naming a provider: where a visual's pixels come from (idle GPUs on a decentralized
 * network), and the flywheel between a GPU network's community and Lumeo. Both are the design, labelled as such.
 * Numbers are real: job payload fields from src/lib/background.ts, the listed SDXL price for 1024x768 at 25 steps,
 * and the six brand checks from src/lib/layout.ts.
 */

/** The real job for the post-16x9 sample, built by the same function the studio uses. */
const JOB = backgroundJob(palette(SAMPLE_KIT), formatById("post-16x9")!, "sdxl", 7);
const JOB_USDG = (listedMicroUsdg(JOB) / 1e6).toFixed(3);

const PIPELINE = [
  { step: "parse", icon: MessageSquareTextIcon, where: "Browser", title: "One line in", body: "Headline, support line and figures are split out. Figures are matched, never rewritten." },
  { step: "plan", icon: LayoutTemplateIcon, where: "Browser", title: "Deterministic layout", body: "Logo, colors, type and safe area come from your kit. Same input, same layout, every time." },
  { step: "render", icon: CpuIcon, where: "Idle GPU", title: "One background job", body: "SDXL renders an empty scene from your palette. No logo, no text, no kit file in the request." },
  { step: "verify", icon: ShieldCheckIcon, where: "Network + browser", title: "Verified, then composed", body: "The network verifies the job before it is paid. Six brand checks pass before you can export." },
];

const SPECS = [
  ["Logo bytes sent to the GPU", "0"],
  [`Listed price, SDXL ${JOB.width}×${JOB.height} · ${JOB.steps} steps`, `${JOB_USDG} USDG`],
  ["Lumeo server time per job", "one short request"],
  ["Brand checks before export", "6, all must pass"],
];

const LOOP = [
  { icon: SparklesIcon, step: "post", title: "A project posts", body: "One line in, on-brand visuals out for every format: X banner, post image, square, DEX header." },
  { icon: CpuIcon, step: "job", title: "Each visual is a job", body: "Every post files one background render. Small, steady, daily: the exact workload idle GPUs are good at." },
  { icon: ServerIcon, step: "earn", title: "Idle GPUs earn", body: "A node picks it up, the network verifies it, the owner gets paid. No new hardware, just hours that were going to waste." },
  { icon: MegaphoneIcon, step: "repeat", title: "The network posts too", body: "Node operators and network projects get ready-made kits: node online, epoch rewards, release notes. Each post is another job." },
];

const eyebrow = "font-mono text-xs tracking-wider uppercase";

function JobPayload() {
  const lines = JSON.stringify(JOB, null, 2).split("\n");
  return (
    <pre className="rounded-2xl bg-[#100e0d] p-5 ring-1 ring-white/10 font-mono text-[12px] leading-relaxed whitespace-pre-wrap text-white/80 sm:p-6">
      <span className="text-white/40">{"// the whole request a GPU ever sees"}</span>{"\n"}
      <span className="text-emerald-400">POST</span> /jobs <span className="text-white/40">· kind: image</span>{"\n"}
      {lines.map((ln, i) => {
        const m = ln.match(/^(\s*)("[^"]+")(: )(.*)$/);
        if (!m) return <span key={i}>{ln}{"\n"}</span>;
        return <span key={i}>{m[1]}<span className="text-sky-300">{m[2]}</span>{m[3]}<span className={m[4].startsWith("\"") ? "text-amber-300" : "text-white"}>{m[4]}</span>{"\n"}</span>;
      })}
      <span className="text-white/40">{"→ "}</span><span className="text-emerald-400">queued</span><span className="text-white/40">{" · returns at once · charged only once verified"}</span>
    </pre>
  );
}

export function PixelsSection() {
  return (
    <section id="compute" className="mx-auto max-w-6xl px-6 pt-24">
      <Reveal className="max-w-2xl">
        <p className={cn(eyebrow, "text-muted-foreground")}>Compute · in development</p>
        <h2 className="mt-3 font-heading text-4xl leading-[0.98] font-extrabold tracking-[-0.035em] sm:text-5xl">Brand in the browser. Pixels on idle GPUs.</h2>
        <p className="mt-4 text-lg text-muted-foreground">A post doesn&apos;t need a data center. It needs one background render: 25 steps of SDXL, under a cent of compute at listed prices. Lumeo ships exactly that job to a decentralized network of idle GPUs. Everything that defines your brand stays on your machine.</p>
      </Reveal>
      <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {PIPELINE.map((s, i) => (
          <Reveal as="li" key={s.step} delay={i * 0.08}>
            <Card className="spot h-full border-0 transition duration-300 hover:-translate-y-1 hover:ring-white/20 bg-gradient-to-b from-white/[0.07] to-white/[0.02] shadow-sm ring-1 ring-white/10">
              <CardHeader className="gap-3">
                <div className="flex items-center justify-between">
                  <span className="grid size-10 place-items-center rounded-xl bg-card shadow-sm ring-1 ring-white/10"><s.icon className="size-5" /></span>
                  <span className="font-mono text-xs text-muted-foreground">0{i + 1} · {s.step}</span>
                </div>
                <Badge variant="secondary" className={cn("w-fit font-mono text-[10px] font-normal tracking-wider uppercase ring-1 ring-white/10", s.where === "Idle GPU" ? "bg-sunset text-white ring-0" : "bg-card")}>{s.where}</Badge>
                <CardTitle className="font-heading text-xl font-extrabold tracking-tight">{s.title}</CardTitle>
                <CardDescription className="text-[15px] leading-relaxed">{s.body}</CardDescription>
              </CardHeader>
            </Card>
          </Reveal>
        ))}
      </ol>
      <Reveal className="mt-4 hidden overflow-hidden rounded-2xl bg-[#100e0d] p-3 ring-1 ring-white/10 sm:block">
        <div className="flex items-center justify-between px-2 pt-1 pb-2 font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
          <span>One post, end to end</span><span>Illustration · not live</span>
        </div>
        <JobFlow />
      </Reveal>
      <Reveal className="mt-4 grid gap-4 lg:grid-cols-[1.25fr_1fr]">
        <JobPayload />
        <dl className="divide-y divide-white/10 rounded-2xl bg-card px-5 shadow-sm ring-1 ring-white/10">
          {SPECS.map(([k, v]) => (
            <div key={k} className="flex items-baseline justify-between gap-4 py-4">
              <dt className="text-sm text-muted-foreground">{k}</dt>
              <dd className="shrink-0 font-mono text-sm font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      </Reveal>
      <p className="mt-3 text-xs text-muted-foreground">Price is the network&apos;s listed rate today and may change. Not connected yet: backgrounds on this site are mock gradients.</p>
    </section>
  );
}

export function NetworkLoop() {
  return (
    <section id="network" className="mx-auto max-w-6xl px-4 pt-24 sm:px-6">
      <div className="rounded-3xl bg-glow px-6 py-16 text-white ring-1 ring-white/10 sm:px-14 sm:py-20">
        <div className="grid items-center gap-8 lg:grid-cols-[1fr_360px]">
          <Reveal>
            <p className={cn(eyebrow, "text-white/50")}>The flywheel · planned</p>
            <h2 className="mt-4 max-w-3xl font-heading text-4xl leading-[0.96] font-extrabold tracking-[-0.04em] sm:text-6xl">Visuals for the network, rendered by the network.</h2>
            <p className="mt-6 max-w-2xl text-lg text-white/70">Every GPU network has a feed to run: node uptime, epoch rewards, releases, listings. Lumeo turns that feed into steady work for the same GPUs that render it.</p>
          </Reveal>
          <Reveal delay={0.15} className="mx-auto w-full max-w-[320px] lg:max-w-none"><Flywheel /></Reveal>
        </div>
        <ol className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {LOOP.map((s, i) => (
            <Reveal as="li" key={s.step} delay={i * 0.08} className="spot rounded-2xl bg-white/[0.06] p-5 ring-1 ring-white/10 transition duration-300 hover:-translate-y-1 hover:bg-white/[0.09] hover:ring-white/20">
              <div className="flex items-center justify-between">
                <s.icon className="size-5 text-white/80" />
                <span className="font-mono text-xs text-white/40">0{i + 1} · {s.step}</span>
              </div>
              <p className="mt-6 font-heading text-xl font-extrabold tracking-tight">{s.title}</p>
              <p className="mt-2 text-[15px] leading-relaxed text-white/60">{s.body}</p>
            </Reveal>
          ))}
        </ol>
        <p className="mt-6 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs text-white/60 sm:text-sm">
          <RefreshCwIcon className="size-4 shrink-0" />more posts → more jobs → more GPUs earning → more posts
        </p>
        <p className="mt-10 max-w-2xl text-xs text-white/40">This is how Lumeo is designed to work, not a live system. No GPU network is connected yet and no partnership has been announced.</p>
      </div>
    </section>
  );
}
