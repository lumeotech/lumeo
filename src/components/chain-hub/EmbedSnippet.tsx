"use client";

import { useState } from "react";
import { LuCheck, LuCopy } from "react-icons/lu";
import { Button } from "@/components/ui/button";
import { writeClipboard } from "@/components/ContractAddress";
import { SITE } from "@/lib/proof";

/** One line a team pastes into its own site: the official card, which follows the page when a link changes. */
export default function EmbedSnippet({ token, name }: { token: string; name: string }) {
  const [copied, setCopied] = useState(false);
  const code = `<iframe src="${SITE}/e/${token}" title="${name.replace(/"/g, "")} official links" width="420" height="230" style="border:0;border-radius:16px;max-width:100%" loading="lazy"></iframe>`;
  return (
    <div className="mt-4 grid gap-4 md:grid-cols-[420px_1fr]">
      <iframe src={`/e/${token}`} title={`${name} official links, as other sites show it`} width={420} height={230} className="max-w-full rounded-2xl border-0" loading="lazy" />
      <div className="min-w-0">
        <pre className="overflow-x-auto rounded-lg bg-black/40 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap break-all text-muted-foreground">{code}</pre>
        <Button variant="secondary" className="mt-3 h-11 rounded-lg" onClick={async () => { if (await writeClipboard(code)) { setCopied(true); setTimeout(() => setCopied(false), 1800); } }}>
          {copied ? <LuCheck aria-hidden="true" /> : <LuCopy aria-hidden="true" />}{copied ? "Copied" : "Copy the code"}
        </Button>
      </div>
    </div>
  );
}
