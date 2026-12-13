"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { LuArrowRight, LuCheck, LuX } from "react-icons/lu";
import LayoutSvg from "@/components/LayoutSvg";
import { Button } from "@/components/ui/button";
import { CANVAS, HERO_LINE, HOME_KITS, HOME_SEED, MAX_HERO_TEXT, POST, checkCallouts, planPost } from "@/lib/home-demo";
import { palette } from "@/lib/kit";
import { materialOf } from "@/lib/materials";
import { studioLink } from "@/lib/use-cases";
import { cn } from "@/lib/utils";

const CHECKS = 6;
const pct = (n: number, of: number) => `${(n / of) * 100}%`;

function Tick({ on, ok }: { on: boolean; ok: boolean }) {
  const Icon = ok ? LuCheck : LuX;
  return (
    <span className={cn("grid size-[18px] shrink-0 place-items-center rounded-full text-white transition-colors duration-300", !on ? "bg-black/10" : ok ? "bg-[#15803D]" : "bg-[#B91C1C]")}>
      {on && <Icon aria-hidden="true" className="size-3" strokeWidth={3.5} />}
      {on && <span className="sr-only">{ok ? "Passed:" : "Failed:"}</span>}
    </span>
  );
}

/**
 * The hero's window: type a sentence, pick a kit, and the layout engine draws the post and runs its six checks, each
 * one pointing at what it reads. Server-rendered in its final state; the checks replay when the window scrolls in and
 * on every kit change, unless the visitor prefers reduced motion.
 */
