"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { LuArrowRight, LuLink } from "react-icons/lu";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * "Paste your link" (update 39): a website or an X handle. In Studio it opens the review right there (onRead); on
 * other pages it goes to Studio with the link in the address fragment, which never reaches the server.
 */
export default function LinkKitForm({ onRead, className, size = "md" }: { onRead?: (link: string) => void; className?: string; size?: "md" | "sm" }) {
  const [v, setV] = useState("");
  const router = useRouter();
  const id = useId();
  const sm = size === "sm";
  return (
    <form
      className={cn("flex w-full items-center gap-1.5 rounded-full bg-card p-1 ring-1 ring-white/10 transition focus-within:ring-orange-400/50", className)}
      onSubmit={(e) => {
        e.preventDefault();
        const link = v.trim();
        if (!link) return;
        if (onRead) onRead(link);
        else router.push(`/studio#link=${encodeURIComponent(link)}`);
      }}
    >
      <label htmlFor={id} className="sr-only">Your website or X handle</label>
      <LuLink aria-hidden="true" className={cn("ml-2.5 shrink-0 text-muted-foreground", sm ? "size-3.5" : "size-4")} />
      <input id={id} value={v} onChange={(e) => setV(e.target.value)} placeholder="yoursite.com or @handle" autoComplete="url" spellCheck={false} maxLength={300}
        className={cn("min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground/70", sm ? "h-8 text-xs" : "h-9 text-sm")} />
      <Button type="submit" size="sm" disabled={!v.trim()} className={cn("shrink-0 rounded-full", sm ? "h-8 px-3 text-xs" : "h-9 px-4")}>
        Build my kit <LuArrowRight aria-hidden="true" />
      </Button>
    </form>
  );
}
