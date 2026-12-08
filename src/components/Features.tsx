import type { ReactNode } from "react";
import type { IconType } from "react-icons";
import {
  LuActivity, LuCircleCheck, LuCpu, LuFrame, LuHammer, LuImage, LuLayoutTemplate, LuLock, LuPaintbrush, LuPalette, LuRocket,
  LuShieldCheck, LuShuffle, LuSparkles, LuTextCursorInput, LuType, LuWorkflow, LuCheck, LuLayoutGrid, LuCalendar, LuMegaphone, LuUsers,
} from "react-icons/lu";
import { IconChip } from "@/components/IconChip";
import LayoutSvg from "@/components/LayoutSvg";
import { formatById, type FormatId } from "@/lib/formats";
import { SAMPLE_KIT, palette } from "@/lib/kit";
import { planLayouts } from "@/lib/layout";
import { parseAnnouncement } from "@/lib/parse";
import { Reveal } from "@/components/motion/Reveal";
import { cn } from "@/lib/utils";

/**
 * The feature sections of the landing page: how it works (three steps, each with a small live-looking preview), what
 * the kit locks versus what changes per post, and the roadmap. Server components; hover states are pure CSS.
 */

export function SectionHead({ eyebrow, title, lede, center, icon: Icon }: { eyebrow: string; title: ReactNode; lede?: string; center?: boolean; icon?: IconType }) {
  return (
    <Reveal className={center ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      <p className={cn("flex items-center gap-2 font-mono text-xs tracking-wider text-muted-foreground uppercase", center && "justify-center")}>
        {Icon && <Icon aria-hidden="true" className="size-3.5 text-orange-300" />}
        {eyebrow}
      </p>
      <h2 className="mt-3 font-heading text-4xl leading-[0.98] font-extrabold tracking-[-0.035em] sm:text-5xl">{title}</h2>
      {lede && <p className="mt-4 text-lg text-muted-foreground">{lede}</p>}
    </Reveal>
  );
}

const SUNSET = "bg-[linear-gradient(120deg,#ffb627,#ff6b35_34%,#e0348c_68%,#7b3fe4)]";
const stage = "relative h-44 overflow-hidden rounded-2xl bg-[#0f0d0c] bg-[radial-gradient(rgb(244_241_234/7%)_1px,transparent_1px)] bg-[length:14px_14px] ring-1 ring-white/[0.06]";

/* ---------- how it works ---------- */

function KitPreview() {
  const colors = ["#0B0A0A", "#FF6B35", "#F4F1EA", "#7B3FE4"];
  return (
    <div className={cn(stage, "grid place-items-center")}>
      <div className="flex items-center gap-4">
        <span className="grid size-16 place-items-center rounded-2xl bg-[#141211] ring-1 ring-white/10 transition duration-500 motion-safe:group-hover:-rotate-6">
          <img src="/lumeo-icon.svg" alt="" className="size-10" />
        </span>
        <div className="space-y-3">
          <div className="flex -space-x-2 transition-all duration-500 group-hover:space-x-1">
            {colors.map((c) => <span key={c} className="size-7 rounded-full ring-2 ring-[#0f0d0c]" style={{ background: c }} />)}
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-heading text-3xl leading-none font-extrabold tracking-tight">Aa</span>
            <span className="font-mono text-[10px] text-muted-foreground">Bricolage · Instrument</span>
          </div>
        </div>
      </div>
      <span className="absolute top-3 right-3 flex items-center gap-1 rounded-full bg-emerald-400/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300"><LuLock aria-hidden="true" className="size-3" />kit saved</span>
    </div>
  );
}

function FormatPreview() {
  return (
    <div className={cn(stage, "grid place-items-center")}>
      <div className="relative h-28 w-56">
        <span className={cn("absolute top-0 left-0 h-12 w-36 rounded-lg shadow-lg ring-1 ring-white/20 transition duration-500 motion-safe:group-hover:-translate-x-3 motion-safe:group-hover:-rotate-6", SUNSET)} />
        <span className={cn("absolute top-5 left-16 h-[72px] w-32 rounded-lg shadow-lg ring-1 ring-white/20 transition duration-500 motion-safe:group-hover:translate-y-1", SUNSET)} />
        <span className="absolute top-12 right-0 grid size-16 place-items-center rounded-lg bg-[#141211] shadow-lg ring-1 ring-white/20 transition duration-500 motion-safe:group-hover:translate-x-3 motion-safe:group-hover:rotate-6">
          <img src="/lumeo-icon.svg" alt="" className="size-9" />
        </span>
        <span className="absolute top-6 left-[72px] h-[60px] w-[116px] rounded-md border border-dashed border-white/70" />
      </div>
      <span className="absolute bottom-3 left-3 font-mono text-[10px] text-muted-foreground">3:1 · 16:9 · 1:1</span>
    </div>
  );
}

function SentencePreview() {
  return (
    <div className={cn(stage, "flex flex-col justify-center gap-4 px-5")}>
      <div className="flex items-center gap-2 rounded-xl bg-[#141211] px-3 py-2.5 ring-1 ring-white/10 transition duration-300 group-hover:ring-orange-400/40">
        <LuTextCursorInput aria-hidden="true" className="size-4 shrink-0 text-orange-300" />
        <span className="truncate text-sm">Weekend update: v2 is live</span>
        <span aria-hidden="true" className="h-4 w-0.5 shrink-0 bg-orange-400 motion-safe:animate-pulse" />
      </div>
      <div className="flex gap-2">
        {[0, 1, 2].map((i) => (
          <span key={i} className={cn("relative h-12 flex-1 rounded-lg ring-1 ring-white/15 transition duration-500 motion-safe:group-hover:-translate-y-1", SUNSET)} style={{ transitionDelay: `${i * 60}ms` }}>
            <span className="absolute -top-1.5 -right-1.5 grid size-4 place-items-center rounded-full bg-emerald-400 text-[#0b0a0a]"><LuCheck aria-hidden="true" className="size-3" /></span>
          </span>
        ))}
      </div>
    </div>
  );
}

const STEPS = [
  { n: "01", icon: LuPalette, tag: "Once per project", title: "Build your brand kit", body: "Upload the logo as SVG or PNG. Choose up to four colors and one or two typefaces.", preview: KitPreview },
  { n: "02", icon: LuLayoutTemplate, tag: "Per placement", title: "Pick a format", body: "Lumeo sets the size, the safe area and the text limits for where the visual is going.", preview: FormatPreview },
  { n: "03", icon: LuType, tag: "Every post", title: "Write one sentence", body: "Type what you are announcing. Get several layouts in your brand, ready to download.", preview: SentencePreview },
];

export function HowItWorks() {
  return (
    <section id="how" className="mx-auto max-w-6xl scroll-mt-24 px-6 pt-24">
      <SectionHead eyebrow="How it works" title="Three steps, one brand." lede="Set the brand once. After that, every post is one sentence." center icon={LuWorkflow} />
      <ol className="relative mt-14 grid gap-5 md:grid-cols-3">
        <span aria-hidden="true" className="absolute top-4 right-[16%] left-[16%] hidden h-px bg-gradient-to-r from-orange-400/0 via-orange-400/40 to-violet-500/0 md:block" />
        {STEPS.map((s, i) => (
          <Reveal as="li" key={s.n} delay={i * 0.1} className="group relative flex flex-col items-center">
            <span className="relative z-10 mb-4 grid h-8 place-items-center rounded-full bg-[#141211] px-3 font-mono text-xs text-muted-foreground ring-1 ring-white/10 transition duration-300 group-hover:text-orange-300 group-hover:ring-orange-400/50">
              Step {s.n}
            </span>
            <div className="spot lift w-full flex-1 rounded-3xl bg-gradient-to-b from-white/[0.07] to-white/[0.02] p-3 ring-1 ring-white/10">
              <s.preview />
              <div className="px-3 pt-5 pb-4">
                <div className="flex items-center gap-3">
                  <IconChip icon={s.icon} size="sm" />
                  <span className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">{s.tag}</span>
                </div>
                <h3 className="mt-4 font-heading text-2xl font-extrabold tracking-tight">{s.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{s.body}</p>
              </div>
            </div>
          </Reveal>
        ))}
      </ol>
    </section>
  );
}

/* ---------- brand lock ---------- */

const LOCKED: { icon: IconType; title: string; note: string }[] = [
  { icon: LuImage, title: "Logo file", note: "Your file, its proportions and clear space" },
  { icon: LuPalette, title: "Exact colors", note: "Hex values straight from the kit" },
  { icon: LuType, title: "Typography", note: "Typeface, weights and casing" },
  { icon: LuFrame, title: "Format frame", note: "Size and safe area of the placement" },
];
const CHANGING: { icon: IconType; title: string; note: string }[] = [
  { icon: LuTextCursorInput, title: "Your words", note: "The headline and numbers you typed" },
  { icon: LuLayoutGrid, title: "Layout", note: "Composition, picked from several variants" },
  { icon: LuSparkles, title: "Background", note: "A generated scene in your palette" },
  { icon: LuPaintbrush, title: "Lead color", note: "Which kit color takes the lead" },
];

function LockColumn({ title, badge, tone, icon, items }: { title: string; badge: string; tone: "lock" | "change"; icon: IconType; items: typeof LOCKED }) {
  const lock = tone === "lock";
  return (
    <div className={cn("spot group lift h-full rounded-3xl p-6 ring-1 ring-white/10 sm:p-8", lock ? "bg-gradient-to-b from-emerald-400/[0.07] to-white/[0.02]" : "bg-gradient-to-b from-orange-400/[0.08] to-white/[0.02]")}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <IconChip icon={icon} size="sm" className={lock ? "text-emerald-300" : "text-orange-300"} />
          <h3 className="font-heading text-xl font-extrabold tracking-tight">{title}</h3>
        </div>
        <span className={cn("rounded-full px-2.5 py-1 font-mono text-[10px] tracking-wider uppercase", lock ? "bg-emerald-400/10 text-emerald-300" : "bg-orange-400/10 text-orange-300")}>{badge}</span>
      </div>
      <ul className="mt-6 grid gap-2">
        {items.map((it) => (
          <li key={it.title} className="group/row flex items-center gap-4 rounded-2xl bg-white/[0.03] p-3 ring-1 ring-white/[0.06] transition duration-200 hover:bg-white/[0.06] hover:ring-white/15">
            <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl ring-1 transition duration-300 motion-safe:group-hover/row:scale-110", lock ? "bg-emerald-400/10 text-emerald-300 ring-emerald-400/20" : "bg-orange-400/10 text-orange-300 ring-orange-400/20")}>
              <it.icon aria-hidden="true" className="size-5" />
            </span>
            <span>
              <span className="block font-semibold">{it.title}</span>
              <span className="block text-sm text-muted-foreground">{it.note}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BrandLock() {
  return (
    <section className="mx-auto max-w-6xl px-6 pt-24">
      <SectionHead icon={LuLock} eyebrow="Brand lock" title="The model never draws your logo." lede="Logo, color and type are placed by the layout engine from the kit you saved. They are not generated, so they cannot drift." />
      <div className="mt-10 grid gap-4 md:grid-cols-2">
        <Reveal className="h-full"><LockColumn title="Locked by your kit" badge="Never generated" tone="lock" icon={LuLock} items={LOCKED} /></Reveal>
        <Reveal delay={0.1} className="h-full"><LockColumn title="Changes every post" badge="Per post" tone="change" icon={LuShuffle} items={CHANGING} /></Reveal>
      </div>
    </section>
  );
}

/* ---------- roadmap ---------- */

const ROADMAP: { stage: string; tone: "live" | "now" | "later"; icon: IconType; items: { icon: IconType; title: string; body: string }[] }[] = [
  {
    stage: "Live", tone: "live", icon: LuCircleCheck, items: [
      { icon: LuPalette, title: "Studio preview", body: "Brand kits, eight formats, the editor, batch, short video and export." },
      { icon: LuSparkles, title: "AI art director", body: "Three on-brand directions from your own words, and an assistant in the editor." },
      { icon: LuWorkflow, title: "API v1", body: "A kit and a sentence, or a transaction hash, in. Checked layouts out." },
      { icon: LuLayoutTemplate, title: "Ready-made kits", body: "Five complete kits that pass the six checks in every format." },
      { icon: LuCheck, title: "Render receipts", body: "Every download carries its SHA-256, its layout and its checks." },
      { icon: LuShieldCheck, title: "Proof links", body: "Anyone can check a figure against the chain. Try any transaction, no wallet." },
      { icon: LuUsers, title: "Agent v1", body: "Drafts posts from on-chain events, three ways. It never posts." },
    ],
  },
  {
    stage: "Building now", tone: "now", icon: LuHammer, items: [
      { icon: LuCpu, title: "Background renders", body: "Async jobs with results back by signed webhook. Mock backgrounds until it is connected." },
    ],
  },
  { stage: "Planned later", tone: "later", icon: LuRocket, items: [{ icon: LuWorkflow, title: "Automatic posting, opt-in", body: "For projects that ask for it, per format, with an activity log. Until then a person approves every post." }] },
];

const TONE_TEXT = { live: "text-emerald-300", now: "text-amber-300", later: "text-muted-foreground" } as const;
const TONE_CARD = {
  live: "bg-gradient-to-b from-emerald-400/[0.08] to-white/[0.02] ring-emerald-400/20",
  now: "bg-gradient-to-b from-amber-400/[0.08] to-white/[0.02] ring-amber-400/20",
  later: "bg-gradient-to-b from-white/[0.06] to-white/[0.02] ring-white/10",
} as const;

export function Roadmap() {
  return (
    <section id="status" className="mx-auto max-w-6xl scroll-mt-24 px-6 pt-24">
      <SectionHead icon={LuActivity} eyebrow="Status" title="Where Lumeo stands" lede="The studio, the AI art director, API v1, ready-made kits, receipts, proof links and the agent are live. Background renders on GPU nodes are next, and this page changes as each part ships." />
      <div className="relative mt-12 grid gap-8 md:grid-cols-2 md:gap-5 lg:grid-cols-4">
        <span aria-hidden="true" className="absolute top-[15px] right-0 left-0 hidden h-px bg-gradient-to-r from-emerald-400/60 via-amber-400/40 to-white/5 lg:block" />
        {ROADMAP.map((col, i) => (
          <Reveal key={col.stage} delay={i * 0.1} className={cn("relative", col.tone === "live" && "md:col-span-2")}>
            <div className="relative z-10 flex w-fit items-center gap-3 bg-background pr-3">
              <span className="relative grid size-8 place-items-center rounded-full bg-[#141211] ring-1 ring-white/10">
                {col.tone === "now" && <span aria-hidden="true" className="absolute inset-0 rounded-full ring-1 ring-amber-400/50 motion-safe:animate-ping" />}
                <col.icon aria-hidden="true" className={cn("size-4", TONE_TEXT[col.tone])} />
              </span>
              <span className={cn("font-mono text-xs tracking-wider uppercase", TONE_TEXT[col.tone])}>{col.stage}</span>
            </div>
            {col.tone === "live" ? (
              // Everything live in one panel, two compact columns, so the list never outgrows the other stages.
              <ul className={cn("mt-5 grid gap-x-6 gap-y-1 rounded-2xl p-3 ring-1 sm:grid-cols-2", TONE_CARD.live)}>
                {col.items.map((it) => (
                  <li key={it.title} className="flex gap-3 rounded-xl p-2.5 transition-colors hover:bg-white/[0.03]">
                    <it.icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-emerald-300" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{it.title}</p>
                      <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{it.body}</p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
            <ul className="mt-5 grid gap-3">
              {col.items.map((it) => (
                <li key={it.title} className={cn("group lift rounded-2xl p-5 ring-1", TONE_CARD[col.tone])}>
                  <IconChip icon={it.icon} size="sm" />
                  <p className="mt-4 font-semibold">{it.title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{it.body}</p>
                </li>
              ))}
            </ul>
            )}
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ---------- use cases ---------- */

const CASES: { icon: IconType; title: string; format: FormatId; line: string; note: string; seed: number }[] = [
  { icon: LuRocket, title: "Launch day", format: "x-banner", line: "Lumeo Studio opens: one brand, every visual", note: "A header that matches every post that follows it.", seed: 3 },
  { icon: LuCalendar, title: "Weekly updates", format: "post-16x9", line: "Weekly update: three new formats shipped", note: "The same look every week, with new words each time.", seed: 5 },
  { icon: LuMegaphone, title: "Release notes", format: "square", line: "v2 is live: faster exports", note: "Square posts for feeds that crop everything.", seed: 8 },
];

/** Real engine output: each preview is planned by the same layout engine the studio uses, with Lumeo's own kit. */
function CasePreview({ format, line, seed }: { format: FormatId; line: string; seed: number }) {
  const f = formatById(format)!;
  const ls = planLayouts(SAMPLE_KIT, f, parseAnnouncement(line), seed);
  const l = ls.find((x) => x.pass) ?? ls[0];
  if (!l) return null;
  return <LayoutSvg layout={l} logoSrc={SAMPLE_KIT.logo.src} bg={{ imageUrl: null, palette: palette(SAMPLE_KIT), seed }} label={`${f.name} example: ${line}`} />;
}

export function UseCases() {
  return (
    <section id="use-cases" className="mx-auto max-w-6xl scroll-mt-24 px-6 pt-24">
      <SectionHead icon={LuUsers} eyebrow="Use cases" title="Made for teams that post every day." lede="Every example below was laid out by the Lumeo engine from one sentence and the same kit." />
      <div className="mt-10 grid gap-4 md:grid-cols-3">
        {CASES.map((c, i) => (
          <Reveal key={c.title} delay={i * 0.1} className="h-full">
            <article className="spot group lift flex h-full flex-col rounded-3xl bg-gradient-to-b from-white/[0.07] to-white/[0.02] p-3 ring-1 ring-white/10">
              <div className="grid min-h-44 place-items-center overflow-hidden rounded-2xl bg-[#0f0d0c] p-4 ring-1 ring-white/[0.06]">
                <div className={cn("w-full transition duration-500 motion-safe:group-hover:scale-[1.03]", c.format === "square" && "max-w-40")}>
                  <div className="overflow-hidden rounded-lg ring-1 ring-white/10"><CasePreview format={c.format} line={c.line} seed={c.seed} /></div>
                </div>
              </div>
              <div className="flex flex-1 flex-col px-3 pt-5 pb-4">
                <div className="flex items-center gap-3">
                  <IconChip icon={c.icon} size="sm" />
                  <h3 className="font-heading text-xl font-extrabold tracking-tight">{c.title}</h3>
                </div>
                <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{c.note}</p>
                <p className="mt-auto pt-4 font-mono text-[11px] text-white/45"><span className="text-orange-300">›</span> {c.line}</p>
              </div>
            </article>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ---------- AI ---------- */

function DirectionsMock() {
  const ds = [
    { n: "The news", h: "Orbit 2.0 is live" },
    { n: "The benefit", h: "Sync in half the time" },
    { n: "The invite", h: "Try Orbit 2.0 today" },
  ];
  return (
    <div className={cn(stage, "flex flex-col justify-center gap-2 px-4")}>
      <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-white/[0.08] px-3 py-2 text-xs text-foreground/90">we shipped orbit 2.0, sync is way faster now</div>
      {ds.map((d, i) => (
        <div key={d.n} className="flex items-center gap-2 rounded-xl bg-[#141211] px-3 py-1.5 ring-1 ring-white/10 transition duration-500 motion-safe:group-hover:translate-x-1" style={{ transitionDelay: `${i * 70}ms` }}>
          <span className="font-mono text-[9px] tracking-wider text-orange-300 uppercase">{d.n}</span>
          <span className="truncate text-xs font-semibold">{d.h}</span>
        </div>
      ))}
    </div>
  );
}

function AskMock() {
  return (
    <div className={cn(stage, "flex flex-col justify-center gap-3 px-4")}>
      <div className="flex items-center gap-2 rounded-full bg-black/40 px-3 py-2 ring-1 ring-orange-400/40">
        <LuSparkles aria-hidden="true" className="size-3.5 text-orange-300" />
        <span className="truncate text-xs">Make the headline bigger, logo top right</span>
      </div>
      <div className="relative mx-auto h-16 w-48 rounded-lg bg-[linear-gradient(120deg,#ffb627,#ff6b35_34%,#e0348c_68%,#7b3fe4)] ring-1 ring-white/20">
        <span className="absolute top-2 right-2 size-4 rounded-full bg-[#0b0a0a] transition duration-500 motion-safe:group-hover:scale-110" />
        <span className="absolute bottom-3 left-3 h-3 w-24 rounded bg-white/90 transition-all duration-500 group-hover:w-28" />
        <span className="absolute -inset-1 rounded-xl border border-dashed border-orange-300/70" />
      </div>
    </div>
  );
}

function ColorsMock() {
  return (
    <div className={cn(stage, "grid place-items-center")}>
      <div className="flex items-center gap-4">
        <span className="grid size-16 place-items-center rounded-2xl bg-[#0E1B3D] ring-1 ring-white/10">
          <svg viewBox="0 0 256 256" className="size-10" aria-hidden="true"><circle cx="128" cy="128" r="84" fill="none" stroke="#3DDC97" strokeWidth="28" /><circle cx="196" cy="70" r="26" fill="#F2F5FA" /></svg>
        </span>
        <span className="font-mono text-xs text-muted-foreground">→</span>
        <div className="flex gap-1.5">
          {["#0E1B3D", "#3DDC97", "#F2F5FA"].map((c, i) => <span key={c} className="size-8 rounded-full ring-1 ring-white/20 transition duration-500 motion-safe:group-hover:-translate-y-1" style={{ background: c, transitionDelay: `${i * 70}ms` }} />)}
        </div>
      </div>
    </div>
  );
}

function LearnMock() {
  const bars = [0.55, 0.8, 0.4];
  return (
    <div className={cn(stage, "flex flex-col justify-center gap-2.5 px-6")}>
      {bars.map((w, i) => (
        <div key={i} className="flex items-center gap-3">
          <span className="w-14 font-mono text-[10px] text-muted-foreground">{["stack", "center", "panel"][i]}</span>
          <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
            <span className={cn("block h-full rounded-full transition-all duration-700", i === 1 ? "bg-[linear-gradient(90deg,#ffb627,#e0348c)]" : "bg-white/25")} style={{ width: `${w * 100}%` }} />
          </span>
          {i === 1 && <span className="rounded-full bg-orange-400/15 px-1.5 font-mono text-[9px] text-orange-300">pick</span>}
        </div>
      ))}
    </div>
  );
}

const AI = [
  { icon: LuSparkles, title: "AI art director", body: "Describe the news in your own words. Get three directions, each with a headline, a layout and a background mood. Your numbers are kept exactly.", mock: DirectionsMock },
  { icon: LuShuffle, title: "Edit by asking", body: "Tell the canvas what to change. The AI moves, scales and aligns layers, and every edit is checked against your kit again.", mock: AskMock },
  { icon: LuPalette, title: "Colors from your logo", body: "Drop in your logo and Lumeo reads its colors on your device, then proposes a kit with readable contrast.", mock: ColorsMock },
  { icon: LuActivity, title: "A layout model that learns", body: "A small model ranks the layouts, so the one people keep comes first. It learns only from people who opt in.", mock: LearnMock },
];

export function AiFeatures() {
  return (
    <section id="ai" className="mx-auto max-w-6xl scroll-mt-24 px-6 pt-24">
      <SectionHead icon={LuSparkles} eyebrow="Lumeo AI" title={<>AI that knows <span className="text-sunset-live">your brand.</span></>} lede="The AI writes, plans and edits. Your kit and six brand checks decide what ships, so nothing off-brand gets out." center />
      <div className="mt-12 grid gap-4 md:grid-cols-2">
        {AI.map((a, i) => (
          <Reveal key={a.title} delay={i * 0.08} className="h-full">
            <article className="spot group lift flex h-full flex-col rounded-3xl bg-gradient-to-b from-white/[0.07] to-white/[0.02] p-3 ring-1 ring-white/10">
              <a.mock />
              <div className="px-3 pt-5 pb-4">
                <div className="flex items-center gap-3">
                  <IconChip icon={a.icon} size="sm" />
                  <h3 className="font-heading text-xl font-extrabold tracking-tight">{a.title}</h3>
                </div>
                <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{a.body}</p>
              </div>
            </article>
          </Reveal>
        ))}
      </div>
      <Reveal className="mx-auto mt-6 flex w-fit items-center gap-2 rounded-full bg-card px-4 py-2 text-sm text-muted-foreground ring-1 ring-white/10">
        <LuLock aria-hidden="true" className="size-4 text-emerald-300" />The AI suggests. The brand checks decide. Your logo is never used to train a model.
      </Reveal>
    </section>
  );
}

/* ---------- studio features ---------- */

const STUDIO: { icon: IconType; title: string; body: string }[] = [
  { icon: LuPalette, title: "Brand kits", body: "Keep several brands side by side. Export a kit as a file and open it on another device." },
  { icon: LuLayoutGrid, title: "Eight formats", body: "X banner, post, square, story, link preview, LinkedIn banner, page header and logo mark." },
  { icon: LuWorkflow, title: "Batch", body: "Paste a week of announcements, one per line, and download every visual in one ZIP." },
  { icon: LuFrame, title: "A real editor", body: "Layers, alignment, shapes, guides and shortcuts. Auto-fix repairs anything that breaks a rule." },
  { icon: LuImage, title: "Images and short video", body: "PNG or JPG at 1× or 2×, or a 5 to 8 second MP4 with a clean intro. Made in your browser." },
  { icon: LuLock, title: "Private by design", body: "Kits live in your browser. Share links carry colors and words, never your logo." },
];

export function StudioFeatures() {
  return (
    <section id="studio-features" className="mx-auto max-w-6xl scroll-mt-24 px-6 pt-24">
      <SectionHead icon={LuLayoutGrid} eyebrow="In the studio" title="Everything a brand team needs to post daily." lede="The studio preview is open. It runs in your browser, with nothing to install." />
      <ul className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {STUDIO.map((f, i) => (
          <Reveal as="li" key={f.title} delay={i * 0.05} className="group lift flex gap-4 rounded-2xl bg-gradient-to-b from-white/[0.06] to-white/[0.02] p-5 ring-1 ring-white/10">
            <IconChip icon={f.icon} size="sm" />
            <div>
              <p className="font-semibold">{f.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{f.body}</p>
            </div>
          </Reveal>
        ))}
      </ul>
    </section>
  );
}
