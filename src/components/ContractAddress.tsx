"use client";

import { useState } from "react";
import { LuCheck, LuCopy } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { SITE, shortAddress } from "@/lib/site";
import { cn } from "@/lib/utils";

type Variant = "hero" | "nav" | "menu" | "footer";

/** Clipboard API first; in-app browsers (X, Telegram) and some webviews refuse it, so fall back to a hidden textarea. */
export async function writeClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const t = document.createElement("textarea");
      t.value = text;
      t.setAttribute("readonly", "");
      Object.assign(t.style, { position: "fixed", top: "0", left: "0", opacity: "0" });
      document.body.appendChild(t);
      t.select();
      t.setSelectionRange(0, text.length);
      const ok = document.execCommand("copy");
      t.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/**
 * The contract address with a copy button, in the hero, the navbar (and its mobile menu) and the footer. The address
 * comes from NEXT_PUBLIC_LUMEO_CA at build time (wrangler.jsonc "vars"). Until it is set every placement reads
 * "Incoming" and the copy button is disabled, so nobody can copy a wrong address.
 */
export default function ContractAddress({ variant = "hero", className }: { variant?: Variant; className?: string }) {
  const ca = SITE.contractAddress;
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (!ca) return;
    if (await writeClipboard(ca)) {
      setCopied(true);
      toast.success("Contract address copied", { description: ca });
      setTimeout(() => setCopied(false), 1800);
    } else {
      // Show the full address so it can still be copied by hand.
      toast.error("Could not copy automatically", { description: ca, duration: 12000 });
    }
  }

  const nav = variant === "nav";
  const wide = variant === "menu";
  const label = ca ? shortAddress(ca) : "Incoming";

  return (
    <div
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-card shadow-sm ring-1 ring-white/10",
        nav ? "p-0.5" : "p-1",
        wide && "flex w-full justify-between",
        className,
      )}
    >
      <span className={cn("rounded-full font-mono font-medium tracking-wider", variant === "footer" ? "bg-foreground text-background" : "bg-sunset text-white", nav ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-1 text-[11px]")}>CA</span>
      <span
        className={cn("font-mono", variant === "footer" ? "text-foreground" : "text-foreground/80", nav ? "hidden px-1 text-[11px] lg:inline" : "px-2 text-xs sm:text-sm", wide && "flex-1")}
        title={ca ?? "Contract address not published yet"}
      >
        {label}
      </span>
      <Tooltip>
        <TooltipTrigger asChild>
          {/* A span wrapper keeps the tooltip working while the button is disabled. */}
          <span tabIndex={ca ? -1 : 0}>
            <Button
              size="icon"
              variant="secondary"
              className={cn("relative rounded-full", nav ? "size-7" : variant === "footer" ? "size-11 lg:size-8" : "size-8")}
              onClick={copy}
              disabled={!ca}
              aria-label={ca ? "Copy contract address" : "Contract address not published yet"}
            >
              <LuCopy className={cn("size-3.5 transition-all", copied ? "scale-0 opacity-0" : "scale-100 opacity-100")} />
              <LuCheck className={cn("absolute size-3.5 text-emerald-400 transition-all", copied ? "scale-100 opacity-100" : "scale-0 opacity-0")} />
            </Button>
          </span>
        </TooltipTrigger>
        <TooltipContent>{ca ? (copied ? "Copied" : "Copy contract address") : "Not published yet. It will be copyable here at launch."}</TooltipContent>
      </Tooltip>
    </div>
  );
}
