import type { Metadata } from "next";
import { LuBookOpen, LuHouse, LuLock, LuMonitor, LuShieldCheck } from "react-icons/lu";
import { SiteHeader } from "@/components/Chrome";
import Studio from "@/components/Studio";

export const metadata: Metadata = {
  title: "Lumeo Studio preview",
  description: "Try the Lumeo layout engine in your browser: set a brand kit, pick a format, write one sentence and download on-brand PNGs.",
};

const FACTS = [
  { icon: LuMonitor, text: "Runs in your browser" },
  { icon: LuLock, text: "Your logo never leaves this device" },
  { icon: LuShieldCheck, text: "Six brand checks on every layout" },
];

export default function StudioPage() {
  return (
    <div className="relative min-h-screen pb-16">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px] bg-hero-glow" />
      <SiteHeader here="studio" links={[{ href: "/", label: "Home", icon: LuHouse }, { href: "/try", label: "Try a transaction", icon: LuShieldCheck }]} cta={{ href: "/docs", label: "Docs", icon: LuBookOpen }} />
      <main className="mx-auto max-w-[1440px] space-y-8 px-4 pt-12 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <p className="flex items-center gap-2 font-mono text-xs tracking-wider text-amber-300 uppercase">
              <span className="relative flex size-2" aria-hidden="true"><span className="absolute inline-flex size-full rounded-full bg-amber-400 opacity-70 motion-safe:animate-ping" /><span className="relative inline-flex size-2 rounded-full bg-amber-500" /></span>
              Preview · still building
            </p>
            <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-6xl">Lumeo <span className="text-sunset-live">Studio</span></h1>
            <p className="text-lg text-muted-foreground">Add your logo and colors once, write what happened, and download posts in your brand. Every layout passes six brand checks before you can download it.</p>
          </div>
          <ul className="flex flex-wrap gap-2">
            {FACTS.map((f) => (
              <li key={f.text} className="flex items-center gap-2 rounded-full bg-card px-3 py-1.5 text-xs text-muted-foreground ring-1 ring-white/10">
                <f.icon aria-hidden="true" className="size-3.5 text-orange-300" />{f.text}
              </li>
            ))}
          </ul>
        </div>
        <Studio />
      </main>
    </div>
  );
}
