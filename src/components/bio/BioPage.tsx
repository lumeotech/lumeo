"use client";

import { useMemo } from "react";
import { FaDiscord, FaGithub, FaTelegram, FaXTwitter } from "react-icons/fa6";
import { LuArrowUpRight, LuBookOpen, LuGlobe } from "react-icons/lu";
import { defaultLabel, inks, kindOf, type Bio, type Kind } from "@/lib/bio";
import { encodeQr, qrPathD, QUIET } from "@/lib/qr";
import { cn } from "@/lib/utils";

const FONT = { display: "var(--font-display), sans-serif", text: "var(--font-text), sans-serif", mono: "var(--font-jetbrains), monospace" } as const;
const ICON: Record<Kind, React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>> = { x: FaXTwitter, telegram: FaTelegram, discord: FaDiscord, github: FaGithub, docs: LuBookOpen, site: LuGlobe };
// The address a button opens, as a visitor reads it: host and path, so a look-alike account shows.
const host = (url: string) => { const u = new URL(url); return `${u.hostname.replace(/^www\./, "")}${u.pathname.replace(/\/$/, "")}`; };
// Glossy: a white sheen over the top half and a lit edge, over the kit color.
const gloss = (c: string) => ({ background: `linear-gradient(180deg, rgb(255 255 255 / .38), rgb(255 255 255 / .06) 48%, rgb(0 0 0 / .08)), ${c}`, boxShadow: `inset 0 1px 0 rgb(255 255 255 / .55), inset 0 -2px 0 rgb(0 0 0 / .14), 0 10px 22px -14px ${c}` });
const chrome = (k: ReturnType<typeof inks>) => `conic-gradient(from 200deg, #ffffff, ${k.accent}, ${k.ground}, #f4f4f4, ${k.text}, ${k.accent}, #ffffff)`;

