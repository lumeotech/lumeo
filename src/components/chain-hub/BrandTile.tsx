"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import LayoutSvg from "@/components/LayoutSvg";
import type { ListItem } from "@/lib/chain-hub";
import { chainPost } from "@/lib/chain-visuals";
import { kitFromStored } from "@/lib/design/kits";
import { doneTile, loadTile, tileKit } from "./kit";

/** A project's post visual in the directory. Its colors are there at once; the coin carries the project's initial until the logo is in. */
export default function BrandTile({ p }: { p: ListItem }) {
  const box = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(() => doneTile(p.token));
  useEffect(() => {
    if (full || !p.hasLogo) return;
    let off = false;
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      loadTile(p).then((k) => { if (!off && k) setFull(k); }, () => { /* the initial stays */ });
    }, { rootMargin: "400px" });
    io.observe(box.current!);
    return () => { off = true; io.disconnect(); };
  }, [p, full]);
  const shown = useMemo(() => full ?? tileKit(p), [full, p]);
  const layout = useMemo(() => chainPost(kitFromStored(shown.kit), { token: p.token, name: p.name, symbol: p.symbol, site: null, line: p.name, market: null, plate: shown.plate }), [shown, p]);
  return (
    <div ref={box} className="@container relative aspect-video">
      <LayoutSvg layout={layout} logoSrc={shown.kit.logo.src} bg={{ imageUrl: null, palette: [], seed: 0 }} label={`Example post in ${p.name}'s colors`} />
      {!full && <span aria-hidden="true" className="absolute top-1/2 left-[73.5%] -translate-1/2 font-heading text-[13cqw] leading-none font-extrabold" style={{ color: shown.kit.colors[1] }}>{[...p.name][0]?.toUpperCase()}</span>}
    </div>
  );
}
