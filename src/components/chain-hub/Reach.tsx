"use client";

import { useState } from "react";
import { FaXTwitter } from "react-icons/fa6";
import { LuCheck, LuCopy, LuGlobe } from "react-icons/lu";
import { toast } from "sonner";
import { writeClipboard } from "@/components/ContractAddress";
import { cn } from "@/lib/utils";

/**
 * How to reach a project: its X, website and contract (one tap copies it). With words in a page's header, as icons in
 * the directory, where they sit above the row's own link.
 */
export default function Reach({ name, token, x, site, words = false, className }: { name: string; token: string; x: string | null; site?: string | null; words?: boolean; className?: string }) {
  const [done, setDone] = useState(false);
  const item = cn("inline-flex min-w-0 items-center justify-center gap-2 rounded-lg text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4 [&_svg]:shrink-0",
    words ? "h-11 bg-white/[0.08] px-3 font-medium hover:bg-white/[0.14] sm:px-3.5" : "size-11 text-muted-foreground hover:bg-white/[0.08] hover:text-foreground sm:size-9");
  const out = { target: "_blank", rel: "noopener noreferrer nofollow", className: item };
  const host = site ? new URL(site).hostname.replace(/^www\./, "") : "";
  const copy = async () => {
    if (!(await writeClipboard(token))) { toast.error("Could not copy automatically", { description: token, duration: 12000 }); return; }
    setDone(true); toast.success(`${name}'s contract copied`, { description: token }); setTimeout(() => setDone(false), 1800);
  };
  return (
    <div className={cn("flex", words ? "gap-2" : "relative z-10", className)}>
      {x && <a href={`https://x.com/${x}`} {...out} aria-label={`${name} on X, @${x}`}><FaXTwitter aria-hidden="true" />{words && <span className="hidden truncate lg:inline">@{x}</span>}{words && <span className="lg:hidden">X</span>}</a>}
      {site && <a href={site} {...out} aria-label={`${name}'s website, ${host}`}><LuGlobe aria-hidden="true" />{words && <span className="hidden max-w-52 truncate lg:inline">{host}</span>}{words && <span className="lg:hidden">Website</span>}</a>}
      <button type="button" onClick={copy} aria-label={`Copy ${name}'s contract address, ${token}`} title={token} className={item}>{done ? <LuCheck aria-hidden="true" className="text-emerald-400" /> : <LuCopy aria-hidden="true" />}{words && <span className="font-mono text-xs whitespace-nowrap">{token.slice(0, 6)}…{token.slice(-4)}</span>}</button>
    </div>
  );
}
