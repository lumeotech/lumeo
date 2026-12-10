"use client";

import { useState } from "react";
import { LuCircleCheck, LuCircleX, LuFileCheck2 } from "react-icons/lu";
import { sha256Hex } from "@/lib/receipt";

/** Fetches the output in this browser, hashes it here and compares with the receipt's SHA-256. */
export default function CheckOutput({ src, sha256 }: { src: string; sha256: string }) {
  const [state, setState] = useState<{ busy: boolean; got?: string; error?: string }>({ busy: false });
  async function check() {
    setState({ busy: true });
    try {
      const r = await fetch(src, { cache: "no-store" });
      if (!r.ok) throw new Error(`the image answered ${r.status}`);
      setState({ busy: false, got: await sha256Hex(await r.blob()) });
    } catch (e) {
      setState({ busy: false, error: (e as Error).message });
    }
  }
  const match = state.got === sha256;
  return (
    <div className="space-y-2">
      <button type="button" onClick={() => void check()} disabled={state.busy} className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-white/[0.06] text-sm font-medium ring-1 ring-white/10 transition hover:bg-white/[0.1] focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:outline-none disabled:opacity-60">
        <LuFileCheck2 aria-hidden="true" className="size-4" />{state.busy ? "Hashing…" : "Check the hash in this browser"}
      </button>
      <p aria-live="polite" className="text-xs leading-relaxed text-muted-foreground">
        {state.error ? <span className="text-amber-300">Could not check: {state.error}</span>
          : state.got ? (
            <span className={match ? "flex items-start gap-1.5 text-emerald-300" : "flex items-start gap-1.5 text-red-300"}>
              {match ? <LuCircleCheck aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" /> : <LuCircleX aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />}
              <span className="[overflow-wrap:anywhere]">{match ? "Matches: these are the bytes the network verified." : `Does not match: ${state.got}`}</span>
            </span>
          ) : "Or save the image and run sha256sum, shasum -a 256 or Get-FileHash."}
      </p>
    </div>
  );
}