/** A link-in-bio page in a kit's colors, fonts and logo. `self` is the page's own address, for its QR code. */
export default function BioPage({ bio, logo, self, className, children }: { bio: Bio; logo: string; self?: string; className?: string; children?: React.ReactNode }) {
  const k = inks(bio.colors);
  const qr = useMemo(() => { if (!bio.qr || !self) return null; try { return encodeQr(self, "L"); } catch { return null; } }, [bio.qr, self]);
  const links = bio.links.map((l) => ({ ...l, label: l.label || defaultLabel(l.url), kind: kindOf(l.url), host: host(l.url) }));
  const style = { "--g": k.ground, "--a": k.accent, "--t": k.text, "--oa": k.onAccent, background: k.ground, color: k.text, fontFamily: FONT[bio.body] } as React.CSSProperties;
  const name = <h1 className={cn("font-extrabold tracking-[-0.035em] text-balance break-words", bio.layout === "poster" ? "text-[clamp(3rem,13vw,5.5rem)] leading-[0.88]" : "text-[2.4rem] leading-[0.95]")} style={{ fontFamily: FONT[bio.display] }}>{bio.name}</h1>;
  const about = bio.bio && <p className={cn("text-[15px] leading-relaxed opacity-80", bio.layout !== "poster" && "mx-auto max-w-[32ch]")}>{bio.bio}</p>;
  const out = { target: "_blank", rel: "noopener ugc" } as const;

  const medal = (
    <div className="mx-auto size-28 rounded-full p-[5px] shadow-[0_18px_40px_-18px_rgb(0_0_0/.6)]" style={{ background: chrome(k) }}>
      <div className="grid size-full place-items-center overflow-hidden rounded-full p-4" style={{ background: `radial-gradient(circle at 50% 28%, rgb(255 255 255 / .16), transparent 60%), ${k.ground}`, boxShadow: "inset 0 2px 6px rgb(0 0 0 / .35)" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logo} alt={`${bio.name} logo`} className="max-h-full max-w-full object-contain" />
      </div>
    </div>
  );

  let body: React.ReactNode;
  if (bio.layout === "card") {
    body = (
      <div className="relative mx-auto w-full max-w-md rounded-[30px] p-[3px]" style={{ background: chrome(k) }}>
        <div className="space-y-6 rounded-[27px] px-5 py-8 text-center sm:px-7" style={{ background: k.ground }}>
          {medal}
          <div className="space-y-3">{name}{about}</div>
          <ul className="grid grid-cols-2 gap-3">
            {links.map((l, i) => {
              const Icon = ICON[l.kind];
              return (
                <li key={i} className={cn(links.length % 2 === 1 && i === links.length - 1 && "col-span-2")}>
                  <a href={l.url} {...out} className="flex min-h-24 flex-col items-start justify-between gap-3 rounded-2xl p-4 text-left outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-4 focus-visible:ring-[var(--t)]/60 motion-reduce:transition-none" style={{ ...gloss(k.accent), color: k.onAccent }}>
                    <Icon className="size-6" aria-hidden />
                    <span className="w-full"><span className="block truncate text-[15px] font-semibold">{l.label}</span><span className="block truncate text-[11px] opacity-75" style={{ fontFamily: FONT.mono }}>{l.host}</span></span>
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    );
  } else if (bio.layout === "poster") {
    body = (
      <div className="mx-auto w-full max-w-xl space-y-8">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logo} alt={`${bio.name} logo`} className="h-24 w-auto max-w-[60%] object-contain drop-shadow-[0_12px_18px_rgb(0_0_0/.35)]" />
        <div className="space-y-4">{name}{about}</div>
        <ol>
          {links.map((l, i) => (
            <li key={i} className="border-t-2" style={{ borderColor: `color-mix(in srgb, ${k.text} 18%, transparent)` }}>
              <a href={l.url} {...out} className="group flex min-h-16 items-center gap-4 py-3 outline-none focus-visible:ring-4 focus-visible:ring-[var(--a)]/60">
                <span className="w-7 text-sm font-semibold tabular-nums" style={{ color: k.accent === k.ground ? k.text : k.accent, fontFamily: FONT.mono }}>{String(i + 1).padStart(2, "0")}</span>
                <span className="min-w-0 flex-1"><span className="block truncate text-2xl font-bold tracking-[-0.02em]" style={{ fontFamily: FONT[bio.display] }}>{l.label}</span><span className="block truncate text-xs opacity-60" style={{ fontFamily: FONT.mono }}>{l.host}</span></span>
                <span className="grid size-11 shrink-0 place-items-center rounded-full transition-transform group-hover:rotate-45 motion-reduce:transition-none" style={{ ...gloss(k.accent), color: k.onAccent }}><LuArrowUpRight className="size-5" aria-hidden /></span>
              </a>
            </li>
          ))}
        </ol>
      </div>
    );
  } else {
    body = (
      <div className="mx-auto w-full max-w-md space-y-7 text-center">
        {medal}
        <div className="space-y-3">{name}{about}</div>
        <ul className="space-y-3">
          {links.map((l, i) => {
            const Icon = ICON[l.kind];
            return (
              <li key={i}>
                <a href={l.url} {...out} className="flex min-h-14 items-center gap-3 rounded-full py-2 pr-3 pl-5 text-left outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-4 focus-visible:ring-[var(--t)]/60 motion-reduce:transition-none" style={{ ...gloss(k.accent), color: k.onAccent }}>
                  <Icon className="size-5 shrink-0" aria-hidden />
                  <span className="min-w-0 flex-1"><span className="block truncate text-base font-semibold">{l.label}</span><span className="block truncate text-[11px] opacity-75" style={{ fontFamily: FONT.mono }}>{l.host}</span></span>
                  <LuArrowUpRight className="size-5 shrink-0" aria-hidden />
                </a>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  return (
    <div className={cn("relative isolate overflow-hidden px-5 py-12 sm:py-16", className)} style={style}>
      {bio.pattern !== "none" && (
        <div aria-hidden className={cn("pointer-events-none absolute -z-10", bio.pattern === "tile" ? "-inset-1/2 -rotate-12 opacity-[0.11]" : "-top-[12%] -right-[38%] aspect-square w-[95%] max-w-[44rem] opacity-[0.13]")}
          style={{ backgroundImage: `url(${logo})`, backgroundRepeat: bio.pattern === "tile" ? "repeat" : "no-repeat", backgroundSize: bio.pattern === "tile" ? "64px 64px" : "contain", backgroundPosition: "center" }} />
      )}
      {body}
      {qr && (
        <figure className="mx-auto mt-10 w-72 max-w-full text-center">
          <div className="rounded-2xl bg-white p-2.5 shadow-[0_14px_30px_-16px_rgb(0_0_0/.6)]">
            <svg viewBox={`0 0 ${qr.size + 2 * QUIET} ${qr.size + 2 * QUIET}`} className="block aspect-square w-full" role="img" aria-label={`QR code that opens ${bio.name}'s page`}>
              <path d={qrPathD(qr)} fill="#0b0a0a" shapeRendering="crispEdges" />
            </svg>
          </div>
          <figcaption className="mt-2 text-xs opacity-70">Scan to open this page</figcaption>
        </figure>
      )}
      {children}
    </div>
  );
}
