"use client";

import { useState } from "react";
import { LuCheck, LuCopy } from "react-icons/lu";
import { writeClipboard } from "@/components/ContractAddress";

/** The contract on the embedded card, with a copy button that says when it worked. */
export default function CopyCa({ ca, accent }: { ca: string; accent: string }) {
  const [done, setDone] = useState<boolean | null>(null);
  return (
    <button type="button" onClick={async () => { setDone(await writeClipboard(ca)); setTimeout(() => setDone(null), 1800); }}
      className="flex min-h-11 w-full items-center gap-2 rounded-lg bg-black/25 px-3 text-left font-mono text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-current"
      aria-label={`Copy contract ${ca}`}>
      <span className="min-w-0 flex-1 truncate">{ca}</span>
      <span aria-live="polite" className="flex shrink-0 items-center gap-1 text-xs font-sans font-semibold" style={{ color: accent }}>
        {done ? <><LuCheck aria-hidden="true" /> Copied</> : done === false ? "Select to copy" : <><LuCopy aria-hidden="true" /> Copy</>}
      </span>
    </button>
  );
}
