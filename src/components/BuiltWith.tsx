import { siGooglefonts, siNextdotjs, siNodedotjs, siReact, siTypescript, siVercel, type SimpleIcon } from "simple-icons";

/**
 * "Built with": the real tools this site and the studio preview run on, with their official marks from Simple Icons
 * (CC0 icon data; the marks stay their owners' trademarks and are shown only to name the tool). Only tools Lumeo
 * actually uses are listed, and the caption says it is not a partnership or endorsement.
 */
const TOOLS: SimpleIcon[] = [siNextdotjs, siReact, siTypescript, siNodedotjs, siVercel, siGooglefonts];

export default function BuiltWith() {
  return (
    <section aria-labelledby="built-title" className="mx-auto max-w-6xl px-6 py-14">
      <p id="built-title" className="text-center font-mono text-xs tracking-wider text-muted-foreground uppercase">Built with</p>
      <ul className="mt-6 flex flex-wrap items-center justify-center gap-x-10 gap-y-6">
        {TOOLS.map((icon) => (
          <li key={icon.slug} className="flex items-center gap-2.5 text-neutral-400 transition-colors hover:text-neutral-900">
            <svg viewBox="0 0 24 24" role="img" aria-label={icon.title} className="size-6 fill-current">
              <path d={icon.path} />
            </svg>
            <span className="text-[15px] font-semibold tracking-tight">{icon.title}</span>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-center text-xs text-muted-foreground">Tools Lumeo is built on. Listing a tool is not a partnership or an endorsement.</p>
    </section>
  );
}
