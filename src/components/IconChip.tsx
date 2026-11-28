import type { IconType } from "react-icons";
import { cn } from "@/lib/utils";

/**
 * An icon in a small rounded tile. Inside any `group`, hovering the group tilts and lifts the tile, warms its ring and
 * glows it in brand orange. Motion is skipped for visitors who prefer reduced motion.
 */
export function IconChip({ icon: Icon, size = "md", className }: { icon: IconType; size?: "sm" | "md"; className?: string }) {
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-xl bg-card shadow-sm ring-1 ring-white/10 transition duration-300",
        "group-hover:shadow-[0_0_28px_-6px_rgba(255,107,53,0.65)] group-hover:ring-orange-400/40",
        "motion-safe:group-hover:-rotate-6 motion-safe:group-hover:scale-110",
        size === "md" ? "size-11" : "size-9",
        className,
      )}
    >
      <Icon aria-hidden="true" className={cn("transition-colors duration-300 group-hover:text-orange-300", size === "md" ? "size-5" : "size-4")} />
    </span>
  );
}
