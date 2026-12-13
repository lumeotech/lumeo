"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import LayoutSvg from "@/components/LayoutSvg";
import { Reveal } from "@/components/motion/Reveal";
import type { FormatId } from "@/lib/formats";
import { HOME_KITS, HOME_SEED, planPost, QUEST_LINES } from "@/lib/home-demo";
import { palette, type Kit } from "@/lib/kit";
import { cn } from "@/lib/utils";

const LINE = QUEST_LINES[0].line;
const SUNSET = HOME_KITS[4].kit;
const SIZES: { id: FormatId; name: string; className: string }[] = [
  { id: "x-banner", name: "X banner", className: "col-span-6" },
  { id: "post-16x9", name: "Post image", className: "col-span-3" },
  { id: "square", name: "Square", className: "col-span-2" },
  { id: "story", name: "Story", className: "col-span-1" },
];

/** One post of a stage. The browser skips drawing it while it is off screen; its box keeps the post's own shape. */
function Post({ kit, line = LINE, format, name, caption, wait, className }: { kit: Kit; line?: string; format?: FormatId; name: string; caption?: boolean; wait?: boolean; className?: string }) {
  const layout = planPost(kit, line, format);
  if (!layout) return null;
  return (
    <figure className={cn("self-start", className)}>
      <div className="overflow-hidden rounded-md bg-white/5 [content-visibility:auto]" style={{ aspectRatio: `${layout.width} / ${layout.height}` }}>{!wait && <LayoutSvg layout={layout} logoSrc={kit.logo.src} bg={{ imageUrl: null, palette: palette(kit), seed: HOME_SEED }} label={`${name}: ${line}`} className="block h-auto w-full" />}</div>
      <figcaption className={caption ? "mt-1.5 text-xs text-muted-foreground" : "sr-only"}>{name}</figcaption>
    </figure>
  );
}

const CHAPTERS: { title: string; text: string; stage: (near: boolean) => ReactNode }[] = [
  {
    title: "Change the kit, keep the post.", text: "The same sentence in five brands. Logo and colors move together, and the layout keeps its rules.",
    // Short screens put the four small posts in one row, so the whole stage stays in view.
    stage: () => <div className="grid grid-cols-2 gap-3 lg:[@media(max-height:859px)]:grid-cols-4">{HOME_KITS.map((k, i) => <Post key={k.id} kit={k.kit} name={`${k.name} kit`} className={i === 0 ? "col-span-full" : undefined} />)}</div>,
  },
  {
    title: "One post, every size.", text: "Banner, post image, square and story, each laid out for its own shape.",
    stage: () => <div className="grid grid-cols-6 gap-3">{SIZES.map((s) => <Post key={s.id} kit={SUNSET} format={s.id} name={s.name} caption className={s.className} />)}</div>,
  },
  {
    title: "The same post in 14 languages.", text: "Translate up to eight at a time, review each one, then download the set. The kit and the six checks stay the same.",
    // Japanese brings its own font, so that post waits until the section is close.
    stage: (near) => <div className="grid grid-cols-2 gap-3">{QUEST_LINES.map((w) => <Post key={w.lang} kit={SUNSET} line={w.line} name={w.lang} caption wait={!near && w.lang === "Japanese"} />)}</div>,
  },
];

/**
 * One kit, three chapters. On desktop the stages share one sticky spot and the chapter in the middle of the screen
 * picks which one shows; on a phone each stage sits under its own words.
 */
export default function OneKit() {
  const [current, setCurrent] = useState(0);
  const [near, setNear] = useState(false);
  const section = useRef<HTMLElement>(null);
  const words = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) setCurrent(words.current.indexOf(e.target as HTMLDivElement)); }, { rootMargin: "-48% 0px -48% 0px" });
    for (const w of words.current) if (w) io.observe(w);
    const soon = new IntersectionObserver(([e]) => { if (e.isIntersecting) { soon.disconnect(); setNear(true); } }, { rootMargin: "300px" });
    soon.observe(section.current!);
    return () => { io.disconnect(); soon.disconnect(); };
  }, []);
  return (
    <section ref={section} id="how" className="mx-auto max-w-6xl scroll-mt-24 px-4 pt-28 sm:px-6">
      <Reveal><h2 className="font-heading text-4xl leading-[0.98] font-extrabold tracking-[-0.035em] sm:text-6xl">One kit, <span className="text-sunset-live">every visual.</span></h2></Reveal>
      <div className="mt-12 grid grid-cols-[minmax(0,1fr)] lg:mt-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-x-14">
        {CHAPTERS.map((c, i) => [
          <div key={c.title} ref={(el) => { words.current[i] = el; }} className={cn("flex flex-col justify-center lg:col-start-1 lg:min-h-[68vh]", i > 0 && "max-lg:mt-16")}>
            <h3 className={cn("font-heading text-2xl leading-tight font-bold tracking-tight transition-opacity duration-300 sm:text-[32px]", i !== current && "lg:opacity-60")}>{c.title}</h3>
            <p className="mt-3 max-w-md text-lg leading-relaxed text-muted-foreground">{c.text}</p>
          </div>,
          <div key={`${c.title} stage`} className={cn("max-lg:mt-6 lg:sticky lg:top-20 lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:flex lg:h-[calc(100svh-6rem)] lg:flex-col lg:justify-center lg:transition-[opacity,visibility] lg:duration-300", i !== current && "lg:invisible lg:opacity-0")}>
            <div className="rounded-2xl bg-[#100e0d] p-4 ring-1 ring-white/10 sm:p-5">
              {c.stage(near)}
              <p className="mt-4 text-xs text-muted-foreground">Drawn live by the Lumeo engine. Each material is made from the kit&apos;s own logo and colors.</p>
            </div>
          </div>,
        ])}
      </div>
    </section>
  );
}
