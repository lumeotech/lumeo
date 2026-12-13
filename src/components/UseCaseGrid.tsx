import Link from "next/link";
import type { IconType } from "react-icons";
import { LuTimer, LuUsers, LuArrowRight, LuCalendar, LuChartColumn, LuHandshake, LuMegaphone, LuMic, LuPartyPopper, LuRocket, LuStore, LuWandSparkles } from "react-icons/lu";
import { IconChip } from "@/components/IconChip";
import LayoutSvg from "@/components/LayoutSvg";
import { Reveal } from "@/components/motion/Reveal";
import { Button } from "@/components/ui/button";
import { formatById, type FormatId } from "@/lib/formats";
import { palette, SAMPLE_KIT } from "@/lib/kit";
import { planCard, type CardType } from "@/lib/cards";
import { cardExample } from "@/lib/card-examples";
import { materialOf, onMaterial } from "@/lib/materials";
import { parseAnnouncement } from "@/lib/parse";
import { planPosts } from "@/lib/poster";
import { studioLink, type UseCase } from "@/lib/use-cases";
import { cn } from "@/lib/utils";

const ICONS: Record<string, IconType> = {
  launch: LuRocket, "weekly-update": LuCalendar, partnership: LuHandshake, milestone: LuPartyPopper,
  listing: LuStore, pnl: LuChartColumn, "milestone-card": LuPartyPopper, stats: LuChartColumn, "recap-card": LuCalendar, "partnership-card": LuHandshake, leaderboard: LuUsers, countdown: LuTimer, ama: LuMic, "feature-release": LuMegaphone, "monthly-recap": LuChartColumn,
};

/** Real engine output: planned by the same layout engine Studio uses, with Lumeo's sample kit. */
function CasePreview({ format, line, seed, card }: { format: FormatId; line: string; seed: number; card?: CardType }) {
  const f = formatById(format)!;
  const spec = card ? cardExample(card) : null;
  const ls = spec ? planCard(SAMPLE_KIT, f, spec, seed).map((x) => onMaterial(x, materialOf(SAMPLE_KIT, seed))) : planPosts(SAMPLE_KIT, f, parseAnnouncement(line), seed);
  const l = ls.find((x) => x.pass) ?? ls[0];
  if (!l) return null;
  return <LayoutSvg layout={l} logoSrc={SAMPLE_KIT.logo.src} bg={{ imageUrl: null, palette: palette(SAMPLE_KIT), seed }} label={`${f.name} example: ${line}`} />;
}

const narrow = (f: FormatId) => (f === "story" ? "max-w-[5.6rem]" : f === "square" ? "max-w-40" : "");

/** One card per example: the rendered sample, what it is for, the sentence, and "Make this" (Studio, prefilled). */
export default function UseCaseGrid({ cases, className }: { cases: UseCase[]; className?: string }) {
  return (
    <div className={cn("grid gap-4 sm:grid-cols-2 lg:grid-cols-4", className)}>
      {cases.map((c, i) => (
        <Reveal key={c.slug} delay={(i % 4) * 0.08} className="h-full">
          <article id={c.slug} className="spot group lift flex h-full scroll-mt-24 flex-col rounded-3xl bg-gradient-to-b from-white/[0.07] to-white/[0.02] p-3 ring-1 ring-white/10">
            <div className="grid h-48 place-items-center overflow-hidden rounded-2xl bg-[#0f0d0c] p-4 ring-1 ring-white/[0.06]">
              <div className={cn("w-full transition duration-500 motion-safe:group-hover:scale-[1.03]", narrow(c.format))}>
                <div className="overflow-hidden rounded-lg ring-1 ring-white/10"><CasePreview format={c.format} line={c.line} seed={c.seed} card={c.card} /></div>
              </div>
            </div>
            <div className="flex flex-1 flex-col px-2 pt-4 pb-2">
              <div className="flex items-center gap-3">
                <IconChip icon={ICONS[c.slug] ?? LuMegaphone} size="sm" />
                <h3 className="font-heading text-lg leading-tight font-extrabold tracking-tight">{c.title}</h3>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{c.when}</p>
              <p className="mt-3 font-mono text-[11px] leading-relaxed text-white/50"><span className="text-orange-300">›</span> {c.line}</p>
              <p className="mt-1 font-mono text-[10px] tracking-wider text-white/35 uppercase">{formatById(c.format)!.name}</p>
              <div className="mt-auto pt-4"><Button size="sm" className="rounded-full" asChild>
                <Link href={studioLink(c)} aria-label={`Make this: ${c.title}`}><LuWandSparkles aria-hidden="true" />Make this<LuArrowRight aria-hidden="true" className="transition-transform group-hover/button:translate-x-0.5" /></Link>
              </Button></div>
            </div>
          </article>
        </Reveal>
      ))}
    </div>
  );
}
