import { barHeights, type ChartData } from "@/lib/chart";

/** The chart's bars as a small inline SVG in the current text color (the panel's preview and the /chart page). */
export default function ChartBars({ data, className }: { data: ChartData; className?: string }) {
  const hs = barHeights(data.spec.metric, data.buckets);
  const n = hs.length, w = 100 / (n + 0.3 * (n - 1));
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" className={className} role="img" aria-label="One bar per block range">
      {hs.map((h, i) => {
        const bh = Math.max(0.8, h * 38);
        return <rect key={i} x={i * w * 1.3} y={40 - bh} width={w} height={bh} rx={0.6} fill="currentColor" />;
      })}
    </svg>
  );
}
