"use client";

import { useState } from "react";
import { luminance } from "@/lib/color";
import { cn } from "@/lib/utils";

/** "light": a dark mark on transparency, which would vanish on the dark page. "full": a picture with its own ground, which fills the tile. */
function groundFor(img: HTMLImageElement): "light" | "full" | null {
  try {
    const c = document.createElement("canvas");
    c.width = c.height = 24;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, 24, 24);
    const d = ctx.getImageData(0, 0, 24, 24).data;
    let n = 0, lum = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { n++; lum += luminance([d[i], d[i + 1], d[i + 2]]); }
    if (n > 24 * 24 * 0.95) return "full";
    return n > 0 && lum / n < 0.08 ? "light" : null;
  } catch { return null; }
}

/** A project's logo as its site serves it, on a ground it can be seen on; its initial until there is one. */
export default function LogoTile({ token, name, hasLogo, className }: { token: string; name: string; hasLogo: boolean; className?: string }) {
  const [ok, setOk] = useState(hasLogo);
  const [ground, setGround] = useState<ReturnType<typeof groundFor>>(null);
  return (
    <span className={cn("grid shrink-0 place-items-center overflow-hidden rounded-lg ring-1 ring-white/10 transition-colors", ground === "light" ? "bg-[#f4f1ea]" : "bg-[#191614]", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {ok ? <img src={`/api/chain-hub/${token}/logo`} alt="" loading="lazy" onLoad={(e) => setGround(groundFor(e.currentTarget))} onError={() => setOk(false)} className={ground === "full" ? "size-full object-cover" : "size-[72%] object-contain"} />
        : <span aria-hidden="true" className="font-heading text-[1.25em] font-extrabold text-muted-foreground">{name.slice(0, 1).toUpperCase()}</span>}
    </span>
  );
}
