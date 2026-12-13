import Link from "next/link";
import type { IconType } from "react-icons";
import { LuBadgeCheck, LuChartColumn, LuClipboardCheck, LuFrame, LuLink, LuScanLine, LuShieldCheck, LuWandSparkles } from "react-icons/lu";
import { SectionHead } from "@/components/Features";
import { Reveal } from "@/components/motion/Reveal";

type Item = { href: string; icon: IconType; name: string; body: string };
const GROUPS: { title: string; lede: string; items: Item[] }[] = [
  { title: "Make", lede: "Something happened: turn it into visuals in your brand.", items: [
    { href: "/studio", icon: LuWandSparkles, name: "Studio", body: "One sentence in, checked layouts out, in thirteen formats." },
    { href: "/design", icon: LuFrame, name: "Design", body: "A canvas editor where every frame is checked against your kit, a week at a time." },
  ] },
  { title: "Check", lede: "Before and after you post: is it really yours?", items: [
    { href: "/check", icon: LuShieldCheck, name: "Brand check", body: "Paste an account, a site or a post and see whose brand it really is." },
    { href: "/audit", icon: LuClipboardCheck, name: "Brand audit", body: "Score posts you already published against your kit, then fix them in Design." },
    { href: "/check#image", icon: LuScanLine, name: "Check an image", body: "Drop a screenshot: Lumeo reads its proof QR and checks the figure against the chain." },
  ] },
  { title: "Prove", lede: "Every figure from the chain can be checked by anyone.", items: [
    { href: "/try", icon: LuLink, name: "Proof pages", body: "A transaction becomes a visual with a QR to its own page on /p." },
    { href: "/design", icon: LuChartColumn, name: "Chart from the chain", body: "Transfers, volume or active addresses, counted exactly, with a QR to /chart." },
    { href: "/try", icon: LuBadgeCheck, name: "Verified badge", body: "Every proof page gives a Verified by Lumeo badge to embed on your site." },
  ] },
];

/** The features grouped by what they are for: Make, Check, Prove (update 26). */
export default function MakeCheckProve() {
  return (
    <section id="what" className="mx-auto max-w-6xl scroll-mt-24 px-4 pt-24 sm:px-6">
      <SectionHead icon={LuShieldCheck} eyebrow="What Lumeo does" title={<>Make it. Check it. <span className="text-sunset-live">Prove it.</span></>} lede="Everything your project shows the world, on-brand and provable." center />
      <div className="mt-12 grid gap-4 md:grid-cols-3">
        {GROUPS.map((g, i) => (
          <Reveal key={g.title} delay={i * 0.08} className="h-full">
            <div className="spot flex h-full flex-col rounded-3xl bg-gradient-to-b from-white/[0.07] to-white/[0.02] p-6 ring-1 ring-white/10">
              <p className="font-mono text-xs tracking-wider text-orange-300 uppercase">0{i + 1} · {g.title}</p>
              <p className="mt-2 text-sm text-muted-foreground">{g.lede}</p>
              <ul className="mt-5 space-y-2">
                {g.items.map((it) => (
                  <li key={it.name}>
                    <Link href={it.href} className="group flex gap-3 rounded-2xl p-3 transition-colors hover:bg-white/[0.05]">
                      <it.icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-muted-foreground transition-colors group-hover:text-orange-300" />
                      <span><span className="block font-heading font-bold">{it.name}</span><span className="block text-sm leading-relaxed text-muted-foreground">{it.body}</span></span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
