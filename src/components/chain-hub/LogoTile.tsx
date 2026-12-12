"use client";

import { useState } from "react";
import { contrast, hexToRgb, luminance } from "@/lib/color";
import { cn } from "@/lib/utils";

/** What goes under a loaded logo: "full" for a picture with its own ground, which fills the tile; else a ground its mark can be seen on. */
function groundFor(img: HTMLImageElement, own: string): string {
  try {
    const c = document.createElement("canvas");
    c.width = c.height = 24;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, 24, 24);
    const d = ctx.getImageData(0, 0, 24, 24).data;
    let n = 0, lum = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { n++; lum += luminance([d[i], d[i + 1], d[i + 2]]); }
    if (n > 24 * 24 * 0.95) return "full";
    const mark = n ? lum / n : 0.5, under = luminance(hexToRgb(own));
    if ((Math.max(mark, under) + 0.05) / (Math.min(mark, under) + 0.05) >= 1.6) return own;
    return mark < 0.3 ? "#F4F1EA" : "#191614";
  } catch { return own; }
}

/** A project's logo as its site serves it. Until it is in, and for good when there is none, its initial in the project's colors. */
export default function LogoTile({ token, name, hasLogo, colors, className }: { token: string; name: string; hasLogo: boolean; colors: string[]; className?: string }) {
  const own = colors[0] || "#191614", ink = [colors[1], colors[2]].find((c) => c && contrast(c, own) >= 3) ?? (contrast("#F4F1EA", own) >= 3 ? "#A8A29A" : "#191614");
  const [ground, setGround] = useState<string | null>(null);
  return (
    <span className={cn("relative grid shrink-0 place-items-center overflow-hidden rounded-lg", className)} style={{ background: ground && ground !== "full" ? ground : own }}>
      {!ground && <span aria-hidden="true" className="font-heading text-[1.25em] font-extrabold" style={{ color: ink }}>{[...name][0]?.toUpperCase()}</span>}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {hasLogo && <img src={`/api/chain-hub/${token}/logo`} alt="" loading="lazy" onLoad={(e) => setGround(groundFor(e.currentTarget, own))} className={cn("absolute inset-0 m-auto transition-opacity", ground ? "opacity-100" : "opacity-0", ground === "full" ? "size-full object-cover" : "size-[72%] object-contain")} />}
    </span>
  );
}
