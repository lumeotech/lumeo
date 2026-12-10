import type { IconType } from "react-icons";
import { LuCheck, LuGlobe, LuLayoutTemplate, LuPalette, LuQrCode, LuShieldCheck, LuSparkles, LuX } from "react-icons/lu";
import { SectionHead } from "@/components/Features";
import LayoutSvg from "@/components/LayoutSvg";
import { Reveal } from "@/components/motion/Reveal";
import { kitFromStored } from "@/lib/design/kits";
import { formatById } from "@/lib/formats";
import { SAMPLE_KIT, palette, type Kit } from "@/lib/kit";
import { planLayouts } from "@/lib/layout";
import { parseAnnouncement } from "@/lib/parse";
import { STARTER_KITS } from "@/lib/starter-kits";
import { cn } from "@/lib/utils";

const LINES = ["Weekend update: v2 is live", "Community call: this Friday at 17:00 UTC", "1,000 members: thank you for building with us"];
const square = formatById("square")!;
// Three different ready-made kits stand in for a feed made one post at a time, each in a new look.
const MIXED = ["neon", "paper", "forest"].map((id) => kitFromStored({ ...STARTER_KITS.find((s) => s.id === id)!, useExtra: false }));

function Thumb({ kit, line, pick, seed, badge }: { kit: Kit; line: string; pick: number; seed: number; badge: boolean }) {
  const all = planLayouts(kit, square, parseAnnouncement(line), seed);
  const l = all.filter((x) => x.pass)[pick] ?? all[0];
  return (
    <div className="relative">
      <LayoutSvg layout={l} logoSrc={kit.logo.src} bg={{ imageUrl: null, palette: palette(kit), seed }} label={`Square post: ${line}`} className="rounded-xl ring-1 ring-white/10" />
      {badge && l.pass && <span className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-emerald-400 text-[#0b0a0a] ring-2 ring-[#141211]"><LuCheck aria-label="Passes the six brand checks" className="size-3" /></span>}
    </div>
  );
}

const TERMS: { icon: IconType; name: string; body: string }[] = [
  { icon: LuPalette, name: "Brand kit", body: "Your logo, colors and typefaces, saved once. Every post is made from it." },
  { icon: LuShieldCheck, name: "Six brand checks", body: "Logo, clear space, colors, text contrast, safe area and text length, checked before you can download." },
  { icon: LuLayoutTemplate, name: "Card types", body: "Ready layouts built around one thing: an announcement, a PnL, stats, a milestone, a countdown." },
  { icon: LuQrCode, name: "Proof", body: "When a post shows a figure from Robinhood Chain, Lumeo reads it from the transaction and adds a QR anyone can scan." },
  { icon: LuGlobe, name: "Hub", body: "Your official brand page on Lumeo: the kit, your links and the posts that were checked." },
];

/** Update 36: what Lumeo is, in one look. The same three posts without a kit and with one, then the words the site uses. */
export default function WhatIsLumeo() {
  const side = (good: boolean) => (
    <Reveal delay={good ? 0.08 : 0} className="h-full">
      <div className={cn("flex h-full flex-col rounded-3xl p-5 ring-1 sm:p-6", good ? "bg-gradient-to-b from-orange-400/[0.08] to-white/[0.02] ring-orange-400/25" : "bg-white/[0.02] ring-white/10")}>
        <p className={cn("flex items-center gap-2 font-mono text-xs tracking-wider uppercase", good ? "text-emerald-300" : "text-muted-foreground")}>
          {good ? <LuCheck aria-hidden="true" className="size-3.5" /> : <LuX aria-hidden="true" className="size-3.5 text-rose-300" />}
          {good ? "With Lumeo" : "Without a kit"}
        </p>
        <h3 className="mt-3 font-heading text-2xl leading-tight font-extrabold tracking-tight">{good ? "Every post looks like you." : "General generators forget your logo by the second image."}</h3>
        <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">
          {good
            ? "The logo, colors and type stay fixed. Only the words and the layout change, and every post passes six brand checks."
            : "New colors, new type, and the logo moves or disappears. Followers cannot tell the posts come from the same project."}
        </p>
        <div className="mt-5 grid grid-cols-3 gap-2">
          {LINES.map((line, i) => (
            <Thumb key={line} kit={good ? SAMPLE_KIT : MIXED[i]} line={line} pick={good ? 0 : i + 1} seed={7 + i} badge={good} />
          ))}
        </div>
      </div>
    </Reveal>
  );
  return (
    <section id="what-is" className="mx-auto max-w-6xl scroll-mt-24 px-4 pt-24 sm:px-6">
      <SectionHead icon={LuSparkles} eyebrow="What is Lumeo" center
        title={<>One brand kit. <span className="text-sunset-live">Every post on brand.</span></>}
        lede="Lumeo is a brand studio for teams that post every day. Save your logo, colors and type once. Every post, card and story after that is laid out in your brand and checked before you download it." />
      <div className="mt-12 grid gap-4 md:grid-cols-2">{side(false)}{side(true)}</div>
      <p className="mt-3 text-center text-xs text-muted-foreground">Both rows are real output of the Lumeo layout engine, with the same three lines. The left row uses three different ready-made kits to show a feed without one kit.</p>

      <Reveal className="mt-12">
        <h3 className="text-center font-mono text-xs tracking-wider text-muted-foreground uppercase">The words you will see on Lumeo</h3>
        <dl className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {TERMS.map((t) => (
            <div key={t.name} className="rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/10">
              <dt className="flex items-center gap-2 font-heading font-bold"><t.icon aria-hidden="true" className="size-4 text-orange-300" />{t.name}</dt>
              <dd className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{t.body}</dd>
            </div>
          ))}
        </dl>
      </Reveal>
    </section>
  );
}
