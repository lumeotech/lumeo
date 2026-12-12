import { LuCloud, LuCpu, LuExternalLink } from "react-icons/lu";

/**
 * Where the background came from, next to the download: GPU nodes (verified, with a link to the public receipt, or
 * still verifying), or the Workers AI fallback, labelled as such and without a GPU-node receipt.
 */
export default function RenderBadge({ state }: { state: { status: string; provider?: string; receipt?: string | null; upscaling?: boolean; reason?: string } }) {
  if (state.provider === "workers-ai") {
    return (
      <p className="flex items-start gap-2 rounded-xl bg-white/[0.04] px-3 py-2 text-[11px] leading-relaxed text-muted-foreground ring-1 ring-white/10">
        <LuCloud aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
        <span>Rendered on Workers AI, the fallback: {state.reason ?? "GPU nodes could not take this job"}. No GPU-node receipt.</span>
      </p>
    );
  }
  const verified = state.status === "verified";
  return (
    <div className="flex items-center gap-2 rounded-xl bg-emerald-400/[0.06] px-3 py-2 text-[11px] ring-1 ring-emerald-400/20">
      <LuCpu aria-hidden="true" className="size-3.5 shrink-0 text-emerald-300" />
      <span className="min-w-0 flex-1">{verified ? (state.upscaling ? "Rendered on GPU nodes, verified · upscaling" : "Rendered on GPU nodes, verified") : "Rendered on GPU nodes · verification running"}</span>
      {verified && state.receipt && (
        <a href={state.receipt} target="_blank" rel="noopener" className="flex shrink-0 items-center gap-1 rounded-full px-2 py-1 font-medium text-emerald-300 hover:bg-emerald-400/10 focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:outline-none">
          Receipt<LuExternalLink aria-hidden="true" className="size-3" />
        </a>
      )}
    </div>
  );
}
