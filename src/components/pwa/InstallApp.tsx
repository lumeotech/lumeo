"use client";

import { useEffect, useState } from "react";
import { LuMonitorDown } from "react-icons/lu";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { INSTALL_HELP, installWay, type InstallWay } from "@/lib/pwa";
import { cn } from "@/lib/utils";

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

// The browser's install offer can fire before this button mounts (or on another page): keep it for the whole visit.
let saved: PromptEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); saved = e as PromptEvent; listeners.forEach((f) => f()); });
  window.addEventListener("appinstalled", () => { saved = null; listeners.forEach((f) => f()); });
}

const standalone = () => window.matchMedia("(display-mode: standalone)").matches || window.matchMedia("(display-mode: window-controls-overlay)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** "Install Lumeo": a real install where the browser offers one, short steps on Safari, nothing once installed. */
export default function InstallApp({ className, full }: { className?: string; full?: boolean }) {
  const [way, setWay] = useState<InstallWay>("none");
  useEffect(() => {
    const update = () => setWay(installWay(navigator.userAgent, navigator.maxTouchPoints ?? 0, standalone(), !!saved));
    update();
    listeners.add(update);
    const mq = window.matchMedia("(display-mode: standalone)");
    mq.addEventListener("change", update);
    return () => { listeners.delete(update); mq.removeEventListener("change", update); };
  }, []);

  if (way === "none") return null;
  const label = full ? "Install Lumeo" : "Install";
  if (way === "prompt") {
    return (
      <Button variant="ghost" size="sm" className={cn("rounded-full text-muted-foreground hover:text-foreground", className)} title="Install Lumeo as an app on this computer"
        onClick={async () => { const e = saved; if (!e) return; await e.prompt(); await e.userChoice.catch(() => null); saved = null; listeners.forEach((f) => f()); }}>
        <LuMonitorDown aria-hidden="true" />{label}
      </Button>
    );
  }
  const help = INSTALL_HELP[way];
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className={cn("rounded-full text-muted-foreground hover:text-foreground", className)}><LuMonitorDown aria-hidden="true" />{label}</Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 space-y-2">
        <p className="text-sm font-semibold">{help.title}</p>
        <ol className="list-decimal space-y-1 pl-4 text-xs text-muted-foreground">{help.steps.map((s) => <li key={s}>{s}</li>)}</ol>
      </PopoverContent>
    </Popover>
  );
}
