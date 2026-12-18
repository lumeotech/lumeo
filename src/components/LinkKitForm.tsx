"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { LuArrowRight, LuLink } from "react-icons/lu";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * "Paste your link" (update 39): a website, an X handle, a GitHub repo or a token's contract address. In Studio it opens the review right there
 * (onRead); on other pages it goes to Studio with the link in the address fragment, which never reaches the server.
 * `stacked` puts the button under the field.
 */
export default function LinkKitForm({ onRead, className, size = "md", stacked }: { onRead?: (link: string) => void; className?: string; size?: "md" | "sm"; stacked?: boolean }) {
  const [v, setV] = useState("");
  const router = useRouter();
  const id = useId();
  const sm = size === "sm";
  const field = "w-full items-center gap-1.5 rounded-full bg-card p-1 ring-1 ring-white/10 transition focus-within:ring-orange-400/50";
  const button = (
    <Button type="submit" size="sm" disabled={!v.trim()} className={cn("shrink-0 rounded-full", stacked ? "mt-2 h-11 w-full text-sm" : sm ? "h-8 px-3 text-xs" : "h-9 px-4")}>
      Build my kit <LuArrowRight aria-hidden="true" />
    </Button>
  );
  const input = (
    <>
      <label htmlFor={id} className="sr-only">Your website, X handle, GitHub repo or contract address</label>
      <LuLink aria-hidden="true" className={cn("ml-2.5 shrink-0 text-muted-foreground", sm ? "size-3.5" : "size-4")} />
      <input id={id} value={v} onChange={(e) => setV(e.target.value)} placeholder={sm ? "Site, @handle, repo or CA" : "yoursite.com, @handle, repo or contract"} autoComplete="url" autoCapitalize="off" spellCheck={false} maxLength={300}
        className={cn("min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground/70", sm ? "h-8 text-xs" : "h-9 text-sm")} />
    </>
  );
  return (
    <form
      className={cn(!stacked && cn("flex", field), className)}
      onSubmit={(e) => {
        e.preventDefault();
        const link = v.trim();
        if (!link) return;
        if (onRead) onRead(link);
        else router.push(`/studio#link=${encodeURIComponent(link)}`);
      }}
    >
      {stacked ? <div className={cn("flex bg-white/[0.06]", field)}>{input}</div> : input}
      {button}
    </form>
  );
}