export default function LiveStudio() {
  const [text, setText] = useState(HERO_LINE);
  const [k, setK] = useState(0);
  const [step, setStep] = useState(CHECKS);
  const [run, setRun] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const line = useDeferredValue(text.trim() || HERO_LINE);
  const { id, name, kit } = HOME_KITS[k];
  const fitted = useMemo(() => planPost(kit, line), [kit, line]);
  const shown = fitted ? line : HERO_LINE;
  const layout = useMemo(() => fitted ?? planPost(kit, HERO_LINE)!, [fitted, kit]);
  const marks = useMemo(() => checkCallouts(layout), [layout]);

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; io.disconnect(); setRun((n) => n + 1); for (const x of HOME_KITS) new Image().src = materialOf(x.kit, HOME_SEED)!; }, { threshold: 0.5 });
    io.observe(box.current!);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!run || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let s = 0;
    setStep(0);
    const t = setInterval(() => { setStep(++s); if (s >= CHECKS) clearInterval(t); }, 260);
    return () => { clearInterval(t); setStep(CHECKS); };
  }, [run]);

  const ok = (check: string) => layout.checks.find((c) => c.name === check)?.pass ?? false;
  const passed = (n: number) => marks.slice(0, n).filter((m) => ok(m.name)).length;
  const post = <LayoutSvg layout={layout} logoSrc={kit.logo.src} bg={{ imageUrl: null, palette: palette(kit), seed: HOME_SEED }} label={`A post in the ${name} kit: ${shown}`} className="block h-auto w-full" />;

  return (
    <div ref={box} className="relative overflow-hidden rounded-xl bg-[#100e0d] text-left shadow-[0_40px_120px_-40px_rgba(0,0,0,0.8)] ring-1 ring-white/12 md:rounded-2xl">
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-sunset opacity-80" />
      <div aria-hidden="true" className="flex h-8 items-center gap-1.5 border-b border-white/[0.06] px-3 md:h-10 md:px-4">
        <span className="size-2 rounded-full bg-white/15 md:size-2.5" /><span className="size-2 rounded-full bg-white/15 md:size-2.5" /><span className="size-2 rounded-full bg-white/15 md:size-2.5" />
        <span className="mx-auto hidden rounded-md bg-white/[0.05] px-4 py-1 font-mono text-xs text-muted-foreground sm:block">lumeo.technology/studio</span>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] md:grid-cols-[270px_minmax(0,1fr)]">
        <div className="flex flex-col gap-5 border-white/[0.08] p-4 max-md:border-b md:border-r md:p-5">
          <div>
            <label htmlFor="hero-line" className="text-sm font-medium">What happened?</label>
            <textarea id="hero-line" value={text} onChange={(e) => setText(e.target.value.replace(/\n/g, " "))} maxLength={MAX_HERO_TEXT} rows={2}
              className="mt-2 block w-full resize-none rounded-lg bg-white/[0.06] px-3 py-2.5 text-base leading-snug ring-1 ring-white/15 outline-none focus-visible:ring-2 focus-visible:ring-orange-400" />
          </div>
          <fieldset className="min-w-0">
            <legend className="text-sm font-medium">Brand kit</legend>
            <div className="-mx-1 mt-1 flex gap-1.5 overflow-x-auto p-1 md:flex-col">
              {HOME_KITS.map((x, i) => (
                <label key={x.id} className="relative flex h-11 shrink-0 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 text-sm text-muted-foreground transition-colors hover:bg-white/[0.05] hover:text-foreground has-checked:bg-white/[0.1] has-checked:text-foreground has-checked:ring-1 has-checked:ring-white/25 has-focus-visible:ring-2 has-focus-visible:ring-orange-400 md:h-10">
                  <input type="radio" name="hero-kit" className="sr-only" checked={i === k} onChange={() => { setK(i); setRun((n) => n + 1); }} />
                  {x.name}
                  <span aria-hidden="true" className="flex -space-x-1.5">{x.colors.map((c) => <span key={c} className="size-4 rounded-full ring-1 ring-white/25" style={{ background: c }} />)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        <div className="flex flex-col">
          <div className="grow bg-[#F4F1EA] bg-[radial-gradient(rgb(11_10_10/12%)_1px,transparent_1px)] bg-[length:18px_18px] p-4 text-[#0B0A0A] lg:relative lg:p-0" style={{ "--canvas": `${CANVAS.w} / ${CANVAS.h}` } as React.CSSProperties}>
            <div className="lg:relative lg:aspect-(--canvas)">
              <div className="overflow-hidden rounded-[5px] shadow-[0_24px_50px_-22px_rgba(11,10,10,0.55)] lg:absolute lg:top-(--t) lg:left-(--l) lg:w-(--w)" style={{ "--t": pct(POST.y, CANVAS.h), "--l": pct(POST.x, CANVAS.w), "--w": pct(POST.w, CANVAS.w) } as React.CSSProperties}>{post}</div>
              <svg viewBox={`0 0 ${CANVAS.w} ${CANVAS.h}`} aria-hidden="true" className="pointer-events-none absolute inset-0 hidden size-full lg:block">
                {marks.map((m, i) => {
                  const on = i < step, edge = m.side === "l" ? 162 : CANVAS.w - 162, knee = m.side === "l" ? 172 : CANVAS.w - 172;
                  return (
                    <g key={m.name} stroke="#FF6B35" strokeWidth={1.3} fill="none">
                      {m.box && <rect x={m.box.x} y={m.box.y} width={m.box.w} height={m.box.h} strokeDasharray="5 4" className={cn("transition-opacity duration-300", !(i === step - 1 && step < CHECKS) && "opacity-0")} />}
                      <polyline points={`${edge},${m.y} ${knee},${m.y} ${m.to[0]},${m.to[1]}`} pathLength={1} strokeDasharray={1} strokeDashoffset={on ? 0 : 1} className="transition-[stroke-dashoffset] duration-300 ease-out" />
                      <circle cx={m.to[0]} cy={m.to[1]} r={3.5} fill="#FF6B35" stroke="#fff" className={cn(!on && "opacity-0")} />
                    </g>
                  );
                })}
              </svg>
              <ul aria-label="Brand checks" className="max-lg:mt-4 max-lg:grid max-lg:grid-cols-2 max-lg:gap-x-3 max-lg:gap-y-2 max-lg:sm:grid-cols-3">
                {marks.map((m, i) => (
                  <li key={m.name} style={{ "--t": pct(m.y, CANVAS.h), "--l": pct(m.side === "l" ? 158 : CANVAS.w - 158, CANVAS.w) } as React.CSSProperties}
                    className={cn("flex items-center gap-1.5 text-sm transition-colors duration-300 lg:absolute lg:top-(--t) lg:left-(--l) lg:-translate-y-1/2 lg:text-[13px] lg:font-medium lg:whitespace-nowrap", m.side === "l" && "lg:-translate-x-full lg:flex-row-reverse", i >= step && "text-black/45")}>
                    <Tick on={i < step} ok={ok(m.name)} />{m.name}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="flex items-center justify-between gap-4 border-t border-white/[0.08] p-3 md:px-5">
            {fitted ? <p className="text-sm text-muted-foreground" aria-hidden="true"><span className="font-semibold text-foreground tabular-nums">{passed(step)} of {CHECKS}</span> checks passed</p>
              : <p className="text-sm text-amber-300" aria-hidden="true">This line is too long for one post. Try fewer words.</p>}
            <p className="sr-only" aria-live="polite">{fitted ? `${name} kit: ${passed(CHECKS)} of ${CHECKS} checks passed` : "This line is too long for one post. Try fewer words."}</p>
            <Button className="group/button h-11 shrink-0 rounded-full px-5" asChild>
              <Link href={studioLink({ line, format: "post-16x9", kit: id, seed: HOME_SEED })}>Open this in Studio<LuArrowRight aria-hidden="true" className="transition-transform group-hover/button:translate-x-1" /></Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
