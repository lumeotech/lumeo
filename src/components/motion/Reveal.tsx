import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Scroll reveal in pure CSS (animation-timeline: view()), so content is never hidden waiting for JavaScript: browsers
 * without scroll-driven animations, and people who ask for reduced motion, just see it. `delay` shifts the reveal a
 * little later in the scroll, which staggers items in a row.
 */
export function Reveal({ children, delay = 0, className, as: Tag = "div" }: { children: ReactNode; delay?: number; className?: string; as?: "div" | "li" }) {
  const style = delay ? ({ "--reveal-shift": `${Math.round(delay * 60)}%` } as CSSProperties) : undefined;
  return <Tag className={cn("reveal", className)} style={style}>{children}</Tag>;
}

/** Entrance for what is on screen at load (the hero): a short time-based rise, staggered by `delay` seconds. */
export function Enter({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return <div className={cn("enter", className)} style={{ animationDelay: `${delay}s` }}>{children}</div>;
}
