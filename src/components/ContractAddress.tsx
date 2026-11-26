"use client";

import { useState } from "react";
import { CheckIcon, CopyIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { SITE, shortAddress } from "@/lib/site";
import { cn } from "@/lib/utils";

/**
 * $LUMEO contract address, copyable from the hero (copy pattern after Watermelon UI button-34). Until the address is
 * published (NEXT_PUBLIC_LUMEO_CA) it reads "Incoming" and the copy button is disabled, so nobody can copy a wrong one.
 */
export default function ContractAddress({ className }: { className?: string }) {
  const ca = SITE.contractAddress;
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (!ca) return;
    try {
      await navigator.clipboard.writeText(ca);
      setCopied(true);
      toast.success("Contract address copied", { description: ca });
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Could not copy. Select the address and copy it by hand.");
    }
  }

  return (
    <div className={cn("inline-flex items-center gap-1 rounded-full bg-white p-1 pl-1 shadow-sm ring-1 ring-black/5", className)}>
      <span className="rounded-full bg-neutral-900 px-2.5 py-1 font-mono text-[11px] font-medium tracking-wider text-white">CA</span>
      <span className="px-2 font-mono text-xs text-foreground/80 sm:text-sm" title={ca ?? undefined}>
        {ca ? shortAddress(ca) : <>{SITE.ticker} on {SITE.launchpad} · <span className="text-foreground">Incoming</span></>}
      </span>
      <Tooltip>
        <TooltipTrigger asChild>
          {/* A span wrapper keeps the tooltip working while the button is disabled. */}
          <span tabIndex={ca ? -1 : 0}>
            <Button size="icon" variant="secondary" className="relative size-8 rounded-full" onClick={copy} disabled={!ca} aria-label={ca ? "Copy contract address" : "Contract address not published yet"}>
              <CopyIcon className={cn("size-3.5 transition-all", copied ? "scale-0 opacity-0" : "scale-100 opacity-100")} />
              <CheckIcon className={cn("absolute size-3.5 text-emerald-600 transition-all", copied ? "scale-100 opacity-100" : "scale-0 opacity-0")} />
            </Button>
          </span>
        </TooltipTrigger>
        <TooltipContent>{ca ? (copied ? "Copied" : "Copy address") : "Not published yet. It will be copyable here at launch."}</TooltipContent>
      </Tooltip>
    </div>
  );
}
