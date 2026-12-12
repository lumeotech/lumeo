"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { BOARD_RELEASED } from "@/lib/brand-board";
import { EARLY_DAYS, earlyOpen, type HolderView } from "@/lib/holders";

const BrandBoard = dynamic(() => import("./BrandBoard"), { ssr: false, loading: () => <Preview /> });

/** In New York time, as on /holders. */
const opens = () => new Date(Date.parse(BOARD_RELEASED) + EARLY_DAYS * 86_400_000).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" });

const Preview = () => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src="/board/lumeo-board.webp" alt="Lumeo's own brand board: the logo, a product screen, an app icon, the tagline, a deck cover and three posters, all on one material." width={2400} height={1350} className="block h-auto w-full rounded-xl" />
);

/**
 * Early access for holders. The board runs in the visitor's browser, so this is a courtesy and not security: anyone
 * who reads the code can open it, and that is fine.
 */
export default function BoardGate() {
  const [access, setAccess] = useState<"checking" | "open" | "closed" | "unread">("checking");
  const check = useCallback(async () => {
    if (earlyOpen(BOARD_RELEASED, false)) return setAccess("open");
    setAccess("checking");
    try {
      const r = await fetch("/api/holders");
      if (!r.ok) throw new Error(String(r.status));
      const { wallet, tokens, holder } = (await r.json()) as HolderView;
      setAccess(earlyOpen(BOARD_RELEASED, holder) ? "open" : wallet && tokens === null ? "unread" : "closed");
    } catch { setAccess("unread"); }
  }, []);
  useEffect(() => { void check(); }, [check]);

  if (access === "open") return <BrandBoard />;
  return (
    <div className="space-y-5">
      <div className="flex min-h-11 flex-wrap items-center gap-x-5 gap-y-3" role="status">
        {access === "checking" ? <p className="text-muted-foreground">Checking your access…</p> : (
          <>
            <p className="text-lg">The board opens for everyone on {opens()}. {access === "closed" ? "Holders can use it now." : "Holders can use it now, but access could not be checked just yet."}</p>
            {access === "unread" && <Button variant="outline" className="h-11" onClick={() => void check()}>Try again</Button>}
            <Button className="h-11" asChild><Link href="/holders">How holder access works</Link></Button>
          </>
        )}
      </div>
      <figure className="space-y-2">
        <Preview />
        <figcaption className="text-sm text-muted-foreground">Lumeo&apos;s own board, made with this tool.</figcaption>
      </figure>
    </div>
  );
}
